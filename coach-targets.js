// JSON coach targets are plans, never completed workouts.
const sessions = {UA:['icp','lpd','csr','pdf','clr','ezc','sbp'],LA:['hack','llc','lext','calf','crunch'],UB:['csr','icp','lpd','fcp','clr','crf','mpc','tri'],LB:['rdl','lp','hip','hkr','rez','dwe']};
const decisions = ['increase','maintain','reduce','establish','review'];
export function validateCoachTargets(data) {
  if (!data || data.app !== 'BETTER 90' || data.schema !== 1 || !Number.isInteger(data.cycle) || data.cycle < 1 || !Array.isArray(data.targets)) throw new Error('Invalid coach target file');
  const seen = new Set();
  for (const t of data.targets) {
    const id = `${t.workout}:${t.exercise}`;
    if (!sessions[t.workout]?.includes(t.exercise) || seen.has(id) || !Number.isFinite(t.weight) || t.weight < 0 || typeof t.loading !== 'string' || !t.loading.trim() || !Number.isInteger(t.repsMin) || !Number.isInteger(t.repsMax) || t.repsMin < 1 || t.repsMax < t.repsMin || !decisions.includes(t.decision) || typeof t.explanation !== 'string' || t.explanation.length > 500) throw new Error('Invalid or duplicate coach target');
    if (t.setTargets != null && (!Array.isArray(t.setTargets) || t.setTargets.some(s => !Number.isInteger(s.set) || s.set < 1 || !Number.isInteger(s.repsMin) || !Number.isInteger(s.repsMax) || s.repsMin < 1 || s.repsMax < s.repsMin))) throw new Error('Invalid set targets');
    seen.add(id);
  }
  return structuredClone(data);
}
