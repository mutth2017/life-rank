// ที่เก็บข้อมูล: เครื่องนี้ (IndexedDB) เป็นหลัก แล้วซิงก์กับ Supabase เมื่อล็อกอิน
// เหตุการณ์เพิ่มได้อย่างเดียว ไม่แก้ไม่ลบ จึงรวมข้อมูลจากหลายเครื่องได้โดยไม่ทับกัน
const cfg = globalThis.LIFE_RANK_CONFIG || {};
const base = (cfg.url || "").trim().replace(/\/+$/, ""), key = (cfg.key || "").trim();
export const cloudReady = /^https?:\/\//.test(base) && !!key;
export const state = { events: [], packs: [], session: null, live: null, sync: "local", error: "", lastSync: 0, storage: true, skip: false, fresh: [], role: null, google: false };
let db, onChange = () => {};
export const subscribe = f => { onChange = f; };

const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const all = s => wrap(db.transaction(s).objectStore(s).getAll());
const write = (s, items) => new Promise((ok, no) => {
  const t = db.transaction(s, "readwrite"), o = t.objectStore(s);
  for (const x of items) o.put(x);
  t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
});
const drop = (s, keys) => new Promise((ok, no) => { const t = db.transaction(s, "readwrite"); keys.forEach(k => t.objectStore(s).delete(k)); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
const kvGet = async k => (await wrap(db.transaction("kv").objectStore("kv").get(k)))?.v;
const kvSet = (k, v) => write("kv", [{ k, v }]);

export async function open() {
  const r = indexedDB.open(globalThis.LIFE_RANK_DB || "life-rank", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("events", { keyPath: "id" }); r.result.createObjectStore("packs", { keyPath: ["id", "rev"] }); r.result.createObjectStore("kv", { keyPath: "k" }); };
  db = await wrap(r);
  state.events = await all("events"); state.packs = await all("packs");
  state.session = await kvGet("session") || null; state.live = await kvGet("live") || null; state.lastSync = await kvGet("lastSync") || 0; state.skip = !!await kvGet("skipLogin"); state.role = await kvGet("role") || null;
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
const authCall = async (path, body, access, method = "POST") => {
  const r = await fetch(`${base}/auth/v1/${path}`, { method, headers: { apikey: key, "Content-Type": "application/json", ...(access ? { Authorization: "Bearer " + access } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
    .catch(() => { throw new TypeError("ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง"); });
  return [r, await r.json().catch(() => ({}))];
};
const toSession = j => ({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + j.expires_in * 1000, email: j.user?.email, uid: j.user?.id });
const keep = async s => { await kvSet("session", s); state.session = s; return s; };
async function token(grant, body) {
  const wrong = grant === "password" ? "ไอดีหรือรหัสผ่านไม่ถูกต้อง ถ้ายังไม่มีไอดี กด “สมัครไอดีใหม่” ข้างล่าง" : "การล็อกอินหมดอายุ ล็อกอินใหม่อีกครั้ง";
  const [r, j] = await authCall(`token?grant_type=${grant}`, body);
  if (!r.ok) { if (r.status === 400 || r.status === 401 || r.status === 403) throw new AuthError(wrong); throw new Error(r.status === 429 ? "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่" : "ระบบล็อกอินไม่ตอบ (" + r.status + ")"); }
  return toSession(j);
}
// ใช้บัญชีนี้กับเครื่องนี้ ถ้าเครื่องมีข้อมูลของอีกบัญชีอยู่จะไม่รวมให้
async function adopt(s) {
  const owner = await kvGet("owner");
  if (owner && owner !== s.uid) throw new Error("เครื่องนี้มีข้อมูลของอีกบัญชีอยู่ จึงไม่รวมให้");
  await kvSet("owner", s.uid); state.error = "";
  return keep(s);
}
export async function login(email, password) { await adopt(await token("password", { email: toEmail(email), password })); return sync(); }
// ---------- เข้าด้วย Google (PKCE: รหัสที่กลับมาทางที่อยู่ใช้ได้กับเครื่องที่กดเท่านั้น) ----------
const b64 = a => btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// ถามก่อนว่าเปิดใช้ Google ไว้หรือยัง ถ้ายังจะไม่แสดงปุ่ม
export async function checkGoogle() {
  if (!cloudReady || state.google) return;
  const [r, j] = await authCall("settings", null, null, "GET").catch(() => [{}]);
  if (r.ok && j.external?.google) { state.google = true; onChange(); }
}
export async function googleUrl() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  await kvSet("pkce", verifier);
  return `${base}/auth/v1/authorize?` + new URLSearchParams({ provider: "google", redirect_to: location.origin + location.pathname, code_challenge: b64(hash), code_challenge_method: "s256", prompt: "select_account" });
}
export async function finishGoogle(code) {
  const verifier = await kvGet("pkce"), bad = new Error("ล็อกอินด้วย Google ไม่สำเร็จ กดปุ่มอีกครั้งในเบราว์เซอร์เดียวกัน");
  if (!verifier) throw bad;
  await kvSet("pkce", null);
  const [r, j] = await authCall("token?grant_type=pkce", { auth_code: code, code_verifier: verifier }); if (!r.ok || !j.access_token) throw bad;
  return adopt(toSession(j));
}
// หน้าเพื่อนและเนื้อหา (เฉพาะเจ้าของ)
export const rpc = (name, body = {}) => api("rpc/" + name, { method: "POST", body: JSON.stringify(body) });

export async function skipLogin(v = true) { await kvSet("skipLogin", v); state.skip = v; }
export async function setPassword(password) {
  if (state.session.exp < Date.now() + 60000) await keep(await token("refresh_token", { refresh_token: state.session.refresh }));
  const [r, j] = await authCall("user", { password }, state.session.access, "PUT");
  if (!r.ok) throw new Error(j.error_code === "same_password" ? "รหัสนี้เป็นรหัสเดิม ใช้ล็อกอินได้เลย" : j.error_code === "weak_password" ? "รหัสผ่านเดาง่ายเกินไป ลองให้ยาวขึ้น" : `ตั้งรหัสผ่านไม่ได้ (${r.status}) ${j.msg || ""}`);
}
// ---------- ไอดี ----------
// ไม่ใช้อีเมล: ในระบบล็อกอินเก็บไอดีเป็น <ไอดี>@id.life-rank.invalid ซึ่งไม่มีกล่องจดหมายจริง
const DOMAIN = "@id.life-rank.invalid";
export const toEmail = x => { const v = x.trim().toLowerCase(); return v.includes("@") ? v : v + DOMAIN; };
export const idOf = email => (email || "").replace(DOMAIN, "");
const FAIL = { id: "ไอดีใช้ได้เฉพาะ a-z 0-9 และ _ ยาว 3-20 ตัว", taken: "ไอดีนี้มีคนใช้แล้ว ลองชื่ออื่น", full: "ตอนนี้ครบ 10 ไอดีแล้ว ยังสมัครเพิ่มไม่ได้", code: "ลิงก์นี้ใช้ไปแล้วหรือหมดอายุ ถ้าเคยตั้งไอดีแล้วให้ล็อกอินได้เลย", password: "รหัสผ่านต้องยาว 8 ตัวขึ้นไป และไม่ยาวเกินไป", weak: "รหัสผ่านเดาง่ายเกินไป ลองให้ยาวขึ้น" };
async function account(fn, body) {
  const r = await fetch(`${base}/functions/v1/${fn}`, { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new TypeError("ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง"); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(FAIL[j.error] || `ระบบไม่ตอบ (${r.status}) ลองใหม่อีกครั้ง`);
}
// สมัครไอดีใหม่ (supabase/functions/signup)
export const usedBefore = async () => !!await kvGet("owner");
export async function signup(id, password) {
  await account("signup", { id, password });
  if (!await usedBefore()) return;
  // เครื่องนี้เคยล็อกอินบัญชีอื่น และผู้เล่นตกลงแล้วว่าให้ข้อมูลในเครื่องไปกับไอดีใหม่: ส่งขึ้นใหม่ทั้งหมด บัญชีเดิมบนเว็บไม่ถูกแตะ
  state.events.forEach(e => { delete e.synced; }); state.packs.forEach(p => { if (!p.shared) delete p.synced; });
  await write("events", state.events); await write("packs", state.packs); await kvSet("cursor", 0); await kvSet("owner", null);
}
// ตั้งไอดีและรหัสให้บัญชีเดิมด้วยลิงก์ครั้งเดียว (supabase/functions/set-password)
export const setupAccount = (code, id, password) => account("set-password", { code, id, password });
export async function logout() { state.session = null; await kvSet("session", null); state.role = null; await kvSet("role", null); await skipLogin(false); state.sync = "local"; onChange(); }
async function api(path, opt = {}) {
  if (state.session.exp < Date.now() + 60000) await keep(await token("refresh_token", { refresh_token: state.session.refresh }));
  const r = await fetch(`${base}/rest/v1/${path}`, { ...opt, headers: { apikey: key, Authorization: "Bearer " + state.session.access, "Content-Type": "application/json", ...opt.headers } });
  if (!r.ok) throw new Error(`ที่เก็บออนไลน์ตอบ ${r.status}: ${(await r.text()).slice(0, 140)}`);
  return r.status === 201 || r.status === 204 ? null : r.json().catch(() => null);
}
// ---------- Google Calendar (supabase/functions/calendar) ----------
// ลิงก์ลับส่งไปเก็บที่ฟังก์ชันอย่างเดียว ไม่เก็บในเครื่องและไม่อยู่ในไฟล์สำรอง
const CAL = { url: "ลิงก์ไม่ถูกต้อง ใช้ “ที่อยู่ลับในรูปแบบ iCal” ที่ลงท้ายด้วย basic.ics", gone: "Google ไม่รับลิงก์นี้แล้ว อาจถูกรีเซ็ต ให้เชื่อมใหม่ในตั้งค่า", google: "Google Calendar ไม่ตอบ ลองใหม่ภายหลัง", big: "ปฏิทินนี้ใหญ่เกินไป ลองใช้ปฏิทินอื่น", read: "อ่านปฏิทินนี้ไม่ได้", login: "ล็อกอินใหม่อีกครั้งก่อนเชื่อมปฏิทิน" };
export async function calendar(body) {
  if (state.session.exp < Date.now() + 60000) await keep(await token("refresh_token", { refresh_token: state.session.refresh }));
  const r = await fetch(`${base}/functions/v1/calendar`, { method: "POST", headers: { apikey: key, Authorization: "Bearer " + state.session.access, "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new TypeError("ยังไม่มีอินเทอร์เน็ต จึงยังดึงนัดไม่ได้"); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(CAL[j.error] || `ดึงปฏิทินไม่ได้ (${r.status}) ลองใหม่อีกครั้ง`);
  return j;
}
let running = null, again = false, timer;
const syncSoon = () => { clearTimeout(timer); timer = setTimeout(() => sync(), 600); };
// bg = ซิงก์เบื้องหลังตามรอบ วาดหน้าใหม่เฉพาะเมื่อมีของเปลี่ยน
export function sync(bg = false) {
  if (!cloudReady || !state.session) { state.sync = "local"; return Promise.resolve(); }
  if (running) { if (!bg) again = true; return running; }
  running = (async () => {
    const was = state.sync, n = JSON.stringify([state.events.length, state.packs.length, state.role]); state.sync = "busy"; if (!bg) onChange();
    try {
      const up = state.events.filter(e => !e.synced);
      for (let i = 0; i < up.length; i += 200) {
        const part = up.slice(i, i + 200);
        await api("events?on_conflict=user_id,id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(part.map(({ synced, id, t, type, ...data }) => ({ id, t, type, data }))) });
        part.forEach(e => { e.synced = 1; }); await write("events", part);
      }
      for (const p of state.packs.filter(p => !p.synced && !p.shared)) {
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
      const role = await rpc("my_role").catch(() => state.role);    // ฐานข้อมูลที่ยังไม่มีระบบเพื่อนจะไม่มีคำสั่งนี้
      if (JSON.stringify(role) !== JSON.stringify(state.role)) { await kvSet("role", role); state.role = role; }
      const rows = await api("packs?select=id,rev,user_id"), seen = new Set(rows.map(r => r.user_id + "|" + r.id + "|" + r.rev));
      // ชุดของเจ้าของที่ถูกปิดไปแล้ว เอาออกจากเครื่องนี้ด้วย ประวัติการเล่นยังอยู่
      const gone = state.packs.filter(p => p.shared && !seen.has(p.shared + "|" + p.id + "|" + p.rev));
      if (gone.length) { await drop("packs", gone.map(p => [p.id, p.rev])); state.packs = state.packs.filter(p => !gone.includes(p)); }
      const mine = new Set(state.packs.map(p => p.id + "|" + p.rev));
      for (const r of rows) if (!mine.has(r.id + "|" + r.rev)) {
        mine.add(r.id + "|" + r.rev);
        const [p] = await api(`packs?select=id,rev,t,data&user_id=eq.${r.user_id}&id=eq.${encodeURIComponent(r.id)}&rev=eq.${r.rev}`); if (!p) continue;
        p.synced = 1; if (r.user_id !== state.session.uid) p.shared = r.user_id; await write("packs", [p]); state.packs.push(p); state.fresh.push(p);
      }
      state.sync = "ok"; state.error = ""; state.lastSync = Date.now(); await kvSet("lastSync", state.lastSync);
    } catch (e) {
      if (e instanceof AuthError) { state.session = null; await kvSet("session", null); state.sync = "local"; state.error = "การล็อกอินหมดอายุ ล็อกอินใหม่อีกครั้ง ข้อมูลในเครื่องยังอยู่ครบ"; }
      else { state.sync = "off"; state.error = navigator.onLine === false || e instanceof TypeError ? "ยังไม่มีอินเทอร์เน็ต จะซิงก์ให้เมื่อต่อได้" : e.message; }
    }
    running = null; if (!bg || was !== state.sync || n !== JSON.stringify([state.events.length, state.packs.length, state.role])) onChange();
    if (again) { again = false; return sync(); }
  })();
  return running;
}
