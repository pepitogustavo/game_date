import crypto from 'node:crypto';
import { ACTIVITIES, ACTIVITIES_BY_ID, CITIES_BY_ID, ensureActivityProfile, venuesFor } from './activities.js';
import { ensurePersona } from './profile.js';

/**
 * Daily real-world quest dealing.
 *
 * The deck of the day is derived from the player's own answers: interests
 * first, then a stable hash of every answer plus the date. Two people who give
 * the same answers therefore get the same tasks on the same day, which is what
 * makes it possible to meet them on one of them. Tasks that match a stated
 * interest are flagged `forYou` and rise to the top.
 */

export const DAILY_TASK_COUNT = 3;

function hashInt(seed) {
  return parseInt(crypto.createHash('sha1').update(seed).digest('hex').slice(0, 8), 16);
}

export function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/** Stable deal for one player on one day. Same answers → same tasks. */
export function dealDailyTasks(player, day = todayKey()) {
  const persona = ensurePersona(player);
  const interests = [...persona.interests].sort();
  const seed = [
    day,
    persona.vibe || '-',
    persona.availability || '-',
    persona.area || '-',
    persona.lookingFor || '-',
    interests.join(','),
  ].join('|');

  const ranked = ACTIVITIES.map((a) => ({
    id: a.id,
    key: hashInt(`${seed}:${a.id}`),
  })).sort((x, y) => (x.key === y.key ? x.id.localeCompare(y.id) : x.key - y.key));

  // Interest-matching activities come first, then the rest of the catalogue.
  const preferred = ranked.filter((r) => interests.includes(r.id));
  const rest = ranked.filter((r) => !interests.includes(r.id));
  const picked = [...preferred, ...rest].slice(0, DAILY_TASK_COUNT);

  const a = ensureActivityProfile(player);
  const city = CITIES_BY_ID[a.cityId];
  const tasks = picked.map(({ id }) => {
    const activity = ACTIVITIES_BY_ID[id];
    const venues = venuesFor(player, [id]);
    const venue = venues[0] || null;
    const forYou = interests.includes(id);
    return {
      id: `task_${day}_${id}`,
      activityId: id,
      title: activity.label,
      icon: activity.icon,
      blurb: activity.blurb,
      forYou,
      reason: forYou
        ? 'You listed this as one of your interests'
        : persona.availability
          ? `Fits your ${persona.availability.replace(/-/g, ' ')} window`
          : 'Picked for you today',
      questions: activity.questions.length,
      venue: venue
        ? { id: venue.id, name: venue.name, city: venue.city || city?.name || '', lat: venue.lat, lon: venue.lon }
        : null,
    };
  });

  // For-you first, otherwise keep the stable deal order.
  return tasks.sort((x, y) => Number(y.forYou) - Number(x.forYou));
}

export function dailyTaskState(player, day = todayKey()) {
  const a = ensureActivityProfile(player);
  const tasks = dealDailyTasks(player, day).map((task) => {
    const entry = a.progress[task.activityId];
    return {
      ...task,
      completed: Boolean(entry?.answers?.length),
      completedAt: entry?.completedAt || null,
    };
  });
  return {
    date: day,
    tasks,
    forYouCount: tasks.filter((t) => t.forYou).length,
    completedCount: tasks.filter((t) => t.completed).length,
  };
}
