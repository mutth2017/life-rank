// นัดจาก Google Calendar: แสดงอย่างเดียว [ผู้เล่น 1 ม.ค. 2027] ไม่เป็นเหตุการณ์ ไม่เข้า weekItems จึงไม่กระทบวินัย (DIS) หรือแรงค์
const two = n => String(n).padStart(2, "0");
const dayOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, timeOf = d => `${two(d.getHours())}:${two(d.getMinutes())}`;
// นัดของวันหนึ่งตามเวลาในเครื่อง: [{ at, text, note }] at ว่าง = ทั้งวัน นัดข้ามวันขึ้นทุกวันที่คาบเกี่ยว
export function eventsOn(events, day) {
  return events.flatMap(e => {
    const text = e.title || "(ไม่มีชื่อ)";
    if (e.allDay) { const end = e.end > e.start ? e.end : e.start + "~"; return day >= e.start && day < end ? [{ at: "", text, note: "ทั้งวัน" }] : []; }
    const a = new Date(e.start), b = new Date(e.end), from = dayOf(a), last = b > a ? dayOf(new Date(b - 1)) : from;
    if (day < from || day > last) return [];
    if (from === last) return [{ at: timeOf(a), text, note: b > a ? `ถึง ${timeOf(b)}` : "" }];
    return [day === from ? { at: timeOf(a), text, note: "ถึงวันถัดไป" } : day === last ? { at: "", text, note: `ต่อจากวันก่อน ถึง ${timeOf(b)}` } : { at: "", text, note: "ทั้งวัน" }];
  }).sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : 0);
}
