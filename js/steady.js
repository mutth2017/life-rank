// ความสม่ำเสมอ: เทียบสิ่งที่ทำจริงกับแผนรายสัปดาห์ และประมาณแรงค์ของตัวเราเองถ้าทำตามแผนได้ 80% 50% 20%
// ระดับ 80/50/20 ผู้เล่นกำหนด [ผู้เล่น 30 ธ.ค. 2026] ส่วนความเร็วที่เก่งขึ้นและเวลาฝึกคือค่าที่ Claude ประมาณ [C]
import { LADDER } from "./areas.js";
import { CFG, addDays, applyRR, checkPos, diffDays, gateResult, isWeekly, ruleAt, weekOf, weekPlan } from "./rules.js";

export const LEVELS = [
  { id: 80, effort: 0.8, name: "ทำ 80%", color: "#0f9170" },
  { id: 50, effort: 0.5, name: "ทำ 50%", color: "#3b6ea8" },
  { id: 20, effort: 0.2, name: "ทำ 20%", color: "#c0632f" },
];
export const BASE = 50;                                   // [ผู้เล่น] หน้าภาพรวมเทียบกับเส้นนี้

// ---------- ทำตามแผนได้แค่ไหน ----------
// วันที่เริ่มนับ: วันเริ่มซีซั่น หรือวันแรกที่ใช้เกมถ้าเข้ามาทีหลัง
export const since = S => S.first && S.first > S.start ? S.first : S.start;
const rest = b => !b.area && b.text === "พัก";
const kindOf = b => b.id === "s618:00" ? "exam" : !b.area ? "own" : b.area !== "pharm" ? "other" : b.id === "s510:00" ? "review" : "cards";
export const KINDS = { exam: "สอบประจำสัปดาห์", cards: "การ์ด", review: "ทบทวน", other: "ด้านอื่น", own: "ที่เพิ่มเอง" };
// ทุกรายการในแผนของสัปดาห์ state: done | miss (เลยวันแล้ว) | open (วันนี้หรือวันหน้า) | off (ก่อนเริ่มนับ หรือพักการสอบ)
export function weekItems(S, lib, day, today) {
  const week = weekOf(day), from = since(S);
  const exam = S.rounds.some(r => isWeekly(r) && r.day >= S.start && weekOf(r.day) === week);
  return weekPlan(S, lib, week).filter(b => !rest(b)).map(b => {
    const d = addDays(week, b.dow), kind = kindOf(b), key = `${week}|${b.id}`, A = S.acts[d] || {};
    const auto = kind === "exam" ? exam : kind === "own" ? false : !!A[kind];     // เกมเห็นเองจากสิ่งที่ทำในวันนั้น
    const done = auto || !!S.did[key];
    const off = d < from || (kind === "exam" && !!S.pauses[week] && !done);
    return { ...b, day: d, week, kind, key, auto, state: off ? "off" : done ? "done" : d < today ? "miss" : "open" };
  });
}
export function rangeItems(S, lib, from, to, today) {
  const out = []; for (let w = weekOf(from); w <= to; w = addDays(w, 7)) out.push(...weekItems(S, lib, w, today));
  return out.filter(b => b.day >= from && b.day <= to);
}
// n = รายการที่ถึงกำหนดแล้ว (วันนี้ที่ยังไม่ทำยังไม่นับว่าพลาด), all = ทั้งหมดรวมที่ยังมาไม่ถึง
export function tally(items) {
  const c = s => items.filter(b => b.state === s).length, done = c("done"), n = done + c("miss"), open = c("open");
  return { done, n, open, all: n + open, pct: n ? Math.floor(done * 100 / n) : null };
}
export const levelOf = t => t.n ? LEVELS.find(l => t.done * 100 >= l.id * t.n) || null : null;
// ต้องทำอีกกี่รายการ ทั้งช่วงถึงจะจบที่ระดับนั้น (0 = ถึงแน่แล้ว, null = ไม่ทันแล้ว)
export function need(t, id) { const k = Math.max(0, Math.ceil(id * t.all / 100) - t.done); return k > t.open ? null : k; }

// ---------- แรงค์ที่ควรได้ของแต่ละระดับใน 1 ปี (ตัวเราคนเดิม ต่างกันแค่ทำบ่อยแค่ไหน) ----------
export const YEAR = 52, RUNS = 120;
// gain = เก่งขึ้นต่อปีถ้าทำครบ, forget = ของเก่าที่หายไป (หน่วยเป็นแรงค์ใหญ่)
export const ME = { base: 0, gain: 2, forget: 0.5 };
// เวลาของแต่ละเป้าตามลำดับใน LADDER [สัปดาห์ที่ต้องฝึกถ้าทำครบ, อย่างน้อยกี่สัปดาห์หลังเป้าก่อนหน้า, เร็วสุดสัปดาห์ที่เท่าไรของปี]
const PACE = {
  body: [[1, 1], [6, 5], [3, 3], [8, 7], [6, 4], [8, 6], [6, 6], [8, 6], [10, 8], [8, 8]],
  eng: [[1, 1], [2, 1], [5, 2], [4, 1], [3, 1], [6, 2], [4, 1], [24, 4], [4, 4], [4, 1], [6, 2], [5, 2], [5, 5], [30, 6], [30, 6]],
  invest: [[3, 1], [2, 1], [2, 1], [6, 2], [2, 1, 20], [4, 2, 26], [1, 1, 26], [1, 1, 39], [1, 1, 60]],
  speak: [[1, 1], [1, 1], [4, 2], [6, 4], [4, 2], [8, 6], [8, 6], [8, 5], [16, 8], [3, 1], [4, 2], [10, 6], [8, 4], [8, 4], [12, 8]],
  zh: [[2, 1], [7, 2], [9, 3], [4, 1], [4, 1], [5, 1], [9, 2], [9, 2], [12, 3], [17, 4], [20, 5], [20, 5]],
};
const OWN = [5, 2];                                       // ด้านที่เพิ่มเอง ไม่รู้ว่าเป้ายากแค่ไหน จึงคิดเป้าละ 5 สัปดาห์
export function checkWeeks(area, effort) {
  const out = []; let t = 0;
  for (const [work, gap, floor = 0] of PACE[area] || (LADDER[area] || []).map(() => OWN)) { t = Math.max(t + Math.max(work / effort, gap), floor); out.push(t); }
  return out;
}
const sig = x => 1 / (1 + Math.exp(-x));
// โอกาสตอบถูก: ข้อสอบยากขึ้นตามแรงค์ที่อยู่ ความรู้เท่าระดับข้อสอบ = ถูกราว 66%
export const chance = (skill, tier) => sig(0.66 + (skill - tier) * 0.6);
function pharmYear(effort, rnd, rule) {
  let p = { tier: 0, rr: 0, stash: 0, shield: true }, done = 0; const sun = [], out = [0];
  const ask = (n, k, tag) => Array.from({ length: n }, () => ["", rnd() < k ? 1 : 0, tag]);
  for (let w = 1; w <= YEAR; w++) {
    if (rnd() < effort) {
      done++;
      const skill = ME.base + ME.gain * done / YEAR;
      const round = (n, old) => { const x = p.tier + p.rr / CFG.rankSpan; return [...ask(n - old, chance(skill, x), "new"), ...ask(old, chance(skill - ME.forget, x), "old")]; };
      const avg = sun.length ? sun.reduce((a, b) => a + b, 0) / sun.length / CFG.sizes.sun : 0;
      if (p.rr >= CFG.rankSpan && p.tier < 8 && avg >= CFG.gateAvg && gateResult(round(CFG.sizes.gate, 10), p.tier, rule).pass) p = { tier: p.tier + 1, rr: p.stash, stash: 0, shield: true };
      const right = round(CFG.sizes.sun, 8).filter(x => x[1]).length;
      p = applyRR(p, rule.rr(right, CFG.sizes.sun), rule); sun.push(right); if (sun.length > 4) sun.shift();
    }
    out.push(p.tier * 300 + Math.min(299, p.rr));
  }
  return out;
}
const memo = {};
function pharmMean(effort) {
  if (memo[effort]) return memo[effort];
  let seed = 20270104; const rule = ruleAt(CFG.seasonStart), rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, sum = Array(YEAR + 1).fill(0);
  for (let i = 0; i < RUNS; i++) pharmYear(effort, rnd, rule).forEach((x, w) => { sum[w] += x / RUNS; });
  return memo[effort] = sum;
}
// ค่าเฉลี่ยของการจำลอง: [{ ...ระดับ, pos: { ด้าน: [53 ค่า] }, overall: [53 ค่า] }] คิดเฉพาะด้านที่เลือกและหน่วยกิตตอนนี้
export function project(on, credits) {
  const total = on.reduce((a, k) => a + credits[k], 0) || 1;
  return LEVELS.map(l => {
    const sum = pharmMean(l.effort), pos = {};
    for (const k of on) { const c = k === "pharm" ? null : checkWeeks(k, l.effort); pos[k] = c ? sum.map((_, w) => checkPos(c.filter(t => t <= w).length)) : sum; }
    return { ...l, pos, overall: sum.map((_, w) => on.reduce((a, k) => a + pos[k][w] * credits[k], 0) / total) };
  });
}
// สัปดาห์ที่จบไปแล้วนับจากวันเริ่ม ใช้หาแรงค์ที่ควรได้ ณ วันนั้น (ติดลบ = ยังไม่เริ่ม)
export const weeksDone = (S, day) => Math.min(YEAR, Math.floor(diffDays(since(S), day) / 7));
