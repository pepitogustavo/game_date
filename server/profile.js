import { AVATARS } from './game.js';

/**
 * Photo-free profiles.
 *
 * Heart Quest profiles are text only: an avatar from a fixed emoji set plus a
 * short bio. There is no upload endpoint, and every text field is screened so
 * image data, image links, embedded HTML images and AI-image credits are
 * rejected before they reach the database.
 */

export const BIO_MAX = 160;

export const NO_PHOTO_POLICY =
  'Photo-free by design: no uploads, no AI images, no image links — just text.';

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

/** Validate a profile patch. Returns { value } or { error }. */
export function validateProfilePatch(patch = {}) {
  const body = patch && typeof patch === 'object' ? patch : {};

  const blocked = forbiddenKey(body);
  if (blocked) {
    return bad('image_not_allowed', `Profiles are photo-free — "${blocked}" is not accepted. ${NO_PHOTO_POLICY}`);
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

  return { value: next };
}

export function profileMeta() {
  return { avatars: AVATARS, bioMax: BIO_MAX, photoFree: true, noPhotoPolicy: NO_PHOTO_POLICY };
}
