import crypto from 'node:crypto';

/**
 * Activities, real-world venues and compatibility tasks.
 *
 * Cities and venues use genuine coordinates so the client can plot them on a
 * real OpenStreetMap tile map. Nothing here is randomly generated: a character's
 * answers come from a stable hash, so the same pair always scores the same.
 */

export const ACTIVITIES = [
  {
    id: 'coffee',
    label: 'Coffee Crawl',
    icon: '☕',
    blurb: 'Three cafés, one perfect flat white.',
    questions: [
      {
        id: 'pace',
        prompt: 'Your ideal café visit is…',
        options: [
          { label: 'Two hours, one cup, a book', tag: 'slow' },
          { label: 'In and out, caffeine as fuel', tag: 'fast' },
          { label: 'Loud table, four friends', tag: 'social' },
        ],
      },
      {
        id: 'order',
        prompt: 'You order…',
        options: [
          { label: 'The weird seasonal special', tag: 'bold' },
          { label: 'Flat white, no notes', tag: 'classic' },
          { label: 'Whatever they recommend', tag: 'open' },
        ],
      },
    ],
  },
  {
    id: 'hike',
    label: 'Sunrise Hike',
    icon: '🥾',
    blurb: 'Up before the sun, snacks included.',
    questions: [
      {
        id: 'alarm',
        prompt: 'The 5am alarm goes off…',
        options: [
          { label: 'Already awake, let’s go', tag: 'eager' },
          { label: 'Snooze once, then yes', tag: 'negotiable' },
          { label: 'Only for a really good view', tag: 'selective' },
        ],
      },
      {
        id: 'trail',
        prompt: 'Pick a trail',
        options: [
          { label: 'Steep and brutal, best view', tag: 'bold' },
          { label: 'Loop with a swim stop', tag: 'playful' },
          { label: 'Flat, shaded, chatty', tag: 'slow' },
        ],
      },
    ],
  },
  {
    id: 'games',
    label: 'Board Game Night',
    icon: '🎲',
    blurb: 'Strategy, sabotage, snacks.',
    questions: [
      {
        id: 'style',
        prompt: 'You play to…',
        options: [
          { label: 'Win, obviously', tag: 'competitive' },
          { label: 'Make everyone laugh', tag: 'social' },
          { label: 'Learn a new mechanic', tag: 'curious' },
        ],
      },
      {
        id: 'length',
        prompt: 'Perfect game length',
        options: [
          { label: '20 minutes, many rounds', tag: 'fast' },
          { label: 'Three hours, one epic', tag: 'slow' },
          { label: 'Co-op, we win together', tag: 'cozy' },
        ],
      },
    ],
  },
  {
    id: 'gallery',
    label: 'Gallery Hop',
    icon: '🖼️',
    blurb: 'Art, then arguing about the art.',
    questions: [
      {
        id: 'pace',
        prompt: 'In a museum you…',
        options: [
          { label: 'Read every plaque', tag: 'slow' },
          { label: 'Find the one piece and sit', tag: 'selective' },
          { label: 'Power through, then gift shop', tag: 'fast' },
        ],
      },
      {
        id: 'taste',
        prompt: 'Your taste runs…',
        options: [
          { label: 'Loud, messy, modern', tag: 'bold' },
          { label: 'Old masters, quiet rooms', tag: 'classic' },
          { label: 'Anything with a story', tag: 'curious' },
        ],
      },
    ],
  },
  {
    id: 'live',
    label: 'Live Music',
    icon: '🎸',
    blurb: 'Small venue, big sound.',
    questions: [
      {
        id: 'spot',
        prompt: 'Your spot at a show',
        options: [
          { label: 'Front row, losing my voice', tag: 'bold' },
          { label: 'Back wall, watching', tag: 'solo' },
          { label: 'Bar, talking between sets', tag: 'social' },
        ],
      },
      {
        id: 'genre',
        prompt: 'Tonight’s set is…',
        options: [
          { label: 'Loud and unhinged', tag: 'bold' },
          { label: 'Slow and sad, beautifully', tag: 'slow' },
          { label: 'Something I’ve never heard', tag: 'open' },
        ],
      },
    ],
  },
  {
    id: 'climb',
    label: 'Climbing Session',
    icon: '🧗',
    blurb: 'Bouldering, then coffee.',
    questions: [
      {
        id: 'grade',
        prompt: 'You climb…',
        options: [
          { label: 'Hard projects, all session', tag: 'competitive' },
          { label: 'Easy routes, good company', tag: 'social' },
          { label: 'Whatever’s free right now', tag: 'open' },
        ],
      },
      {
        id: 'beta',
        prompt: 'Someone gives you beta',
        options: [
          { label: 'Thanks, I’ll try it', tag: 'open' },
          { label: 'Let me figure it out', tag: 'solo' },
          { label: 'We solve it together', tag: 'cozy' },
        ],
      },
    ],
  },
  {
    id: 'cook',
    label: 'Cook Together',
    icon: '🍳',
    blurb: 'One recipe, two cooks, zero rules.',
    questions: [
      {
        id: 'role',
        prompt: 'In the kitchen you are…',
        options: [
          { label: 'Head chef, obviously', tag: 'bold' },
          { label: 'Prep and playlist', tag: 'cozy' },
          { label: 'Dishwasher with opinions', tag: 'playful' },
        ],
      },
      {
        id: 'plan',
        prompt: 'Dinner plan',
        options: [
          { label: 'Recipe followed exactly', tag: 'plan' },
          { label: 'Improvise with what’s there', tag: 'spontaneous' },
          { label: 'Market first, decide later', tag: 'open' },
        ],
      },
    ],
  },
  {
    id: 'stargaze',
    label: 'Stargazing',
    icon: '🔭',
    blurb: 'Blanket, thermos, quiet.',
    questions: [
      {
        id: 'talk',
        prompt: 'Out under the sky you…',
        options: [
          { label: 'Talk for three hours', tag: 'social' },
          { label: 'Sit in comfortable silence', tag: 'solo' },
          { label: 'Point out constellations badly', tag: 'playful' },
        ],
      },
      {
        id: 'plan',
        prompt: 'The plan is…',
        options: [
          { label: 'Planned spot, proper gear', tag: 'plan' },
          { label: 'Drive until it’s dark', tag: 'spontaneous' },
          { label: 'Rooftop, ten minutes away', tag: 'fast' },
        ],
      },
    ],
  },
];

export const ACTIVITIES_BY_ID = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));

/* ------------------------------------------------------------------- places */

const CITY_DATA = [
  ['san-francisco', 'San Francisco', 'USA', 37.7749, -122.4194, [
    ['Blue Bottle, Mint Plaza', 37.7825, -122.4079, ['coffee', 'games']],
    ['Golden Gate Park Bandshell', 37.7702, -122.4665, ['hike', 'live', 'stargaze']],
    ['SFMOMA Rooftop Garden', 37.7857, -122.4011, ['gallery', 'coffee']],
  ]],
  ['new-york', 'New York', 'USA', 40.7128, -74.006, [
    ['Brooklyn Bridge Park', 40.7003, -73.9967, ['hike', 'stargaze']],
    ['The Strand Bookstore', 40.7332, -73.9905, ['games', 'gallery']],
    ['Blue Note Jazz Club', 40.7309, -74.0007, ['live', 'coffee']],
  ]],
  ['london', 'London', 'UK', 51.5072, -0.1276, [
    ['Borough Market', 51.5055, -0.091, ['coffee', 'cook']],
    ['Hampstead Heath', 51.5608, -0.1633, ['hike', 'stargaze']],
    ['Tate Modern', 51.5076, -0.0994, ['gallery', 'live']],
  ]],
  ['paris', 'Paris', 'France', 48.8566, 2.3522, [
    ['Café de Flore', 48.8541, 2.3325, ['coffee', 'games']],
    ['Canal Saint-Martin', 48.8709, 2.3654, ['hike', 'live']],
    ['Centre Pompidou', 48.8606, 2.3522, ['gallery', 'cook']],
  ]],
  ['berlin', 'Berlin', 'Germany', 52.52, 13.405, [
    ['Tempelhofer Feld', 52.4731, 13.4039, ['hike', 'stargaze']],
    ['Klunkerkranich', 52.4815, 13.43, ['live', 'coffee']],
    ['Mauerpark', 52.5417, 13.4025, ['games', 'gallery']],
  ]],
  ['madrid', 'Madrid', 'Spain', 40.4168, -3.7038, [
    ['El Retiro Park', 40.4153, -3.6844, ['hike', 'stargaze']],
    ['Mercado de San Miguel', 40.4155, -3.7089, ['cook', 'coffee']],
    ['La Tabacalera', 40.409, -3.7, ['gallery', 'live']],
  ]],
  ['tokyo', 'Tokyo', 'Japan', 35.6762, 139.6503, [
    ['Yoyogi Park', 35.6717, 139.6949, ['hike', 'games']],
    ['Blue Bottle Kiyosumi', 35.6803, 139.8, ['coffee', 'gallery']],
    ['Odaiba Seaside Park', 35.6297, 139.7744, ['stargaze', 'live']],
  ]],
  ['seoul', 'Seoul', 'South Korea', 37.5665, 126.978, [
    ['Namsan Park', 37.5512, 126.9882, ['hike', 'stargaze']],
    ['Hongdae Playground', 37.5563, 126.9236, ['live', 'games']],
    ['Ikseon-dong Teahouse', 37.5744, 126.99, ['coffee', 'cook']],
  ]],
  ['sydney', 'Sydney', 'Australia', -33.8688, 151.2093, [
    ['Royal Botanic Garden', -33.8642, 151.2166, ['hike', 'gallery']],
    ['The Rocks Square', -33.8599, 151.2083, ['coffee', 'live']],
    ['Bondi Icebergs', -33.8914, 151.2743, ['climb', 'coffee']],
  ]],
  ['toronto', 'Toronto', 'Canada', 43.6532, -79.3832, [
    ['Kensington Market', 43.6547, -79.4004, ['coffee', 'games']],
    ['High Park', 43.6465, -79.4637, ['hike', 'stargaze']],
    ['Art Gallery of Ontario', 43.6536, -79.3925, ['gallery', 'cook']],
  ]],
  ['sao-paulo', 'São Paulo', 'Brazil', -23.5505, -46.6333, [
    ['Ibirapuera Park', -23.5874, -46.6576, ['hike', 'live']],
    ['Praça Benedito Calixto', -23.5583, -46.6833, ['games', 'cook']],
    ['Farol Santander', -23.5453, -46.6344, ['gallery', 'coffee']],
  ]],
  ['cape-town', 'Cape Town', 'South Africa', -33.9249, 18.4241, [
    ['Table Mountain Trail', -33.9628, 18.4098, ['hike', 'stargaze']],
    ['V&A Waterfront', -33.9036, 18.4197, ['coffee', 'live']],
    ['Zeitz MOCAA', -33.9148, 18.4213, ['gallery', 'cook']],
  ]],
];

export const CITIES = CITY_DATA.map(([id, name, country, lat, lon, venues]) => ({
  id,
  name,
  country,
  lat,
  lon,
  venues: venues.map(([vName, vLat, vLon, acts]) => ({
    id: `${id}:${vName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: vName,
    lat: vLat,
    lon: vLon,
    activities: acts,
    cityId: id,
  })),
}));

export const CITIES_BY_ID = Object.fromEntries(CITIES.map((c) => [c.id, c]));

export const DEFAULT_CITY = 'san-francisco';

export function defaultActivityProfile() {
  return { cityId: DEFAULT_CITY, prefs: [], progress: {}, meetups: {} };
}

export function ensureActivityProfile(player) {
  if (!player.activity) player.activity = defaultActivityProfile();
  const a = player.activity;
  if (!a.cityId || !CITIES_BY_ID[a.cityId]) a.cityId = DEFAULT_CITY;
  if (!Array.isArray(a.prefs)) a.prefs = [];
  if (!a.progress || typeof a.progress !== 'object') a.progress = {};
  if (!a.meetups || typeof a.meetups !== 'object') a.meetups = {};
  return a;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* --------------------------------------------------------------- similarity */

function hashInt(seed) {
  return parseInt(crypto.createHash('sha1').update(seed).digest('hex').slice(0, 8), 16);
}

/** A character's stable answer index for one question of one activity. */
export function characterAnswer(charId, activityId, questionIndex, optionCount) {
  return hashInt(`${charId}:${activityId}:${questionIndex}`) % optionCount;
}

export function characterActivities(charId) {
  return ACTIVITIES.filter(
    (a) => hashInt(`${charId}:${a.id}:likes`) % 3 !== 0,
  ).map((a) => a.id);
}

/** The three activities a character cares about, resolved for display. */
export function characterInterests(charId) {
  const ranked = ACTIVITIES.map((a) => ({ id: a.id, key: hashInt(`${charId}:interest:${a.id}`) })).sort(
    (x, y) => (x.key === y.key ? x.id.localeCompare(y.id) : x.key - y.key),
  );
  return ranked.slice(0, 3).map(({ id }) => ({
    id,
    label: ACTIVITIES_BY_ID[id].label,
    icon: ACTIVITIES_BY_ID[id].icon,
  }));
}

/** Interests the player and this character both listed. */
export function sharedInterestsFor(player, charId) {
  const mine = Array.isArray(player?.persona?.interests) ? player.persona.interests : [];
  if (!mine.length) return [];
  return characterInterests(charId).filter((interest) => mine.includes(interest.id));
}

/** Agreement score (0-100) between the player's answers and a character's. */
export function similarityFor(player, charId, activityId) {
  const activity = ACTIVITIES_BY_ID[activityId];
  const entry = ensureActivityProfile(player).progress[activityId];
  if (!activity || !entry?.answers) return null;

  let matched = 0;
  const details = activity.questions.map((q, i) => {
    const theirs = characterAnswer(charId, activityId, i, q.options.length);
    const mine = entry.answers[i];
    const hit = mine === theirs;
    if (hit) matched += 1;
    return {
      prompt: q.prompt,
      mine: q.options[mine]?.label || '—',
      theirs: q.options[theirs].label,
      match: hit,
    };
  });

  const score = Math.round((matched / activity.questions.length) * 100);
  const verdict =
    score >= 100 ? 'Same wavelength' : score >= 50 ? 'Worth a shot' : 'Different rhythm';
  return { activityId, charId, score, matched, total: activity.questions.length, verdict, details };
}

export function activityState(player, characters, matchedCharIds = []) {
  const a = ensureActivityProfile(player);
  const city = CITIES_BY_ID[a.cityId];

  const progress = {};
  for (const activity of ACTIVITIES) {
    const entry = a.progress[activity.id];
    progress[activity.id] = {
      completed: Boolean(entry?.answers?.length === activity.questions.length),
      answers: entry?.answers || null,
      completedAt: entry?.completedAt || null,
    };
  }

  const similarity = {};
  for (const activity of ACTIVITIES) {
    if (!progress[activity.id].completed) continue;
    const rows = characters
      .map((c) => ({ ...similarityFor(player, c.id, activity.id), character: { id: c.id, name: c.name, emoji: c.emoji, rarity: c.rarity } }))
      .filter(Boolean)
      .sort((x, y) => y.score - x.score);
    const top = rows.slice(0, 4);
    // Your existing matches are always listed, so finishing a task can lead
    // straight to a real date instead of only the four highest scorers.
    for (const charId of matchedCharIds) {
      if (top.some((r) => r.charId === charId)) continue;
      const row = rows.find((r) => r.charId === charId);
      if (row) top.push(row);
    }
    similarity[activity.id] = top;
  }

  return {
    activities: ACTIVITIES.map(({ id, label, icon, blurb, questions }) => ({ id, label, icon, blurb, questions })),
    cities: CITIES.map(({ id, name, country, lat, lon }) => ({ id, name, country, lat, lon })),
    city: { id: city.id, name: city.name, country: city.country, lat: city.lat, lon: city.lon },
    prefs: a.prefs,
    progress,
    similarity,
    meetups: Object.values(a.meetups),
  };
}

/** Venues in the player's city that suit the given activities, nearest first. */
export function venuesFor(player, activityIds = []) {
  const a = ensureActivityProfile(player);
  const city = CITIES_BY_ID[a.cityId];
  const wanted = activityIds.length ? activityIds : ACTIVITIES.map((x) => x.id);
  return city.venues
    .map((v) => ({
      ...v,
      matching: v.activities.filter((id) => wanted.includes(id)),
      distanceKm: Number(haversineKm(city.lat, city.lon, v.lat, v.lon).toFixed(2)),
    }))
    .sort((x, y) => y.matching.length - x.matching.length || x.distanceKm - y.distanceKm);
}

export function findVenue(venueId) {
  for (const city of CITIES) {
    const hit = city.venues.find((v) => v.id === venueId);
    if (hit) return hit;
  }
  return null;
}

export function validatePrefs(body = {}) {
  const cityId = String(body.cityId || '');
  if (!CITIES_BY_ID[cityId]) return { error: 'Pick one of the listed cities.' };
  const raw = Array.isArray(body.activityIds) ? body.activityIds : [];
  const activityIds = [...new Set(raw.map(String))].filter((id) => ACTIVITIES_BY_ID[id]);
  if (activityIds.length < 1) return { error: 'Pick at least one activity.' };
  if (activityIds.length > 5) return { error: 'Pick up to five activities.' };
  return { value: { cityId, activityIds } };
}

export function validateAnswers(activityId, body = {}) {
  const activity = ACTIVITIES_BY_ID[activityId];
  if (!activity) return { error: 'Unknown activity.' };
  const answers = Array.isArray(body.answers) ? body.answers : [];
  if (answers.length !== activity.questions.length) {
    return { error: `Answer all ${activity.questions.length} questions.` };
  }
  for (let i = 0; i < answers.length; i += 1) {
    const value = answers[i];
    if (!Number.isInteger(value) || value < 0 || value >= activity.questions[i].options.length) {
      return { error: 'Those answers do not match the questions.' };
    }
  }
  return { value: { activityId, answers } };
}
