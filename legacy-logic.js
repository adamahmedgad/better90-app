export function recommendation(item, previous, discomfort=false, increment=null){
 if(discomfort || previous?.sets?.some(s=>s.discomfort)) return 'Discomfort reported. Stop or modify the painful movement; seek coach review if repeated. Persistent or significant pain should be assessed by a healthcare professional.';
 if(!previous) return 'Establish a starting weight that leaves 2–3 reps in reserve.';
 const sets=previous.sets.filter(s=>s.status==='done');
 if(sets.length<previous.prescription.sets) return 'Insufficient data: fewer working sets were completed than prescribed.';
 if(!sets.every(s=>s.weight===sets[0].weight && s.load===sets[0].load)) return 'Maintain weight or review the data: loading differed across sets.';
 if(sets.every(s=>s.reps>=previous.prescription.repHi && s.rir>=previous.prescription.rirMin)) return Number(increment)>0 ? `Ready to increase by ${increment} kg, if the setup remains consistent.` : 'Ready to increase — use the smallest available increment.';
 if(sets.filter(s=>s.reps<previous.prescription.repLo).length>=2) return 'Consider reducing weight or reviewing recovery.';
 if(sets.some(s=>s.rir===0)) return 'Maintain weight and review effort.';
 return 'Maintain weight and aim to improve repetitions.';
}
export function localDate(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T12:00:00'));
const num=x=>typeof x==='number'&&Number.isFinite(x);
const loads=['stack','cable','side','db','bar','bw','arm','assisted'];
function validSet(s){return obj(s)&&typeof s.id==='string'&&['pending','done','skipped'].includes(s.status)&&loads.includes(s.load)&&(s.weight===null||(num(s.weight)&&s.weight>=0))&&(s.reps===null||(Number.isInteger(s.reps)&&s.reps>0))&&(s.rir===null||(Number.isInteger(s.rir)&&s.rir>=0&&s.rir<=4))&&typeof s.discomfort==='string'&&(s.status!=='done'||(s.reps!==null&&s.rir!==null&&(s.load==='bw'||s.weight!==null)))}
function validSession(s,active=false){return obj(s)&&typeof s.id==='string'&&s.id.length>0&&typeof s.sid==='string'&&typeof s.title==='string'&&date(s.date)&&num(s.startedAt)&&(active?s.status==='active':(['completed','shortened'].includes(s.status)&&num(s.endedAt)))&&typeof s.notes==='string'&&Array.isArray(s.exercises)&&s.exercises.length>0&&s.exercises.every(e=>obj(e)&&typeof e.name==='string'&&typeof e.signature==='string'&&obj(e.prescription)&&typeof e.prescription.exerciseId==='string'&&Number.isInteger(e.prescription.sets)&&e.prescription.sets>0&&Number.isInteger(e.prescription.repLo)&&Number.isInteger(e.prescription.repHi)&&e.prescription.repLo>0&&e.prescription.repHi>=e.prescription.repLo&&num(e.prescription.restSec)&&e.prescription.restSec>=0&&num(e.prescription.rirMin)&&Array.isArray(e.sets)&&e.sets.length===e.prescription.sets&&e.sets.every(validSet));}
export function validBackup(x){
 if(!obj(x)||x.app!=='PROJECT 90'||x.schema!==1||!obj(x.data))return false;const d=x.data,s=d.settings;
 if(!Array.isArray(d.sessions)||!Array.isArray(d.activities)||!obj(s)||!date(s.startDate)||!obj(s.schedule)||!['UA','LA','UB','LB'].every(k=>Number.isInteger(s.schedule[k])&&s.schedule[k]>=0&&s.schedule[k]<=6)||!obj(s.moves)||!Object.values(s.moves).every(date)||!obj(s.setup)||!(s.lastBackup===null||num(s.lastBackup)))return false;
 if(!(s.phases===undefined||(Array.isArray(s.phases)&&s.phases.every(p=>obj(p)&&typeof p.name==='string'&&date(p.start)&&date(p.end)&&p.start<=p.end))))return false;
 if(!(s.prescriptions===undefined||(obj(s.prescriptions)&&Object.values(s.prescriptions).every(t=>obj(t)&&Object.values(t).every(p=>obj(p)&&Number.isInteger(p.sets)&&p.sets>0&&p.sets<=10&&Number.isInteger(p.repLo)&&p.repLo>0&&Number.isInteger(p.repHi)&&p.repHi>=p.repLo&&Number.isInteger(p.restSec)&&p.restSec>=0)))))return false;
 if(!Object.values(s.setup).every(c=>obj(c)&&(c.load===undefined||loads.includes(c.load))&&['seat','handle','cable','notes'].every(k=>c[k]===undefined||typeof c[k]==='string')&&(c.increment===undefined||c.increment===''||(Number.isFinite(Number(c.increment))&&Number(c.increment)>0))))return false;
 if(!d.sessions.every(v=>validSession(v))||!(d.active===null||validSession(d.active,true)))return false;
 const ids=d.sessions.map(v=>v.id);if(d.active)ids.push(d.active.id);if(new Set(ids).size!==ids.length)return false;
 if(!d.activities.every(a=>obj(a)&&typeof a.id==='string'&&['Padel','Tennis'].includes(a.type)&&num(a.duration)&&a.duration>0&&['Easy','Moderate','Hard'].includes(a.intensity)&&typeof a.date==='string'&&!Number.isNaN(Date.parse(a.date))))return false;
 if(!(d.timer===null||(obj(d.timer)&&num(d.timer.end)&&(d.timer.paused===null||(num(d.timer.paused)&&d.timer.paused>=0)))))return false;
 return true;
}
