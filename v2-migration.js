// Non-destructive conversion of the existing PROJECT 90 state into the V2
// model. Keep the original record alongside every conversion until a future
// release can round-trip every legacy field.
const ORDER = ['UA', 'LA', 'UB', 'LB'];

function exercise(old) {
  const p = old.prescription;
  if (!p || typeof p.exerciseId !== 'string' || !Array.isArray(old.sets)) {
    throw new Error('A workout has an invalid exercise. Original data was not changed.');
  }
  return {
    id: p.exerciseId,
    rx: { id: p.exerciseId, sets: p.sets, lo: p.repLo, hi: p.repHi,
      rest: p.restSec, rirMin: p.rirMin, rirMax: p.rirMax ?? 3 },
    sets: old.sets.map(s => ({
      w: s.weight ?? null, r: s.reps ?? null, rir: s.rir ?? null,
      done: s.status === 'done', skip: s.status === 'skipped',
      lr: s.left != null && s.right != null ? [s.left, s.right] : null,
      legacy: structuredClone(s)
    })),
    pain: old.sets.some(s => Boolean(s.discomfort)),
    legacy: structuredClone(old)
  };
}

function session(old) {
  if (!old || !ORDER.includes(old.sid) || !Array.isArray(old.exercises) || !old.id) {
    throw new Error('A workout is incompatible. Original data was not changed.');
  }
  return { id: old.id, sid: old.sid, date: old.date,
    dur: Math.max(0, Math.round((old.endedAt - old.startedAt) / 60000)),
    ex: old.exercises.map(exercise), notes: old.notes || '',
    short: old.status === 'shortened', demo: false, legacy: structuredClone(old) };
}

export function migrateLegacyState(old) {
  if (!old || !Array.isArray(old.sessions) || !Array.isArray(old.activities) || !old.settings) {
    throw new Error('Existing data has an unexpected format. Original data was not changed.');
  }
  const ids = new Set();
  const history = old.sessions.map(s => {
    if (ids.has(s.id)) throw new Error('Duplicate workout IDs. Original data was not changed.');
    ids.add(s.id);
    return session(s);
  });
  const last = history.at(-1);
  const next = ORDER.includes(old.settings.nextWorkout) ? old.settings.nextWorkout :
    last ? ORDER[(ORDER.indexOf(last.sid) + 1) % 4] : 'UA';
  let wk = null;
  if (old.active) {
    const active = old.active;
    if (!ORDER.includes(active.sid) || !Array.isArray(active.exercises) || ids.has(active.id)) {
      throw new Error('The unfinished workout is incompatible. Original data was not changed.');
    }
    wk = { id: active.id, sid: active.sid, start: active.startedAt,
      i: active.currentIndex || 0, ex: active.exercises.map(exercise),
      edit: null, ed: null, sides: false, notes: active.notes || '',
      legacy: structuredClone(active) };
  }
  const timer = old.timer ? { end: old.timer.end, paused: old.timer.paused,
    dur: Math.max(1, (wk?.ex[wk.i]?.rx.rest || 90) * 1000) } : null;
  return { data: { start: old.settings.startDate, phase: 0, next, history,
    acts: structuredClone(old.activities), cardio: {}, recovery: null,
    cfg: structuredClone(old.settings.setup || {}), legacySettings: structuredClone(old.settings) },
    wk, rest: timer };
}
