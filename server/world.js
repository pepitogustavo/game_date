import { CITIES, ensureActivityProfile } from './activities.js';
import { CHARACTERS_BY_ID } from './game.js';
import { listEvents } from './events.js';

/**
 * Live world snapshot.
 *
 * Everything here is derived from what the store actually holds: real players,
 * their cities, real matches, completed tasks, planned dates and public events.
 * "Live" means the player was seen in the last 15 minutes (stamped by the auth
 * middleware), never a decoration.
 */

export const LIVE_WINDOW_MS = 15 * 60 * 1000;
const FEED_LIMIT = 40;

function emptyCity(city) {
  return {
    id: city.id,
    name: city.name,
    country: city.country,
    lat: city.lat,
    lon: city.lon,
    players: 0,
    live: 0,
    matches: 0,
    dates: 0,
    tasks: 0,
    events: 0,
    lastActiveAt: 0,
    venues: (city.venues || []).map((v) => ({ id: v.id, name: v.name, lat: v.lat, lon: v.lon })),
  };
}

export function buildWorld(db, { viewerId = null } = {}) {
  const now = Date.now();
  const cities = CITIES.map(emptyCity);
  const byId = Object.fromEntries(cities.map((c) => [c.id, c]));
  const feed = [];
  const totals = { players: 0, live: 0, matches: 0, dates: 0, tasks: 0, events: 0 };
  const players = Object.values(db.players || {}).filter((p) => !p.demo);

  for (const player of players) {
    const activity = ensureActivityProfile(player);
    const city = byId[activity.cityId];
    if (!city) continue;

    totals.players += 1;
    city.players += 1;

    const seen = player.lastSeen || 0;
    if (seen && now - seen < LIVE_WINDOW_MS) {
      city.live += 1;
      totals.live += 1;
    }
    if (seen) city.lastActiveAt = Math.max(city.lastActiveAt, seen);

    if (player.createdAt) {
      feed.push({
        id: `join-${player.id}`,
        type: 'join',
        at: player.createdAt,
        cityId: city.id,
        city: city.name,
        who: player.name,
        avatar: player.avatar,
      });
    }

    for (const [activityId, entry] of Object.entries(activity.progress || {})) {
      if (!entry?.completedAt) continue;
      city.tasks += 1;
      totals.tasks += 1;
      feed.push({
        id: `task-${player.id}-${activityId}`,
        type: 'task',
        at: entry.completedAt,
        cityId: city.id,
        city: city.name,
        who: player.name,
        activityId,
      });
    }

    for (const meetup of Object.values(activity.meetups || {})) {
      city.dates += 1;
      totals.dates += 1;
      feed.push({
        id: `date-${meetup.id}`,
        type: 'date',
        at: meetup.createdAt || meetup.when,
        cityId: city.id,
        city: city.name,
        who: player.name,
        venue: meetup.venueName,
        when: meetup.when,
        lat: meetup.lat,
        lon: meetup.lon,
        activityId: meetup.activityId,
      });
    }
  }

  for (const match of Object.values(db.matches || {})) {
    const player = db.players?.[match.playerId];
    if (!player) continue;
    const activity = ensureActivityProfile(player);
    const city = byId[activity.cityId];
    if (!city) continue;
    city.matches += 1;
    totals.matches += 1;
    const character = CHARACTERS_BY_ID[match.charId];
    feed.push({
      id: `match-${match.id}`,
      type: 'match',
      at: match.createdAt,
      cityId: city.id,
      city: city.name,
      who: player.name,
      partner: character?.name || 'someone',
    });
  }

  const events = listEvents(db, { viewerId });

  for (const event of events) {
    const city = byId[event.cityId];
    if (city) city.events += 1;
    totals.events += 1;
    feed.push({
      id: `event-${event.id}`,
      type: 'event',
      at: event.createdAt || now,
      cityId: event.cityId,
      city: event.city,
      who: event.host,
      title: event.title,
      venue: event.venueName,
      when: event.when,
      lat: event.lat,
      lon: event.lon,
      kind: event.kind,
    });
  }

  feed.sort((a, b) => (b.at || 0) - (a.at || 0));

  return {
    cities,
    events,
    feed: feed.slice(0, FEED_LIMIT).map((item) => ({
      ...item,
      live: now - (item.at || 0) < LIVE_WINDOW_MS,
    })),
    totals,
    updatedAt: now,
    liveWindowMs: LIVE_WINDOW_MS,
  };
}
