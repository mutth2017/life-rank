// คู่แข่งในเกม 3 ระดับ: ทำข้อสอบข้อเดียวกับผู้เล่น ด้วยกติกา RR และด่านจริงจาก rules.js
// ไม่ใช่ AI ออนไลน์และไม่มีค่าใช้จ่าย เป็นแบบจำลองคนเรียน: ต้องอ่านก่อนถึงจะรู้ ลืมได้ และวิเคราะห์เคสพลาดได้
// ค่าความเก่งทั้งหมดในไฟล์นี้คือค่าที่ Claude ประมาณ [C] IQ แปลงเป็นคะแนนสอบตรงๆ ไม่ได้
// คำนวณใหม่จากรอบที่เล่นจริงทุกครั้ง ไม่บันทึกอะไร จึงเห็นผลเดียวกันทุกเครื่องและไม่กระทบแรงค์ของผู้เล่น
import { CFG, addDays, applyRR, buildRound, derive, diffDays, dow, gateResult, isWeekly, rrOf, ruleAt, weekOf, weekTopics } from "./rules.js";
import { VERSIONS } from "./versions.js";

// know = โอกาสที่รู้ข้อนั้นอยู่แล้ววันแรก, learn = อ่านครั้งเดียวแล้วจำได้, half = จำได้ครึ่งหนึ่งหลังกี่วัน, grow = ทวนแล้วจำนานขึ้นกี่เท่า
// slip = โอกาสวิเคราะห์พลาดทั้งที่รู้เนื้อหา ต่อระดับข้อสอบที่เกินระดับ 1, guess = เดาถูกจากการตัดตัวเลือก
const MIND = {
  plain: { iq: 100, know: 0.3, learn: 0.5, half: 8, grow: 1.9, slip: 0.12, guess: 0.3 },
  smart: { iq: 120, know: 0.45, learn: 0.7, half: 12, grow: 2.2, slip: 0.07, guess: 0.38 },
  genius: { iq: 140, know: 0.6, learn: 0.88, half: 20, grow: 2.6, slip: 0.03, guess: 0.46 },
};
export const RIVALS = VERSIONS.map(({ id, name, color }) => ({ id, name, color, ...MIND[id] }));
export const STUDY = 12;                                  // ทุกคนทำเควสต์ประจำวันเท่ากัน จันทร์ถึงเสาร์
const MAX_HALF = 365;

// สุ่มแบบกำหนดผลได้จากข้อความ: ข้อเดิม วันเดิม คนเดิม ได้ผลเดิมเสมอ
export function roll(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
const stream = key => { let i = 0; return () => roll(key + "#" + i++); };

// ---------- ความจำ ----------
const newMind = (r, seed, day) => ({ r, seed, start: day, day, mem: {} });
// ความจำของแต่ละข้อ: half = 0 คือยังไม่เคยรู้
function memory(m, id) { return m.mem[id] ||= { half: roll(`${m.seed}|${id}|know`) < m.r.know ? m.r.half * 2 : 0, day: m.start }; }
const recall = (x, day) => x.half ? 2 ** (-diffDays(x.day, day) / x.half) : 0;
function learn(m, id, day, key) {
  const x = memory(m, id);
  if (roll(`${m.seed}|${id}|${key}|learn`) >= m.r.learn) return;
  // นึกออกแล้วทวนจะจำนานขึ้น ถ้าลืมไปแล้วเหมือนเริ่มใหม่
  x.half = recall(x, day) >= 0.5 ? Math.min(MAX_HALF, x.day === day ? x.half : x.half * m.r.grow) : Math.max(m.r.half, x.half / 2);
  x.day = day;
}
// อ่านทวนทุกวันจนถึงวันก่อนสอบ เลือกเรื่องที่ลืมมากที่สุดจากที่หยิบมาสุ่ม
function study(m, bank, until) {
  for (; m.day < until; m.day = addDays(m.day, 1)) {
    if (dow(m.day) === 6 || !bank.length) continue;
    const day = m.day, pick = new Set();
    for (let i = 0; i < STUDY * 3; i++) pick.add(bank[Math.floor(roll(`${m.seed}|${day}|${i}`) * bank.length)].id);
    [...pick].map(id => [id, recall(memory(m, id), day)]).sort((a, b) => a[1] - b[1]).slice(0, STUDY).forEach(([id]) => learn(m, id, day, day));
  }
}
// ตอบหนึ่งข้อ: ok = ถูก, why = known | guess | slip (รู้แต่วิเคราะห์พลาด) | forgot (เคยรู้แต่นึกไม่ออก) | unknown
function answerOne(m, id, lv, day, key) {
  const x = memory(m, id), k = `${m.seed}|${id}|${key}`;
  if (roll(k + "|recall") < recall(x, day)) return roll(k + "|slip") < m.r.slip * (lv - 1) ? [0, "slip"] : [1, "known"];
  return roll(k + "|guess") < m.r.guess ? [1, "guess"] : [0, x.half ? "forgot" : "unknown"];
}
// ทำทั้งรอบก่อน แล้วค่อยอ่านเฉลย ข้อท้ายๆ จึงไม่ได้เปรียบ
function sit(m, qs, day, key, lib) {
  const out = qs.map(q => { const [ok, why] = answerOne(m, q.id, lib.byId[q.id]?.lv || 2, day, key); return { id: q.id, ok, age: q.age, why }; });
  for (const q of out) learn(m, q.id, day, key + "|after");
  return out;
}
const toEvent = (qs, kind, day, n, lib) => ({ id: `r${String(n).padStart(4, "0")}`, t: n, type: "round", kind, day, qs: qs.map(q => [q.id, q.ok, q.age, lib.byId[q.id]?.topic || "", lib.byId[q.id]?.subject || ""]) });

// ---------- แข่งกับผู้เล่น ----------
// rounds = S.rounds, live = รอบที่กำลังทำอยู่ { kind, day, qs: [{ id, age }] } หรือ null
// คืน [{ ...คู่แข่ง, pos, right, n, rounds: [{ kind, day, n, right, rr, qs }], live }] โดย rounds เรียงตรงกับของผู้เล่น
export function race(S, lib, live = null) {
  const list = S.rounds.map(r => ({ kind: r.kind, day: r.day, qs: r.qs.map(q => ({ id: q[0], age: q[2], topic: q[3] })) }));
  if (live) list.push({ kind: live.kind, day: live.day, qs: live.qs.map(q => ({ id: q.id, age: q.age, topic: lib.byId[q.id]?.topic })) });
  // อ่านเฉพาะหัวข้อที่ออกสอบมาแล้วถึงรอบนั้น นำเข้าชุดใหม่ทีหลังผลเก่าจึงไม่เปลี่ยน
  const seen = new Set(), banks = list.map(round => { round.qs.forEach(q => seen.add(q.topic)); return lib.questions.filter(q => q.area === "pharm" && seen.has(q.topic)); });
  return RIVALS.map(r => {
    const m = newMind(r, r.id, list[0]?.day || S.start), done = [], events = [], suns = [];
    let p = { tier: 0, rr: 0, stash: 0, shield: true }, tried = "";
    const ready = () => p.rr >= CFG.rankSpan && p.tier < 8 && suns.length && suns.slice(-4).reduce((a, x) => a + x, 0) / Math.min(4, suns.length) >= CFG.gateAvg;
    const gate = (qs, day) => { tried = weekOf(day); if (gateResult(qs.map(q => [q.id, q.ok, q.age]), p.tier, ruleAt(day)).pass) p = { tier: p.tier + 1, rr: p.stash, stash: 0, shield: true }; };
    list.forEach((round, i) => {
      const { kind, day } = round, bank = banks[i], counts = kind !== "warm" && day >= S.start;
      study(m, bank, day);
      // คู่แข่งที่ RR เต็มก่อนเข้าด่านของตัวเองได้สัปดาห์ละครั้ง เหมือนผู้เล่น
      if (counts && kind !== "gate" && ready() && tried !== weekOf(day)) {
        const mine = { ...derive(events.map(e => ({ ...e })), 0), pharm: p, start: S.start }, qs = buildRound("gate", mine, { ...lib, questions: bank, subjects: Object.fromEntries(bank.map(q => [q.subject, lib.subjects[q.subject]])) }, noonOf(day), stream(`${r.id}|${day}|gate`));
        if (qs) { const a = sit(m, qs, day, `own${i}`, lib); events.push(toEvent(a, "warm", day, events.length + 1, lib)); gate(a, day); }
      }
      const qs = sit(m, round.qs, day, `${kind}${i}`, lib), right = qs.filter(q => q.ok).length; let rr = 0;
      if (counts && kind === "gate") { if (ready() && tried !== weekOf(day)) gate(qs, day); }
      else if (counts) { const rule = ruleAt(day); rr = rrOf(right, qs.length, rule); p = applyRR(p, rr, rule); if (isWeekly(round)) suns.push(right / qs.length); }
      events.push(toEvent(qs, kind, day, events.length + 1, lib));
      done.push({ kind, day, n: qs.length, right, rr, qs });
    });
    const cur = live ? done.pop() : null, sum = k => done.reduce((a, x) => a + x[k], 0);
    return { ...r, pos: p.tier * 300 + Math.min(299, p.rr), right: sum("right"), n: sum("n"), rounds: done, live: cur };
  });
}
const noonOf = day => { const [y, m, d] = day.split("-").map(Number); return +new Date(y, m - 1, d, 12); };

// ---------- ให้คู่แข่งเล่นเองครบ 1 เดือน ----------
// 4 สัปดาห์แรกของซีซั่น: รอบประจำสัปดาห์วันอาทิตย์ และด่านถ้าเปิด จัดข้อสอบด้วย buildRound ตัวเดียวกับผู้เล่น
export const WEEKS = 4;
export function month(r, lib, seed) {
  const start = CFG.seasonStart, bank = lib.questions.filter(q => q.area === "pharm"), m = newMind(r, `${r.id}|${seed}`, start), seen = new Set(), events = [], rounds = [];
  const play = (kind, day) => {
    const now = noonOf(day), S = derive(events, now);
    weekTopics(S, lib, day).forEach(t => seen.add(t));      // ทวนหัวข้อของสัปดาห์และหัวข้อที่เคยออกแล้ว เหมือนการ์ดของผู้เล่น
    study(m, bank.filter(q => seen.has(q.topic)), day);
    const open = kind !== "gate" || gateOpen(S);
    const qs = open && buildRound(kind, S, lib, now, stream(`${m.seed}|${day}|${kind}`)); if (!qs) return;
    const a = sit(m, qs, day, kind + day, lib);
    events.push({ ...toEvent(a, kind, day, events.length + 1, lib), t: now + events.length }); rounds.push({ kind, day, qs: a, right: a.filter(q => q.ok).length, n: a.length });
  };
  for (let w = 0; w < WEEKS; w++) { const d = addDays(start, w * 7); play("gate", d); play("sun", addDays(d, 6)); }
  const S = derive(events, noonOf(addDays(start, WEEKS * 7)));
  return { pos: S.pos.pharm, rounds };
}
function gateOpen(S) { const sun = S.rounds.filter(isWeekly).slice(-4); return S.pharm.rr >= CFG.rankSpan && S.pharm.tier < 8 && sun.length > 0 && sun.reduce((a, r) => a + r.right / r.n, 0) / sun.length >= CFG.gateAvg; }
// RR สูงสุดที่กติกาให้ได้ใน 1 เดือน ถูกครบทุกข้อ
export const monthMax = () => { const rule = ruleAt(CFG.seasonStart); return WEEKS * rrOf(CFG.sizes.sun, CFG.sizes.sun, rule); };
export const monthReady = lib => lib.questions.filter(q => q.area === "pharm").length >= CFG.sizes.gate;
// เล่นซ้ำหลายครั้งเพราะครั้งเดียวมีดวงปน: คืนค่ากลาง ช่วงที่ 8 ใน 10 ครั้งตกอยู่ และสาเหตุที่พลาด
export async function monthStats(lib, runs = 60, pause = null) {
  const out = [];
  for (const r of RIVALS) {
    const M = []; for (let i = 0; i < runs; i++) { M.push(month(r, lib, i)); if (pause && i % 3 === 2) await pause(); }
    const pos = M.map(x => x.pos).sort((a, b) => a - b), at = p => pos[Math.round((runs - 1) * p)], all = M.flatMap(x => x.rounds), miss = all.flatMap(x => x.qs).filter(q => !q.ok);
    const part = w => miss.length ? miss.filter(q => q.why === w).length / miss.length : 0;
    out.push({ ...r, pos: at(0.5), low: at(0.1), high: at(0.9), acc: all.reduce((a, x) => a + x.right, 0) / all.reduce((a, x) => a + x.n, 0), miss: { slip: part("slip"), forgot: part("forgot"), unknown: part("unknown") } });
  }
  return out;
}
