import { AVATARS } from './game.js';
import { ACTIVITIES } from './activities.js';

/**
 * Profiles.
 *
 * Two halves:
 *  1. The photo: exactly one real, camera-captured, confirmed photo per person
 *     (see photos.js). There is no upload endpoint and no AI-image route.
 *  2. The answers: vibe, availability, area, who they are hoping to meet and
 *     the interests they pick from the real activity catalogue. Those answers
 *     deal the daily real-world tasks and decide who counts as "similar".
 *
 * Every text field is still screened so image data, image links, embedded HTML
 * images and AI-image credits never reach the database.
 */

export const BIO_MAX = 160;
export const INTERESTS_MAX = 4;

export const NO_PHOTO_POLICY =
  'Real camera photos only: no uploads, no AI images, no image links.';

const IMAGE_SIGNAL = new RegExp(
  [
    'data:image/',
    'data:[a-z]+/[a-z]+;base64',
    'image/(png|jpe?g|gif|webp|avif|svg)',
    '<img\\b',
    '!\\[[^\\]]*\\]\\(',
    '\\.(png|jpe?g|gif|webp|avif|svg|bmp|heic|tiff)\\b',
    '(https?:\\/\\/|www\\.)\\S+',
    'base64,',
    '\\bAI[ -]?generated\\b',
    '\\bmidjourney\\b',
    '\\bstable[ -]?diffusion\\b',
    '\\bdall[ -·]?e\\b',
    '\\bdeepfake\\b',
    '\\bavatar\\s*url\\b',
    '\\bphoto\\b',
  ].join('|'),
  'i',
);

export function looksLikeImage(value) {
  return IMAGE_SIGNAL.test(String(value ?? ''));
}

const FORBIDDEN_KEYS = [
  'photo',
  'photos',
  'image',
  'images',
  'img',
  'avatarurl',
  'photourl',
  'picture',
  'base64',
  'file',
  'upload',
  'aiimage',
  'generatedimage',
];

function forbiddenKey(patch) {
  for (const key of Object.keys(patch || {})) {
    if (FORBIDDEN_KEYS.includes(key.toLowerCase())) return key;
  }
  return null;
}

const bad = (code, message) => ({ error: { code, message } });

/* ------------------------------------------------------------ answer options */

export const PROFILE_OPTIONS = {
  vibe: [
    { id: 'quiet', label: 'Quiet & slow', blurb: 'One good conversation beats a loud room.' },
    { id: 'playful', label: 'Playful & loud', blurb: 'Banter first, plans later.' },
    { id: 'curious', label: 'Curious & nerdy', blurb: 'You read the plaque at the museum.' },
    { id: 'outdoors', label: 'Outdoorsy', blurb: 'Happier on a trail than in a queue.' },
    { id: 'nightowl', label: 'Night owl', blurb: 'Best ideas arrive after midnight.' },
  ],
  availability: [
    { id: 'weekday-mornings', label: 'Weekday mornings' },
    { id: 'weekday-evenings', label: 'Weekday evenings' },
    { id: 'weekends', label: 'Weekends' },
    { id: 'flexible', label: 'Whenever works' },
  ],
  area: [
    { id: 'city-centre', label: 'City centre' },
    { id: 'north', label: 'North side' },
    { id: 'east', label: 'East side' },
    { id: 'south', label: 'South side' },
    { id: 'west', label: 'West side' },
    { id: 'outskirts', label: 'Outskirts' },
  ],
  lookingFor: [
    { id: 'dating', label: 'Someone to date' },
    { id: 'friends', label: 'New friends' },
    { id: 'activity-partner', label: 'An activity partner' },
    { id: 'anything', label: 'Open to anything' },
  ],
  interests: ACTIVITIES.map((a) => ({ id: a.id, label: a.label, icon: a.icon })),
};

const OPTION_INDEX = {
  vibe: new Map(PROFILE_OPTIONS.vibe.map((o) => [o.id, o])),
  availability: new Map(PROFILE_OPTIONS.availability.map((o) => [o.id, o])),
  area: new Map(PROFILE_OPTIONS.area.map((o) => [o.id, o])),
  lookingFor: new Map(PROFILE_OPTIONS.lookingFor.map((o) => [o.id, o])),
  interests: new Map(PROFILE_OPTIONS.interests.map((o) => [o.id, o])),
};

export function emptyPersona() {
  return { vibe: null, availability: null, area: null, lookingFor: null, interests: [], updatedAt: null };
}

export function ensurePersona(player) {
  if (!player.persona || typeof player.persona !== 'object') player.persona = emptyPersona();
  const p = player.persona;
  for (const key of ['vibe', 'availability', 'area', 'lookingFor']) {
    if (p[key] && !OPTION_INDEX[key].has(p[key])) p[key] = null;
  }
  if (!Array.isArray(p.interests)) p.interests = [];
  p.interests = p.interests.filter((id) => OPTION_INDEX.interests.has(id)).slice(0, INTERESTS_MAX);
  return p;
}

/** Readable persona for the client, with option labels resolved. */
export function personaState(player) {
  const p = ensurePersona(player);
  const label = (key, id) => (id ? OPTION_INDEX[key].get(id)?.label || null : null);
  return {
    vibe: p.vibe,
    vibeLabel: label('vibe', p.vibe),
    availability: p.availability,
    availabilityLabel: label('availability', p.availability),
    area: p.area,
    areaLabel: label('area', p.area),
    lookingFor: p.lookingFor,
    lookingForLabel: label('lookingFor', p.lookingFor),
    interests: [...p.interests],
    interestLabels: p.interests.map((id) => ({
      id,
      label: OPTION_INDEX.interests.get(id)?.label || id,
      icon: OPTION_INDEX.interests.get(id)?.icon || '•',
    })),
    answered: Boolean(p.vibe && p.availability && p.area && p.lookingFor),
    updatedAt: p.updatedAt || null,
  };
}

/* ------------------------------------------------------------------ validate */

/** Validate a profile patch. Returns { value } or { error }. */
export function validateProfilePatch(patch = {}) {
  const body = patch && typeof patch === 'object' ? patch : {};

  const blocked = forbiddenKey(body);
  if (blocked) {
    return bad('image_not_allowed', `Photos are real camera captures — "${blocked}" is not accepted. ${NO_PHOTO_POLICY}`);
  }

  const next = {};

  if (body.avatar !== undefined) {
    const avatar = String(body.avatar);
    if (!AVATARS.includes(avatar)) return bad('bad_avatar', 'Pick an avatar from the list.');
    next.avatar = avatar;
  }

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!/^[A-Za-z0-9 _-]{2,16}$/.test(name)) {
      return bad('bad_name', 'Player name must be 2–16 letters, numbers, spaces, - or _.');
    }
    if (looksLikeImage(name)) return bad('image_not_allowed', NO_PHOTO_POLICY);
    next.name = name;
  }

  if (body.bio !== undefined) {
    const bio = String(body.bio).replace(/\s+/g, ' ').trim();
    if (looksLikeImage(bio)) {
      return bad('image_not_allowed', `Photos, image links and AI-image credits are not allowed. ${NO_PHOTO_POLICY}`);
    }
    if (bio.length > BIO_MAX) return bad('bio_too_long', `Keep your bio under ${BIO_MAX} characters.`);
    next.bio = bio;
  }

  const persona = {};
  for (const key of ['vibe', 'availability', 'area', 'lookingFor']) {
    if (body[key] === undefined) continue;
    if (body[key] === null || body[key] === '') {
      persona[key] = null;
      continue;
    }
    const id = String(body[key]);
    if (!OPTION_INDEX[key].has(id)) return bad(`bad_${key}`, `Pick one of the ${key} options.`);
    persona[key] = id;
  }

  if (body.interests !== undefined) {
    if (!Array.isArray(body.interests)) return bad('bad_interests', 'Interests must be a list of activity ids.');
    const seen = new Set();
    for (const raw of body.interests) {
      const id = String(raw);
      if (!OPTION_INDEX.interests.has(id)) return bad('bad_interests', `"${id}" is not one of the activities.`);
      seen.add(id);
    }
    if (seen.size > INTERESTS_MAX) {
      return bad('too_many_interests', `Pick up to ${INTERESTS_MAX} interests.`);
    }
    persona.interests = [...seen];
  }

  if (Object.keys(persona).length) {
    persona.updatedAt = Date.now();
    next.persona = persona;
  }

  return { value: next };
}

export function profileMeta() {
  return {
    avatars: AVATARS,
    bioMax: BIO_MAX,
    interestsMax: INTERESTS_MAX,
    photoFree: false,
    verifiedPhoto: true,
    noPhotoPolicy: NO_PHOTO_POLICY,
    options: PROFILE_OPTIONS,
  };
}
