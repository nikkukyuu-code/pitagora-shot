import { API_BASE } from './config.js';
const LS = 'pitagora.rank.v1';
function lget() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
function lset(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { } }
export function mine() { try { return new Set(JSON.parse(localStorage.getItem('pitagora.mypids')) || []); } catch (e) { return new Set(); } }
export function newId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
async function api(path, opt) {
  const c = new AbortController(), to = setTimeout(() => c.abort(), 5000);
  try {
    const r = await fetch(API_BASE + path, Object.assign({ signal: c.signal }, opt));
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.json();
  } finally { clearTimeout(to); }
}
// returns { entries:[{id,name,score}], online:boolean }
export async function fetchList(hole) {
  const local = (lget()[hole] || []).slice();
  if (API_BASE) {
    try { const j = await api('/api/rank?hole=' + hole); return { entries: j.entries || [], online: true }; } catch (e) { }
  }
  return { entries: local, online: false };
}
export async function submit(hole, entry) { // upsert by id
  const o = lget(); const arr = o[hole] || [];
  const i = arr.findIndex(e => e.id === entry.id);
  const rec = { id: entry.id, name: entry.name, score: entry.score, t: Date.now() };
  if (i >= 0) arr[i] = rec; else arr.push(rec);
  arr.sort((a, b) => b.score - a.score); o[hole] = arr.slice(0, 200); lset(o);
  if (API_BASE) {
    try {
      const j = await api('/api/rank', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hole, id: rec.id, name: rec.name, score: rec.score }) });
      if (j && j.pid) { const m = mine(); m.add(j.pid); localStorage.setItem('pitagora.mypids', JSON.stringify([...m].slice(-300))); }
      return true;
    } catch (e) { return false; }
  }
  return false;
}
// dense ranking as seen in the video (635, 635 are both 24th, the next is 25th)
export function rankRows(entries, meId) { // meId: a single id or a Set of ids
  const isMe = id => meId instanceof Set ? meId.has(id) : id === meId;
  const rows = entries.slice().sort((a, b) => b.score - a.score);
  let rank = 0, prev = null, myRank = null;
  rows.forEach(r => { if (r.score !== prev) { rank++; prev = r.score; } r.rank = rank; if (isMe(r.id) && myRank == null) myRank = rank; r.me = isMe(r.id); });
  return { rows, myRank };
}
