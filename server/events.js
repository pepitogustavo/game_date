import crypto from 'node:crypto';
import { CITIES, CITIES_BY_ID, findVenue, haversineKm } from './activities.js';
import { looksLikeImage } from './profile.js';

/**
 * Public events.
 *
 * Anyone signed in can place a real event or game on the map: a title, a kind,
 * a place (city, optionally a known venue, optionally a dropped map point) and
 * a date and time. Events are public — they appear on the world map for every
 * visitor, signed in or not. Text is screened with the same photo-free policy
 * as profiles, so an event can never smuggle in an image.
 */

export const EVENT_KINDS = [
  { id: 'game', label: 'Game night', icon: '🎲' },
  { id: 'coffee', label: 'Coffee', icon: '☕' },
  { id: 'walk', label: 'Walk', icon: '🚶' },
  { id: 'dinner', label: 'Dinner', icon: '🍽️' },
  { id: 'music', label: 'Live music', icon: '🎸' },
  { id: 'sport', label: 'Sport', icon: '🏃' },
  { id: 'art', label: 'Art', icon: '🖼️' },
  { id: 'other', label: 'Something else', icon: '✨' },
];

export const EVENT_KIND_IDS = EVENT_KINDS.map((k) => k.id);

export const TITLE_MAX = 60;
export const NOTES_MAX = 140;
export const MAX_AHEAD_MS = 365 * 24 * 60 * 60 * 1000;
export const MAX_POINT_KM = 150;

const bad = (code, message) => ({ error: { code, message } });

function cleanText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Validate an event draft. Returns { value } or { error }. */
export function validateEventInput(body = {}) {
  const title = cleanText(body.title, TITLE_MAX);
  if (title.length < 3) return bad('bad_title', 'Give your event a title of at least 3 characters.');
  if (looksLikeImage(title)) return bad('image_not_allowed', 'Events are text only — no images or image links.');

  const kind = String(body.kind || '');
  if (!EVENT_KIND_IDS.includes(kind)) return bad('bad_kind', 'Pick an event type from the list.');

  const cityId = String(body.cityId || '');
  const city = CITIES_BY_ID[cityId];
  if (!city) return bad('bad_city', 'Pick one of the listed cities.');

  const notes = cleanText(body.notes, NOTES_MAX);
  if (looksLikeImage(notes)) return bad('image_not_allowed', 'Events are text only — no images or image links.');

  let venue = null;
  let venueId = null;
  if (body.venueId) {
    venue = findVenue(String(body.venueId));
    if (!venue) return bad('bad_venue', 'That venue is not on the map.');
    if (venue.cityId !== cityId) return bad('venue_city', 'That venue is in a different city.');
    venueId = venue.id;
  }

  let lat = venue ? venue.lat : city.lat;
  let lon = venue ? venue.lon : city.lon;
  if (!venue && body.lat !== undefined && body.lon !== undefined) {
    const pLat = Number(body.lat);
    const pLon = Number(body.lon);
    if (!Number.isFinite(pLat) || !Number.isFinite(pLon)) {
      return bad('bad_point', 'That map point could not be read.');
    }
    if (haversineKm(city.lat, city.lon, pLat, pLon) > MAX_POINT_KM) {
      return bad('point_too_far', `Drop the pin within ${MAX_POINT_KM} km of ${city.name}.`);
    }
    lat = pLat;
    lon = pLon;
  }

  const whenMs = typeof body.when === 'number' ? body.when : Date.parse(String(body.when || ''));
  if (!Number.isFinite(whenMs)) return bad('bad_when', 'Pick a date and time.');
  if (whenMs < Date.now() - 60_000) return bad('past_when', 'Pick a time in the future.');
  if (whenMs > Date.now() + MAX_AHEAD_MS) return bad('far_when', 'Pick a time within the next year.');

  let capacity = null;
  if (body.capacity !== undefined && body.capacity !== null && body.capacity !== '') {
    const n = Number(body.capacity);
    if (!Number.isInteger(n) || n < 2 || n > 500) return bad('bad_capacity', 'Capacity is between 2 and 500 people.');
    capacity = n;
  }

  return {
    value: {
      title,
      kind,
      cityId,
      cityName: city.name,
      country: city.country,
      venueId,
      venueName: venue ? venue.name : null,
      lat,
      lon,
      when: whenMs,
      notes,
      capacity,
    },
  };
}

export function createEvent(player, value) {
  return {
    id: crypto.randomUUID(),
    hostId: player.id,
    hostName: player.name,
    demo: Boolean(player.demo),
    hostAvatar: player.avatar,
    hostLook: player.look || null,
    ...value,
    guests: [],
    createdAt: Date.now(),
  };
}

/** Public shape of an event — what every visitor is allowed to see. */
export function publicEvent(event, viewerId = null) {
  const going = Array.isArray(event.guests) ? event.guests.length : 0;
  const kind = EVENT_KINDS.find((k) => k.id === event.kind) || EVENT_KINDS[EVENT_KINDS.length - 1];
  return {
    id: event.id,
    title: event.title,
    kind: event.kind,
    kindLabel: kind.label,
    kindIcon: kind.icon,
    cityId: event.cityId,
    city: event.cityName,
    country: event.country,
    venueId: event.venueId || null,
    venueName: event.venueName || null,
    lat: event.lat,
    lon: event.lon,
    when: event.when,
    notes: event.notes || '',
    capacity: event.capacity ?? null,
    host: event.hostName,
    going,
    isHost: viewerId ? event.hostId === viewerId : false,
    goingByMe: viewerId ? (event.guests || []).includes(viewerId) : false,
    full: Boolean(event.capacity && going >= event.capacity),
    live: Math.abs(event.when - Date.now()) < 3 * 60 * 60 * 1000,
    createdAt: event.createdAt,
  };
}

/** Upcoming events, soonest first. Past events drop off the map automatically. */
export function listEvents(db, { cityId = null, viewerId = null, includePast = false, limit = 60 } = {}) {
  const now = Date.now() - 60 * 60 * 1000;
  return Object.values(db.events || {})
    .filter((e) => (includePast ? true : e.when >= now))
    // Events placed by a demo pass are only visible inside that demo session.
    .filter((e) => (e.demo ? e.hostId === viewerId : true))
    .filter((e) => (cityId ? e.cityId === cityId : true))
    .sort((a, b) => a.when - b.when)
    .slice(0, limit)
    .map((e) => publicEvent(e, viewerId));
}

export const EVENT_META = {
  kinds: EVENT_KINDS,
  titleMax: TITLE_MAX,
  notesMax: NOTES_MAX,
  cities: CITIES.map(({ id, name, country, lat, lon }) => ({ id, name, country, lat, lon })),
};
