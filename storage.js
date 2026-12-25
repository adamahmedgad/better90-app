import { migrateLegacyState } from './v2-migration.js';
import { validBackup } from './legacy-logic.js';
import { validateCoachTargets } from './coach-targets.js';

// The original PROJECT 90 object is kept untouched under its original key.
// The new app commits its own state under a separate key in the same database.
const DB = 'project90';
const KEY = 'better90-v2';
let database;
let pending = Promise.resolve();
let observed = null;
let conflicted = false;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('state')) request.result.createObjectStore('state');
      if (!request.result.objectStoreNames.contains('photos')) request.result.createObjectStore('photos');
    };
    request.onblocked = () => reject(new Error('Close other PROJECT 90 tabs and reopen Better 90.'));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
  });
}

function get(key) {
  return new Promise((resolve, reject) => {
    const request = database.transaction('state').objectStore('state').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function put(key, value) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('state', 'readwrite');
    tx.objectStore('state').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error || new Error('Unable to save'));
  });
}

export async function initialize() {
  database = await open();
  const saved = await get(KEY);
  if (saved) {
    observed=JSON.stringify(saved);
    if (saved.photos && typeof saved.photos === 'object') await recoverLegacyPhotos(saved.photos);
    saved.photos = await readPhotos(); return saved;
  }
  const photos = await readPhotos();
  if (Object.keys(photos).length) return {photos};
  // A new Better 90 installation starts fresh; legacy records remain untouched.
  return null;
}

async function recoverLegacyPhotos(photos) {
  const items=[];
  for(const [key,value] of Object.entries(photos)) {
    if(!/^[a-zA-Z0-9:_-]{1,80}$/.test(key) || typeof value!=='string')continue;
    const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]*={0,2})$/.exec(value);
    if(!match || match[2].length>7000000)continue;
    try {const binary=atob(match[2]);items.push([key,new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:match[1]})]);} catch (_) {}
  }
  if(!items.length)return;
  await new Promise((resolve,reject)=>{const tx=database.transaction('photos','readwrite'),store=tx.objectStore('photos');
    for(const [key,blob] of items){const request=store.get(key);request.onsuccess=()=>{if(request.result===undefined)store.put(blob,key);};}
    tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});
}

export function save(state) {
  const snapshot = structuredClone(state);
  delete snapshot.photos;
  pending = pending.catch(() => {}).then(() => commit(snapshot));
  return pending;
}

function commit(snapshot, decoded=null, isRestore=false) {
  if(conflicted) return Promise.reject(new Error('Data changed in another app window. Reopen the app before making more changes.'));
  return new Promise((resolve,reject)=>{
    const tx=database.transaction(decoded?['state','photos']:['state'],'readwrite');
    const store=tx.objectStore('state'), request=store.get(KEY);let conflict=false;
    request.onsuccess=()=>{
      const current=request.result===undefined?null:JSON.stringify(request.result);
      if(current!==observed){conflict=true;conflicted=true;tx.abort();return;}
      if(isRestore && request.result!==undefined)store.put(request.result,'better90-restore-rollback');
      store.put(snapshot,KEY);
      if(decoded)for(const [key,blob] of Object.entries(decoded)){const photos=tx.objectStore('photos'),q=photos.get(key);q.onsuccess=()=>{if(q.result===undefined)photos.put(blob,key);};}
    };
    tx.oncomplete=()=>{observed=JSON.stringify(snapshot);resolve();};
    tx.onerror=tx.onabort=()=>reject(new Error(conflict?'Data changed in another app window. Reopen the app before making more changes.':(tx.error?.message||'Storage failed')));
  });
}

export function savePhoto(id, blob) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('photos', 'readwrite');
    tx.objectStore('photos').put(blob, id);
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('Unable to save photo'));
  });
}

function readPhotos() {
  return new Promise((resolve, reject) => {
    const photos = {};
    const tx = database.transaction('photos');
    const request = tx.objectStore('photos').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) { photos[cursor.key] = URL.createObjectURL(cursor.value); cursor.continue(); }
    };
    tx.oncomplete = () => resolve(photos);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export async function exportPhotos() {
  const blobs = await new Promise((resolve, reject) => {
    const result={}; const tx=database.transaction('photos'); const request=tx.objectStore('photos').openCursor();
    request.onsuccess=()=>{const cursor=request.result;if(cursor){result[cursor.key]=cursor.value;cursor.continue();}};
    tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error);
  });
  const result={};
  for(const [key,blob] of Object.entries(blobs)) {
    if (!(blob instanceof Blob)) throw new Error('An existing equipment photo could not be exported.');
    const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    result[key]={type:blob.type || 'image/jpeg',data:btoa(binary)};
  }
  return result;
}

export async function exportRestoreRollback(){const state=await get('better90-restore-rollback');if(!state)return null;return {app:'PROJECT 90',schema:3,exportedAt:new Date().toISOString(),state,photos:await exportPhotos()};}

function decodePhotos(photos) {
  if (!isObj(photos) || Object.keys(photos).length > 100) throw new Error('Invalid photo backup');
  const result={};let total=0;
  for(const [key,item] of Object.entries(photos)) {
    if(!/^[a-zA-Z0-9:_-]{1,80}$/.test(key) || !isObj(item) || !/^image\/(jpeg|png|webp)$/.test(item.type) || typeof item.data!=='string' || item.data.length>7000000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data)) throw new Error('Invalid photo backup');
    const binary=atob(item.data);total+=binary.length;if(total>25000000)throw new Error('Photo backup is too large');
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));result[key]=new Blob([bytes],{type:item.type});
  }
  return result;
}

export async function restore(state, photos) {
  const decoded = photos === undefined ? null : decodePhotos(photos);
  const snapshot=structuredClone(state);delete snapshot.photos;
  await pending.catch(()=>{});
  await commit(snapshot,decoded,true);
  return readPhotos();
}

const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const finite = n => typeof n === 'number' && Number.isFinite(n);
const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));
const order = ['UA','LA','UB','LB'];
export function parseBackup(input) {
  if(input?.schema===3){
    if(input.app!=='PROJECT 90' || !isObj(input.state) || typeof input.state.demo!=='boolean')throw new Error('Invalid backup state');
    const state=input.state;
    for(const [key,demo] of [['dsReal',false],['dsDemo',true]]){
      const d=state[key];if(!isObj(d))throw new Error('Invalid backup data');
      parseBackup({app:'PROJECT 90',schema:2,demo,settings:{startDate:d.start,phase:d.phase,next:d.next,exerciseSetup:d.cfg||{},cycle:d.cycle,coachTargets:d.coachTargets},workouts:d.history,activities:d.acts});
    }
    if(state.wk!=null){const w=state.wk;
      if(!isObj(w)||!order.includes(w.sid)||!finite(w.start)||!Number.isInteger(w.i)||w.i<0||!Array.isArray(w.ex)||w.i>=w.ex.length)throw new Error('Invalid active workout');
      parseBackup({app:'PROJECT 90',schema:2,demo:state.demo,settings:{startDate:state.dsReal.start,phase:0,next:'UA',exerciseSetup:{}},workouts:[{id:'active',sid:w.sid,date:'2026-01-01',dur:0,ex:w.ex,demo:state.demo}],activities:[]});
    }
    if(state.rest!=null&&(!isObj(state.rest)||!finite(state.rest.end)||!(state.rest.paused===null || finite(state.rest.paused))))throw new Error('Invalid rest timer');
    if(input.photos!==undefined)decodePhotos(input.photos);
    return structuredClone(input);
  }
  if (input?.schema === 1) {
    if (!validBackup(input)) throw new Error('Invalid version 1 backup.');
    const converted = migrateLegacyState(input.data);
    return {app:'PROJECT 90', schema:2, demo:false, settings:{startDate:converted.data.start,
      phase:converted.data.phase, next:converted.data.next, exerciseSetup:converted.data.cfg},
      workouts:converted.data.history, activities:converted.data.acts};
  }
  if (!isObj(input) || input.app !== 'PROJECT 90' || input.schema !== 2 || typeof input.demo !== 'boolean' ||
      !isObj(input.settings) || !date(input.settings.startDate) || !Number.isInteger(input.settings.phase) ||
      input.settings.phase < 0 || input.settings.phase > 2 || !order.includes(input.settings.next) ||
      !isObj(input.settings.exerciseSetup) || !Array.isArray(input.workouts) || !Array.isArray(input.activities)) {
    throw new Error('Invalid version 2 backup.');
  }
  const ids = new Set();
  if (input.photos !== undefined) decodePhotos(input.photos);
  if (input.settings.cycle != null && (!Number.isInteger(input.settings.cycle) || input.settings.cycle < 1)) throw new Error('Invalid cycle');
  if (input.settings.coachTargets != null) validateCoachTargets(input.settings.coachTargets);
  for (const w of input.workouts) {
    if (!isObj(w) || typeof w.id !== 'string' || !w.id || ids.has(w.id) || !order.includes(w.sid) ||
        !date(w.date) || !(w.dur === null || (finite(w.dur) && w.dur >= 0)) || !Array.isArray(w.ex) || !w.ex.length ||
        (w.demo === true) !== input.demo) throw new Error('Invalid workout in backup.');
    ids.add(w.id);
    if (w.cardio != null && (!isObj(w.cardio) || !['completed','skipped'].includes(w.cardio.status) || (w.cardio.status === 'completed' && (!['Incline treadmill','Treadmill','StairMaster','Walking','Other','Boxing'].includes(w.cardio.activity) || !finite(w.cardio.minutes) || w.cardio.minutes < 0 || w.cardio.minutes > 1440)))) throw new Error('Invalid cardio in backup.');
    for (const e of w.ex) {
      const p = e?.rx;
      if (!isObj(e) || typeof e.id !== 'string' || !isObj(p) || p.id !== e.id ||
          !Number.isInteger(p.sets) || p.sets < 1 || p.sets > 20 || !Number.isInteger(p.lo) ||
          !Number.isInteger(p.hi) || p.lo < 1 || p.hi < p.lo || !finite(p.rest) || p.rest < 0 ||
          !Array.isArray(e.sets) || e.sets.length !== p.sets) throw new Error('Invalid exercise in backup.');
      if (e.substitution != null && (!isObj(e.substitution) || typeof e.substitution.name !== 'string' || !e.substitution.name.trim() || e.substitution.name.length > 120 || typeof e.substitution.reason !== 'string')) throw new Error('Invalid substitution in backup.');
      for (const s of e.sets) {
        if (!isObj(s) || typeof s.done !== 'boolean' || typeof s.skip !== 'boolean' || (s.done && s.skip) ||
          !(s.w == null || (finite(s.w) && s.w >= 0)) || !(s.r == null || (Number.isInteger(s.r) && s.r > 0)) ||
          !(s.rir == null || (Number.isInteger(s.rir) && s.rir >= 0 && s.rir <= 4)) ||
          (s.done && (s.w == null || s.r == null))) throw new Error('Invalid set in backup.');
        if (s.performedAs != null && (typeof s.performedAs !== 'string' || s.performedAs.length > 120)) throw new Error('Invalid performed exercise in backup.');
        if (s.drops != null && (!s.done || !Array.isArray(s.drops) || s.drops.some(d => !isObj(d) || !finite(d.w) || d.w < 0 || !Number.isInteger(d.r) || d.r < 1 || !(d.rir == null || (Number.isInteger(d.rir) && d.rir >= 0 && d.rir <= 4))))) throw new Error('Invalid drops in backup.');
      }
    }
  }
  if (input.activities.some(a => !isObj(a) || typeof a.type !== 'string' || !date(a.date))) throw new Error('Invalid activity in backup.');
  return structuredClone(input);
}
