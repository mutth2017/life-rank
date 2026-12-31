// ค่าสถานะ 7 ด้านแบบ RPG (0-40) คำนวณจาก derive() ทุกครั้ง ไม่เก็บเป็นข้อมูล ไม่กระทบแรงค์ [ผู้เล่น ยืนยัน 1 ม.ค. 2027]
// 1 แรงค์ใหญ่ = 5 แต้ม ถึง Radiant = 40 ถึงเป้าครบทุกด้านที่เปิด (หน่วยกิตปกติ) = แรงค์รวมถึงแรงค์ถัดไป
import { AREAS } from "./areas.js";
import { addDays, weekOf } from "./rules.js";
import { tally, weekItems } from "./steady.js";

export const MAX = 40, PER_TIER = 5, WEEKS = 8;
// เป้าของด้านหุ่นข้อไหนเป็น STR (นับจาก 1 ตามลำดับใน LADDER.body) ข้ออื่นเป็น VIT ถ้าแก้ LADDER.body ต้องแก้ที่นี่ด้วย
export const STR_GOALS = [2, 3, 4, 5, 8, 13, 16, 19, 25];
export const LNG = { eng: 4, zh: 1 };                     // ตามหน่วยกิตปกติ คงที่ ปรับหน่วยกิตแล้วค่าจึงไม่กระโดด
export const STATS = [
  { id: "INT", name: "ปัญญา", from: "เภสัช เรียน และสอบ", color: "#4C70A8", areas: ["pharm"] },
  { id: "STR", name: "ร่างกาย", from: "เวท ความแข็งแรง", color: "#B0603A", areas: ["body"] },
  { id: "VIT", name: "สุขภาพ", from: "นอน คาร์ดิโอ ไขมัน ตรวจสุขภาพ", color: "#4E8A48", areas: ["body"] },
  { id: "LNG", name: "ภาษา", from: "อังกฤษ จีน", color: "#2F8073", areas: ["eng", "zh"] },
  { id: "CHA", name: "การสื่อสาร", from: "พูด ฟัง เข้าสังคม", color: "#A85C84", areas: ["speak"] },
  { id: "WLT", name: "การเงิน", from: "ลงทุน ธุรกิจ", color: "#94701C", areas: ["invest"] },
  { id: "DIS", name: "วินัย", from: "ทำตามแผน สอบตรงเวลา", color: "#5B5470", areas: [] },
];
const cap = v => Math.max(0, Math.min(MAX, v)), ofPos = pos => cap(pos / 300 * PER_TIER);
export const isStr = n => STR_GOALS.includes(n);
// แต้มของ STR และ VIT เมื่อผ่านเป้าของด้านหุ่นแล้ว n ข้อ
export function bodyStats(n) { const s = STR_GOALS.filter(g => g <= n).length; return { STR: cap(s * 5), VIT: cap((n - s) * 2.5) }; }
// วินัย: % ที่ทำตามแผนของ 8 สัปดาห์ล่าสุดที่จบแล้ว สัปดาห์ที่ยังไม่มีนับเป็น 0 ค่าจึงค่อยๆ ขึ้น สัปดาห์ละไม่เกิน 5
export function discipline(S, lib, day) {
  let sum = 0;
  for (let i = 1; i <= WEEKS; i++) { const t = tally(weekItems(S, lib, addDays(weekOf(day), -7 * i), day)); if (t.n) sum += t.done / t.n; }
  return cap(sum / WEEKS * MAX);
}
// v = ค่าตอนนี้, goal = เป้า (null = ด้านนี้ปิดอยู่ ไม่มีผลกับแรงค์)
export function statsOf(S, lib, day) {
  const next = Math.min(8, Math.floor(S.overall / 300) + 1), body = bodyStats(Math.floor(S.pos.body / 100)), bodyGoal = bodyStats(next * 3), lang = S.on.filter(k => LNG[k]);
  const list = STATS.map(s => {
    const on = !s.areas.length || s.areas.some(k => S.on.includes(k));
    let v = 0, goal = next * PER_TIER;
    if (s.id === "DIS") { v = discipline(S, lib, day); goal = [8, 20, 32].find(x => x > v) || MAX; }   // ระดับ 20/50/80% ของหน้าความสม่ำเสมอ
    else if (!on) goal = null;
    else if (s.id in body) { v = body[s.id]; goal = bodyGoal[s.id]; }
    else if (s.id === "LNG") v = ofPos(lang.reduce((a, k) => a + S.pos[k] * LNG[k], 0) / lang.reduce((a, k) => a + LNG[k], 0));
    else v = ofPos(S.pos[s.areas[0]]);
    return { ...s, on, v, goal };
  });
  const top = Math.max(...list.flatMap(s => [s.v, s.goal || 0]));
  return { list, next, level: Math.floor(list.reduce((a, s) => a + s.v, 0) + 1e-9), ring: [10, 20, MAX].find(x => x >= top) };
}
export const show = v => String(Math.floor(v * 10 + 1e-9) / 10);   // ปัดลง ไม่ให้ดูเหมือนถึงเป้าทั้งที่ยังไม่ถึง
export const areasOpen = (S, s) => s.areas.filter(k => S.on.includes(k) && AREAS[k]);
