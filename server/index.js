import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, loadStore, persist, persistNow } from './store.js';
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
app.use(express.json({ limit: '32kb' }));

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

function publicPlayer(player) {
  const lvl = levelInfo(player.xp);
  return {
    id: player.id,
    name: player.name,
    avatar: player.avatar,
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
    cardsLeft: Math.max(0, CHARACTERS.length - player.swiped.length),
    createdAt: player.createdAt,
  };
}

function playerMatches(player) {
  return Object.values(db.matches)
    .filter((m) => m.playerId === player.id)
    .sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));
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

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const playerId = token ? db.tokens[token] : null;
  const player = playerId ? db.players[playerId] : null;
  if (!player) return fail(res, 401, 'unauthorized', 'Session expired. Please sign in again.');
  tickEnergy(player);
  req.player = player;
  next();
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
    quests: questState(player),
    achievements: achievementState(player),
  };
}

/* --------------------------------------------------------------------- auth */

app.post('/api/auth/signup', (req, res) => {
  const rawName = String(req.body?.name || '').trim();
  const code = String(req.body?.code || '').trim();
  const avatar = String(req.body?.avatar || '🦊');
  const archetype = String(req.body?.archetype || 'charmer');

  if (!/^[A-Za-z0-9 _-]{2,16}$/.test(rawName)) {
    return fail(res, 400, 'bad_name', 'Player name must be 2–16 letters, numbers, spaces, - or _.');
  }
  if (!/^\d{4,8}$/.test(code)) {
    return fail(res, 400, 'bad_code', 'Secret code must be 4–8 digits.');
  }
  if (!AVATARS.includes(avatar)) return fail(res, 400, 'bad_avatar', 'Pick an avatar from the list.');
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
    avatar,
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

app.get('/api/deck', auth, (req, res) => {
  const player = req.player;
  const available = CHARACTERS.filter((c) => !player.swiped.includes(c.id));
  const cards = shuffle(available).map((c) => ({
    ...publicCharacter(c),
    chance: matchChance(player, c, 'like'),
    superChance: matchChance(player, c, 'super'),
  }));
  res.json({
    cards,
    remaining: cards.length,
    total: CHARACTERS.length,
    energy: player.energy,
    canReshuffle: cards.length === 0 && player.swiped.length > 0,
    reshuffleCost: RESHUFFLE_COST,
  });
});

app.post('/api/swipe', auth, (req, res) => {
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

app.get('/api/matches', auth, (req, res) => {
  const player = req.player;
  res.json({ matches: playerMatches(player).map(matchSummary) });
});

app.get('/api/matches/:id', auth, (req, res) => {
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

app.post('/api/matches/:id/messages', auth, (req, res) => {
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

app.post('/api/matches/:id/gift', auth, (req, res) => {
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

app.post('/api/shop', auth, (req, res) => {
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

app.post('/api/quests/claim', auth, (req, res) => {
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

/* --------------------------------------------------------------- leaderboard */

app.get('/api/leaderboard', auth, (req, res) => {
  const player = req.player;
  const all = Object.values(db.players)
    .map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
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
  res.json({ ok: true, players: Object.keys(db.players).length, matches: Object.keys(db.matches).length, quests: QUESTS.length });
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
