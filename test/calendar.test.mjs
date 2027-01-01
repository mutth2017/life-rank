// ต้องมี ical.js: npm i --no-save ical.js@2.2.1 แล้วรัน TZ=Asia/Bangkok node --test test/calendar.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import ICAL from "ical.js";
import { goodDay, readEvents, secretUrl } from "../supabase/functions/calendar/ics.js"; import { eventsOn } from "../js/calendar.js";
const VTZ = ["BEGIN:VTIMEZONE", "TZID:Asia/Bangkok", "BEGIN:STANDARD", "TZOFFSETFROM:+0700", "TZOFFSETTO:+0700", "TZNAME:GMT+7", "DTSTART:19700101T000000", "END:STANDARD", "END:VTIMEZONE"];
const ev = (uid, ...l) => ["BEGIN:VEVENT", "UID:" + uid, ...l, "END:VEVENT"], B = "TZID=Asia/Bangkok:";
const ics = (...e) => ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:เรียน", "X-WR-TIMEZONE:Asia/Bangkok", ...VTZ, ...e.flat(), "END:VCALENDAR"].join("\r\n");
const read = (...e) => readEvents(ICAL, ics(...e), "2027-01-04", "2027-01-10");
const on = (r, d) => eventsOn(r.events, d).map(x => `${x.at} ${x.text}`);

test("รับเฉพาะที่อยู่ลับของ Google", () => {
  const ok = "https://calendar.google.com/calendar/ical/me%40gmail.com/private-0123abc/basic.ics";
  assert.equal(secretUrl(" " + ok + " "), ok); assert.equal(secretUrl(ok.replace("https", "webcal")), ok);
  for (const x of [null, "", "http://169.254.169.254/", ok.replace("calendar.google.com", "calendar.google.com.evil.io"), ok.replace("https://", "https://evil.io@"), ok + "?x=1", ok.replace("private-0123abc", "public"), ok.replace("me%40gmail.com", "../../x/y")]) assert.equal(secretUrl(x), null);
  assert.ok(goodDay("2027-01-04")); assert.ok(!goodDay("2027-13-04"));
});
test("นัดซ้ำทุกสัปดาห์: ตัดวันที่ลบ ย้ายวันที่เลื่อน และข้ามที่ยกเลิก", () => {
  const r = read(ev("a", `DTSTART;${B}20261102T090000`, `DTEND;${B}20261102T110000`, "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR", `EXDATE;${B}20270106T090000`, "SUMMARY:เลคเชอร์", "LOCATION:ลับ", "DESCRIPTION:ลับ"),
    ev("a", `RECURRENCE-ID;${B}20270108T090000`, `DTSTART;${B}20270109T130000`, `DTEND;${B}20270109T140000`, "SUMMARY:เลคเชอร์ (เลื่อน)"),
    ev("b", "DTSTART:20270105T030000Z", "DTEND:20270105T040000Z", "STATUS:CANCELLED", "SUMMARY:ยกเลิก"), ev("c", `DTSTART;${B}20200101T090000`, `DTEND;${B}20200101T100000`, "RRULE:FREQ=DAILY;UNTIL=20200201T000000Z", "SUMMARY:เก่า"));
  assert.equal(r.name, "เรียน"); assert.deepEqual(on(r, "2027-01-04"), ["09:00 เลคเชอร์"]); assert.deepEqual(on(r, "2027-01-06"), []); assert.deepEqual(on(r, "2027-01-08"), []); assert.deepEqual(on(r, "2027-01-09"), ["13:00 เลคเชอร์ (เลื่อน)"]);
  assert.ok(!JSON.stringify(r).includes("ลับ") && !JSON.stringify(r).includes("ยกเลิก") && !JSON.stringify(r).includes("เก่า"));
});
test("เวลา UTC ทั้งวัน ข้ามวัน และไม่ระบุเขตเวลา", () => {
  const r = read(ev("u", "DTSTART:20270104T180000Z", "DTEND:20270104T190000Z", "SUMMARY:ตีหนึ่ง"), ev("d", "DTSTART;VALUE=DATE:20270105", "DTEND;VALUE=DATE:20270107", "SUMMARY:ค่าย"), ev("n", `DTSTART;${B}20270107T220000`, `DTEND;${B}20270108T020000`, "SUMMARY:เวร"), ev("f", "DTSTART:20270110T080000", "DTEND:20270110T090000", "SUMMARY:ลอย"), ev("y", "DTSTART;VALUE=DATE:20200104", "RRULE:FREQ=YEARLY", "SUMMARY:วันเกิด"));
  assert.deepEqual(on(r, "2027-01-04"), [" วันเกิด"]); assert.deepEqual(on(r, "2027-01-05"), [" ค่าย", "01:00 ตีหนึ่ง"]); assert.deepEqual(on(r, "2027-01-06"), [" ค่าย"]); assert.deepEqual(on(r, "2027-01-07"), ["22:00 เวร"]);
  assert.deepEqual(on(r, "2027-01-08"), [" เวร"]); assert.deepEqual(on(r, "2027-01-10"), ["08:00 ลอย"]);
});
test("ปฏิทินใหญ่ยังอ่านทัน", () => {
  const many = Array.from({ length: 4000 }, (_, i) => ev("m" + i, `DTSTART;${B}2025${String(i % 12 + 1).padStart(2, "0")}10T090000`, `DTEND;${B}2025${String(i % 12 + 1).padStart(2, "0")}10T100000`, "SUMMARY:x"));
  const t = Date.now(); read(...many, ev("z", `DTSTART;${B}20100101T090000`, `DTEND;${B}20100101T100000`, "RRULE:FREQ=DAILY", "SUMMARY:ทุกวัน")); const ms = Date.now() - t; console.log("ms", ms); assert.ok(ms < 1500);
});
