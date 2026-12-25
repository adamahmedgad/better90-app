// Explicit recovery from a user-selected file; never fetch or bundle personal data.
export function mergeRecovery(data, record, template, exercises) {
  if (!record || !String(record.format||'').startsWith('BETTER90 manual recovery record') || record.session_code !== 'UA' || !/^\d{4}-\d{2}-\d{2}$/.test(record.session_date||'') || !Number.isInteger(record.cycle) || record.cycle<1 || !Array.isArray(record.exercises)) throw new Error('This is not a supported Upper A recovery file.');
  const history=data.history || [], id='recovery-UA-'+record.session_date;
  if (history.some(h => h.id===id || (h.sid==='UA' && h.date===record.session_date))) return {data,alreadyPresent:true};
  if(record.exercises.length!==template.length)throw new Error('The exercise list is incomplete.');
  const ex=template.map((rx,i)=>{const item=record.exercises[i];if(!item||item.equipment_id!==exercises[rx.id].m||!Array.isArray(item.sets)||item.sets.length!==rx.sets)throw new Error('Exercise or set counts do not match the prescription.');
    const sets=item.sets.map(s=>{if(!Number.isFinite(s.weight)||s.weight<0||!Number.isInteger(s.reps)||s.reps<1||!['Easy','Challenging','Failure'].includes(s.effort))throw new Error('Invalid recovered set.');return {w:s.weight,r:s.reps,rir:null,effort:s.effort,done:true,skip:false,...(s.drops?{drops:s.drops.map(d=>{if(!Number.isFinite(d.weight)||d.weight<0||!Number.isInteger(d.reps)||d.reps<1||!['Easy','Challenging','Failure'].includes(d.effort))throw new Error('Invalid recovered drop.');return {w:d.weight,r:d.reps,rir:null,effort:d.effort}})}:{})};});return {id:rx.id,rx:{...rx},sets,pain:false};});
  const recovered={id,sid:'UA',date:record.session_date,dur:null,ex,notes:'',short:false,demo:false,cardio:null,cycle:record.cycle,recovered:true,cardioReported:!!record.cardio?.completed_reported_by_user};
  const cycles=(data.cycleHistory||[]).map(c=>{if(c.number!==record.cycle||c.slots?.UA?.status!=='skipped')return c;const slots={...c.slots,UA:{status:'completed',reason:'Recovered from user-provided record',previousStatus:c.slots.UA}};return {...c,slots,fullyCompleted:Object.values(slots).every(s=>s.status==='completed')};});
  return {data:{...data,history:[...history,recovered].sort((a,b)=>a.date.localeCompare(b.date)),cycleHistory:cycles},alreadyPresent:false};
}
