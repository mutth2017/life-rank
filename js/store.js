// ที่เก็บข้อมูล: เครื่องนี้ (IndexedDB) เป็นหลัก แล้วซิงก์กับ Supabase เมื่อล็อกอิน
// เหตุการณ์เพิ่มได้อย่างเดียว ไม่แก้ไม่ลบ จึงรวมข้อมูลจากหลายเครื่องได้โดยไม่ทับกัน
const cfg = globalThis.LIFE_RANK_CONFIG || {};
const base = (cfg.url || "").trim().replace(/\/+$/, ""), key = (cfg.key || "").trim();
export const cloudReady = /^https?:\/\//.test(base) && !!key;
export const state = { events: [], packs: [], session: null, live: null, sync: "local", error: "", lastSync: 0, storage: true };
let db, onChange = () => {};
export const subscribe = f => { onChange = f; };

const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const all = s => wrap(db.transaction(s).objectStore(s).getAll());
const write = (s, items) => new Promise((ok, no) => {
  const t = db.transaction(s, "readwrite"), o = t.objectStore(s);
  for (const x of items) o.put(x);
  t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
});
const kvGet = async k => (await wrap(db.transaction("kv").objectStore("kv").get(k)))?.v;
const kvSet = (k, v) => write("kv", [{ k, v }]);

export async function open() {
  const r = indexedDB.open(globalThis.LIFE_RANK_DB || "life-rank", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("events", { keyPath: "id" }); r.result.createObjectStore("packs", { keyPath: ["id", "rev"] }); r.result.createObjectStore("kv", { keyPath: "k" }); };
  db = await wrap(r);
  state.events = await all("events"); state.packs = await all("packs");
  state.session = await kvGet("session") || null; state.live = await kvGet("live") || null; state.lastSync = await kvGet("lastSync") || 0;
  navigator.storage?.persist?.().catch(() => {});
}
export async function add(type, data = {}) {
  const last = state.events.reduce((a, e) => Math.max(a, e.t), 0);
  const e = { ...data, id: crypto.randomUUID(), t: Math.max(Date.now(), Math.min(last + 1, Date.now() + 1000)), type };
  await write("events", [e]);
  state.events.push(e); syncSoon();
  return e;
}
export const setLive = async v => { await kvSet("live", v); state.live = v; };
export async function addPack(d) {
  const p = { id: d.id, rev: d.rev, t: Date.now(), data: d };
  await write("packs", [p]); state.packs.push(p); syncSoon();
}
export const localOnly = () => !state.session;

// ---------- สำรองเป็นไฟล์ ----------
export const backup = () => JSON.stringify({ format: "life-rank-backup", version: 1, savedAt: new Date().toISOString(), events: state.events.map(({ synced, ...e }) => e), packs: state.packs.map(({ synced, ...p }) => p) });
const goodEvent = e => e && typeof e.id === "string" && Number.isFinite(e.t) && typeof e.type === "string";
export async function restore(d) {
  if (d?.format !== "life-rank-backup" || !Array.isArray(d.events) || !Array.isArray(d.packs) || !d.events.every(goodEvent) || !d.packs.every(p => p?.id && p.rev && p.data)) throw new Error("ไฟล์สำรองไม่ถูกต้อง ไม่มีอะไรถูกเปลี่ยน");
  const have = new Set(state.events.map(e => e.id)), packs = new Set(state.packs.map(p => p.id + "|" + p.rev));
  const ev = d.events.filter(e => !have.has(e.id)), pk = d.packs.filter(p => !packs.has(p.id + "|" + p.rev));
  await write("events", ev); await write("packs", pk);
  state.events.push(...ev); state.packs.push(...pk); syncSoon();
  return { events: ev.length, packs: pk.length };
}

// ---------- ล็อกอินและซิงก์ ----------
class AuthError extends Error {}
async function token(grant, body) {
  const r = await fetch(`${base}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 400 || r.status === 401 || r.status === 403) throw new AuthError("อีเมลหรือรหัสผ่านไม่ถูกต้อง"); throw new Error("ระบบล็อกอินไม่ตอบ (" + r.status + ")"); }
  const s = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + j.expires_in * 1000, email: j.user?.email, uid: j.user?.id };
  await kvSet("session", s); state.session = s;
  return s;
}
export async function login(email, password) {
  const owner = await kvGet("owner");
  const s = await token("password", { email: email.trim(), password });
  if (owner && owner !== s.uid) { state.session = null; await kvSet("session", null); throw new Error("เครื่องนี้มีข้อมูลของอีกบัญชีอยู่ จึงไม่รวมให้"); }
  await kvSet("owner", s.uid);
  return sync();
}
export async function logout() { state.session = null; await kvSet("session", null); state.sync = "local"; onChange(); }
async function api(path, opt = {}) {
  if (state.session.exp < Date.now() + 60000) await token("refresh_token", { refresh_token: state.session.refresh });
  const r = await fetch(`${base}/rest/v1/${path}`, { ...opt, headers: { apikey: key, Authorization: "Bearer " + state.session.access, "Content-Type": "application/json", ...opt.headers } });
  if (!r.ok) throw new Error(`ที่เก็บออนไลน์ตอบ ${r.status}: ${(await r.text()).slice(0, 140)}`);
  return r.status === 201 || r.status === 204 ? null : r.json();
}
let running = null, again = false, timer;
const syncSoon = () => { clearTimeout(timer); timer = setTimeout(sync, 600); };
export function sync() {
  if (!cloudReady || !state.session) { state.sync = "local"; return Promise.resolve(); }
  if (running) { again = true; return running; }
  running = (async () => {
    state.sync = "busy"; onChange();
    try {
      const up = state.events.filter(e => !e.synced);
      for (let i = 0; i < up.length; i += 200) {
        const part = up.slice(i, i + 200);
        await api("events?on_conflict=user_id,id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(part.map(({ synced, id, t, type, ...data }) => ({ id, t, type, data }))) });
        part.forEach(e => { e.synced = 1; }); await write("events", part);
      }
      for (const p of state.packs.filter(p => !p.synced)) {
        await api("packs?on_conflict=user_id,id,rev", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ id: p.id, rev: p.rev, t: p.t, data: p.data }) });
        p.synced = 1; await write("packs", [p]);
      }
      let cur = await kvGet("cursor") || 0;
      const have = new Set(state.events.map(e => e.id));
      for (;;) {
        const rows = await api(`events?select=seq,id,t,type,data&seq=gt.${cur}&order=seq.asc&limit=500`);
        const fresh = rows.filter(r => !have.has(r.id)).map(r => ({ ...r.data, id: r.id, t: r.t, type: r.type, synced: 1 }));
        await write("events", fresh); state.events.push(...fresh); fresh.forEach(e => have.add(e.id));
        if (rows.length) { cur = rows.at(-1).seq; await kvSet("cursor", cur); }
        if (rows.length < 500) break;
      }
      const mine = new Set(state.packs.map(p => p.id + "|" + p.rev));
      for (const r of await api("packs?select=id,rev")) if (!mine.has(r.id + "|" + r.rev)) {
        const [p] = await api(`packs?select=id,rev,t,data&id=eq.${encodeURIComponent(r.id)}&rev=eq.${r.rev}`);
        p.synced = 1; await write("packs", [p]); state.packs.push(p);
      }
      state.sync = "ok"; state.error = ""; state.lastSync = Date.now(); await kvSet("lastSync", state.lastSync);
    } catch (e) {
      if (e instanceof AuthError) { state.session = null; await kvSet("session", null); state.sync = "local"; state.error = "การล็อกอินหมดอายุ ล็อกอินใหม่อีกครั้ง ข้อมูลในเครื่องยังอยู่ครบ"; }
      else { state.sync = "off"; state.error = navigator.onLine === false || e instanceof TypeError ? "ยังไม่มีอินเทอร์เน็ต จะซิงก์ให้เมื่อต่อได้" : e.message; }
    }
    running = null; onChange();
    if (again) { again = false; return sync(); }
  })();
  return running;
}
