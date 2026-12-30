// ตัวเราเอง 3 เวอร์ชันใน 1 ปี: ขยันเท่ากัน ต่างกันที่ความเก่ง ใช้กติกาเดียวกับเกมจริง (applyRR, gateResult)
// ตัวเลขความเก่งและเวลาทั้งหมดในไฟล์นี้คือค่าที่ Claude ประมาณ [C] ไม่ใช่ข้อมูลจริง ไม่บันทึกอะไร และไม่กระทบแรงค์
import { AREA_IDS } from "./areas.js";
import { CFG, applyRR, gateResult, checkPos, ruleAt } from "./rules.js";

export const YEAR = 52, RUNS = 120;
// base = ความรู้วันแรก, gain = เก่งขึ้นต่อปี, forget = ของเก่าที่หายไป (หน่วยเป็นแรงค์ใหญ่), speed = ใช้เวลาฝึกน้อยลงกี่เท่า
export const VERSIONS = [
  { id: "plain", name: "คนธรรมดา", color: "#3b6ea8", base: 0, gain: 2, forget: 0.5, speed: 1 },
  { id: "smart", name: "ฉลาด", color: "#c0632f", base: 0.6, gain: 3.2, forget: 0.3, speed: 1.35 },
  { id: "genius", name: "อัจฉริยะ", color: "#0f9170", base: 1.5, gain: 5, forget: 0.1, speed: 2 },
];
export const EFFORTS = [[0.5, "ครึ่งหนึ่ง"], [0.8, "8 ใน 10"], [1, "ทุกสัปดาห์"]];
// เวลาของแต่ละเป้าตามลำดับใน LADDER [สัปดาห์ที่คนธรรมดาต้องฝึก, อย่างน้อยกี่สัปดาห์หลังเป้าก่อนหน้า, เร็วสุดสัปดาห์ที่เท่าไรของปี]
// สองช่องหลังคือเวลาที่ความเก่งช่วยไม่ได้ เช่น รอพอร์ตครบ 3 เดือน
const PACE = {
  body: [[1, 1], [6, 5], [3, 3], [8, 7], [6, 4], [8, 6], [6, 6], [8, 6], [10, 8], [8, 8]],
  eng: [[1, 1], [2, 1], [5, 2], [4, 1], [3, 1], [6, 2], [4, 1], [24, 4], [4, 4], [4, 1], [6, 2], [5, 2], [5, 5], [30, 6], [30, 6]],
  invest: [[3, 1], [2, 1], [2, 1], [6, 2], [2, 1, 20], [4, 2, 26], [1, 1, 26], [1, 1, 39], [1, 1, 60]],
  speak: [[1, 1], [1, 1], [4, 2], [6, 4], [4, 2], [8, 6], [8, 6], [8, 5], [16, 8], [3, 1], [4, 2], [10, 6], [8, 4], [8, 4], [12, 8]],
  zh: [[2, 1], [7, 2], [9, 3], [4, 1], [4, 1], [5, 1], [9, 2], [9, 2], [12, 3], [17, 4], [20, 5], [20, 5]],
};
const SPEED = { body: () => 1 };                          // หุ่นใช้เวลาเท่ากันทุกคน
export function checkWeeks(area, v, effort) {
  const s = (SPEED[area] || (x => x.speed))(v), out = []; let t = 0;
  for (const [work, gap, floor = 0] of PACE[area]) { t = Math.max(t + Math.max(work / s / effort, gap), floor); out.push(t); }
  return out;
}
const sig = x => 1 / (1 + Math.exp(-x));
// โอกาสตอบถูก: ข้อสอบยากขึ้นตามแรงค์ที่อยู่ ความรู้เท่าระดับข้อสอบ = ถูกราว 66%
export const chance = (skill, tier) => sig(0.66 + (skill - tier) * 0.6);
function pharmYear(v, effort, rnd, rule) {
  let p = { tier: 0, rr: 0, stash: 0, shield: true }, done = 0; const sun = [], out = [0];
  const ask = (n, k, tag) => Array.from({ length: n }, () => ["", rnd() < k ? 1 : 0, tag]);
  for (let w = 1; w <= YEAR; w++) {
    if (rnd() < effort) {
      done++;
      const skill = v.base + v.gain * done / YEAR;
      const round = (n, old) => { const x = p.tier + p.rr / CFG.rankSpan, q = [...ask(n - old, chance(skill, x), "new"), ...ask(old, chance(skill - v.forget, x), "old")]; return q; };
      const play = q => { p = applyRR(p, rule.rr(q.filter(x => x[1]).length, q.length), rule); };
      const avg = sun.length ? sun.reduce((a, b) => a + b, 0) / sun.length / CFG.sizes.sun : 0;
      if (p.rr >= CFG.rankSpan && p.tier < 8 && avg >= CFG.gateAvg && gateResult(round(CFG.sizes.gate, 10), p.tier, rule).pass) p = { tier: p.tier + 1, rr: p.stash, stash: 0, shield: true };
      const s = round(CFG.sizes.sun, 8); play(s); sun.push(s.filter(x => x[1]).length); if (sun.length > 4) sun.shift();
    }
    out.push(p.tier * 300 + Math.min(299, p.rr));
  }
  return out;
}
const memo = {};   // ด้านที่ผู้เล่นเพิ่มเองไม่มีตัวเลขประมาณ จึงคิดเฉพาะด้านเริ่มต้นที่เลือกไว้
// ค่าเฉลี่ยของการจำลอง RUNS ครั้งต่อเวอร์ชัน: [{ id, name, color, pos: { ด้าน: [53 ค่า] }, overall: [53 ค่า] }]
export function project(credits, effort) {
  const rule = ruleAt(CFG.seasonStart);
  const base = memo[effort] ||= VERSIONS.map(v => {
    let seed = 20270104; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, sum = Array(YEAR + 1).fill(0);
    for (let i = 0; i < RUNS; i++) pharmYear(v, effort, rnd, rule).forEach((x, w) => { sum[w] += x / RUNS; });
    const pos = { pharm: sum };
    for (const k of AREA_IDS) if (k !== "pharm") { const c = checkWeeks(k, v, effort); pos[k] = sum.map((_, w) => checkPos(c.filter(t => t <= w).length)); }
    return { ...v, pos };
  });
  return base.map(v => ({ ...v, overall: v.pos.pharm.map((_, w) => AREA_IDS.reduce((a, k) => a + v.pos[k][w] * credits[k], 0) / AREA_IDS.reduce((a, k) => a + credits[k], 0)) }));
}
