const key = value => String(value ?? '').trim().toLowerCase();
function matches(s,session,exerciseId,equipment,loading,seat,confirmed,reviews){
 const stored=s.context;const review=reviews?.[session.id+':'+exerciseId];
 const c=stored||(review?.decision==='same'?review.context:null);
 return !!(confirmed && c && key(c.exerciseId)===key(exerciseId) && key(c.equipmentId)===key(equipment) && key(c.loading)===key(loading) && key(c.seat)===key(seat));
}
export function pendingComparison({history=[],exerciseId,reviews={}}){
 for(const session of [...history].reverse())for(const e of session.ex||[]){if(e.id!==exerciseId||reviews[session.id+':'+exerciseId])continue;const s=(e.sets||[]).find(x=>x.done&&!x.performedAs&&!x.context&&Number.isFinite(x.w)&&Number.isInteger(x.r));if(s)return {sessionId:session.id,date:session.date,w:s.w,r:s.r};}return null;
}
export function performances({history=[],exerciseId,equipment,loading,seat,confirmed=false,setNumber,reviews={}}){
 if(!confirmed)return [];
 const rows=[];
 for(const session of history)for(const e of session.ex||[]){const s=e.id===exerciseId?e.sets?.[setNumber-1]:null,c=s?.context;
   if(s?.done&&!s.performedAs&&Number.isFinite(s.w)&&Number.isInteger(s.r)&&matches(s,session,exerciseId,equipment,loading,seat,confirmed,reviews))rows.push({date:session.date,w:s.w,r:s.r,cycle:session.cycle||null});}
 return rows.slice(-5);
}
// Older records lacking setup context remain references, never silent matches.
export function target({history=[], exerciseId, equipment, loading, seat, confirmed=false, weight, setNumber, prescription, pain=false, earlierSets=[],increment=null,reviews={}}) {
  const fallback={state:'Establish baseline',reps:`${prescription.lo}–${prescription.hi}`,weight:null,explanation:'Confirm equipment setup to establish comparable history.',estimated:false};
  if(pain)return {...fallback,state:'Review required',explanation:'Review discomfort before progressing.'};
  let reference=null;const candidates=[];
  for(const session of [...history].reverse())for(const e of session.ex||[]){
    if(e.id!==exerciseId)continue;
    const s=e.sets?.[setNumber-1];if(!s?.done||s.performedAs||!Number.isFinite(Number(s.w))||!Number.isInteger(s.r))continue;
    if(!reference)reference=s;
    if(matches(s,session,exerciseId,equipment,loading,seat,confirmed,reviews))candidates.push({set:s,exercise:e,session});
  }
  if(!candidates.length)return {...fallback,explanation:reference?'Last recorded: '+reference.w+' kg × '+reference.r+'. Equipment comparability is unconfirmed.':'No comparable history yet.'};
  const selected=weight===''||weight==null?candidates[0].set.w:Number(weight);
  const found=candidates.find(x=>Number(x.set.w)===Number(selected));
  if(!found)return {...fallback,weight:candidates[0].set.w,explanation:'Last comparable set: '+candidates[0].set.w+' kg × '+candidates[0].set.r+'. No matching set at the selected weight.'};
  const last=found.set,previous=earlierSets.filter(s=>s.done&&Number(s.w)===selected&&Number.isInteger(s.r));
  const cap=previous.length?Math.min(...previous.map(s=>s.r)):Infinity;
  const limit=last.effort==='Failure'||last.rir===0;const next=Math.min(prescription.hi,last.r+(limit?0:1),cap), low=candidates.filter(x=>Number(x.set.w)===Number(selected)).slice(0,2).length===2 && candidates.filter(x=>Number(x.set.w)===Number(selected)).slice(0,2).every(x=>x.set.r<prescription.lo);
  const all=found.exercise.sets,rx=found.exercise.rx||{},ready=Number(increment)>0&&Number.isInteger(rx.sets)&&all.length===rx.sets&&all.every(s=>s.done&&!s.performedAs&&Number(s.w)===selected&&s.r>=rx.hi&&s.rir!=null&&s.rir>=2&&matches(s,found.session,exerciseId,equipment,loading,seat,confirmed,reviews));
  const action=low?'Reduce weight if necessary':limit?'Recovery adjustment':ready?'Ready to increase':last.r<prescription.hi?'Build repetitions':'Maintain weight';
  return {weight:selected,state:action,reps:next>last.r?last.r+'–'+next:String(next),estimated:true,explanation:`Last comparable: ${selected} kg × ${last.r}. ${low?'Consider reducing weight.':limit?'Prioritize recovery and technique.':ready?'Consider the configured '+increment+' kg increment.':last.r>=prescription.hi?'Maintain control at the top of the range.':'Build controlled repetitions.'}`};
}

