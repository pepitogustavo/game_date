import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, loadStore, persist, persistNow } from './store.js';
import {
  PLAN,
  WEBHOOK_EVENTS,
  applySubscriptionToPlayer,
  billingConfig,
  createCheckoutSession,
  createPortalSession,
  defaultMembership,
  ensureMembership,
  membershipState,
  refreshFromStripe,
  requiresSubscription,
  verifyWebhookSignature,
} from './billing.js';
import { NO_PHOTO_POLICY, ensurePersona, personaState, profileMeta, validateProfilePatch } from './profile.js';
import { dailyTaskState } from './quests.js';
import {
  acceptCapture,
  confirmPhoto,
  deletePhoto,
  issueChallenge,
  photoMeta,
  readPhoto,
  requireConfirmedPhoto,
} from './photos.js';
import {
  EVENT_META,
  createEvent,
  listEvents,
  publicEvent,
  validateEventInput,
} from './events.js';
import { buildWorld } from './world.js';
import {
  ACTIVITIES,
  ACTIVITIES_BY_ID,
  CITIES,
  activityState,
  characterActivities,
  characterInterests,
  defaultActivityProfile,
  ensureActivityProfile,
  findVenue,
  sharedInterestsFor,
  similarityFor,
  validateAnswers,
  validatePrefs,
  venuesFor,
} from './activities.js';
import {
  DEFAULT_SETTINGS,
  ensureSettings,
  settingsState,
  validateSettingsPatch,
} from './settings.js';
import {
  ARCHETYPES,
  AVATARS,
  CHARACTERS,
  CHARACTERS_BY_ID,
  ENERGY_MAX,
  ENERGY_REFILL_COST,
  ENERGY_REGEN_MS,
  GIFT_COST,
  RESHUFFLE_COST,
  SUPER_LIKE_COST,
  achievementState,
  addXp,
  ensureQuests,
  generateReply,
  giftLine,
  grantAchievements,
  levelInfo,
  matchChance,
  nextEnergyIn,
  openerFor,
  publicCharacter,
  questState,
  QUESTS,
  rollMatch,
  shuffle,
  tickEnergy,
  todayKey,
  touchDaily,
} from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

loadStore();

const app = express();
app.set('trust proxy', true);

/* --------------------------------------------------------- billing webhook */
// Mounted before the JSON parser: the signature is checked against the raw body.
app.post('/api/billing/webhook', express.raw({ type: '*/*', limit: '256kb' }), (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  const check = verifyWebhookSignature(raw, req.headers['stripe-signature']);
  if (!check.ok) {
    const status = check.reason === 'webhook_unconfigured' ? 503 : 400;
    return res.status(status).json({ received: false, reason: check.reason });
  }

  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return res.status(400).json({ received: false, reason: 'bad_payload' });
  }
  if (!WEBHOOK_EVENTS.includes(event.type)) return res.json({ received: true, ignored: event.type });

  try {
    const object = event.data?.object || {};
    const isSubscriptionEvent = object.object === 'subscription';
    const subscriptionId =
      typeof object.subscription === 'string' ? object.subscription : isSubscriptionEvent ? object.id : null;
    const playerId = object.metadata?.playerId || object.client_reference_id || null;
    const player = (playerId ? db.players[playerId] : null) || findPlayerBySubscription(subscriptionId);

    if (!player) return res.json({ received: true, matched: false });

    if (isSubscriptionEvent) {
      applySubscriptionToPlayer(player, object);
    } else {
      // checkout.session.completed / invoice.payment_failed carry ids only;
      // the subscription object stays the source of truth for entitlement.
      const m = ensureMembership(player);
      if (typeof object.customer === 'string') m.stripeCustomerId = object.customer;
      if (subscriptionId) m.stripeSubscriptionId = subscriptionId;
      m.updatedAt = Date.now();
    }
    persist();
    return res.json({ received: true, matched: true });
  } catch (err) {
    console.error('[billing] webhook failed:', err.message);
    return res.status(500).json({ received: false, reason: 'handler_error' });
  }
});

/**
 * Photo captures arrive as base64 data URLs from the camera, so the JSON body
 * limit has to accommodate them; photos.js still caps decoded captures at
 * MAX_BYTES and every other route validates its own payload.
 */
app.use(express.json({ limit: '12mb' }));

/* ------------------------------------------------------------------ helpers */

function fail(res, status, error, message, extra = {}) {
  return res.status(status).json({ error, message, ...extra });
}

function hashCode(nameKey, code) {
  return crypto.createHash('sha256').update(`${nameKey}:${code}`).digest('hex');
}

function findPlayerByName(nameKey) {
  return Object.values(db.players).find((p) => p.nameKey === nameKey) || null;
}

function findPlayerBySubscription(subscriptionId) {
  if (!subscriptionId) return null;
  return (
    Object.values(db.players).find((p) => p.membership?.stripeSubscriptionId === subscriptionId) || null
  );
}

function publicPlayer(player) {
  const lvl = levelInfo(player.xp);
  return {
    id: player.id,
    name: player.name,
    initial: player.name.slice(0, 1).toUpperCase(),
    photo: photoMeta(player),
    persona: personaState(player),
    bio: player.bio || '',
    archetype: player.archetype,
    stats: player.stats,
    level: lvl.level,
    xp: player.xp,
    xpIntoLevel: lvl.xpIntoLevel,
    xpForNext: lvl.xpForNext,
    coins: player.coins,
    energy: player.energy,
    energyMax: ENERGY_MAX,
    nextEnergyIn: nextEnergyIn(player),
    streak: player.streak || 0,
    totals: player.totals,
    achievements: player.achievements,
    settings: settingsState(player),
    home: {
      cityId: ensureActivityProfile(player).cityId,
      prefs: ensureActivityProfile(player).prefs,
    },
    cardsLeft: Math.max(0, CHARACTERS.length - player.swiped.length),
    createdAt: player.createdAt,
  };
}

function playerMatches(player) {
  return Object.values(db.matches)
    .filter((m) => m.playerId === player.id)
    .sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));
}

/** Matched characters always appear in task results, so a date can be planned. */
function activityStateFor(player) {
  return activityState(player, CHARACTERS, playerMatches(player).map((m) => m.charId));
}

function matchSummary(match) {
  const character = CHARACTERS_BY_ID[match.charId];
  const last = match.messages[match.messages.length - 1];
  return {
    id: match.id,
    character: character ? publicCharacter(character) : null,
    affinity: match.affinity,
    unread: match.unread || 0,
    lastMessage: last ? { text: last.text, from: last.from, at: last.at } : null,
    createdAt: match.createdAt,
    messageCount: match.messages.length,
  };
}

function stampSeen(player) {
  const now = Date.now();
  if (!player.lastSeen || now - player.lastSeen > 60_000) {
    player.lastSeen = now;
    persist();
  }
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const playerId = token ? db.tokens[token] : null;
  const player = playerId ? db.players[playerId] : null;
  if (!player) return fail(res, 401, 'unauthorized', 'Session expired. Please sign in again.');
  tickEnergy(player);
  stampSeen(player);
  req.player = player;
  next();
}

/** Public routes still recognise a signed-in visitor when a token is present. */
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const playerId = token ? db.tokens[token] : null;
  const player = playerId ? db.players[playerId] : null;
  if (player) {
    tickEnergy(player);
    stampSeen(player);
    req.player = player;
  }
  next();
}

/** Play routes need an active subscription once payments are connected. */
function requireMembership(req, res, next) {
  const player = req.player;
  if (!requiresSubscription(player)) return next();
  return fail(
    res,
    402,
    'subscription_required',
    `Heart Quest is ${PLAN.priceLabel}/${PLAN.interval}. Subscribe to keep playing.`,
    { billing: membershipState(player) },
  );
}

function createMatch(player, character) {
  const match = {
    id: crypto.randomUUID(),
    playerId: player.id,
    charId: character.id,
    affinity: 20,
    createdAt: Date.now(),
    lastMessageAt: Date.now(),
    unread: 1,
    messages: [
      { id: crypto.randomUUID(), from: 'them', text: openerFor(character), at: Date.now() },
    ],
  };
  db.matches[match.id] = match;
  return match;
}

function playerState(player) {
  return {
    player: publicPlayer(player),
    demo: Boolean(player.demo),
    quests: questState(player),
    dailyTasks: dailyTaskState(player),
    achievements: achievementState(player),
    billing: membershipState(player),
    profile: profileMeta(),
    activities: activityStateFor(player),
  };
}

/* --------------------------------------------------------------------- auth */

app.post('/api/auth/signup', (req, res) => {
  const rawName = String(req.body?.name || '').trim();
  const code = String(req.body?.code || '').trim();
  const archetype = String(req.body?.archetype || 'charmer');

  if (!/^[A-Za-z0-9 _-]{2,16}$/.test(rawName)) {
    return fail(res, 400, 'bad_name', 'Player name must be 2–16 letters, numbers, spaces, - or _.');
  }
  if (!/^\d{4,8}$/.test(code)) {
    return fail(res, 400, 'bad_code', 'Secret code must be 4–8 digits.');
  }
  if (!ARCHETYPES[archetype]) return fail(res, 400, 'bad_archetype', 'Pick a valid class.');

  const nameKey = rawName.toLowerCase();
  if (findPlayerByName(nameKey)) {
    return fail(res, 409, 'name_taken', 'That player name is taken. Try another or sign in.');
  }

  const player = {
    id: crypto.randomUUID(),
    name: rawName,
    nameKey,
    codeHash: hashCode(nameKey, code),
    bio: '',
    archetype,
    stats: { ...ARCHETYPES[archetype].stats },
    xp: 0,
    coins: 120,
    energy: ENERGY_MAX,
    energyAt: Date.now(),
    streak: 0,
    lastSeenDay: null,
    createdAt: Date.now(),
    totals: { swipes: 0, likes: 0, passes: 0, supers: 0, messages: 0, matches: 0, gifts: 0 },
    swiped: [],
    achievements: [],
    legendaryMatch: false,
    membership: defaultMembership(),
    settings: { ...DEFAULT_SETTINGS },
    activity: defaultActivityProfile(),
    quests: { date: todayKey(), progress: { swipes: 0, likes: 0, matches: 0, messages: 0, supers: 0 }, claimed: [] },
  };
  ensureQuests(player);
  const daily = touchDaily(player);
  db.players[player.id] = player;

  const token = crypto.randomUUID();
  db.tokens[token] = player.id;
  persist();

  res.status(201).json({ token, daily, ...playerState(player) });
});

/* ---------------------------------------------------------------- demo pass */

/** Free, time-boxed pass so the owner (or anyone trying it) can inspect every screen. */
const DEMO_TTL_MS = 45 * 60 * 1000;

function sweepDemoPlayers() {
  const now = Date.now();
  for (const player of Object.values(db.players)) {
    if (!player.demo || !player.demoExpiresAt || player.demoExpiresAt > now) continue;
    delete db.players[player.id];
    for (const [token, id] of Object.entries(db.tokens)) {
      if (id === player.id) delete db.tokens[token];
    }
    for (const [id, match] of Object.entries(db.matches)) {
      if (match.playerId === player.id) delete db.matches[id];
    }
    for (const [id, event] of Object.entries(db.events || {})) {
      if (event.playerId === player.id || event.demo) delete db.events[id];
    }
  }
}

app.post('/api/demo/start', (req, res) => {
  if (process.env.DEMO_PASS === 'off') {
    return fail(res, 403, 'demo_disabled', 'The demo pass is turned off on this deployment.');
  }
  sweepDemoPlayers();

  const archetype = ARCHETYPES[req.body?.archetype] ? String(req.body.archetype) : 'charmer';
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  const player = {
    id: crypto.randomUUID(),
    name: `Demo ${stamp}`,
    nameKey: `demo ${stamp}`.toLowerCase(),
    codeHash: '',
    bio: 'Demo pass — just looking around.',
    archetype,
    demo: true,
    demoExpiresAt: Date.now() + DEMO_TTL_MS,
    stats: { ...ARCHETYPES[archetype].stats },
    xp: 380,
    coins: 900,
    energy: ENERGY_MAX,
    energyAt: Date.now(),
    streak: 3,
    lastSeenDay: null,
    createdAt: Date.now(),
    totals: { swipes: 12, likes: 7, passes: 5, supers: 1, messages: 3, matches: 2, gifts: 0 },
    swiped: [],
    achievements: [],
    legendaryMatch: false,
    membership: defaultMembership(),
    settings: { ...DEFAULT_SETTINGS },
    activity: { ...defaultActivityProfile(), cityId: 'san-francisco', prefs: ['coffee', 'hike', 'live'] },
    quests: {
      date: todayKey(),
      progress: { swipes: 4, likes: 3, matches: 1, messages: 2, supers: 0 },
      claimed: [],
    },
  };
  ensureQuests(player);
  const daily = touchDaily(player);
  db.players[player.id] = player;

  // Seed a little history so MATCHES, CHAT and the activity map are not empty.
  const starters = CHARACTERS.filter((c) => c.rarity !== 'legendary').slice(0, 3);
  starters.forEach((character, index) => {
    const match = createMatch(player, character);
    match.affinity = 38 + index * 9;
    match.unread = 1;
    match.messages.push({
      id: crypto.randomUUID(),
      from: 'them',
      text: 'Your quest answers look fun — pick one and I am in.',
      at: Date.now() - 90 * 1000,
    });
    player.swiped.push(character.id);
  });
  player.totals.matches = starters.length;

  const token = crypto.randomUUID();
  db.tokens[token] = player.id;
  persist();

  res.status(201).json({ token, daily, ...playerState(player) });
});

app.post('/api/auth/login', (req, res) => {
  const rawName = String(req.body?.name || '').trim();
  const code = String(req.body?.code || '').trim();
  const nameKey = rawName.toLowerCase();
  const player = findPlayerByName(nameKey);
  if (!player || player.codeHash !== hashCode(nameKey, code)) {
    return fail(res, 401, 'bad_credentials', 'Wrong player name or secret code.');
  }
  tickEnergy(player);
  const daily = touchDaily(player);
  const token = crypto.randomUUID();
  db.tokens[token] = player.id;
  persist();
  res.json({ token, daily, ...playerState(player) });
});

app.post('/api/auth/logout', auth, (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  delete db.tokens[token];
  persist();
  res.json({ ok: true });
});

/* ----------------------------------------------------------------------- me */

app.get('/api/me', auth, (req, res) => {
  const player = req.player;
  const daily = touchDaily(player);
  if (daily) persist();
  res.json({ daily, ...playerState(player), shop: shopState() });
});

function shopState() {
  return {
    energyRefill: { id: 'energy_refill', label: 'Full Heart Refill', cost: ENERGY_REFILL_COST, icon: '❤️‍🔥', desc: 'Refill all hearts instantly.' },
    reshuffle: { id: 'reshuffle', label: 'Reshuffle Deck', cost: RESHUFFLE_COST, icon: '🔀', desc: 'Reset the deck and replay every card.' },
    gift: { id: 'gift', label: 'Send Gift', cost: GIFT_COST, icon: '🎁', desc: '+12 chemistry with a match.' },
    superLike: { id: 'super_like', label: 'Super Like', cost: SUPER_LIKE_COST, icon: '🌟', desc: '+22% match chance on your next card.' },
    energyRegenSeconds: ENERGY_REGEN_MS / 1000,
    energyMax: ENERGY_MAX,
  };
}

/* --------------------------------------------------------------------- deck */

app.get('/api/deck', auth, requireMembership, requireConfirmedPhoto, (req, res) => {
  const player = req.player;
  const s = ensureSettings(player);
  const a = ensureActivityProfile(player);
  const matchedIds = new Set(playerMatches(player).map((m) => m.charId));

  const persona = ensurePersona(player);
  const available = CHARACTERS.filter((c) => {
    if (player.swiped.includes(c.id)) return false;
    if (s.hideSeen && matchedIds.has(c.id)) return false;
    if (s.similarOnly && persona.interests.length && !sharedInterestsFor(player, c.id).length) {
      return false;
    }
    if (s.activityFilter && a.prefs.length && !characterActivities(c.id).some((id) => a.prefs.includes(id))) {
      return false;
    }
    if (s.minChance > 0 && matchChance(player, c, 'like') < s.minChance) return false;
    return true;
  });

  const cards = shuffle(available).map((c) => ({
    ...publicCharacter(c),
    activities: characterActivities(c.id),
    interests: characterInterests(c.id),
    sharedInterests: sharedInterestsFor(player, c.id),
    chance: matchChance(player, c, 'like'),
    superChance: matchChance(player, c, 'super'),
  }));
  res.json({
    cards,
    remaining: cards.length,
    total: CHARACTERS.length,
    filters: { hideSeen: s.hideSeen, activityFilter: s.activityFilter, similarOnly: s.similarOnly, minChance: s.minChance },
    energy: player.energy,
    canReshuffle: cards.length === 0 && player.swiped.length > 0,
    reshuffleCost: RESHUFFLE_COST,
  });
});

app.post('/api/swipe', auth, requireMembership, requireConfirmedPhoto, (req, res) => {
  const player = req.player;
  const charId = String(req.body?.charId || '');
  const dir = String(req.body?.dir || '');
  const character = CHARACTERS_BY_ID[charId];

  if (!character) return fail(res, 404, 'no_character', 'That character does not exist.');
  if (!['like', 'pass', 'super'].includes(dir)) return fail(res, 400, 'bad_dir', 'Invalid swipe direction.');
  if (player.swiped.includes(charId)) return fail(res, 409, 'already_swiped', 'You already played that card.');
  if (player.energy < 1) {
    return fail(res, 402, 'no_energy', 'Out of hearts! Hearts refill over time or buy a refill in the shop.', {
      nextEnergyIn: nextEnergyIn(player),
    });
  }
  if (dir === 'super' && player.coins < SUPER_LIKE_COST) {
    return fail(res, 402, 'no_coins', `Super Likes cost ${SUPER_LIKE_COST} coins.`, { coins: player.coins });
  }

  const levelBefore = levelInfo(player.xp).level;
  const quests = ensureQuests(player);
  player.energy -= 1;
  if (dir === 'super') player.coins -= SUPER_LIKE_COST;
  player.swiped.push(charId);
  player.totals.swipes += 1;
  quests.progress.swipes += 1;

  let matched = false;
  let matchId = null;
  let chance = 0;
  let roll = 0;

  if (dir === 'pass') {
    player.totals.passes += 1;
    addXp(player, 3);
  } else {
    player.totals.likes += 1;
    quests.progress.likes += 1;
    if (dir === 'super') {
      player.totals.supers += 1;
      quests.progress.supers += 1;
    }
    const outcome = rollMatch(player, character, dir);
    chance = outcome.chance;
    roll = outcome.roll;
    matched = outcome.matched;
    if (matched) {
      const match = createMatch(player, character);
      matchId = match.id;
      player.totals.matches += 1;
      quests.progress.matches += 1;
      if (character.rarity === 'legendary') player.legendaryMatch = true;
      addXp(player, dir === 'super' ? 60 : 40);
      player.coins += dir === 'super' ? 30 : 20;
    } else {
      addXp(player, dir === 'super' ? 15 : 8);
      player.coins += 1;
    }
  }

  const achievements = grantAchievements(player);
  const levelAfter = levelInfo(player.xp).level;
  persist();

  res.json({
    matched,
    character: publicCharacter(character),
    chance,
    roll,
    matchId,
    levelUp: levelAfter > levelBefore ? levelAfter : 0,
    achievements,
    ...playerState(player),
  });
});

/* ------------------------------------------------------------------ matches */

app.get('/api/matches', auth, requireMembership, requireConfirmedPhoto, (req, res) => {
  const player = req.player;
  res.json({ matches: playerMatches(player).map(matchSummary) });
});

app.get('/api/matches/:id', auth, requireMembership, requireConfirmedPhoto, (req, res) => {
  const player = req.player;
  const match = db.matches[req.params.id];
  if (!match || match.playerId !== player.id) return fail(res, 404, 'no_match', 'Match not found.');
  if (match.unread) {
    match.unread = 0;
    persist();
  }
  const character = CHARACTERS_BY_ID[match.charId];
  res.json({
    match: {
      id: match.id,
      character: publicCharacter(character),
      affinity: match.affinity,
      messages: match.messages,
      createdAt: match.createdAt,
    },
    ...playerState(player),
  });
});

app.post('/api/matches/:id/messages', auth, requireMembership, requireConfirmedPhoto, (req, res) => {
  const player = req.player;
  const match = db.matches[req.params.id];
  if (!match || match.playerId !== player.id) return fail(res, 404, 'no_match', 'Match not found.');
  const text = String(req.body?.text || '').trim();
  if (!text) return fail(res, 400, 'empty_message', 'Type something first.');
  if (text.length > 400) return fail(res, 400, 'long_message', 'Keep messages under 400 characters.');

  const character = CHARACTERS_BY_ID[match.charId];
  const levelBefore = levelInfo(player.xp).level;
  const now = Date.now();
  const mine = { id: crypto.randomUUID(), from: 'me', text, at: now };
  match.messages.push(mine);

  const { reply, delta, affinity } = generateReply(character, match.affinity, text);
  match.affinity = affinity;
  const theirs = { id: crypto.randomUUID(), from: 'them', text: reply, at: now + 1200 };
  match.messages.push(theirs);
  match.lastMessageAt = now;
  match.unread = 0;

  player.totals.messages += 1;
  ensureQuests(player).progress.messages += 1;
  addXp(player, delta > 0 ? 5 : 2);
  const achievements = grantAchievements(player);
  const levelAfter = levelInfo(player.xp).level;
  persist();

  res.json({
    messages: [mine, theirs],
    reply: theirs,
    affinity: match.affinity,
    delta,
    levelUp: levelAfter > levelBefore ? levelAfter : 0,
    achievements,
    ...playerState(player),
  });
});

app.post('/api/matches/:id/gift', auth, requireMembership, (req, res) => {
  const player = req.player;
  const match = db.matches[req.params.id];
  if (!match || match.playerId !== player.id) return fail(res, 404, 'no_match', 'Match not found.');
  if (player.coins < GIFT_COST) return fail(res, 402, 'no_coins', `Gifts cost ${GIFT_COST} coins.`);
  const character = CHARACTERS_BY_ID[match.charId];
  player.coins -= GIFT_COST;
  player.totals.gifts = (player.totals.gifts || 0) + 1;
  match.affinity = Math.min(100, match.affinity + 12);
  const now = Date.now();
  const theirs = { id: crypto.randomUUID(), from: 'them', text: giftLine(character), at: now };
  match.messages.push(theirs);
  match.lastMessageAt = now;
  addXp(player, 10);
  const achievements = grantAchievements(player);
  persist();
  res.json({ message: theirs, affinity: match.affinity, achievements, ...playerState(player) });
});

/* --------------------------------------------------------------- shop/quests */

app.post('/api/shop', auth, requireMembership, (req, res) => {
  const player = req.player;
  const item = String(req.body?.item || '');
  const levelBefore = levelInfo(player.xp).level;

  if (item === 'energy_refill') {
    if (player.coins < ENERGY_REFILL_COST) return fail(res, 402, 'no_coins', 'Not enough coins.');
    if (player.energy >= ENERGY_MAX) return fail(res, 400, 'energy_full', 'Your hearts are already full.');
    player.coins -= ENERGY_REFILL_COST;
    player.energy = ENERGY_MAX;
    player.energyAt = Date.now();
  } else if (item === 'reshuffle') {
    if (player.coins < RESHUFFLE_COST) return fail(res, 402, 'no_coins', 'Not enough coins.');
    player.coins -= RESHUFFLE_COST;
    player.swiped = [];
  } else {
    return fail(res, 400, 'bad_item', 'Unknown shop item.');
  }

  addXp(player, 5);
  const achievements = grantAchievements(player);
  const levelAfter = levelInfo(player.xp).level;
  persist();
  res.json({ levelUp: levelAfter > levelBefore ? levelAfter : 0, achievements, ...playerState(player) });
});

app.post('/api/quests/claim', auth, requireMembership, (req, res) => {
  const player = req.player;
  const id = String(req.body?.id || '');
  const quests = ensureQuests(player);
  const state = questState(player).find((q) => q.id === id);
  if (!state) return fail(res, 404, 'no_quest', 'Quest not found.');
  if (!state.complete) return fail(res, 400, 'incomplete', 'Quest is not complete yet.');
  if (state.claimed) return fail(res, 409, 'claimed', 'Quest reward already claimed.');

  const levelBefore = levelInfo(player.xp).level;
  quests.claimed.push(id);
  player.coins += state.reward.coins;
  addXp(player, state.reward.xp);
  const achievements = grantAchievements(player);
  const levelAfter = levelInfo(player.xp).level;
  persist();
  res.json({
    claimed: { id, coins: state.reward.coins, xp: state.reward.xp },
    levelUp: levelAfter > levelBefore ? levelAfter : 0,
    achievements,
    ...playerState(player),
  });
});

/* -------------------------------------------------------------- activities */

app.get('/api/activities', auth, (req, res) => {
  res.json({ activities: activityStateFor(req.player) });
});

app.post('/api/activities/prefs', auth, (req, res) => {
  const { value, error } = validatePrefs(req.body || {});
  if (error) return fail(res, 400, 'bad_prefs', error);
  const a = ensureActivityProfile(req.player);
  a.cityId = value.cityId;
  a.prefs = value.activityIds;
  persist();
  return res.json({ activities: activityState(req.player, CHARACTERS), ...playerState(req.player) });
});

app.post('/api/activities/:id/task', auth, requireMembership, (req, res) => {
  const player = req.player;
  const { value, error } = validateAnswers(req.params.id, req.body || {});
  if (error) return fail(res, 400, 'bad_answers', error);

  const a = ensureActivityProfile(player);
  const first = !a.progress[value.activityId]?.answers;
  a.progress[value.activityId] = {
    answers: value.answers,
    completedAt: a.progress[value.activityId]?.completedAt || Date.now(),
  };
  if (first) {
    player.coins += 15;
    addXp(player, 10);
  }
  persist();

  const state = activityStateFor(player);
  return res.json({
    activities: state,
    results: state.similarity[value.activityId] || [],
    reward: first ? { coins: 15, xp: 10 } : null,
    ...playerState(player),
  });
});

app.get('/api/map', auth, (req, res) => {
  const player = req.player;
  const a = ensureActivityProfile(player);
  const state = activityStateFor(player);
  res.json({
    city: state.city,
    cities: state.cities,
    activities: state.activities,
    prefs: a.prefs,
    venues: venuesFor(player, a.prefs),
    meetups: Object.values(a.meetups),
  });
});

app.get('/api/meetups', auth, (req, res) => {
  const a = ensureActivityProfile(req.player);
  res.json({ meetups: Object.values(a.meetups) });
});

/** Verified photos: camera-only capture, one-time challenge, confirmation. */
app.post('/api/photos/challenge', auth, (req, res) => {
  res.json(issueChallenge(req.player));
});

app.post('/api/photos/capture', auth, (req, res) => {
  const result = acceptCapture(db, req.player, req.body || {});
  if (result.error) return fail(res, 400, result.error.code, result.error.message);
  persistNow();
  res.json({ photo: result.photo, player: publicPlayer(req.player) });
});

app.post('/api/photos/confirm', auth, (req, res) => {
  const result = confirmPhoto(req.player);
  if (result.error) return fail(res, 400, result.error.code, result.error.message);
  persistNow();
  res.json({ photo: result.photo, player: publicPlayer(req.player) });
});

app.delete('/api/photos', auth, (req, res) => {
  deletePhoto(db, req.player);
  persistNow();
  res.json({ photo: photoMeta(req.player), player: publicPlayer(req.player) });
});

app.get('/api/photo/:playerId', (req, res) => {
  const header = req.headers.authorization || '';
  const headerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const token = headerToken || String(req.query.t || '');
  const viewerId = token ? db.tokens[token] : null;
  if (!viewerId) return fail(res, 401, 'unauthorized', 'Sign in to view photos.');
  const target = db.players[String(req.params.playerId)];
  const shot = target ? readPhoto(target) : null;
  if (!shot) return fail(res, 404, 'no_photo', 'No photo for that person.');
  res.setHeader('Content-Type', shot.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(shot.buffer);
});

/**
 * The world map is public: every visitor, signed in or not, sees the live world
 * and every event people have placed on it.
 */
app.get('/api/world', optionalAuth, (req, res) => {
  const viewerId = req.player ? req.player.id : null;
  const world = buildWorld(db, { viewerId });
  let you = null;
  if (req.player) {
    const a = ensureActivityProfile(req.player);
    you = {
      cityId: a.cityId,
      meetups: Object.values(a.meetups).map((m) => ({
        id: m.id,
        venueName: m.venueName,
        lat: m.lat,
        lon: m.lon,
        when: m.when,
      })),
    };
  }
  res.json({ ...world, you, signedIn: Boolean(req.player), eventKinds: EVENT_META.kinds });
});

app.get('/api/events', optionalAuth, (req, res) => {
  const cityId = req.query.city ? String(req.query.city) : null;
  res.json({ events: listEvents(db, { cityId, viewerId: req.player ? req.player.id : null }) });
});

app.post('/api/events', auth, requireConfirmedPhoto, (req, res) => {
  const result = validateEventInput(req.body || {});
  if (result.error) return fail(res, 400, result.error.code, result.error.message);
  const event = createEvent(req.player, result.value);
  db.events[event.id] = event;
  persistNow();
  res.json({ event: publicEvent(event, req.player.id), eventKinds: EVENT_META.kinds });
});

app.post('/api/events/:id/join', auth, (req, res) => {
  const event = db.events[req.params.id];
  if (!event) return fail(res, 404, 'no_event', 'That event is no longer on the map.');
  if (!Array.isArray(event.guests)) event.guests = [];
  const at = event.guests.indexOf(req.player.id);
  if (at >= 0) {
    event.guests.splice(at, 1);
  } else {
    if (event.capacity && event.guests.length >= event.capacity) {
      return fail(res, 409, 'event_full', 'That event is already full.');
    }
    event.guests.push(req.player.id);
  }
  persistNow();
  res.json({ event: publicEvent(event, req.player.id) });
});

app.delete('/api/events/:id', auth, (req, res) => {
  const event = db.events[req.params.id];
  if (!event) return fail(res, 404, 'no_event', 'That event is no longer on the map.');
  if (event.hostId !== req.player.id) {
    return fail(res, 403, 'not_host', 'Only the host can remove this event.');
  }
  delete db.events[req.params.id];
  persistNow();
  res.json({ ok: true });
});

app.post('/api/meetups', auth, requireConfirmedPhoto, requireMembership, (req, res) => {
  const player = req.player;
  const matchId = String(req.body?.matchId || '');
  const activityId = String(req.body?.activityId || '');
  const venueId = String(req.body?.venueId || '');
  const when = String(req.body?.when || '');

  const match = db.matches[matchId];
  if (!match || match.playerId !== player.id) {
    return fail(res, 404, 'no_match', 'Match not found.');
  }
  if (!ACTIVITIES_BY_ID[activityId]) return fail(res, 400, 'bad_activity', 'Unknown activity.');

  const a = ensureActivityProfile(player);
  if (!a.progress[activityId]?.answers) {
    return fail(res, 400, 'task_required', 'Complete the activity task first to see how similar you are.');
  }

  const venue = findVenue(venueId);
  if (!venue) return fail(res, 400, 'bad_venue', 'Pick a venue from your city map.');

  const whenMs = Date.parse(when);
  if (!when || Number.isNaN(whenMs)) return fail(res, 400, 'bad_when', 'Pick a date and time.');
  if (whenMs < Date.now() - 60_000) return fail(res, 400, 'past_when', 'Pick a time in the future.');

  const activity = ACTIVITIES_BY_ID[activityId];
  const character = CHARACTERS_BY_ID[match.charId];
  const similarity = similarityFor(player, match.charId, activityId);
  const meetup = {
    id: crypto.randomUUID(),
    matchId,
    charId: match.charId,
    activityId,
    venueId: venue.id,
    venueName: venue.name,
    city: venue.cityId,
    lat: venue.lat,
    lon: venue.lon,
    when: whenMs,
    similarity: similarity?.score ?? null,
    status: 'proposed',
    createdAt: Date.now(),
  };
  a.meetups[meetup.id] = meetup;

  match.messages.push({
    id: crypto.randomUUID(),
    from: 'them',
    text: `${activity.icon} ${activity.label} at ${venue.name}? Yes. I'll be there.`,
    at: Date.now(),
  });
  match.lastMessageAt = Date.now();
  match.affinity = Math.min(100, match.affinity + 8);
  player.totals.messages += 0;
  persist();

  return res.json({ meetup, meetups: Object.values(a.meetups), character: character ? publicCharacter(character) : null });
});

/* ---------------------------------------------------------------- settings */

app.patch('/api/settings', auth, (req, res) => {
  const { value, error } = validateSettingsPatch(req.body || {});
  if (error) return fail(res, 400, 'bad_settings', error);
  Object.assign(ensureSettings(req.player), value);
  persist();
  return res.json(playerState(req.player));
});

/* ---------------------------------------------------------------- billing */

app.get('/api/billing', auth, (req, res) => {
  res.json({ billing: membershipState(req.player) });
});

app.post('/api/billing/checkout', auth, async (req, res) => {
  try {
    const session = await createCheckoutSession(req.player, req);
    persist();
    return res.json({ url: session.url, id: session.id, billing: membershipState(req.player) });
  } catch (err) {
    return fail(res, err.status || 500, err.code || 'billing_error', err.message);
  }
});

app.post('/api/billing/portal', auth, async (req, res) => {
  try {
    const session = await createPortalSession(req.player, req);
    return res.json({ url: session.url });
  } catch (err) {
    return fail(res, err.status || 500, err.code || 'billing_error', err.message);
  }
});

app.post('/api/billing/refresh', auth, async (req, res) => {
  try {
    await refreshFromStripe(req.player);
    persist();
    return res.json({ billing: membershipState(req.player), ...playerState(req.player) });
  } catch (err) {
    return fail(res, err.status || 502, err.code || 'billing_error', err.message);
  }
});

/* ---------------------------------------------------------------- profile */

app.get('/api/profile/policy', (req, res) => {
  res.json({ policy: NO_PHOTO_POLICY, ...profileMeta() });
});

app.patch('/api/profile', auth, (req, res) => {
  const { value, error } = validateProfilePatch(req.body || {});
  if (error) return fail(res, 400, error.code, error.message);

  const player = req.player;
  // The player name is the sign-in key (it salts the secret code hash).
  if (value.name !== undefined) {
    return fail(res, 400, 'name_locked', 'Player names are locked — they are your sign-in key.');
  }

  if (value.bio !== undefined) player.bio = value.bio;
  if (value.persona) {
    const persona = ensurePersona(player);
    Object.assign(persona, value.persona);
  }
  persist();

  // playerState() also carries a `profile` block (avatar list, bio cap, policy),
  // so merge into it instead of letting the spread replace the fresh answers.
  const state = playerState(player);
  return res.json({
    ...state,
    profile: {
      ...(state.profile || {}),
      bio: player.bio || '',
      persona: personaState(player),
    },
  });
});

/* --------------------------------------------------------------- leaderboard */

app.get('/api/leaderboard', auth, (req, res) => {
  const player = req.player;
  const all = Object.values(db.players)
    .filter((p) => !p.demo)
    .map((p) => ({
      id: p.id,
      name: p.name,
      initial: p.name.slice(0, 1).toUpperCase(),
      photo: photoMeta(p).url,
      archetype: p.archetype,
      level: levelInfo(p.xp).level,
      xp: p.xp,
      matches: p.totals.matches,
    }))
    .sort((a, b) => b.xp - a.xp);
  const entries = all.slice(0, 10).map((entry, i) => ({ ...entry, rank: i + 1 }));
  const youIndex = all.findIndex((entry) => entry.id === player.id);
  res.json({
    entries,
    you: youIndex >= 0 ? { ...all[youIndex], rank: youIndex + 1 } : null,
    totalPlayers: all.length,
  });
});

app.get('/api/characters', auth, (req, res) => {
  const player = req.player;
  const matchedIds = new Set(playerMatches(player).map((m) => m.charId));
  res.json({
    characters: CHARACTERS.map((c) => ({
      ...publicCharacter(c),
      seen: player.swiped.includes(c.id),
      matched: matchedIds.has(c.id),
    })),
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    players: Object.keys(db.players).length,
    matches: Object.keys(db.matches).length,
    quests: QUESTS.length,
    billingConfigured: billingConfig().configured,
    price: PLAN.priceLabel,
    interval: PLAN.interval,
    trialDays: PLAN.trialDays,
  });
});

/* --------------------------------------------------------------------- serve */

const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('[api] error:', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'server_error', message: 'Something went wrong on our end.' });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Heart Quest listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  persistNow();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export { app };
