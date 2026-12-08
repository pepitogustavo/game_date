// Heart Quest game engine: characters, chemistry, dialogue, quests, achievements.
// Pure logic only — no HTTP, no storage.

export const ENERGY_MAX = 20;
export const ENERGY_REGEN_MS = 90 * 1000;
export const SUPER_LIKE_COST = 25;
export const ENERGY_REFILL_COST = 60;
export const GIFT_COST = 50;
export const RESHUFFLE_COST = 20;

export const ARCHETYPES = {
  charmer: { label: 'Charmer', emoji: '💖', blurb: 'Charm 8 · Wit 6 · Adventure 5', stats: { charm: 8, wit: 6, adventure: 5 } },
  tactician: { label: 'Tactician', emoji: '🧠', blurb: 'Wit 8 · Charm 6 · Adventure 5', stats: { charm: 6, wit: 8, adventure: 5 } },
  explorer: { label: 'Explorer', emoji: '🧭', blurb: 'Adventure 8 · Charm 6 · Wit 5', stats: { charm: 6, wit: 5, adventure: 8 } },
};

export const AVATARS = ['🦊', '🐼', '🐸', '🦉', '🐯', '🐙', '🦄', '🐨', '🐺', '🐳', '🦖', '🐝', '🦋', '🐰'];

const VOICES = {
  gamer: {
    openers: ['you made the lobby. now survive the conversation 😏', 'match secured. don\'t lag on me.'],
    cold: ['lol ok. what\'s your main?', 'you\'re in my lobby now, rookie.', 'hm. points for showing up, I guess.'],
    warm: ['ok that was actually a good line. +1 respect.', 'you\'d survive one round of my favorite co-op. maybe.', 'adding you to the party. don\'t make me regret it.'],
    hot: ['if we duo queue I\'m never playing solo again.', 'you\'re my rare drop and I\'m not trading you.', 'let\'s co-op in real life. I\'ll bring the snacks.'],
    question: ['good question. I\'ll trade you an answer for a story.', 'asking the real questions — noted.'],
  },
  cozy: {
    openers: ['hi you 🌸 I\'m glad that happened.', 'oh! hello. I was just making tea.'],
    cold: ['sorry, my cat is sitting on my hands.', 'mm, cozy hours. what\'s up?', 'hello! I\'m half under a blanket, continue.'],
    warm: ['this is the nicest chat I\'ve had all week, honestly.', 'you\'d fit right into my blanket fort.', 'I saved you a mug. it\'s the good one.'],
    hot: ['I already made you a playlist and we haven\'t even met.', 'come over, I\'m baking. that\'s a promise, not a maybe.', 'my cat approves of you. that was the whole test.'],
    question: ['ooh good one. give me a second to answer properly.', 'soft questions like that are dangerous for me.'],
  },
  adventure: {
    openers: ['match confirmed. pack a bag, we\'re going somewhere.', 'you look like you own at least one headlamp.'],
    cold: ['I\'m on a bus right now. mountains soon.', 'make it interesting, stranger.', 'you\'ve got my attention for exactly one message.'],
    warm: ['ok you\'d actually keep up on the trail. noted.', 'I know a ridge with a view that would ruin you.', 'pack light. I\'m serious about the sunrise thing.'],
    hot: ['next trip has two tickets and one of them is yours.', 'I want to get lost with you somewhere with no signal.', 'you\'re the destination and the detour.'],
    question: ['good question — let\'s answer it at 3,000 meters.', 'I\'ll tell you, but only if you promise to come along.'],
  },
  artist: {
    openers: ['you\'re in. I hope you like unfinished projects.', 'I was mid-sketch. you get one interruption.'],
    cold: ['I\'m mid-sketch. talk to me anyway.', 'describe your vibe in one image.', 'hm. interesting color palette. maybe.'],
    warm: ['I just used you as inspiration. don\'t make it weird.', 'your voice in text form is a nice texture.', 'I\'m drawing something and you keep showing up in it.'],
    hot: ['I wrote three lines about you and I\'m not sorry.', 'you\'re the song I\'d loop for an entire summer.', 'let me paint you badly and love it anyway.'],
    question: ['ask me again and I\'ll answer in verse.', 'questions like that are why I keep replying.'],
  },
  techie: {
    openers: ['handshake complete. let\'s see if the connection holds.', 'your profile passed the linter. congratulations.'],
    cold: ['I\'m debugging something. what do you need?', 'state your business, human.', 'this better not be small talk.'],
    warm: ['you\'re the only notification I open instantly.', 'this chat has great uptime. I\'m invested.', 'I\'d refactor my whole weekend for you.'],
    hot: ['you\'re the one service I\'d never deprecate.', 'let\'s ship something together. I mean us.', 'I ran the numbers: we\'re a very good deploy.'],
    question: ['good question. let me query that.', 'I have a cached answer and a real one. which?'],
  },
  sporty: {
    openers: ['nice. you made the team.', 'match! I\'m between sets, so make it count.'],
    cold: ['I\'m between sets. what\'s good?', 'you\'d gas out in the first mile. prove me wrong.', 'morning person? important question.'],
    warm: ['ok you\'ve got stamina. I respect it.', 'I\'d let you spot me. that\'s a big deal.', 'rest day? never heard of her. come along.'],
    hot: ['I want you at the finish line, not the sidelines.', 'let\'s race to nowhere and get breakfast after.', 'you\'re my favorite cooldown.'],
    question: ['ask me while I stretch, I\'m listening.', 'good question. sprint answer or long one?'],
  },
  foodie: {
    openers: ['match! I already know where we\'re eating.', 'finally, someone with taste.'],
    cold: ['I\'m eating. everything else can wait.', 'recommend me a dish. go.', 'you look like a picky eater. hope not.'],
    warm: ['I\'d split dessert with you. that\'s basically marriage.', 'you get one bite of my noodles. one.', 'there\'s a tiny place I want to take you to.'],
    hot: ['I\'m already planning what I\'d cook you on a rainy day.', 'let\'s do a food crawl and never go home.', 'you\'re the seasoning I didn\'t know I needed.'],
    question: ['good question — let\'s discuss it over dumplings.', 'I answer better with snacks in hand.'],
  },
  mystic: {
    openers: ['the deck said yes. so did I.', 'the cards say you\'re... persistent.'],
    cold: ['moon\'s in a weird place tonight. go on.', 'I read auras, not small talk.', 'the cards are undecided about you.'],
    warm: ['your energy is quieter than most. I like it.', 'I dreamt a conversation like this. weird.', 'the deck keeps showing me the sun card around you.'],
    hot: ['I\'d rearrange my whole chart for you.', 'some people feel like coming home. that\'s you.', 'I don\'t need the cards to know this one.'],
    question: ['good question. the cards have thoughts.', 'let me pull one for you. ok — answer incoming.'],
  },
  romantic: {
    openers: ['there you are. I was starting to wonder.', 'smooth. I\'ve heard smoother. try me.'],
    cold: ['you have three messages to impress me.', 'start talking, charmer.', 'smooth. I\'ve heard smoother.'],
    warm: ['okay, that one landed. don\'t get smug.', 'you\'re doing better than you think you are.', 'I\'m smiling at my phone. embarrassing.'],
    hot: ['you could ask me anything right now and I\'d say yes.', 'I\'ve started writing your name in the margins.', 'I\'m all in. terrifying, right?'],
    question: ['good question. answer: yes. next question.', 'you keep asking the right things.'],
  },
};

const RARITY_DIFFICULTY = { common: 52, rare: 60, epic: 67, legendary: 74 };

function char(c) {
  return {
    ...c,
    difficulty: RARITY_DIFFICULTY[c.rarity],
    ideal: c.ideal,
  };
}

export const CHARACTERS = [
  char({
    id: 'pixel', name: 'Pixel', emoji: '🎮', age: 24, rarity: 'common', voice: 'gamer',
    tagline: 'Speedrunner of feelings',
    bio: 'Ranked top 400 in a game you have never heard of. Will absolutely destroy you at Mario Kart and then make you tea.',
    tags: ['gaming', 'retro', 'anime'], ideal: ['wit', 'charm'],
  }),
  char({
    id: 'nova', name: 'Nova', emoji: '🚀', age: 27, rarity: 'legendary', voice: 'adventure',
    tagline: 'Rocket scientist, sunrise chaser',
    bio: 'Builds satellites by day, hikes ridgelines before dawn. Has a very strong opinion about instant coffee.',
    tags: ['space', 'hiking', 'coffee'], ideal: ['adventure', 'wit'],
  }),
  char({
    id: 'luna', name: 'Luna', emoji: '🌙', age: 26, rarity: 'epic', voice: 'mystic',
    tagline: 'Tarot reader, moon enthusiast',
    bio: 'Reads cards for friends, keeps a spreadsheet of every full moon. Text her at 2am and she is probably awake.',
    tags: ['astrology', 'tarot', 'tea'], ideal: ['charm', 'wit'],
  }),
  char({
    id: 'rex', name: 'Rex', emoji: '🦖', age: 29, rarity: 'common', voice: 'sporty',
    tagline: 'Gym at 6, dogs at 7',
    bio: 'Personal trainer with a rescue greyhound named Dumpling. Will hype you up even if you only did one push-up.',
    tags: ['gym', 'running', 'dogs'], ideal: ['adventure', 'charm'],
  }),
  char({
    id: 'mira', name: 'Mira', emoji: '🍜', age: 25, rarity: 'rare', voice: 'foodie',
    tagline: 'Ramen archaeologist',
    bio: 'Has a ranked list of 47 noodle shops. Judges people by whether they finish the broth. She always finishes the broth.',
    tags: ['ramen', 'markets', 'cooking'], ideal: ['charm', 'adventure'],
  }),
  char({
    id: 'kai', name: 'Kai', emoji: '🏄', age: 28, rarity: 'common', voice: 'sporty',
    tagline: 'Surf before work, always',
    bio: 'Up at 5 for glassy waves, in bed by 9. Salt in the hair, zero drama in the head.',
    tags: ['surf', 'beach', 'sunrise'], ideal: ['adventure', 'charm'],
  }),
  char({
    id: 'iris', name: 'Iris', emoji: '🎨', age: 23, rarity: 'epic', voice: 'artist',
    tagline: 'Paint on the elbows, always',
    bio: 'Muralist who listens to vinyl while working. Will show you a sketchbook before she shows you her heart.',
    tags: ['painting', 'indie', 'vinyl'], ideal: ['wit', 'charm'],
  }),
  char({
    id: 'bolt', name: 'Bolt', emoji: '⚡', age: 26, rarity: 'rare', voice: 'techie',
    tagline: 'Robotics, but make it cute',
    bio: 'Builds tiny robots that follow her around. Has strong feelings about semicolons and strong opinions about you.',
    tags: ['coding', 'robotics', 'sci-fi'], ideal: ['wit', 'adventure'],
  }),
  char({
    id: 'sage', name: 'Sage', emoji: '🌿', age: 30, rarity: 'common', voice: 'cozy',
    tagline: 'Plant parent, bread scientist',
    bio: 'Sourdough starter named Kevin. 34 houseplants and names for all of them. Sunday is for the farmers market.',
    tags: ['plants', 'baking', 'books'], ideal: ['charm', 'wit'],
  }),
  char({
    id: 'vega', name: 'Vega', emoji: '🎧', age: 25, rarity: 'epic', voice: 'artist',
    tagline: 'Neon nights, loud headphones',
    bio: 'DJ who plays the small rooms with the good sound. Makes you a mixtape by track three of the conversation.',
    tags: ['music', 'neon', 'dancing'], ideal: ['charm', 'adventure'],
  }),
  char({
    id: 'finn', name: 'Finn', emoji: '🐙', age: 31, rarity: 'rare', voice: 'techie',
    tagline: 'Ocean data, board game menace',
    bio: 'Marine scientist who will explain octopus cognition unprompted. Owns 60 board games and wins most of them.',
    tags: ['ocean', 'board games', 'sci-fi'], ideal: ['wit', 'charm'],
  }),
  char({
    id: 'rosa', name: 'Rosa', emoji: '🌹', age: 27, rarity: 'legendary', voice: 'romantic',
    tagline: 'Dances badly, means it fully',
    bio: 'Wine buyer, terrible salsa dancer, excellent poet. Believes in slow dinners and fast decisions.',
    tags: ['wine', 'dancing', 'poetry'], ideal: ['charm', 'wit'],
  }),
  char({
    id: 'zephyr', name: 'Zephyr', emoji: '🪁', age: 24, rarity: 'common', voice: 'adventure',
    tagline: 'Climbs things, collects maps',
    bio: 'Bouldering gym regular with a wall of paper maps. Has never once followed a plan on a weekend.',
    tags: ['climbing', 'camping', 'maps'], ideal: ['adventure', 'wit'],
  }),
  char({
    id: 'onyx', name: 'Onyx', emoji: '🖤', age: 29, rarity: 'epic', voice: 'mystic',
    tagline: 'Horror films, soft heart',
    bio: 'Tattoo artist who watches horror with the lights on. Knows every ghost story in the city.',
    tags: ['horror', 'vinyl', 'tattoos'], ideal: ['wit', 'adventure'],
  }),
  char({
    id: 'tofu', name: 'Tofu', emoji: '🐣', age: 22, rarity: 'common', voice: 'cozy',
    tagline: 'Professional napper',
    bio: 'Illustrator, cat co-parent, five alarms and still late. Will absolutely make you a friendship bracelet.',
    tags: ['cats', 'anime', 'naps'], ideal: ['charm', 'adventure'],
  }),
  char({
    id: 'juno', name: 'Juno', emoji: '🔭', age: 28, rarity: 'rare', voice: 'romantic',
    tagline: 'Stargazer with a jazz problem',
    bio: 'Works at the planetarium, plays trumpet badly on rooftops. Believes the best dates end with the sky.',
    tags: ['stars', 'museums', 'jazz'], ideal: ['charm', 'wit'],
  }),
];

export const CHARACTERS_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

const COMPLIMENT = /\b(love|like you|beautiful|cute|adorable|amazing|gorgeous|awesome|perfect|sweet|hot|great|nice|lovely|charming|brilliant)\b/;
const RUDE = /\b(stupid|dumb|ugly|boring|hate|shut up|idiot|loser|trash|whatever)\b/;

export function publicCharacter(c) {
  return {
    id: c.id,
    name: c.name,
    emoji: c.emoji,
    age: c.age,
    rarity: c.rarity,
    tagline: c.tagline,
    bio: c.bio,
    tags: c.tags,
    ideal: c.ideal,
    stats: idealStats(c),
  };
}

function idealStats(c) {
  const out = { charm: 4, wit: 4, adventure: 4 };
  for (const key of c.ideal) out[key] = 8;
  return out;
}

export function levelInfo(xp) {
  let level = 1;
  let need = 100;
  let remaining = Math.max(0, Math.floor(xp));
  while (remaining >= need && level < 99) {
    remaining -= need;
    level += 1;
    need = 100 + (level - 1) * 40;
  }
  return { level, xpIntoLevel: remaining, xpForNext: need };
}

export function addXp(player, amount) {
  const before = levelInfo(player.xp).level;
  player.xp = Math.max(0, player.xp + Math.round(amount));
  const after = levelInfo(player.xp).level;
  return after > before ? after : 0;
}

export function tickEnergy(player) {
  const now = Date.now();
  if (!player.energyAt) player.energyAt = now;
  if (player.energy >= ENERGY_MAX) {
    player.energyAt = now;
    return;
  }
  const elapsed = now - player.energyAt;
  const gained = Math.floor(elapsed / ENERGY_REGEN_MS);
  if (gained > 0) {
    player.energy = Math.min(ENERGY_MAX, player.energy + gained);
    player.energyAt = player.energy >= ENERGY_MAX ? now : player.energyAt + gained * ENERGY_REGEN_MS;
  }
}

export function nextEnergyIn(player) {
  if (player.energy >= ENERGY_MAX) return 0;
  const elapsed = Date.now() - (player.energyAt || Date.now());
  return Math.max(0, ENERGY_REGEN_MS - (elapsed % ENERGY_REGEN_MS));
}

export function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function yesterdayKey() {
  const d = new Date(Date.now() - 86400000);
  return d.toISOString().slice(0, 10);
}

/** Daily login streak + daily bonus. Returns a note when something changed. */
export function touchDaily(player) {
  const today = todayKey();
  if (player.lastSeenDay === today) return null;
  const continuing = player.lastSeenDay === yesterdayKey();
  player.streak = continuing ? (player.streak || 1) + 1 : 1;
  player.lastSeenDay = today;
  const coins = Math.min(50, 10 * player.streak);
  player.coins += coins;
  const levelUp = addXp(player, 10);
  return { streak: player.streak, coins, xp: 10, levelUp };
}

/** Chance (percent) that this character matches back. */
export function matchChance(player, character, dir = 'like') {
  const idealAvg =
    character.ideal.reduce((sum, key) => sum + (player.stats?.[key] || 5), 0) / character.ideal.length;
  let chance = 40 + (idealAvg - 5) * 9 - (character.difficulty - 55);
  if (dir === 'super') chance += 22;
  chance += levelInfo(player.xp).level * 0.8;
  return Math.max(6, Math.min(94, Math.round(chance)));
}

export const QUESTS = [
  { id: 'q_swipe', title: 'Play 8 cards', metric: 'swipes', target: 8, reward: { coins: 25, xp: 30 }, icon: '🃏' },
  { id: 'q_like', title: 'Like 4 characters', metric: 'likes', target: 4, reward: { coins: 20, xp: 25 }, icon: '💗' },
  { id: 'q_match', title: 'Win 1 match', metric: 'matches', target: 1, reward: { coins: 40, xp: 60 }, icon: '✨' },
  { id: 'q_msg', title: 'Send 6 messages', metric: 'messages', target: 6, reward: { coins: 30, xp: 40 }, icon: '💬' },
  { id: 'q_super', title: 'Use a Super Like', metric: 'supers', target: 1, reward: { coins: 15, xp: 20 }, icon: '🌟' },
];

export function ensureQuests(player) {
  const today = todayKey();
  if (!player.quests || player.quests.date !== today) {
    player.quests = {
      date: today,
      progress: { swipes: 0, likes: 0, matches: 0, messages: 0, supers: 0 },
      claimed: [],
    };
  }
  return player.quests;
}

export function questState(player) {
  const q = ensureQuests(player);
  return QUESTS.map((def) => {
    const progress = Math.min(def.target, q.progress[def.metric] || 0);
    const complete = progress >= def.target;
    return {
      ...def,
      progress,
      complete,
      claimed: q.claimed.includes(def.id),
      claimable: complete && !q.claimed.includes(def.id),
    };
  });
}

export const ACHIEVEMENTS = [
  { id: 'a_first_swipe', name: 'Rookie', desc: 'Play your first card', icon: '🃏', reward: { coins: 10, xp: 10 }, check: (p) => p.totals.swipes >= 1 },
  { id: 'a_swipe_25', name: 'Deck Master', desc: 'Play 25 cards', icon: '🎴', reward: { coins: 35, xp: 40 }, check: (p) => p.totals.swipes >= 25 },
  { id: 'a_first_match', name: 'It’s a Match', desc: 'Win your first match', icon: '💘', reward: { coins: 25, xp: 30 }, check: (p) => p.totals.matches >= 1 },
  { id: 'a_match_5', name: 'Heart Collector', desc: 'Win 5 matches', icon: '🏆', reward: { coins: 70, xp: 90 }, check: (p) => p.totals.matches >= 5 },
  { id: 'a_chat_20', name: 'Smooth Talker', desc: 'Send 20 messages', icon: '💬', reward: { coins: 45, xp: 55 }, check: (p) => p.totals.messages >= 20 },
  { id: 'a_super_3', name: 'Big Spender', desc: 'Use 3 Super Likes', icon: '🌟', reward: { coins: 40, xp: 40 }, check: (p) => p.totals.supers >= 3 },
  { id: 'a_level_5', name: 'Level 5', desc: 'Reach player level 5', icon: '⬆️', reward: { coins: 100, xp: 0 }, check: (p) => levelInfo(p.xp).level >= 5 },
  { id: 'a_legendary', name: 'Legendary Taste', desc: 'Match a legendary character', icon: '👑', reward: { coins: 150, xp: 120 }, check: (p) => p.legendaryMatch === true },
];

export function grantAchievements(player) {
  const unlocked = [];
  for (const def of ACHIEVEMENTS) {
    if (player.achievements.includes(def.id)) continue;
    if (!def.check(player)) continue;
    player.achievements.push(def.id);
    player.coins += def.reward.coins;
    if (def.reward.xp) addXp(player, def.reward.xp);
    unlocked.push({ id: def.id, name: def.name, desc: def.desc, icon: def.icon, reward: def.reward });
  }
  return unlocked;
}

export function achievementState(player) {
  return ACHIEVEMENTS.map((def) => ({
    id: def.id,
    name: def.name,
    desc: def.desc,
    icon: def.icon,
    reward: def.reward,
    unlocked: player.achievements.includes(def.id),
  }));
}

/** Roll the match outcome for a swipe. Mutates counters; returns the outcome. */
export function rollMatch(player, character, dir) {
  const chance = matchChance(player, character, dir);
  const roll = Math.floor(Math.random() * 100) + 1;
  return { chance, roll, matched: roll <= chance };
}

/** Character dialogue reply for a player message. */
export function generateReply(character, affinity, text) {
  const voice = VOICES[character.voice] || VOICES.cozy;
  const lower = text.toLowerCase();
  let delta = 3;
  let flavour = null;

  if (RUDE.test(lower)) {
    delta = -9;
    flavour = ['yikes. new topic.', 'not the vibe. try again.', 'I\'m going to pretend you didn\'t type that.'];
  } else if (COMPLIMENT.test(lower)) {
    delta += 5;
    flavour = ['ok that was smooth. +1.', 'flattery detected. accepted.', 'you\'re making this easy.'];
  }

  const tagHit = character.tags.find((tag) => lower.includes(tag.split(' ')[0]));
  if (tagHit && delta > 0) {
    delta += 4;
    flavour = [`${tagHit} is my entire personality, thank you for noticing.`];
  }

  if (text.trim().length > 80 && delta > 0) delta += 1;

  const nextAffinity = Math.max(0, Math.min(100, affinity + delta));
  const pool = nextAffinity < 30 ? voice.cold : nextAffinity < 70 ? voice.warm : voice.hot;
  let reply;
  if (lower.includes('?') && Math.random() < 0.55) {
    reply = pick(voice.question);
  } else if (flavour && Math.random() < 0.7) {
    reply = pick(flavour);
  } else {
    reply = pick(pool);
  }

  return { reply, delta, affinity: nextAffinity };
}

export function openerFor(character) {
  const voice = VOICES[character.voice] || VOICES.cozy;
  return pick(voice.openers);
}

export function giftLine(character) {
  const voice = VOICES[character.voice] || VOICES.cozy;
  return `you sent a gift?! ok. ${pick(voice.hot)}`;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/** Shuffle helper used for the deck. */
export function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
