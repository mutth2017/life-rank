// Read a Google Calendar iCal feed: list the events of a few days, with repeats expanded. Pure, so it can be tested with Node.
// Only title and time come out: notes, places and guests stay behind.
const DAY = 864e5, MAX_STEPS = 20000;

// Only Google's own "secret address in iCal format". Anything else is refused, so the function cannot be used to open other sites.
export function secretUrl(x) {
  if (typeof x !== "string" || x.length > 600) return null;
  const m = /^(?:https|webcal):\/\/calendar\.google\.com(\/calendar\/ical\/[A-Za-z0-9%._@+-]+\/private-[A-Za-z0-9]+\/basic\.ics)$/.exec(x.trim());
  return m ? "https://calendar.google.com" + m[1] : null;
}
export const goodDay = x => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));

// from, to: days (YYYY-MM-DD). One spare day on each side covers every time zone; the app keeps the days it shows.
export function readEvents(ICAL, text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text)), lo = Date.parse(from) - DAY, hi = Date.parse(to) + 2 * DAY, out = [];
  const zone = root.getFirstPropertyValue("x-wr-timezone") || "Asia/Bangkok";
  for (const z of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(z);
  const ms = t => t.isDate || t.zone === ICAL.Timezone.localTimezone ? Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second) - (t.isDate ? 0 : offset(zone, t)) : t.toUnixTime() * 1000;
  const put = (ev, a, b) => {
    const s = ms(a), e = Math.max(ms(b), s);
    if (s >= hi || (e <= lo && s < lo)) return;
    const stamp = (t, v) => t.isDate ? t.toString() : new Date(v).toISOString();
    out.push({ title: String(ev.summary || "").slice(0, 200), start: stamp(a, s), end: stamp(b, e), allDay: a.isDate });
  };
  const all = root.getAllSubcomponents("vevent"), moved = new Map();
  for (const c of all) { const r = c.getFirstPropertyValue("recurrence-id"); if (r) { const u = c.getFirstPropertyValue("uid"); if (!moved.has(u)) moved.set(u, new Set()); moved.get(u).add(ms(r)); } }
  for (const c of all) {
    if (String(c.getFirstPropertyValue("status") || "").toUpperCase() === "CANCELLED") continue;
    if (!c.getFirstPropertyValue("dtstart")) continue;
    const ev = new ICAL.Event(c);
    if (ev.isRecurrenceException() || !ev.isRecurring()) { put(ev, ev.startDate, ev.endDate); continue; }
    const skip = moved.get(ev.uid), len = ev.duration, span = len.toSeconds() * 1000, last = c.getFirstPropertyValue("rrule")?.until;
    if (last && !c.hasProperty("rdate") && ms(last) + span + DAY < lo) continue;
    const it = ev.iterator(); let t, n = 0;
    while ((t = it.next()) && n++ < MAX_STEPS) {
      const s = ms(t); if (s >= hi) break;
      if (s + span < lo || skip?.has(s)) continue;
      const end = t.clone(); end.addDuration(len); put(ev, t, end);
    }
  }
  return { name: String(root.getFirstPropertyValue("x-wr-calname") || "").slice(0, 80), events: out.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0).slice(0, 500) };
}
// A time without a zone is read in the calendar's own zone
function offset(zone, t) {
  const u = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  try { return Date.parse(new Date(u).toLocaleString("en-US", { timeZone: zone }) + " UTC") - u; } catch { return 7 * 36e5; }
}
