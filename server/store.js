import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'db.json');

const emptyState = () => ({ players: {}, tokens: {}, matches: {}, events: {}, meta: { createdAt: new Date().toISOString() } });

/** In-memory game database, persisted to a JSON file with debounced atomic writes. */
export const db = emptyState();

export function loadStore() {
  try {
    const raw = fs.readFileSync(FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const base = emptyState();
    db.players = parsed.players || base.players;
    db.tokens = parsed.tokens || base.tokens;
    db.matches = parsed.matches || base.matches;
    db.meta = { ...base.meta, ...(parsed.meta || {}) };
  } catch {
    // First boot (or unreadable file): start fresh.
  }
  return db;
}

let timer = null;

function writeNow() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  } catch (err) {
    console.error('[store] failed to persist:', err.message);
  }
}

export function persist() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    writeNow();
  }, 120);
  if (typeof timer.unref === 'function') timer.unref();
}

export function persistNow() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  writeNow();
}

export const storePath = FILE;
