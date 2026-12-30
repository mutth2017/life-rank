// กติกาทั้งหมดของเกม ไม่แตะหน้าจอและไม่แตะที่เก็บข้อมูล จึงทดสอบด้วย node ได้
// หลักการ: เก็บเฉพาะ "เหตุการณ์" ที่เกิดขึ้นจริง แล้วคำนวณแรงค์ใหม่ทุกครั้งด้วย derive()
// [ผู้เล่น] = ผู้เล่น กำหนดเอง ห้ามเปลี่ยนโดยไม่ถาม, [C] = Claude เสนอ ปรับได้
import { addArea, AREAS, AREA_IDS, CREDIT_SUM, CRIT, LADDER, TIERS } from "./areas.js";

export const CFG = {
  sizes: { free: 20, sun: 20, warm: 10, gate: 20 },   // [ผู้เล่น] free (ทำล่วงหน้า จ.-ส.) กับ sun เป็นรอบเดียวกันทุกอย่าง นับสัปดาห์ละ 1 รอบ
  sunHour: 20,                                         // [ผู้เล่น] วันอาทิตย์ก่อน 20:00
  rankSpan: 300,                                       // [C] 3 ขั้น ขั้นละ 100 RR
  gateAvg: 0.6,                                        // [C] เกณฑ์เปิดด่าน มีผลกับปัจจุบันเท่านั้น
  caseLv: 3,                                           // [ผู้เล่น] รอบเก็บ RR ออกพื้นฐานยา (ระดับ 1-2) ระดับ 3 ขึ้นไปเก็บไว้ด่านเลื่อนแรงค์
  topicPass: 0.6, topicMin: 3,                         // [C] หัวข้อที่ "ผ่านพื้นฐานแล้ว": รอบล่าสุด 2 รอบถูก 60% ขึ้นไป จากอย่างน้อย 3 ข้อ
  weekTopics: 4, cardSets: 3,                          // [C] หัวข้อต่อสัปดาห์ / [ผู้เล่น] การ์ดของสัปดาห์แบ่งดู 3 วัน
  oldAfterDays: 14, repeatDays: 28,                    // [C]
  curTerm: 2,                                          // เทอมเริ่มต้น (ปี 3 เทอม 2) ขึ้นเทอมใหม่ในหน้าตั้งค่า ไม่ต้องแก้ที่นี่
  practiceMin: 5,                                      // [C] บทที่มีข้อฝึกน้อยกว่านี้ ยืมข้อพื้นฐานจากข้อสอบจริง
  drill: 10, vocab: 30, vocabPass: 0.8,                // [C] ฝึกด้านอื่น และสุ่มทดสอบคำศัพท์
  seasonStart: "2027-01-04",
  actDays: 61,                                         // 1 แอคราว 2 เดือน
};
// กติกาที่กระทบ RR แยกตามวันที่เริ่มใช้ แต่ละรอบใช้กติกาของวันที่เล่น แรงค์ย้อนหลังจึงไม่เปลี่ยน
// อยากเปลี่ยน: ห้ามแก้ชุดเดิม ให้เพิ่มชุดใหม่ต่อท้าย โดย from ต้องเป็นวันพรุ่งนี้เป็นต้นไป เช่น
//   { ...RULE_1, from: "2027-03-01", gatePass: 13 },
const RULE_1 = {
  from: "2026-01-01",
  // [ผู้เล่น] 20 ข้อ: ถูก 10 = +10, 11 = +11, 20 = +22, 9 = -1
  rr: (right, n) => right === n ? Math.round(n * 1.1) : right >= n / 2 ? right : right - n / 2,
  stash: 100, dropTo: 280, shieldBack: 50,             // [C] ฝากได้ 100, ตกแรงค์แล้วเหลือ 280, โล่กลับเมื่อเกิน 50
  gatePass: 14, gatePassHigh: 15, gateOld: 0.7,        // [C]
};
export const RULES = [
  RULE_1,
  // [ผู้เล่น 27 ธ.ค. 2026] สอบเหลือสัปดาห์ละรอบ จึงได้ RR 1.5 เท่า: ถูก 10 = +15, 15 = +23, 20 = +33 ส่วนที่หักเท่าเดิม 9 = -1
  { ...RULE_1, from: "2026-12-28", rr: (right, n) => { const v = RULE_1.rr(right, n); return v > 0 ? Math.round(v * 1.5) : v; } },
];
export const ruleAt = (day, rules = RULES) => rules.filter(r => r.from <= day).at(-1) || rules[0];
// สัดส่วน [ใหม่หรือวิชาที่จะสอบ, เทอม 2 ที่เรียนแล้ว, เทอม 1] เทอม 1 อยู่ที่ 20-30% เสมอ [ผู้เล่น]
const MIX = {
  normal: { 20: [12, 3, 5], 10: [6, 2, 2] },
  exam: { 20: [14, 2, 4], 10: [7, 1, 2] },             // [ผู้เล่น] สัปดาห์สอบ 70% ขึ้นไป
  last3: { 20: [16, 0, 4], 10: [8, 0, 2] },
  gate: { 20: [10, 5, 5] },
};

// ---------- วันที่ (ใช้ข้อความ YYYY-MM-DD ตามเวลาในเครื่อง) ----------
const p2 = n => String(n).padStart(2, "0");
export const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const noon = day => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (day, n) => { const d = noon(day); d.setDate(d.getDate() + n); return dayOf(d); };
export const diffDays = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
export const dow = day => (noon(day).getDay() + 6) % 7;       // 0 = จันทร์, 6 = อาทิตย์
export const weekOf = day => addDays(day, -dow(day));
const at = (day, h) => { const d = noon(day); d.setHours(h, 0, 0, 0); return +d; };

// ---------- RR ----------
export const rrOf = (right, n, rule = RULES.at(-1)) => rule.rr(right, n);
export function applyRR(a, d, rule = RULES.at(-1)) {
  const s = { ...a }, span = CFG.rankSpan;
  if (s.rr >= span && s.tier < 8) {                     // RR เต็ม รอด่าน: ฝากไว้ก่อน
    const c = s.stash + d;
    s.stash = Math.max(0, Math.min(rule.stash, c));
    if (c < 0) s.rr += c;
    return s;
  }
  s.rr += d;
  if (s.rr >= span) { s.stash = s.tier < 8 ? Math.min(rule.stash, s.rr - span) : 0; s.rr = span; }
  if (s.rr < 0) {
    if (s.tier === 0) s.rr = 0;
    else if (s.shield) { s.rr = 0; s.shield = false; }
    else { s.tier--; s.rr = rule.dropTo; s.shield = true; }
  } else if (s.rr > rule.shieldBack) s.shield = true;
  return s;
}
export function gateResult(qs, tier, rule = RULES.at(-1)) {
  const right = qs.filter(q => q[1]).length, old = qs.filter(q => q[2] === "old"), oldRight = old.filter(q => q[1]).length;
  const need = tier >= 2 ? rule.gatePassHigh : rule.gatePass, needOld = Math.ceil(old.length * rule.gateOld);
  return { right, need, old: old.length, oldRight, needOld, pass: right >= need && oldRight >= needOld };
}

// ---------- ชื่อแรงค์ ----------
export const rankAt = pos => { const p = Math.max(0, Math.min(2699, Math.floor(pos))); return { tier: Math.floor(p / 300), step: Math.floor(p % 300 / 100) + 1, rr: p % 100 }; };
export const ROMAN = ["I", "II", "III"];
export const rankName = pos => { const r = rankAt(pos); return `${TIERS[r.tier]} ${ROMAN[r.step - 1]}`; };
export const checkPos = n => Math.min(2699, n * 100);   // ผ่าน 1 เป้า = 1 ขั้น

// ---------- ผลสอบจริง [ผู้เล่น] เข้าแรงค์ได้เมื่อมีผลที่ถึงเกณฑ์และยังไม่หมดอายุ ----------
export const addYears = (day, n) => { const [y, m, d] = day.split("-").map(Number); return dayOf(+new Date(y + n, m - 1, d, 12)); };
export const critOf = (S, area) => S.crit[area] || { years: 2, tests: [] };
export const expires = (S, x) => addYears(x.day, critOf(S, x.area).years);
const meets = (t, v, tier) => t.need[tier - 1] != null && (t.low ? v <= t.need[tier - 1] : v >= t.need[tier - 1]);
export const needAt = (S, area, tier) => critOf(S, area).tests.filter(t => t.need[tier - 1] != null);
export const scoreOk = (S, area, tier, day) => !needAt(S, area, tier).length || S.scores.some(x => x.area === area && x.day <= day && expires(S, x) > day && critOf(S, area).tests.some(t => t.name === x.test && meets(t, x.value, tier)));
// แรงค์ใหญ่สูงสุดที่ผลสอบตอนนี้รองรับ หมดอายุแล้วแรงค์ลดลงมา แต่เป้าที่ผ่านแล้วไม่หาย มีผลใหม่ก็กลับขึ้นทันที
export const scoreCap = (S, area, day) => { let t = 0; while (t < 8 && scoreOk(S, area, t + 1, day)) t++; return t; };

// ---------- ด้านที่พัฒนา [ผู้เล่น] แต่ละคนเลือกเอง เภสัชมีทุกคน หน่วยกิตรวม 18 เสมอ ----------
export const allDefault = on => on.length === AREA_IDS.length && AREA_IDS.every(k => on.includes(k));
export const creditMax = n => n >= 4 ? 6 : CREDIT_SUM - (n - 1);
export function spread(on) {                              // ครบทุกด้านใช้ค่าเริ่มต้น เลือกบางด้านแบ่งใกล้เคียงกันโดยเภสัชมากกว่าเล็กน้อย
  const max = creditMax(on.length), out = Object.fromEntries(AREA_IDS.map(k => [k, 0])), w = k => allDefault(on) ? AREAS[k].credit : k === "pharm" ? 5 : 4;
  on.forEach(k => { out[k] = 1; });
  for (let i = on.length; i < CREDIT_SUM; i++) out[on.filter(k => out[k] < max).sort((a, b) => w(b) / (out[b] + .5) - w(a) / (out[a] + .5))[0]]++;
  return out;
}

// ---------- คำนวณสถานะทั้งหมดจากเหตุการณ์ ----------
export function derive(events, now = Date.now(), rules = RULES) {
  const list = events.slice().sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  const cut = list.map(e => e.type).lastIndexOf("reset");
  const ev = list.slice(cut + 1);
  const S = {
    start: CFG.seasonStart, settings: { missBoth: 0, term: CFG.curTerm },
    credits: Object.fromEntries(AREA_IDS.map(k => [k, AREAS[k].credit])),
    on: AREA_IDS, all: [...AREA_IDS], picked: false, crit: { ...CRIT }, scores: [],
    pharm: { tier: 0, rr: 0, stash: 0, shield: true }, checks: Object.fromEntries(AREA_IDS.map(k => [k, []])),
    pos: Object.fromEntries(AREA_IDS.map(k => [k, 0])), seg: Object.fromEntries(AREA_IDS.map(k => [k, []])),
    overall: 0, hist: [], rounds: [], qs: {}, topics: {}, cards: {}, cardDays: {}, exams: {}, pauses: {}, plans: {},
    measures: [], drills: [], practice: {}, practices: [], weeks: {}, hidden: {}, flags: {}, coach: {}, books: {}, packsOff: {}, notes: [],
    did: {}, acts: {}, first: ev.length ? dayOf(ev[0].t) : null,   // ใช้วัดความสม่ำเสมอ (steady.js)
  };
  for (const e of ev) if (e.type === "start") S.start = e.day;
  // สัปดาห์ที่ต้องดูว่าพลาดทั้งสองรอบหรือไม่ แทรกเป็นเหตุการณ์คำนวณเอง
  const played = new Set(ev.filter(e => e.type === "round" && (e.kind === "free" || e.kind === "sun")).map(e => weekOf(e.day)));
  const seq = ev.slice();
  for (let w = dow(S.start) === 0 ? S.start : addDays(weekOf(S.start), 7); at(addDays(w, 6), CFG.sunHour) < now; w = addDays(w, 7))
    if (!played.has(w)) seq.push({ t: at(addDays(w, 6), CFG.sunHour), id: "miss-" + w, type: "miss", week: w });
  // วันที่ผลสอบหมดอายุ แรงค์อาจเปลี่ยนเองโดยไม่มีใครกดอะไร
  for (const e of ev) if (e.type === "score") for (const n of [1, 2]) { const t = at(addYears(e.day, n), 0); if (t > e.t && t <= now) seq.push({ t, id: `exp-${e.id}-${n}`, type: "expire", area: e.area }); }
  seq.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));

  const peak = Object.fromEntries(AREA_IDS.map(k => [k, 0]));
  const settle = (e, area) => {
    if (area === "pharm") S.pos.pharm = S.pharm.tier * 300 + Math.min(299, S.pharm.rr);
    else S.pos[area] = Math.min(checkPos(S.checks[area].length), scoreCap(S, area, dayOf(e.t)) * 300 + 200);
    if (S.pos[area] > peak[area]) { S.seg[area].push([peak[area], S.pos[area], S.credits[area]]); peak[area] = S.pos[area]; }
    // RR แต่ละแต้มจำหน่วยกิตของวันที่ได้มา ปรับหน่วยกิตแล้วแรงค์รวมจึงไม่ตกและไม่กระโดด
    let sum = 0;
    for (const k of S.on) for (const [a, b, w] of S.seg[k]) sum += Math.max(0, Math.min(b, S.pos[k]) - a) * w;
    S.overall = Math.min(2699, sum / CREDIT_SUM);
    S.hist.push({ t: e.t, overall: S.overall, pos: { ...S.pos }, why: e.type, area });
  };
  // สิ่งที่เกมเห็นเองในแต่ละวัน: การ์ดเภสัช ควิซทบทวนเภสัช หรืออะไรก็ได้ของด้านอื่น
  const act = (day, kind) => { (S.acts[day] ||= {})[kind] = true; };
  for (const e of seq) {
    if (e.day && e.type === "cards" && !e.area) act(e.day, "cards");
    else if (e.day && e.type === "practice" && e.area === "pharm") act(e.day, "review");
    else if (e.day && ["cards", "practice", "drill", "check", "measure"].includes(e.type) && e.area !== "pharm") act(e.day, "other");
    const started = e.day ? e.day >= S.start : dayOf(e.t) >= S.start;
    switch (e.type) {
      case "setting": S.settings[e.k] = e.v; break;
      case "credits": S.credits = { ...e.credits }; break;
      case "areas":                                      // เปลี่ยนด้านแล้วคิดแรงค์รวมใหม่จากด้านที่เหลือ ด้านที่ปิดจึงไม่ถ่วง เปิดกลับมาแรงค์เดิมยังอยู่
        S.picked = true; S.on = S.all.filter(k => k === "pharm" || e.on.includes(k)); S.credits = { ...e.credits };
        for (const k of S.on) S.seg[k] = peak[k] ? [[0, peak[k], S.credits[k]]] : [];
        settle(e, "pharm"); break;
      case "area":                                       // ด้านที่ผู้เล่นเพิ่มเอง ส่งซ้ำด้วยรหัสเดิม = แก้ชื่อหรือเป้า
        if (!S.all.includes(e.k)) { S.all.push(e.k); S.checks[e.k] = []; S.seg[e.k] = []; S.pos[e.k] = 0; S.credits[e.k] = 0; peak[e.k] = 0; }
        addArea(e.k, e.name, e.goals, S.all.indexOf(e.k) - AREA_IDS.length); break;
      case "crit": S.crit[e.area] = { years: e.years, tests: e.tests }; settle(e, e.area); break;
      case "score": S.scores.push({ id: e.id, area: e.area, test: e.test, value: e.value, day: e.day }); settle(e, e.area); break;
      case "scoreDel": { const x = S.scores.find(x => x.id === e.sid); S.scores = S.scores.filter(y => y !== x); if (x) settle(e, x.area); break; }
      case "expire": settle(e, e.area); break;
      case "pause": S.pauses[e.week] = !e.off; break;
      case "exam": S.exams[e.eid] = { id: e.eid, subject: e.subject, day: e.day }; break;
      case "examDel": delete S.exams[e.eid]; break;
      case "plan": S.plans[e.week] = e.subjects; break;
      case "flag": if (e.off) delete S.flags[e.qid]; else S.flags[e.qid] = e.t; break;
      case "coach": S.coach[e.month] = e.text; break;
      case "book": S.books[e.bid] = e.status; break;
      case "packOff": S.packsOff[e.pid] = Math.max(S.packsOff[e.pid] || 0, e.rev); break;
      case "week": S.weeks[e.week] = e.blocks; break;           // แผนรายสัปดาห์ที่แก้เอง
      case "did": if (e.off) delete S.did[e.key]; else S.did[e.key] = true; break;   // ติ๊กเองว่าทำตามแผนแล้ว key = สัปดาห์|รหัสรายการ
      case "hide": S.hidden[e.key] = e.day; break;              // จุดอ่อนที่กดว่าทำแล้ว
      case "measure": S.measures.push(e); break;
      case "drill":                                      // ฝึกด้านอื่น เก็บสถิติรายข้อ แต่ไม่ให้ RR
        for (const [id, ok] of e.qs) { const q = S.qs[id] ||= { n: 0, ok: 0 }; q.n++; q.ok += ok ? 1 : 0; q.day = e.day; q.last = !!ok; }
        S.drills.push({ id: e.id, t: e.t, day: e.day, area: e.area, vocab: !!e.vocab, n: e.qs.length, right: e.qs.filter(q => q[1]).length, qs: e.qs }); break;
      case "practice": {                                 // ควิซทบทวนของบท ไม่ให้ RR ฝั่งเภสัชเก็บสถิติแยก ไม่ให้ไปเปลี่ยนการสุ่มข้อสอบจริง
        const Q = e.area === "pharm" ? S.practice : S.qs;
        for (const [id, ok] of e.qs) { const q = Q[id] ||= { n: 0, ok: 0 }; q.n++; q.ok += ok ? 1 : 0; q.day = e.day; q.last = !!ok; }
        S.practices.push({ id: e.id, t: e.t, day: e.day, area: e.area, topic: e.topic, n: e.qs.length, right: e.qs.filter(q => q[1]).length, qs: e.qs }); break;
      }
      case "cards":
        if (!e.area) S.cardDays[e.day] = (S.cardDays[e.day] || 0) + e.res.length;   // ปฏิทินในหน้าเภสัช
        for (const [id, ok] of e.res) {
          const c = S.cards[id];
          if (ok && c?.box && c.due > e.day) { c.day = e.day; continue; }      // ทวนก่อนกำหนดกี่รอบก็ได้ ไม่ทำให้ระยะทวนยืดเกินจริง
          const box = ok ? Math.min(5, (c?.box || 0) + 1) : 0;
          S.cards[id] = { box, due: addDays(e.day, [0, 1, 3, 7, 14, 30][box]), day: e.day };
        }
        break;
      case "check": S.checks[e.area].push(e); settle(e, e.area); break;
      case "checkUndo": if (S.checks[e.area].length) { S.checks[e.area].pop(); settle(e, e.area); } break;
      case "miss":
        if (!S.pauses[e.week] && S.settings.missBoth) {
          S.pharm = applyRR(S.pharm, -S.settings.missBoth, ruleAt(addDays(e.week, 6), rules)); settle(e, "pharm");
          S.notes.push({ t: e.t, text: `ไม่ได้สอบทั้งสองรอบ −${S.settings.missBoth} RR` });
        }
        break;
      case "round": {
        const right = e.qs.filter(q => q[1]).length, by = {};
        for (const [id, ok, , topic, subject] of e.qs) {
          const q = S.qs[id] ||= { n: 0, ok: 0 };
          q.n++; q.ok += ok ? 1 : 0; q.day = e.day; q.last = !!ok;
          const T = S.topics[topic] ||= { subject, first: e.day, n: 0, ok: 0, runs: [] };
          T.n++; T.ok += ok ? 1 : 0; T.day = e.day;
          (by[topic] ||= [0, 0])[0]++; by[topic][1] += ok ? 1 : 0;
        }
        for (const k in by) S.topics[k].runs.push([e.day, by[k][0], by[k][1]]);
        const r = { id: e.id, t: e.t, day: e.day, kind: e.kind, n: e.qs.length, right, qs: e.qs, rr: 0, from: { ...S.pharm } };
        if (e.kind === "gate" && started) {
          r.gate = gateResult(e.qs, S.pharm.tier, ruleAt(e.day, rules));
          if (r.gate.pass && S.pharm.tier < 8) S.pharm = { tier: S.pharm.tier + 1, rr: S.pharm.stash, stash: 0, shield: true };
        } else if (e.kind !== "warm" && started) { const rule = ruleAt(e.day, rules); r.rr = rrOf(right, e.qs.length, rule); S.pharm = applyRR(S.pharm, r.rr, rule); }
        r.to = { ...S.pharm };
        S.rounds.push(r);
        if (r.kind !== "warm" && started) settle(e, "pharm");
      }
    }
  }
  return S;
}
// ปี/เทอมจากเลขเทอม: 0 = ปี 2 เทอม 2, 1 = ปี 3 เทอม 1, 2 = ปี 3 เทอม 2, 3 = ปี 4 เทอม 1
export const termName = n => `ปี ${3 + Math.floor((n - 1) / 2)} เทอม ${n % 2 ? 1 : 2}`;
export const topicRusty = T => !!T && T.runs.length >= 2 && T.runs.slice(-2).every(r => r[2] / r[1] < 0.6);

// ---------- สัปดาห์นี้ทำอะไรได้ ----------
export function nextExam(S, day) {
  return Object.values(S.exams).filter(x => x.day >= day).sort((a, b) => a.day < b.day ? -1 : 1)[0] || null;
}
export const isWeekly = r => r.kind === "free" || r.kind === "sun";   // รอบประจำสัปดาห์ที่นับ RR
export function gateState(S) {
  const p = S.pharm, sun = S.rounds.filter(r => isWeekly(r) && r.day >= S.start).slice(-4);
  const avg = sun.length ? sun.reduce((a, r) => a + r.right, 0) / sun.reduce((a, r) => a + r.n, 0) : 0;
  return { full: p.rr >= CFG.rankSpan && p.tier < 8, avg, ok: avg >= CFG.gateAvg };
}
export function weekState(S, now = Date.now()) {
  const day = dayOf(now), week = weekOf(day), d = dow(day), pre = day < S.start;
  const mine = S.rounds.filter(r => weekOf(r.day) === week && r.day >= S.start);
  const has = k => mine.find(r => r.kind === k);
  const ex = nextExam(S, day), exIn = ex ? diffDays(day, ex.day) : null, g = gateState(S);
  const done = mine.find(isWeekly), sunOpen = !pre && d === 6 && new Date(now).getHours() < CFG.sunHour && !done;
  return {
    day, week, dow: d, pre, paused: !!S.pauses[week], exam: ex, examIn: exIn, examWeek: exIn !== null && exIn <= 7,
    done, freeOpen: !pre && d <= 5 && !done, sunOpen,
    quizWeek: done || (d === 6 && !pre && !sunOpen) ? addDays(week, 7) : week,      // สัปดาห์ของข้อสอบรอบถัดไป ใช้เลือกการ์ดประจำวัน
    gateOpen: !pre && g.full && g.ok && !has("gate"), gate: g, gateTried: has("gate"),
  };
}

// ---------- คลังเนื้อหา ----------
export function libraryOf(packs, S) {
  const best = {};
  for (const p of packs) { if ((S.packsOff[p.id] || 0) >= p.rev) continue; if (!best[p.id] || best[p.id].rev < p.rev) best[p.id] = p; }
  // เรียงตามรหัสชุดเสมอ ไม่งั้นลำดับหัวข้อจะเปลี่ยนตามลำดับที่นำเข้า แล้วหัวข้อของสัปดาห์สลับหลังเปิดแอปใหม่หรือต่างเครื่อง
  // ชุดทบทวน (use: "review" เช่นไฟล์จาก mira) อยู่ท้ายเสมอ ไม่ทับชื่อหัวข้อเดิม และข้อสอบไปอยู่ใน practice ไม่ปนข้อสอบที่นับ RR
  const extra = p => p.data.use === "review";
  const L = { packs: Object.values(best).sort((a, b) => extra(a) - extra(b) || (a.id < b.id ? -1 : 1)), topics: {}, subjects: {}, questions: [], practice: [], notes: [], cards: [], books: [], byId: {} };
  for (const p of L.packs) {
    const data = p.data, rev = extra(p), qCore = (data.questions || []).some(q => q.core), cCore = (data.cards || []).some(c => c.core);
    // พื้นฐาน: ชุดที่ติดป้าย core ใช้ป้าย ชุดที่ไม่มีป้าย (ชุดเก่า, CSV) ใช้ระดับแทน
    for (const t of data.topics || []) { if (rev && L.topics[t.id]) continue; L.topics[t.id] = { ...t, area: data.area }; if (!rev) L.subjects[t.subject] = { term: t.term, area: data.area }; }
    for (const q of data.questions || []) { const x = { ...q, basic: rev ? false : qCore ? !!q.core : (q.lv || 2) < CFG.caseLv, area: data.area, subject: L.topics[q.topic].subject, term: L.topics[q.topic].term }; (rev ? L.practice : L.questions).push(x); L.byId[q.id] = x; }
    for (const c of data.cards || []) L.cards.push({ ...c, extra: rev, basic: rev ? false : cCore ? !!c.core : true, area: data.area, subject: L.topics[c.topic].subject, term: L.topics[c.topic].term });
    for (const n of data.notes || []) L.notes.push({ ...n, area: data.area });
    for (const b of data.books || []) L.books.push({ ...b, area: b.area || data.area });
  }
  return L;
}
export function ageOf(x, S, day) {                       // new | old2 | old1
  if (x.term < S.settings.term) return "old1";
  const f = S.topics[x.topic]?.first;
  return f && diffDays(f, day) >= CFG.oldAfterDays ? "old2" : "new";
}

// ---------- ลำดับวิชา [ผู้เล่น ขอให้ช่วยจัด] ----------
export function suggestPlan(S, lib, day) {
  const out = [];
  for (const [name, s] of Object.entries(lib.subjects)) {
    if (s.area !== "pharm" || s.term < S.settings.term) continue;
    const ex = Object.values(S.exams).filter(x => x.subject === name && x.day >= day).sort((a, b) => a.day < b.day ? -1 : 1)[0];
    const T = Object.values(S.topics).filter(t => t.subject === name), n = T.reduce((a, t) => a + t.n, 0), ok = T.reduce((a, t) => a + t.ok, 0);
    const why = []; let score = 0;
    if (ex) { const d = diffDays(day, ex.day); if (d <= 21) { score += (22 - d) * 4; why.push(d === 0 ? "สอบวันนี้" : `สอบอีก ${d} วัน`); } }
    if (!n) { score += 15; why.push("ยังไม่เคยสอบในแอป"); }
    else {
      score += (1 - ok / n) * 30; if (ok / n < 0.6) why.push(`ถูก ${Math.round(ok / n * 100)}%`);
      const gap = Math.min(...T.map(t => diffDays(t.day, day))); score += Math.min(gap, 21); if (gap >= 7) why.push(`ไม่ได้ทวน ${gap} วัน`);
    }
    out.push({ subject: name, score, why: why.join(" · ") || "ทวนตามรอบ" });
  }
  return out.sort((a, b) => b.score - a.score);
}
export function planOf(S, lib, day) {
  const sug = suggestPlan(S, lib, day), mine = S.plans[weekOf(day)];
  return { list: mine ? mine.map(s => sug.find(x => x.subject === s) || { subject: s, why: "เลือกเอง" }) : sug.slice(0, 3), custom: !!mine, all: sug };
}

// ---------- จัดชุดข้อสอบ ----------
export function mixFor(kind, w) {
  const n = CFG.sizes[kind];
  if (kind === "gate") return MIX.gate[n];
  return MIX[w.examWeek ? (w.examIn <= 3 ? "last3" : "exam") : "normal"][n];
}
// สัปดาห์สอบมีผลเมื่อมีข้อสอบของวิชานั้นในคลังแล้วเท่านั้น
export const focusWeek = (w, lib, S) => {
  const c = S && caseStock(S, lib);
  return { ...w, examWeek: w.examWeek && lib.subjects[w.exam.subject]?.area === "pharm", ...(c ? { cases: c, gateOpen: w.gateOpen && c.ok } : {}) };
};
// ---------- พื้นฐานกับเคส [ผู้เล่น] ----------
export const isCase = q => !q.basic && (q.lv || 2) >= CFG.caseLv;   // ออกในด่าน ส่วน q.basic ออกในรอบประจำสัปดาห์
export function topicsPassed(S) {                        // หัวข้อที่ผ่านพื้นฐานจากรอบที่นับ RR แล้ว
  const by = {}; for (const r of S.rounds) if (isWeekly(r) && r.day >= S.start) { const t = {}; for (const [, ok, , topic] of r.qs) { (t[topic] ||= [0, 0])[0]++; t[topic][1] += ok ? 1 : 0; } for (const k in t) (by[k] ||= []).push(t[k]); }
  return new Set(Object.keys(by).filter(k => { const L = by[k].slice(-2), n = L.reduce((a, x) => a + x[0], 0); return n >= CFG.topicMin && L.reduce((a, x) => a + x[1], 0) / n >= CFG.topicPass; }));
}
// เคสที่ใช้ในด่านได้ตอนนี้ need ลดลงเองถ้าคลังมีเคสไม่ถึงหนึ่งรอบ (เช่น นำเข้าจาก CSV ที่ไม่มีระดับ) แล้วเติมด้วยพื้นฐาน
export function caseStock(S, lib) {
  const pass = topicsPassed(S), all = lib.questions.filter(q => q.area === "pharm" && isCase(q) && !S.flags[q.id]), n = all.filter(q => pass.has(q.topic)).length, need = Math.min(CFG.sizes.gate, all.length);
  return { n, need, topics: pass.size, ok: n >= need && lib.questions.filter(q => pass.has(q.topic) && !S.flags[q.id]).length >= CFG.sizes.gate };
}
// หัวข้อของสัปดาห์ คงที่ทั้งสัปดาห์เพราะดูเฉพาะรอบก่อนวันจันทร์: ข้อสอบรอบนั้นและการ์ดประจำวันใช้ชุดเดียวกัน
export function weekTopics(S, lib, day) {
  const week = weekOf(day), past = { ...S, rounds: S.rounds.filter(r => r.day < week), topics: {} };
  for (const r of past.rounds) for (const [, ok, , topic, subject] of r.qs) { const T = past.topics[topic] ||= { subject, first: r.day, n: 0, ok: 0 }; T.n++; T.ok += ok ? 1 : 0; T.day = r.day; }
  const plan = planOf(past, lib, week).list.map(x => x.subject), ex = nextExam(S, week), focus = ex && diffDays(week, ex.day) <= 13 && lib.subjects[ex.subject]?.area === "pharm" ? ex.subject : null, seen = {};
  for (const q of lib.questions) if (q.area === "pharm" && q.basic) (seen[q.topic] ||= { id: q.topic, subject: q.subject, term: q.term, i: Object.keys(seen).length });
  const L = Object.values(seen).map(t => {
    const T = past.topics[t.id], fresh = t.term >= S.settings.term && !(T && diffDays(T.first, week) >= CFG.oldAfterDays);
    const score = (T ? (1 - T.ok / T.n) * 25 + Math.min(diffDays(T.day, week), 28) * 0.6 : 30 - t.i * 0.01) + (t.subject === focus ? 100 : plan.includes(t.subject) ? 40 : 0);
    return { ...t, fresh: focus ? t.subject === focus : fresh, score };
  }).sort((a, b) => b.score - a.score);
  // มีเรื่องใหม่: 3 หัวข้อใหม่ + 1 หัวข้อเก่า ไม่มีเรื่องใหม่: ของเก่าทั้งหมด
  const neu = L.filter(t => t.fresh).slice(0, CFG.weekTopics - 1), rest = L.filter(t => !neu.includes(t));
  return [...neu, ...rest.filter(t => !t.fresh), ...rest.filter(t => t.fresh)].slice(0, CFG.weekTopics).map(t => t.id);
}
function draw(pool, k, weight, used, rnd) {
  const out = [];
  while (out.length < k) {
    const c = pool.filter(x => !used.has(x.id)); if (!c.length) break;
    const w = c.map(weight); let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < c.length - 1 && (r -= w[i]) > 0) i++;
    used.add(c[i].id); out.push(c[i]);
  }
  return out;
}
const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function buildRound(kind, S, lib, now = Date.now(), rnd = Math.random) {
  const w = focusWeek(weekState(S, now), lib), n = CFG.sizes[kind], mix = mixFor(kind, w), day = w.day;
  const all = lib.questions.filter(q => q.area === "pharm" && !S.flags[q.id]), gate = kind === "gate", pass = gate && topicsPassed(S);
  if (gate && !caseStock(S, lib).ok) return null;
  let bank = all.filter(q => gate ? isCase(q) && pass.has(q.topic) : q.basic);
  if (!gate && bank.length < n) bank = all.filter(q => !isCase(q));
  if (bank.length < n) bank = gate ? all.filter(q => pass.has(q.topic)) : all;
  if (bank.length < n) return null;
  const topics = new Set(gate ? [] : weekTopics(S, lib, day));
  const plan = new Set(planOf(S, lib, day).list.map(x => x.subject)), aim = gate ? 3.2 + S.pharm.tier * 0.2 : 1.5;
  const weight = q => {
    const s = S.qs[q.id], T = S.topics[q.topic]; let f = 1;
    if (s) { const gap = diffDays(s.day, day); f = gap < 7 ? 0.01 : gap < CFG.repeatDays ? (s.last ? 0.03 : 0.5) : (s.last ? 0.4 : 0.9); }
    if (topicRusty(T)) f *= 2.5;
    if (topics.has(q.topic)) f *= 25;                     // ข้อส่วนใหญ่มาจากหัวข้อของสัปดาห์ ซึ่งเป็นหัวข้อเดียวกับการ์ดประจำวัน
    if (q.term >= S.settings.term && plan.size && !plan.has(q.subject)) f *= 0.15;
    return f * Math.exp(-(((q.lv || 2) - aim) ** 2) / 2.4) + 1e-6;     // ยากขึ้นตามแรงค์
  };
  const focus = w.examWeek && kind !== "gate" ? w.exam.subject : null;
  const isFocus = q => focus ? q.subject === focus : ageOf(q, S, day) === "new";
  const pools = [bank.filter(isFocus), bank.filter(q => !isFocus(q) && ageOf(q, S, day) === "old2"), bank.filter(q => !isFocus(q) && ageOf(q, S, day) === "old1"), bank];
  // ออกเฉพาะหัวข้อที่มีการ์ดให้ดูแล้ว: ของสัปดาห์นี้และของเก่าที่เคยออก เว้นแต่ข้อกลุ่มนั้นมีไม่พอ (เช่น ยังไม่เคยสอบของเทอมก่อนเลย)
  if (!gate) pools.forEach((p, i) => { const k = p.filter(q => topics.has(q.topic) || S.topics[q.topic]); if (k.length >= (i < 3 ? mix[i] : n)) pools[i] = k; });
  const used = new Set(); let out = [];
  pools.slice(0, 3).forEach((p, i) => out.push(...draw(p, mix[i], weight, used, rnd)));
  for (const p of pools) if (out.length < n) out.push(...draw(p, n - out.length, weight, used, rnd));
  return shuffle(out, rnd).map(q => ({ id: q.id, age: ageOf(q, S, day) === "new" ? "new" : "old", opts: shuffle([q.ans, ...shuffle(q.wrong, rnd).slice(0, 3)], rnd) }));
}
// เป้าคำศัพท์ถัดไปต้องรู้กี่คำ เช่น "รู้คำจีน 150 คำ" = 150
export const vocabGoal = (S, area) => { const m = area === "zh" && LADDER.zh[S.checks.zh.length]?.[0].match(/([\d,]+) คำ/); return m ? +m[1].replace(",", "") : 0; };
export const vocabPassed = d => d.right >= Math.ceil(d.n * CFG.vocabPass);
// ฝึกด้านอื่น ไม่ให้ RR: vocab = จำนวนคำแรกในคลังที่จะสุ่มทดสอบ (0 = ฝึกปกติ), ปกติ = เน้นข้อใหม่และข้อที่เคยพลาด
export function buildDrill(area, S, lib, vocab = 0, now = Date.now(), rnd = Math.random) {
  let bank = lib.questions.filter(q => q.area === area && !S.flags[q.id]);
  const n = vocab ? Math.min(CFG.vocab, vocab) : CFG.drill, day = dayOf(now);
  if (vocab) bank = bank.slice(0, vocab);
  if (bank.length < n) return null;
  const order = bank.filter(q => !S.qs[q.id]).slice(0, 20), next = new Set(order.map(q => q.id));   // เปิดข้อใหม่ทีละ 20 ตามลำดับในไฟล์
  const weight = q => { if (vocab) return 1; const s = S.qs[q.id]; return !s ? (next.has(q.id) ? 1 : 0.001) : !s.last ? 2 : diffDays(s.day, day) < 7 ? 0.02 : 0.6; };
  return draw(bank, n, weight, new Set(), rnd).map(q => ({ id: q.id, age: S.qs[q.id] ? "old" : "new", opts: shuffle([q.ans, ...shuffle(q.wrong, rnd).slice(0, 3)], rnd) }));
}
// การ์ดที่เริ่มลืม: เคยตอบว่าลืม ถึงกำหนดทวนแล้ว หรืออยู่ในหัวข้อขึ้นสนิม
export const rustyCards = (S, lib, day, area = "pharm") => lib.cards.filter(c => { const s = S.cards[c.id]; return c.area === area && (s ? s.box === 0 || s.due <= day : c.basic && topicRusty(S.topics[c.topic])); });
// การ์ดของสัปดาห์ แบ่ง 3 ชุดตามลำดับหัวข้อ ดูครบ 3 ชุด = เจอทุกเรื่องที่ข้อสอบของหัวข้อสัปดาห์นี้ถาม (ข้อ core ทุกข้อผูกกับการ์ดที่ช่อง card)
export function weekDeck(S, lib, now = Date.now()) {
  const w = weekState(S, now), topics = weekTopics(S, lib, w.quizWeek), cards = topics.flatMap(t => lib.cards.filter(c => c.area === "pharm" && c.basic && c.topic === t));
  // นับว่าดูแล้วตั้งแต่สอบรอบก่อน ก่อนเปิดซีซั่นนับทั้งหมด
  const last = S.rounds.filter(r => isWeekly(r) && r.day >= S.start).at(-1)?.day, since = w.pre ? "" : last >= addDays(w.quizWeek, -7) ? last : w.day < w.quizWeek ? w.day : w.quizWeek;
  const seen = c => !!S.cards[c.id] && S.cards[c.id].day >= since, k = CFG.cardSets;
  const sets = Array.from({ length: k }, (_, i) => cards.slice(Math.round(i * cards.length / k), Math.round((i + 1) * cards.length / k))).filter(s => s.length)
    .map(s => ({ cards: s, seen: s.filter(seen).length, done: s.every(seen), today: s.some(c => S.cards[c.id]?.day === w.day) }));
  const at = sets.findIndex(s => !s.done), todo = at < 0 ? [] : sets[at].cards.filter(c => !seen(c));
  return { topics, cards, sets, at, todo, seen: cards.filter(seen).length, forgot: cards.filter(c => seen(c) && S.cards[c.id].box === 0), left: sets.some(s => s.done && s.today) ? 0 : todo.length };
}
// ชุดการ์ดเภสัชที่เปิดได้ทุกเมื่อ: next = ชุดที่ยังดูไม่ครบ, 1-3, week, forgot, rust, topic
export function pharmDeck(S, lib, now, deck, arg, rnd = Math.random) {
  const D = weekDeck(S, lib, now);
  if (deck === "next") return D.at < 0 ? shuffle(D.cards, rnd) : D.todo;
  if (deck === "set") { const s = D.sets[+arg - 1]; return !s ? [] : s.done ? shuffle(s.cards, rnd) : s.cards.filter(c => !(D.at === +arg - 1) || D.todo.includes(c)); }
  if (deck === "week") return shuffle(D.cards, rnd);
  if (deck === "forgot") return shuffle(D.forgot, rnd);
  if (deck === "topic") return lib.cards.filter(c => c.area === "pharm" && c.basic && c.topic === arg);
  return pickCards(S, lib, now, 12, rnd, "pharm", "rust");
}
// ---------- ทบทวนตามบท [ผู้เล่น 29 ธ.ค. 2026] ----------
// ทุกบทที่มีอะไรให้ทบทวน จัดกลุ่มตามวิชา: [{ subject, area, topics: [{ id, name, notes, cards, more, quiz }] }]
export function reviewIndex(S, lib) {
  const T = {}, at = id => T[id] ||= { ...lib.topics[id], id, notes: 0, cards: 0, known: 0, more: 0, quiz: 0 };
  for (const n of lib.notes) at(n.topic).notes++;
  for (const c of lib.cards) { const t = at(c.topic); if (c.basic || c.extra) { t.cards++; if (S.cards[c.id]?.box) t.known++; } else t.more++; }
  for (const q of [...lib.questions, ...lib.practice]) if (!S.flags[q.id]) at(q.topic).quiz++;
  const by = {}, order = Object.keys(lib.topics);
  for (const t of Object.values(T).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))) (by[t.subject] ||= { subject: t.subject, area: t.area, topics: [] }).topics.push(t);
  return Object.values(by);
}
// การ์ดของบท: พื้นฐานและจากชุดทบทวน (more = การ์ดเจาะลึกที่เหลือ) ใบที่ยังไม่ได้มาก่อน แล้วใบที่ยังไม่เคยดู
export function reviewCards(S, lib, topic, more = false) {
  const rank = c => { const s = S.cards[c.id]; return !s ? 1 : s.box === 0 ? 0 : 2; };
  return lib.cards.filter(c => c.topic === topic && (more ? !(c.basic || c.extra) : c.basic || c.extra)).sort((a, b) => rank(a) - rank(b));
}
// ควิซฝึกของบท ไม่ให้ RR: เภสัชใช้ข้อฝึก ข้อสำรอง และข้อที่เคยออกแล้ว ไม่หยิบข้อสอบจริงที่ยังไม่เคยออก เว้นแต่บทนั้นมีข้ออื่นไม่ถึง 5 ข้อ
export function buildPractice(topic, S, lib, now = Date.now(), rnd = Math.random) {
  const all = [...lib.practice, ...lib.questions].filter(q => q.topic === topic && !S.flags[q.id]), day = dayOf(now), pharm = all[0]?.area === "pharm", Q = pharm ? S.practice : S.qs;
  let bank = pharm ? all.filter(q => lib.practice.includes(q) || !q.basic && !isCase(q) || S.qs[q.id]) : all;
  if (bank.length < CFG.practiceMin) bank = all.filter(q => !isCase(q));
  if (!bank.length) return null;
  const weight = q => { const s = Q[q.id]; return !s ? (lib.practice.includes(q) || !pharm ? 1 : 0.3) : !s.last ? 2 : diffDays(s.day, day) < 7 ? 0.05 : 0.5; };
  return draw(bank, CFG.drill, weight, new Set(), rnd).map(q => ({ id: q.id, age: Q[q.id] || S.qs[q.id] ? "old" : "new", opts: shuffle([q.ans, ...shuffle(q.wrong, rnd).slice(0, 3)], rnd) }));
}
// ด้านอื่น สุ่มทีละ n ใบ
export function pickCards(S, lib, now = Date.now(), n = 12, rnd = Math.random, area = "zh", deck = "next") {
  if (deck === "rust") return shuffle(rustyCards(S, lib, dayOf(now), area), rnd).sort((a, b) => (S.cards[a.id]?.box ?? 0) - (S.cards[b.id]?.box ?? 0)).slice(0, n);
  const day = dayOf(now), pool = lib.cards.filter(c => c.area === area), used = new Set();
  const fresh = new Set(pool.filter(c => !S.cards[c.id]).slice(0, 15).map(c => c.id));   // ด้านอื่นเปิดการ์ดใหม่ตามลำดับ
  const w = c => { const s = S.cards[c.id]; return !s ? (fresh.has(c.id) ? 1 : 0.0001) : s.due <= day ? (s.box === 0 ? 3 : 1.5) : 0.02; };
  const out = [...draw(pool.filter(c => S.cards[c.id]?.box === 0), Math.round(n * 0.3), w, used, rnd)];
  out.push(...draw(pool, n - out.length, w, used, rnd));
  return shuffle(out, rnd);
}
export function readiness(S, lib, day) {
  const topics = new Set(weekTopics(S, lib, day));
  let c = lib.cards.filter(x => x.basic && topics.has(x.topic)); if (!c.length) c = lib.cards.filter(x => x.area === "pharm");
  return c.length ? c.filter(x => S.cards[x.id]?.box >= 1 && S.cards[x.id].due > day).length / c.length : null;
}
export function stock(S, lib) {
  const q = lib.questions.filter(x => x.area === "pharm" && x.basic), fresh = q.filter(x => !S.qs[x.id]).length;
  return { all: q.length, fresh, weeks: Math.floor(fresh / CFG.sizes.sun) };   // พื้นฐานเท่านั้น สัปดาห์ละ 1 รอบ
}

// ---------- วิเคราะห์ ----------
export function accuracy(rounds, age) {
  let n = 0, ok = 0;
  for (const r of rounds) for (const q of r.qs) if (!age || q[2] === age) { n++; ok += q[1] ? 1 : 0; }
  const p = n ? ok / n : 0;
  return { n, ok, p, pm: n ? 1.96 * Math.sqrt(Math.max(p * (1 - p), 0.05) / n) : 1 };
}
export function insights(S, lib, month) {                // month = YYYY-MM
  const R = S.rounds.filter(r => r.day.startsWith(month)), real = R.filter(r => r.kind !== "warm" && r.day >= S.start);
  const rr = real.reduce((a, r) => a + r.rr, 0), neu = accuracy(R, "new"), old = accuracy(R, "old");
  const T = {}; for (const r of R) for (const q of r.qs) { const t = T[q[3]] ||= { id: q[3], n: 0, ok: 0 }; t.n++; t.ok += q[1] ? 1 : 0; }
  const topics = Object.values(T).filter(t => t.n >= 4).sort((a, b) => a.ok / a.n - b.ok / b.n);
  const H = S.hist.filter(h => dayOf(h.t).startsWith(month)), before = S.hist.filter(h => dayOf(h.t) < month + "-01").at(-1);
  const gain = H.length ? H.at(-1).overall - (before?.overall || 0) : 0;
  const areaGain = Object.fromEntries(S.on.map(k => [k, H.length ? (H.at(-1).pos[k] || 0) - (before?.pos[k] || 0) : 0]));
  const out = [], pct = x => Math.round(x * 100) + "%";
  if (R.length < 6) out.push(`มีข้อมูล ${R.length} รอบ ยังน้อยเกินไปที่จะสรุปสาเหตุ (ควรมี 6 รอบขึ้นไป)`);
  else {
    if (neu.n && old.n && Math.abs(neu.p - old.p) > Math.hypot(neu.pm, old.pm)) out.push(neu.p > old.p ? `ของเก่าฉุดอยู่: ถูก ${pct(old.p)} เทียบกับเรื่องใหม่ ${pct(neu.p)}` : `ของเก่าแม่นกว่าเรื่องใหม่: ${pct(old.p)} เทียบกับ ${pct(neu.p)}`);
    const w = topics[0]; if (w && w.ok / w.n < 0.6) out.push(`หัวข้อที่พลาดบ่อยสุดคือ ${lib.topics[w.id]?.name || w.id} ถูก ${w.ok} จาก ${w.n} ข้อ`);
    const half = Math.floor(R.length / 2), a = accuracy(R.slice(0, half)), b = accuracy(R.slice(half));
    if (Math.abs(b.p - a.p) > Math.hypot(a.pm, b.pm)) out.push(`ครึ่งหลังของเดือน${b.p > a.p ? "ดีขึ้น" : "ลดลง"}ชัดเจน จาก ${pct(a.p)} เป็น ${pct(b.p)}`);
    if (!out.length) out.push("ผลแกว่งอยู่ในช่วงปกติ ยังบอกไม่ได้ว่ามีสาเหตุเดียว");
  }
  return { rounds: R.length, rr, neu, old, topics, gain, areaGain, lines: out };
}
export function summaryForAI(S, lib, month) {
  const x = insights(S, lib, month), pc = a => a.n ? `${a.ok}/${a.n} (${Math.round(a.p * 100)}% ±${Math.round(a.pm * 100)})` : "ไม่มีข้อมูล";
  const cards = Object.entries(S.cardDays).filter(([d]) => d.startsWith(month));
  return `คุณเป็นโค้ชของฉันในเกมไต่แรงค์ชีวิต วิเคราะห์ข้อมูลเดือน ${month} แล้วตอบเป็นภาษาไทยไม่เกิน 1 หน้า
1) เกิดอะไรขึ้น 2) แรงค์ขึ้นหรือไม่ขึ้นเพราะอะไร อ้างตัวเลข และบอกว่ามั่นใจแค่ไหน 3) เดือนหน้าแก้ 1 อย่าง และจะวัดผลอย่างไร 4) เรื่องที่แนะนำเดือนก่อนได้ผลไหม
ถ้าข้อมูลน้อยหรือน่าจะเป็นดวง ให้บอกตรงๆ ห้ามแต่งข้อมูลเพิ่ม

แรงค์รวม: ${rankName(S.overall)} (เดือนนี้ ${x.gain >= 0 ? "+" : ""}${x.gain.toFixed(1)} RR รวม)
รายด้าน (หน่วยกิต): ${S.on.map(k => `${AREAS[k].name} ${rankName(S.pos[k])} (${S.credits[k]}) ${x.areaGain[k] >= 0 ? "+" : ""}${x.areaGain[k]}`).join(", ")}
เภสัช: สอบ ${x.rounds} รอบ RR รวม ${x.rr}
เรื่องใหม่ถูก ${pc(x.neu)} / ของเก่าถูก ${pc(x.old)}
รายรอบ: ${S.rounds.filter(r => r.day.startsWith(month)).map(r => `${r.day} ${r.kind} ${r.right}/${r.n}${r.kind === "warm" ? " (ซ้อม)" : r.gate ? (r.gate.pass ? " ผ่านด่าน" : " ไม่ผ่านด่าน") : ` ${r.rr >= 0 ? "+" : ""}${r.rr}`}`).join("; ") || "ไม่มี"}
รายหัวข้อ: ${x.topics.map(t => `${lib.topics[t.id]?.name || t.id} ${t.ok}/${t.n}`).join("; ") || "ข้อมูลน้อย"}
ฝึกด้านอื่น: ${S.drills.filter(d => d.day.startsWith(month)).map(d => `${AREAS[d.area].short} ${d.right}/${d.n}${d.vocab ? " (สุ่มทดสอบคำ)" : ""}`).join("; ") || "ไม่มี"}
ทวนการ์ด ${cards.length} วัน รวม ${cards.reduce((a, c) => a + c[1], 0)} ใบ
เป้าที่ผ่านเดือนนี้: ${S.on.flatMap(k => S.checks[k].filter(c => c.day.startsWith(month)).map(c => `${AREAS[k].short}: ${LADDER[k]?.[c.n - 1]?.[0] || "ขั้น " + c.n}${c.note ? ` (${c.note})` : ""}`)).join("; ") || "ไม่มี"}
คำแนะนำเดือนก่อน: ${S.coach[prevMonth(month)] || "ไม่มี"}`;
}
export const prevMonth = m => { const [y, k] = m.split("-").map(Number); return k === 1 ? `${y - 1}-12` : `${y}-${p2(k - 1)}`; };

// ---------- แผนรายสัปดาห์ (แอปจัดจากกติกา ไม่ได้เรียก AI) ----------
export function suggestWeek(S, lib, day) {
  const p = planOf(S, lib, day).list.map(x => x.subject), a = p[0] || "เภสัช", b = p[1] || a, c = p[2] || b;
  const goal = S.on.filter(k => k !== "pharm" && LADDER[k][S.checks[k].length]).map(k => ({ k, g: 100 * S.credits[k] - S.checks[k].length * 20 })).sort((x, y) => y.g - x.g);
  const other = i => { const x = goal[i % goal.length]; return x ? [`${AREAS[x.k].short}: ${LADDER[x.k][S.checks[x.k].length][0]}`, x.k] : ["พัก", ""]; };
  const B = (dow, at, min, text, area = "pharm") => ({ id: `s${dow}${at}`, dow, at, min, text, area, lock: false });
  const quest = d => B(d, "20:00", d < CFG.cardSets ? 10 : 5, d < CFG.cardSets ? `การ์ดชุดที่ ${d + 1} จาก ${CFG.cardSets}` : "ทวนการ์ดสัปดาห์นี้");
  return [quest(0), quest(1), B(1, "20:30", 30, ...other(0)), quest(2), quest(3), B(3, "20:30", 30, ...other(1)),
    quest(4), B(5, "10:00", 40, `ทบทวน ${[...new Set([a, b, c])].join(" และ ")}`), quest(5), B(6, "09:00", 5, "ทวนการ์ดสัปดาห์นี้"), { ...B(6, "18:00", 30, "สอบประจำสัปดาห์ 20 ข้อ (ก่อน 20:00 หรือทำล่วงหน้าแล้ว)"), lock: true }];
}
export const weekPlan = (S, lib, day) => (S.weeks[weekOf(day)] || suggestWeek(S, lib, day)).slice().sort((a, b) => a.dow - b.dow || (a.at < b.at ? -1 : 1));

// ---------- จุดอ่อนที่ควรแก้ก่อน ----------
export function velocity(S, day) { const from = addDays(day, -30), a = S.hist.filter(h => dayOf(h.t) < from).at(-1)?.overall || 0; return S.overall - a; }
export function weakness(S, lib, day) {
  const out = [], open = key => !S.hidden[key] || diffDays(S.hidden[key], day) >= 28;   // ถ้ายังอ่อนอยู่หลัง 4 สัปดาห์ จะกลับมาเตือน
  Object.entries(S.topics).filter(([, t]) => t.n >= 4 && t.ok / t.n < 0.6).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).slice(0, 3)
    .forEach(([id, t]) => out.push({ key: "t-" + id, area: "pharm", score: 60 + (1 - t.ok / t.n) * 40, title: lib.topics[id]?.name || id, why: `ถูก ${t.ok} จาก ${t.n} ข้อ`, tag: "แบบฝึก", todo: "ทวนการ์ดที่เริ่มลืม แล้วดูผลรอบหน้า", go: "pharm" }));
  for (const k of S.on) if (k !== "pharm") {
    const n = S.checks[k].length, last = S.checks[k].at(-1)?.day || S.start, idle = Math.max(0, diffDays(last, day)), next = LADDER[k][n]; if (!next) continue;
    const book = lib.books.find(b => b.area === k && S.books[b.id] !== 3), why = !n ? "ยังไม่ได้วัดจุดเริ่มต้น" : idle >= 28 ? `ไม่มีเป้าใหม่มา ${idle} วัน` : `อยู่ที่ ${rankName(S.pos[k])}`;
    out.push({ key: `a-${k}-${n}`, area: k, score: S.credits[k] * 8 + Math.min(idle, 60) / 2 + (n ? 0 : 15) - n * 2, title: `${AREAS[k].name}: ${next[0]}`, why, tag: book ? "หนังสือ" : "เป้าถัดไป", todo: book ? `${book.title}${book.chapters ? " · " + book.chapters : ""}` : next[1], go: "area/" + k });
  }
  return out.filter(x => open(x.key)).sort((a, b) => b.score - a.score).slice(0, 3);
}

// ---------- จบแอค และช่วงเริ่มต้น ----------
export function actSummary(S, act) {
  const from = addDays(S.start, act * CFG.actDays), to = addDays(from, CFG.actDays - 1), zero = { overall: 0, pos: Object.fromEntries(AREA_IDS.map(k => [k, 0])) };
  const a = S.hist.filter(h => dayOf(h.t) < from).at(-1) || zero, b = S.hist.filter(h => dayOf(h.t) <= to).at(-1) || zero;
  const R = S.rounds.filter(r => r.day >= from && r.day <= to && r.kind !== "warm");
  return { act, from, to, a, b, gain: b.overall - a.overall, rounds: R.length, best: R.filter(r => r.kind === "sun").sort((x, y) => y.right - x.right)[0] || null,
    old: accuracy(R, "old"), checks: S.on.flatMap(k => S.checks[k].map((c, i) => ({ ...c, area: k, i }))).filter(c => c.day >= from && c.day <= to) };
}
// 6 อย่างแรกที่ใช้วัดว่าวันแรกอยู่ตรงไหน
export const placement = S => S.on.map(k => ({ area: k, done: k === "pharm" ? S.rounds.length > 0 : S.checks[k].length > 0 }));

// ---------- ปรับหน่วยกิต [ผู้เล่น] ปรับได้ทุกเมื่อ รวม 18 มีผลกับ RR ที่ได้หลังจากนั้น ----------
export const actOf = (S, day) => Math.max(0, Math.floor(diffDays(S.start, day) / CFG.actDays));
export const creditsOk = (c, on) => on.every(k => Number.isInteger(c[k]) && c[k] >= 1 && c[k] <= creditMax(on.length)) && Object.keys(c).every(k => on.includes(k) || !c[k]) && on.reduce((a, k) => a + c[k], 0) === CREDIT_SUM;

// ---------- ตรวจไฟล์นำเข้า ----------
// ไฟล์รวมหลายชุด { format: "life-rank-bundle", packs: [...] } ตรวจทีละชุดโดยรู้จักชุดก่อนหน้าในไฟล์เดียวกัน
export function checkFile(d, packs = []) {
  if (d?.format !== "life-rank-bundle") return [{ data: d, ...checkPack(d, packs) }];
  const seen = packs.slice();
  return (Array.isArray(d.packs) ? d.packs : []).map(p => { const r = { data: p, ...checkPack(p, seen) }; if (!r.err.length) seen.push({ id: p.id, rev: p.rev, data: p }); return r; });
}
export function checkPack(d, packs = []) {
  const err = [], warn = [];
  if (!d || d.format !== "life-rank-pack") return { err: ["ไฟล์นี้ไม่ใช่ไฟล์เนื้อหาของเกม"], warn, counts: {} };
  const str = v => typeof v === "string" && v.trim() !== "";
  if (!str(d.id)) err.push("ไม่มีรหัสชุด (id)");
  if (!Number.isInteger(d.rev) || d.rev < 1) err.push("เลขรุ่น (rev) ต้องเป็นจำนวนเต็มตั้งแต่ 1");
  if (!AREAS[d.area]) err.push("ไม่รู้จักด้าน: " + d.area);
  for (const k of ["topics", "notes", "questions", "cards", "books"]) if (d[k] !== undefined && !Array.isArray(d[k])) return { err: [`${k} ต้องเป็นรายการ`], warn, counts: {} };
  const T = new Set(), ids = new Set(), taken = new Set();
  for (const p of packs) if (p.id !== d.id) for (const x of [...(p.data.questions || []), ...(p.data.cards || []), ...(p.data.notes || [])]) taken.add(x.id);
  (d.topics || []).forEach((t, i) => { if (!str(t?.id) || !str(t.name) || !str(t.subject) || !Number.isInteger(t.term)) err.push(`หัวข้อที่ ${i + 1} ข้อมูลไม่ครบ`); else T.add(t.id); });
  const common = (x, i, what) => {
    if (!str(x?.id)) { err.push(`${what}ที่ ${i + 1} ไม่มีรหัส`); return false; }
    if (ids.has(x.id)) err.push(`รหัสซ้ำในไฟล์: ${x.id}`); if (taken.has(x.id)) err.push(`รหัสชนกับชุดอื่น: ${x.id}`); ids.add(x.id);
    if (!T.has(x.topic)) err.push(`${x.id}: ไม่มีหัวข้อ "${x.topic}"`);
    if (!str(x.src)) warn.push(`${x.id}: ไม่มีเลขหน้าอ้างอิง`);
    return true;
  };
  (d.questions || []).forEach((q, i) => {
    if (!common(q, i, "ข้อสอบ")) return;
    if (!str(q.text) || !str(q.ans) || !str(q.why)) err.push(`${q.id}: โจทย์ คำตอบ หรือเหตุผลหายไป`);
    if (!Array.isArray(q.wrong) || q.wrong.length < 3 || !q.wrong.every(str)) err.push(`${q.id}: ต้องมีตัวลวงอย่างน้อย 3 ตัว`);
    else if (new Set([q.ans, ...q.wrong]).size !== q.wrong.length + 1) err.push(`${q.id}: ตัวเลือกซ้ำกัน`);
    if (!(q.lv >= 1 && q.lv <= 5)) err.push(`${q.id}: ระดับต้องเป็น 1 ถึง 5`);
  });
  (d.cards || []).forEach((c, i) => { if (common(c, i, "การ์ด") && (!str(c.front) || !str(c.back))) err.push(`${c.id}: หน้าหรือหลังการ์ดว่าง`); });
  (d.notes || []).forEach((n, i) => { if (common(n, i, "Short note") && (!str(n.title) || !Array.isArray(n.points) || !n.points.length || !n.points.every(str))) err.push(`${n.id}: ต้องมีหัวข้อและเนื้อหาอย่างน้อย 1 บรรทัด`); });
  (d.books || []).forEach((b, i) => { if (!str(b?.id) || !str(b.title) || !str(b.author) || !str(b.why) || !str(b.measure)) err.push(`หนังสือที่ ${i + 1} ข้อมูลไม่ครบ`); });
  const cur = packs.filter(p => p.id === d.id).sort((a, b) => b.rev - a.rev)[0];
  if (cur && d.rev <= cur.rev) err.push(`มีชุดนี้รุ่น ${cur.rev} อยู่แล้ว ไฟล์นี้เป็นรุ่น ${d.rev}`);
  return { err, warn, counts: { questions: d.questions?.length || 0, cards: d.cards?.length || 0, notes: d.notes?.length || 0, books: d.books?.length || 0, topics: T.size }, replaces: cur?.rev };
}
