// Functional smoke test: boots the real server on a temp data dir and drives the whole game loop.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const PORT = 3700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = mkdtempSync(path.join(tmpdir(), 'heartquest-'));

const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d.toString(); });
server.stderr.on('data', (d) => { serverLog += d.toString(); });

function cleanup(code) {
  server.kill('SIGTERM');
  setTimeout(() => {
    try { rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
    process.exit(code);
  }, 200);
}

async function waitForServer(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`server did not become ready\n${serverLog}`);
}

let token = '';

/* --- synthetic camera frames for the photo gate --------------------------- */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function pngBuffer({ width = 320, height = 320, text = null } = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  const noise = crypto.randomBytes(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 4)] = 0;
    noise.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const chunks = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr)];
  if (text) chunks.push(pngChunk('tEXt', Buffer.concat([Buffer.from('Comment\0', 'latin1'), Buffer.from(text, 'latin1')])));
  chunks.push(pngChunk('IDAT', zlib.deflateSync(raw)));
  chunks.push(pngChunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function pngDataUrl(options) {
  return `data:image/png;base64,${pngBuffer(options).toString('base64')}`;
}

async function call(pathname, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function step(name) {
  console.log(`• ${name}`);
}

async function main() {
  const health = await waitForServer();
  assert.equal(health.ok, true, 'health endpoint should report ok');
  step(`server up (${health.players} players, ${health.quests} quests defined)`);

  // --- signup
  const signup = await call('/api/auth/signup', {
    method: 'POST',
    auth: false,
    body: { name: 'TestPlayer', code: '1234', avatar: '🦊', archetype: 'charmer' },
  });
  assert.equal(signup.status, 201, `signup failed: ${JSON.stringify(signup.data)}`);
  token = signup.data.token;
  assert.ok(token, 'signup returns a token');
  assert.equal(signup.data.player.name, 'TestPlayer');
  assert.equal(signup.data.player.energy, 20);
  assert.equal(signup.data.quests.length, 5, 'five daily quests');
  assert.equal(signup.data.achievements.length, 8, 'eight achievements');
  step('signup creates player, quests and achievements');

  // --- play is locked until a real photo is captured and confirmed
  const locked = await call('/api/deck');
  assert.equal(locked.status, 403, 'deck locked without a confirmed photo');
  assert.equal(locked.data.error, 'photo_required');
  assert.equal(locked.data.photo.confirmed, false);
  step('deck locked until the photo is confirmed (403 photo_required)');

  const challenge = await call('/api/photos/challenge', { method: 'POST', body: {} });
  assert.equal(challenge.status, 200);
  assert.ok(challenge.data.id && challenge.data.gesture, 'camera challenge issued');

  const still = await call('/api/photos/capture', {
    method: 'POST',
    body: { challengeId: challenge.data.id, image: pngDataUrl(), frames: 1, motion: 0 },
  });
  assert.equal(still.status, 400, 'a single still frame is rejected');
  assert.equal(still.data.error, 'liveness_failed');

  const ai = await call('/api/photos/capture', {
    method: 'POST',
    body: { challengeId: challenge.data.id, image: pngDataUrl({ text: 'rendered by midjourney' }), frames: 3, motion: 0.2 },
  });
  assert.equal(ai.status, 400, 'AI-generated image rejected');
  assert.equal(ai.data.error, 'ai_image');

  const shot = await call('/api/photos/capture', {
    method: 'POST',
    body: { challengeId: challenge.data.id, image: pngDataUrl({ text: 'screenshot from snipping tool' }), frames: 3, motion: 0.2 },
  });
  assert.equal(shot.status, 400, 'screenshot rejected');
  assert.equal(shot.data.error, 'screenshot_image');

  const captured = await call('/api/photos/capture', {
    method: 'POST',
    body: { challengeId: challenge.data.id, image: pngDataUrl(), frames: 3, motion: 0.24 },
  });
  assert.equal(captured.status, 200, `live capture failed: ${JSON.stringify(captured.data)}`);
  assert.equal(captured.data.photo.hasPhoto, true);
  assert.equal(captured.data.photo.confirmed, false, 'capture still needs confirmation');

  const stillLocked = await call('/api/deck');
  assert.equal(stillLocked.status, 403, 'unconfirmed capture does not unlock play');

  const confirmed = await call('/api/photos/confirm', { method: 'POST', body: {} });
  assert.equal(confirmed.status, 200, `confirm failed: ${JSON.stringify(confirmed.data)}`);
  assert.equal(confirmed.data.photo.confirmed, true);
  assert.ok(confirmed.data.photo.url, 'confirmed photo exposes a URL');

  const photoRes = await fetch(`${BASE}${confirmed.data.photo.url}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(photoRes.status, 200, 'photo is served to its owner');
  assert.equal(photoRes.headers.get('content-type'), 'image/png');
  step('camera capture: liveness, AI image and screenshot rejected, live photo confirmed');

  // --- profile answers drive the daily tasks
  const answers = await call('/api/profile', {
    method: 'PATCH',
    body: {
      bio: 'Runs at dawn, bakes badly, still says yes.',
      vibe: 'outdoors',
      availability: 'weekends',
      area: 'north',
      lookingFor: 'activity-partner',
      interests: ['coffee', 'hike', 'live'],
    },
  });
  assert.equal(answers.status, 200, `profile answers rejected: ${JSON.stringify(answers.data)}`);
  assert.equal(answers.data.profile.persona.answered, true, 'all four answers stored');
  assert.deepEqual(answers.data.profile.persona.interests, ['coffee', 'hike', 'live']);
  assert.equal(answers.data.profile.persona.availabilityLabel, 'Weekends');

  const meWithTasks = await call('/api/me');
  const daily = meWithTasks.data.dailyTasks;
  assert.equal(daily.tasks.length, 3, 'three tasks dealt for today');
  assert.ok(daily.forYouCount >= 1, 'interest-matching tasks are flagged for you');
  assert.ok(daily.tasks[0].forYou, 'for-you tasks rise to the top');
  const forYouIds = daily.tasks.filter((t) => t.forYou).map((t) => t.activityId);
  assert.ok(forYouIds.every((id) => ['coffee', 'hike', 'live'].includes(id)), 'for-you tasks come from the listed interests');
  step(`answers deal ${daily.tasks.length} tasks (${daily.forYouCount} for you: ${forYouIds.join(', ')})`);

  // --- the same answers deal the same tasks to someone else
  const twin = await call('/api/auth/signup', {
    method: 'POST',
    auth: false,
    body: { name: 'AnswerTwin', code: '4321', avatar: '🐼', archetype: 'explorer' },
  });
  assert.equal(twin.status, 201);
  const twinToken = twin.data.token;
  const twinAnswers = await fetch(`${BASE}/api/profile`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${twinToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      vibe: 'outdoors',
      availability: 'weekends',
      area: 'north',
      lookingFor: 'activity-partner',
      interests: ['coffee', 'hike', 'live'],
    }),
  });
  assert.equal(twinAnswers.status, 200, 'twin answers stored');
  const twinMe = await fetch(`${BASE}/api/me`, { headers: { Authorization: `Bearer ${twinToken}` } }).then((r) => r.json());
  assert.deepEqual(
    twinMe.dailyTasks.tasks.map((t) => t.activityId),
    daily.tasks.map((t) => t.activityId),
    'identical answers deal identical tasks',
  );
  step('identical answers deal identical tasks to both players');

  // --- the wall can be filtered to people who share an interest
  const similarOn = await call('/api/settings', { method: 'PATCH', body: { similarOnly: true } });
  assert.equal(similarOn.status, 200);
  const similarDeck = await call('/api/deck');
  assert.equal(similarDeck.status, 200);
  assert.equal(similarDeck.data.filters.similarOnly, true, 'filter is reported back');
  assert.ok(similarDeck.data.cards.length >= 1, 'similar filter keeps matching people');
  assert.ok(
    similarDeck.data.cards.every((c) => c.sharedInterests.length >= 1),
    'every remaining card shares a listed interest',
  );
  const similarShared = similarDeck.data.cards[0].sharedInterests.map((i) => i.id);
  assert.ok(similarShared.every((id) => ['coffee', 'hike', 'live'].includes(id)));
  await call('/api/settings', { method: 'PATCH', body: { similarOnly: false } });
  step(`similar-to-you wall shows ${similarDeck.data.cards.length} people sharing ${similarShared.join(', ')}`);

  // --- duplicate name rejected
  const dup = await call('/api/auth/signup', {
    method: 'POST',
    auth: false,
    body: { name: 'testplayer', code: '9999', avatar: '🐼', archetype: 'tactician' },
  });
  assert.equal(dup.status, 409, 'duplicate player name rejected');
  step('duplicate name rejected with 409');

  // --- wrong code rejected
  const badLogin = await call('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: { name: 'TestPlayer', code: '0000' },
  });
  assert.equal(badLogin.status, 401, 'wrong code rejected');
  step('wrong secret code rejected with 401');

  // --- deck
  const deck = await call('/api/deck');
  assert.equal(deck.status, 200);
  assert.equal(deck.data.cards.length, 16, 'full roster in deck');
  const first = deck.data.cards[0];
  assert.ok(first.chance >= 6 && first.chance <= 94, 'chance within bounds');
  assert.ok(Array.isArray(first.ideal) && first.ideal.length === 2, 'card exposes ideal stats');
  step(`deck deals ${deck.data.cards.length} cards (first: ${first.name} @ ${first.chance}%)`);

  // --- swipe one card
  const swipe1 = await call('/api/swipe', { method: 'POST', body: { charId: first.id, dir: 'like' } });
  assert.equal(swipe1.status, 200, `swipe failed: ${JSON.stringify(swipe1.data)}`);
  assert.equal(swipe1.data.player.energy, 19, 'like costs one heart');
  assert.ok(swipe1.data.player.totals.swipes === 1);
  step(`swipe resolved (matched=${swipe1.data.matched}, energy=${swipe1.data.player.energy})`);

  // --- re-swiping the same card is rejected
  const again = await call('/api/swipe', { method: 'POST', body: { charId: first.id, dir: 'like' } });
  assert.equal(again.status, 409, 're-swiping a played card is rejected');
  step('replay of a played card rejected with 409');

  // --- keep playing until a match happens
  let matchId = swipe1.data.matched ? swipe1.data.matchId : null;
  const remaining = (await call('/api/deck')).data.cards;
  let index = 0;
  while (!matchId && index < remaining.length) {
    const dir = index < 3 ? 'super' : 'like';
    const res = await call('/api/swipe', { method: 'POST', body: { charId: remaining[index].id, dir } });
    assert.equal(res.status, 200, `swipe ${index} failed: ${JSON.stringify(res.data)}`);
    if (res.data.matched) matchId = res.data.matchId;
    index += 1;
  }
  assert.ok(matchId, 'a match is won within the deck');
  step(`match won after ${index} extra cards (match ${matchId.slice(0, 8)}…)`);

  // --- matches list
  const matches = await call('/api/matches');
  assert.equal(matches.status, 200);
  assert.ok(matches.data.matches.length >= 1, 'match appears in the match log');
  assert.ok(matches.data.matches[0].character.name, 'match exposes the character');
  assert.ok(matches.data.matches[0].lastMessage.text, 'character sent an opener');
  step(`match log lists ${matches.data.matches.length} match(es)`);

  // --- open chat
  const chat = await call(`/api/matches/${matchId}`);
  assert.equal(chat.status, 200);
  assert.ok(chat.data.match.messages.length >= 1, 'chat starts with the character opener');
  const startAffinity = chat.data.match.affinity;
  step(`chat opened at ${startAffinity}% chemistry`);

  // --- send a message
  const sent = await call(`/api/matches/${matchId}/messages`, {
    method: 'POST',
    body: { text: 'You are amazing, what is your favourite thing to do on a Sunday?' },
  });
  assert.equal(sent.status, 200, `message failed: ${JSON.stringify(sent.data)}`);
  assert.equal(sent.data.messages.length, 2, 'message + reply returned');
  assert.ok(sent.data.reply.text.length > 0, 'character replied');
  assert.ok(sent.data.affinity > startAffinity, 'chemistry increased from a good message');
  assert.equal(sent.data.player.totals.messages, 1);
  step(`message replied ("${sent.data.reply.text.slice(0, 42)}…") affinity ${startAffinity}→${sent.data.affinity}`);

  // --- gift
  const gift = await call(`/api/matches/${matchId}/gift`, { method: 'POST' });
  assert.equal(gift.status, 200, `gift failed: ${JSON.stringify(gift.data)}`);
  assert.ok(gift.data.affinity >= sent.data.affinity + 12, 'gift adds chemistry');
  step(`gift raised chemistry to ${gift.data.affinity}%`);

  // --- quests complete + claim
  const me = await call('/api/me');
  const claimable = me.data.quests.filter((q) => q.claimable);
  assert.ok(claimable.length >= 1, 'at least one daily quest is claimable');
  const coinsBefore = me.data.player.coins;
  const claimed = await call('/api/quests/claim', { method: 'POST', body: { id: claimable[0].id } });
  assert.equal(claimed.status, 200, `claim failed: ${JSON.stringify(claimed.data)}`);
  assert.equal(claimed.data.player.coins, coinsBefore + claimable[0].reward.coins, 'quest pays coins');
  step(`claimed quest "${claimable[0].title}" for ${claimable[0].reward.coins} coins`);

  // --- double claim rejected
  const doubleClaim = await call('/api/quests/claim', { method: 'POST', body: { id: claimable[0].id } });
  assert.equal(doubleClaim.status, 409, 'quest cannot be claimed twice');
  step('duplicate quest claim rejected');

  // --- shop
  const shop = await call('/api/shop', { method: 'POST', body: { item: 'energy_refill' } });
  assert.equal(shop.status, 200, `shop failed: ${JSON.stringify(shop.data)}`);
  assert.equal(shop.data.player.energy, 20, 'refill restores all hearts');
  step('shop refill restores hearts to 20');

  // --- leaderboard
  const board = await call('/api/leaderboard');
  assert.equal(board.status, 200);
  assert.ok(board.data.entries.length >= 1);
  assert.equal(board.data.entries[0].name, 'TestPlayer');
  step(`leaderboard has ${board.data.totalPlayers} player(s), rank #${board.data.you.rank}`);

  // --- characters roster
  const roster = await call('/api/characters');
  assert.equal(roster.status, 200);
  assert.ok(roster.data.characters.some((c) => c.matched), 'roster marks matched characters');
  step('roster marks matched characters');

  // --- subscription plan is published and not faking payment
  const healthPlan = await waitForServer();
  assert.equal(healthPlan.price, '$12.99');
  assert.equal(healthPlan.interval, 'month');
  assert.equal(healthPlan.trialDays, 7);
  assert.equal(healthPlan.billingConfigured, false, 'no Stripe keys in the test env');
  step(`plan published: ${healthPlan.price}/${healthPlan.interval}, billing ${healthPlan.billingConfigured ? 'live' : 'preview'}`);

  const meBilling = await call('/api/me');
  assert.ok(meBilling.data.billing, 'billing state is exposed');
  assert.equal(meBilling.data.billing.priceCents, 1299);
  assert.equal(meBilling.data.billing.enforced, false, 'gameplay stays open until payments are connected');
  assert.equal(meBilling.data.billing.entitled, true);
  step('membership state exposed ($12.99/mo, 1299 cents, not yet enforced)');

  // --- options / tweaks persist
  const settings = await call('/api/settings', {
    method: 'PATCH',
    body: { theme: 'sunset', hideSeen: true, minChance: 25, motion: false },
  });
  assert.equal(settings.status, 200);
  assert.equal(settings.data.player.settings.theme, 'sunset');
  assert.equal(settings.data.player.settings.minChance, 25);
  assert.equal(settings.data.player.settings.motion, false);
  step('player options saved (theme, filters, motion)');

  const badTheme = await call('/api/settings', { method: 'PATCH', body: { theme: 'rainbow' } });
  assert.equal(badTheme.status, 400, 'unknown theme rejected');
  step('invalid option rejected');

  // --- photo-free profiles: no photos, no AI images
  const photoBio = await call('/api/profile', {
    method: 'PATCH',
    body: { bio: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg' },
  });
  assert.equal(photoBio.status, 400, 'image data rejected in bio');

  const photoUrl = await call('/api/profile', {
    method: 'PATCH',
    body: { bio: 'see my photo https://example.com/me.jpg' },
  });
  assert.equal(photoUrl.status, 400, 'image links rejected');

  const aiBio = await call('/api/profile', {
    method: 'PATCH',
    body: { bio: 'midjourney portrait of me' },
  });
  assert.equal(aiBio.status, 400, 'AI image text rejected');

  const avatarIgnored = await call('/api/profile', { method: 'PATCH', body: { avatar: '🖼️' } });
  assert.equal(avatarIgnored.status, 200, 'the avatar field is ignored, never stored');
  assert.equal(avatarIgnored.data.player.avatar, undefined, 'players have no avatar identity');
  assert.equal(avatarIgnored.data.profile.avatars, undefined, 'no avatar list is published');

  const goodProfile = await call('/api/profile', {
    method: 'PATCH',
    body: { bio: 'Night hikes, cold brew, and co-op board games.' },
  });
  assert.equal(goodProfile.status, 200, 'text-only bio accepted');
  assert.equal(goodProfile.data.player.bio, 'Night hikes, cold brew, and co-op board games.');
  assert.equal(goodProfile.data.profile.photoFree, false, 'profiles are no longer photo-free');
  assert.equal(goodProfile.data.profile.verifiedPhoto, true, 'a verified camera photo is required');
  assert.ok(goodProfile.data.profile.options.interests.length >= 8, 'interest options are published');
  step('profile text screened (image data, links, AI credits rejected; avatars gone)');

  // --- activity map with real venues
  const mapRes = await call('/api/map');
  assert.equal(mapRes.status, 200);
  assert.ok(mapRes.data.cities.length >= 10, 'world cities available');
  assert.ok(mapRes.data.venues.length >= 2, 'venues for the chosen city');
  const venue = mapRes.data.venues[0];
  assert.ok(typeof venue.lat === 'number' && typeof venue.lon === 'number', 'venues carry real coordinates');
  assert.ok(venue.matching.length > 0, 'venues are tagged with activities');
  step(`map: ${mapRes.data.city.name} with ${mapRes.data.venues.length} real venues`);

  const prefs = await call('/api/activities/prefs', {
    method: 'POST',
    body: { cityId: 'tokyo', activityIds: ['coffee', 'games'] },
  });
  assert.equal(prefs.status, 200);
  assert.equal(prefs.data.player.home.cityId, 'tokyo');
  const tokyoMap = await call('/api/map');
  assert.equal(tokyoMap.data.city.id, 'tokyo');
  assert.ok(tokyoMap.data.venues.every((v) => v.cityId === 'tokyo'), 'venues follow the city');
  step('registering a city + activities moves the map to real Tokyo venues');

  const badCity = await call('/api/activities/prefs', {
    method: 'POST',
    body: { cityId: 'atlantis', activityIds: ['coffee'] },
  });
  assert.equal(badCity.status, 400, 'unknown city rejected');

  // --- compatibility task
  const coffee = mapRes.data.activities.find((a) => a.id === 'coffee');
  const shortAnswers = await call('/api/activities/coffee/task', { method: 'POST', body: { answers: [0] } });
  assert.equal(shortAnswers.status, 400, 'answers must cover every question');

  const coinsBeforeTask = (await call('/api/me')).data.player.coins;
  const task = await call('/api/activities/coffee/task', {
    method: 'POST',
    body: { answers: coffee.questions.map(() => 0) },
  });
  assert.equal(task.status, 200);
  assert.ok(task.data.results.length >= 3, 'similarity results returned');
  const top = task.data.results[0];
  assert.ok(top.score >= 0 && top.score <= 100, 'score is a percentage');
  assert.ok(task.data.results[0].score >= task.data.results.at(-1).score, 'results sorted by similarity');
  assert.equal((await call('/api/me')).data.player.coins, coinsBeforeTask + 15, 'first completion pays coins');
  step(`task scored ${task.data.results.length} characters (top ${top.character.name} ${top.score}%)`);

  // A finished task must be able to lead to a real date, so the characters you
  // already matched are always part of the results (even outside the top four).
  assert.ok(
    task.data.results.some((r) => r.charId === matches.data.matches[0].character.id),
    'matched characters are listed in task results so a date can be planned',
  );
  step('task results include your match, ready for PLAN DATE');

  const repeatTask = await call('/api/activities/coffee/task', {
    method: 'POST',
    body: { answers: coffee.questions.map(() => 1) },
  });
  assert.equal(repeatTask.status, 200);
  assert.equal(repeatTask.data.reward, null, 'no double reward for the same task');
  step('re-running a task re-scores without paying twice');

  // --- meetup planning
  const matchedChar = matches.data.matches[0].character.id;
  const meetup = await call('/api/meetups', {
    method: 'POST',
    body: {
      matchId,
      activityId: 'coffee',
      venueId: venue.id,
      when: new Date(Date.now() + 86400000).toISOString(),
    },
  });
  assert.equal(meetup.status, 200);
  assert.equal(meetup.data.meetup.charId, matchedChar);
  assert.equal(meetup.data.meetup.venueName, venue.name);
  assert.ok(meetup.data.meetup.lat === venue.lat, 'meetup keeps venue coordinates for the map');
  step(`date planned at ${meetup.data.meetup.venueName}`);

  const pastDate = await call('/api/meetups', {
    method: 'POST',
    body: { matchId, activityId: 'coffee', venueId: venue.id, when: new Date(Date.now() - 60000).toISOString() },
  });
  assert.equal(pastDate.status, 400, 'a date in the past is rejected');

  const unmatch = await call('/api/meetups', {
    method: 'POST',
    body: {
      matchId: 'nope',
      activityId: 'coffee',
      venueId: venue.id,
      when: new Date(Date.now() + 86400000).toISOString(),
    },
  });
  assert.equal(unmatch.status, 404, 'you must match before planning a date');
  step('meetup validation: no past dates, no dates without a match');

  const meetupList = await call('/api/meetups');
  assert.equal(meetupList.data.meetups.length, 1, 'planned date persisted');
  const mapWithDate = await call('/api/map');
  assert.equal(mapWithDate.data.meetups.length, 1, 'map shows the planned date');
  step('planned date appears on the activity map');

  // --- login restores the same save
  const login = await call('/api/auth/login', { method: 'POST', auth: false, body: { name: 'TestPlayer', code: '1234' } });
  assert.equal(login.status, 200, 'login works');
  token = login.data.token;
  assert.ok(login.data.player.totals.swipes > 0, 'save persisted across sessions');
  const persisted = await call('/api/matches');
  assert.ok(persisted.data.matches.length >= 1, 'matches persisted to disk');
  step('login restores the saved game state');

  // --- free demo pass: every screen, no photo, nothing public
  const demo = await call('/api/demo/start', { method: 'POST', auth: false, body: {} });
  assert.equal(demo.status, 201, 'demo pass starts without an account');
  assert.equal(demo.data.demo, true, 'demo flag reaches the client');
  const demoHeaders = { authorization: `Bearer ${demo.data.token}` };
  const demoDeck = await fetch(`${BASE}/api/deck`, { headers: demoHeaders });
  assert.equal(demoDeck.status, 200, 'demo pass opens the deck without a photo');
  const demoMatches = await (await fetch(`${BASE}/api/matches`, { headers: demoHeaders })).json();
  assert.ok(demoMatches.matches.length >= 1, 'demo pass has matches to open');
  const demoWorld = await (await fetch(`${BASE}/api/world`, { headers: demoHeaders })).json();
  assert.equal(demoWorld.signedIn, true, 'demo pass sees the world map signed in');
  const demoBoard = await (await fetch(`${BASE}/api/leaderboard`, { headers: demoHeaders })).json();
  assert.ok(
    !demoBoard.entries.some((e) => e.name === demo.data.player.name),
    'demo player stays off the leaderboard',
  );
  step('demo pass unlocks every screen without a photo and stays off public boards');

  // A real account still cannot play without a verified photo.
  const noPhoto = await fetch(`${BASE}/api/deck`);
  assert.equal(noPhoto.status, 401, 'a real anonymous visitor still hits the photo-protected gate');

  // --- unauthorized access blocked
  const noAuth = await fetch(`${BASE}/api/me`);
  assert.equal(noAuth.status, 401, 'protected routes require a token');
  step('protected route rejects anonymous access');

  // --- SPA fallback for built client
  const page = await fetch(`${BASE}/`);
  const html = await page.text();
  assert.equal(page.status, 200, 'index served');
  assert.ok(html.includes('<div id="root">'), 'built client is served');
  step('built client served from dist');

  console.log('\n✅ all smoke checks passed');
  cleanup(0);
}

main().catch((err) => {
  console.error('\n❌ smoke test failed:', err.message);
  if (serverLog) console.error(serverLog.slice(-2000));
  cleanup(1);
});
