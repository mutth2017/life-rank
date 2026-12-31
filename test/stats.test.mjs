import test from "node:test"; import assert from "node:assert/strict";
import * as R from "../js/rules.js"; import * as X from "../js/stats.js"; import { LADDER } from "../js/areas.js";
let n = 0; const ev = (type, day, d = {}) => ({ id: "e" + String(++n).padStart(5, "0"), t: +new Date(day + "T12:00:00"), type, day, ...d });
const checks = (area, k, day = "2027-01-05") => Array.from({ length: k }, () => ev("check", day, { area, note: "x" }));
const at = (E, day) => { const S = R.derive(E, +new Date(day + "T13:00:00")), lib = R.libraryOf([], S), r = X.statsOf(S, lib, day); return { S, lib, ...r, v: Object.fromEntries(r.list.map(s => [s.id, s.v])), g: Object.fromEntries(r.list.map(s => [s.id, s.goal])) }; };

test("เริ่มใหม่: ทุกค่าเป็น 0 เป้าคือ Bronze", () => {
  const a = at([], "2027-01-01"); assert.ok(a.list.every(s => s.v === 0)); assert.equal(a.level, 0); assert.equal(a.ring, 10);
  assert.deepEqual(a.g, { INT: 5, STR: 10, VIT: 2.5, LNG: 5, CHA: 5, WLT: 5, DIS: 8 });
});
test("แบ่งเป้าหุ่นเป็น STR กับ VIT เต็ม 40 ที่ข้อ 24 พอดี", () => {
  assert.equal(LADDER.body.length, 27); assert.match(LADDER.body[1][0], /เข้ายิม/); assert.match(LADDER.body[6][0], /นอน/); assert.match(LADDER.body[18][0], /โปรแกรมฝึก/);
  assert.deepEqual(X.bodyStats(24), { STR: 40, VIT: 40 }); assert.deepEqual(X.bodyStats(27), { STR: 40, VIT: 40 }); assert.deepEqual(X.bodyStats(3), { STR: 10, VIT: 2.5 });
  assert.deepEqual(at(checks("body", 4), "2027-01-06").v.STR, 15);
});
test("ถึงเป้าทั้ง 6 ค่า แรงค์รวมถึงแรงค์ถัดไป และปรับหน่วยกิตแล้วค่าไม่เปลี่ยน", () => {
  const E = [ev("setting", "2027-01-04", { k: "x", v: 1 }), ...["body", "eng", "speak", "invest", "zh"].flatMap(k => checks(k, 3))];
  for (let i = 0; i < 15; i++) E.push(ev("round", R.addDays("2027-01-05", i * 7), { kind: "free", qs: Array.from({ length: 20 }, (_, j) => ["q" + j, 1, j % 2 ? "old" : "new", "t", "S"]) }));
  const before = at(E, "2027-04-20"); assert.equal(before.v.INT < 5, true, "RR เต็มแต่ยังไม่ผ่านด่าน ต้องยังไม่ถึงเป้า"); assert.equal(before.S.overall < 300, true); assert.equal(X.show(before.v.INT), "4.9");
  E.push(ev("round", "2027-04-21", { kind: "gate", qs: Array.from({ length: 20 }, (_, j) => ["q" + j, 1, j % 2 ? "old" : "new", "t", "S"]) }));
  const a = at(E, "2027-04-22"); assert.equal(R.rankAt(a.S.overall).tier, 1); assert.equal(a.next, 2); assert.equal(a.v.LNG, 5); assert.equal(a.g.LNG, 10);
  E.push({ ...ev("credits", "2027-04-22", { credits: { pharm: 5, body: 3, eng: 3, invest: 1, speak: 2, zh: 4 } }) });
  assert.deepEqual(at(E, "2027-04-22").v, a.v);
});
test("ภาษา 4:1 และด้านที่ปิดไม่มีเป้า", () => {
  assert.equal(X.show(at(checks("eng", 3), "2027-01-06").v.LNG), "4"); assert.equal(X.show(at(checks("zh", 3), "2027-01-06").v.LNG), "1");
  const off = at([ev("areas", "2027-01-05", { on: ["pharm", "zh"], credits: { pharm: 9, body: 0, eng: 0, invest: 0, speak: 0, zh: 9 } }), ...checks("zh", 3)], "2027-01-06");
  assert.equal(off.v.LNG, 5); assert.equal(off.g.STR, null); assert.equal(off.v.STR, 0); assert.equal(off.g.DIS, 8);
});
test("วินัย: ทำครบ 1 สัปดาห์ = 5 แต้ม ก่อนจบสัปดาห์ยังไม่ขึ้น", () => {
  const base = [ev("start", "2027-01-04")], S = R.derive(base, +new Date("2027-01-04T13:00")), lib = R.libraryOf([], S), plan = R.weekPlan(S, lib, "2027-01-04");
  const E = [...base, ...plan.map(b => ev("did", "2027-01-05", { key: `2027-01-04|${b.id}` }))];
  assert.equal(at(E, "2027-01-10").v.DIS, 0); assert.equal(at(E, "2027-01-11").v.DIS, 5); assert.equal(at(E, "2027-03-15").v.DIS, 0);
});
