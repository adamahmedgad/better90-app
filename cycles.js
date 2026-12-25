export const ORDER=['UA','LA','UB','LB'];
export function resolveSlot(cycle,sid,status,reason=''){
 if(!cycle||!Number.isInteger(cycle.number)||cycle.number<1||!ORDER.includes(sid)||!['completed','shortened','skipped'].includes(status)||!cycle.slots||!ORDER.every(k=>['pending','completed','shortened','skipped'].includes(cycle.slots[k]?.status)))throw new Error('Invalid cycle state');
 if(cycle.slots[sid].status!=='pending')throw new Error('This workout slot is already resolved');
 const next=structuredClone(cycle);next.slots[sid]={status,reason:status==='skipped'?String(reason).slice(0,200):''};
 if(ORDER.every(k=>next.slots[k].status!=='pending'))return {cycle:{number:next.number+1,slots:pendingSlots()},finished:{number:next.number,slots:next.slots,fullyCompleted:ORDER.every(k=>next.slots[k].status==='completed')}};
 return {cycle:next,finished:null};
}
export function pendingSlots(){return Object.fromEntries(ORDER.map(x=>[x,{status:'pending'}]));}
