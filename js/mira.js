// แปลงไฟล์ .json จาก mira เป็นชุดทบทวน รับเฉพาะรายการที่ verified === true
// ไม่แตะ DOM ผู้เรียกต้อง escape เอง ผลลัพธ์เป็นชุด use: "review" จึงไม่ออกในข้อสอบที่นับ RR
// รูปแบบ: { "source": "mira", "subject": "PHR351", "chapters": [{ "name": "...", "notes": [], "cards": [], "questions": [] }] }
// หรือรายการเดี่ยวๆ ที่ระบุ chapter เอง: { "source": "mira", "subject": "...", "notes": [...], "cards": [...], "questions": [...] }
const ALIAS = {
  notes: ["notes", "shortNotes", "short_notes", "summary"], cards: ["cards", "flashcards", "flash_cards"], questions: ["questions", "quiz", "quizzes"], chapters: ["chapters", "topics", "lessons"],
  title: ["title", "heading", "name"], points: ["points", "bullets", "content", "text", "body"], front: ["front", "question", "q"], back: ["back", "answer", "a"],
  text: ["text", "question", "q", "stem"], ans: ["ans", "answer", "correct"], wrong: ["wrong", "distractors"], options: ["options", "choices"], why: ["why", "explanation", "explain"],
  src: ["src", "source", "reference", "ref"], chapter: ["chapter", "topic", "lesson"], subject: ["subject", "course"],
};
const get = (o, k) => { for (const a of ALIAS[k]) if (o?.[a] !== undefined && o[a] !== null) return o[a]; };
const str = v => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
const list = v => Array.isArray(v) ? v : [];
const hash = s => { let a = 5381, b = 52711; for (const c of s) { const n = c.codePointAt(0); a = (a * 33 ^ n) >>> 0; b = (b * 31 + n) >>> 0; } return a.toString(36) + b.toString(36); };
const norm = s => str(s).toLowerCase().replace(/\s+/g, " ");
const KINDS = ["notes", "cards", "questions"];
const ours = j => /^life-rank-/.test(j?.format || "");

// ไฟล์จาก mira: ระบุ source/format เป็น mira หรือมีรายการที่ใช้ช่อง verified
export function isMira(j) {
  if (!j || typeof j !== "object" || ours(j)) return false;
  if ([j.source, j.format, j.generator].some(v => /^mira\b/i.test(str(v)))) return true;
  const items = Array.isArray(j) ? j : [j, ...list(get(j, "chapters"))].flatMap(c => KINDS.flatMap(k => list(get(c, k))));
  return items.some(x => x && typeof x === "object" && "verified" in x);
}

const MAKE = {
  notes: x => { const p = get(x, "points"), points = (Array.isArray(p) ? p : str(p).split(/\n+/)).map(s => str(s).replace(/^[-*•]\s+/, "")).filter(Boolean), title = str(get(x, "title")); return title && points.length && { title, points }; },
  cards: x => { const front = str(get(x, "front")), back = str(get(x, "back")); return front && back && { front, back }; },
  questions: x => {
    const text = str(get(x, "text")), opts = list(get(x, "options")).map(str); let a = get(x, "ans");
    // เฉลยเป็นลำดับ (เริ่ม 0) ใช้ได้เฉพาะตัวเลขที่ไม่ใช่ข้อความของตัวเลือก
    if (typeof a === "number" && opts.length && !opts.includes(String(a))) a = Number.isInteger(a) ? opts[a] : "";
    a = str(a); if (opts.length && !opts.includes(a)) return null;
    const wrong = [...new Set((opts.length ? opts : list(get(x, "wrong")).map(str)).filter(o => o && o !== a))];
    return text && a && wrong.length >= 3 && { lv: Number.isInteger(x.lv) && x.lv >= 1 && x.lv <= 5 ? x.lv : 2, text, ans: a, wrong, why: str(get(x, "why")) || `คำตอบคือ ${a}` };
  },
};
const LABEL = { notes: "Short note", cards: "การ์ด", questions: "ข้อสอบ" };
const kindOf = x => get(x, "options") || get(x, "wrong") ? "questions" : get(x, "back") && get(x, "front") ? "cards" : "notes";

// คืน { packs, unverified, bad: [ข้อความ], same } หนึ่งบทต่อหนึ่งชุด นำเข้าบทเดิมซ้ำจะแทนของเดิม
export function fromMira(j, lib, have = [], term = 1) {
  const root = Array.isArray(j) ? {} : j, rows = [], out = { packs: [], unverified: 0, bad: [], same: 0 };
  if (Array.isArray(j)) for (const x of j) rows.push([kindOf(x), x, null]);
  for (const k of KINDS) for (const x of list(get(root, k))) rows.push([k, x, null]);
  for (const c of Array.isArray(j) ? [] : list(get(root, "chapters"))) for (const k of KINDS) for (const x of list(get(c, k))) rows.push([k, x, c]);
  const by = new Map();
  rows.forEach(([k, x, c], i) => {
    if (x?.verified !== true) { out.unverified++; return; }        // ต้องเป็น true จริง ไม่รับ "true" หรือ 1
    const made = MAKE[k](x), own = get(x, "chapter") ?? get(root, "chapter"), chapter = c ? str(get(c, "title")) || str(c.id) : typeof own === "object" ? str(get(own, "title")) : str(own);
    const subject = str(get(x, "subject")) || str(get(c, "subject")) || str(get(root, "subject"));
    if (!made || !chapter || !subject) { out.bad.push(`${LABEL[k]}รายการที่ ${i + 1}: ${!subject ? "ไม่ระบุวิชา" : !chapter ? "ไม่ระบุบท" : "ข้อมูลไม่ครบ"}`); return; }
    // ชื่อหรือรหัสบทตรงกับที่มีอยู่ ให้เข้าไปรวมในบทเดิม
    const t = Object.values(lib.topics).find(t => t.id === str(c?.id) || t.id === chapter || norm(t.name) === norm(chapter) && norm(t.subject) === norm(subject));
    const topic = t || { id: "mira-" + hash(norm(subject) + "|" + norm(chapter)), name: chapter, subject, term: Object.values(lib.topics).find(t => norm(t.subject) === norm(subject))?.term ?? term };
    if (!by.has(topic.id)) by.set(topic.id, { topic, items: { notes: [], cards: [], questions: [] } });
    const G = by.get(topic.id), id = `mira-${k[0]}-${hash(topic.id + "|" + (str(x.id) || JSON.stringify(made)))}`;
    if (!G.items[k].some(y => y.id === id)) G.items[k].push({ id, topic: topic.id, ...made, src: str(get(x, "src")) });
  });
  for (const { topic, items } of by.values()) {
    const { id, name, subject, term } = topic, pid = "mira-pack-" + hash(id), cur = have.filter(p => p.id === pid).sort((a, b) => b.rev - a.rev)[0];
    const d = { format: "life-rank-pack", version: 1, id: pid, rev: (cur?.rev || 0) + 1, area: topic.area || "pharm", use: "review", source: "mira", title: `mira: ${name}`, topics: [{ id, name, subject, term }], ...items };
    if (cur && lib.packs.some(p => p.id === pid) && JSON.stringify({ ...cur.data, rev: 0 }) === JSON.stringify({ ...d, rev: 0 })) out.same++; else out.packs.push(d);
  }
  return out;
}
