// Per-user sliding-window limits for the browser session API. Counters live in
// this process only, so every instance of a multi-process deployment keeps its
// own; a reverse proxy can still limit by client IP in front of all of them.
const MINUTE = 60 * 1000;

const RULES = Object.freeze({
  // Every member write shares one ceiling that normal clicking never reaches.
  write: { limit: 60, windowMs: MINUTE },
  // Codes can be guessed, so attempts are capped whether or not they succeed.
  redeem: { limit: 10, windowMs: 10 * MINUTE },
  // These ask the panel to build, rebuild or reset something.
  'server.create': { limit: 5, windowMs: 10 * MINUTE },
  'server.rebuild': { limit: 5, windowMs: 10 * MINUTE },
  'panel.password': { limit: 3, windowMs: 15 * MINUTE },
});

const MAX_KEYS = 50000;
const hits = new Map();
let nextSweep = 0;

function sweep(now) {
  if (now < nextSweep && hits.size < MAX_KEYS) return;
  nextSweep = now + MINUTE;
  for (const [key, entry] of hits) {
    const last = entry.times.at(-1);
    if (last === undefined || last + entry.windowMs <= now) hits.delete(key);
  }
  // Every remaining key is active. Forget the oldest ones rather than refuse
  // users who have not been seen yet.
  for (const key of hits.keys()) {
    if (hits.size < MAX_KEYS) break;
    hits.delete(key);
  }
}

function entryFor(rule, subject, now) {
  const config = RULES[rule];
  if (!config) throw new Error(`Unknown rate limit rule: ${rule}`);
  const key = `${rule}\n${subject}`;
  let entry = hits.get(key);
  if (!entry) {
    entry = { times: [], limit: config.limit, windowMs: config.windowMs };
    hits.set(key, entry);
  }
  while (entry.times.length && entry.times[0] + entry.windowMs <= now) entry.times.shift();
  return entry;
}

// Records one attempt against every rule, or none of them when any rule is
// already full, so a refused request does not use up the others.
function consume(subject, rules, now = Date.now()) {
  if (!rules.length) return { allowed: true, retryAfter: 0 };
  sweep(now);
  const entries = rules.map((rule) => entryFor(rule, subject, now));
  const full = entries.filter((entry) => entry.times.length >= entry.limit);
  if (full.length) {
    const waitMs = Math.max(...full.map((entry) => entry.times[0] + entry.windowMs - now));
    return { allowed: false, retryAfter: Math.max(1, Math.ceil(waitMs / 1000)) };
  }
  for (const entry of entries) entry.times.push(now);
  return { allowed: true, retryAfter: 0 };
}

function reset() {
  hits.clear();
  nextSweep = 0;
}

module.exports = { RULES, consume, reset };
