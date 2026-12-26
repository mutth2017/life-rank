// แปลงข้อความที่ผู้ใช้นำเข้า (JSON, CSV/TSV, Markdown) เป็นชุดเนื้อหา life-rank-pack
// ไม่แตะ DOM และไม่ escape HTML ผู้เรียกต้อง escape เอง
const MAX_BYTES = 2 * 1024 * 1024, MAX_ITEMS = 2000, MAX_ERR = 100;
const NATIVE = ["life-rank-pack", "life-rank-bundle", "life-rank-backup"];
const AREA = ["pharm", "body", "eng", "invest", "speak", "zh"];
const LIST = { quiz: "questions", cards: "cards", tips: "books" };
const MEASURE = "ลองทำแล้วจดผลก่อนกับหลัง";
const HELP = {
  quiz: "ใช้ได้: JSON, CSV (โจทย์,คำตอบ,ลวง1,ลวง2,ลวง3) หรือ Markdown (ขึ้นข้อด้วย 1. หรือ ## แล้วใช้ - [x] / - [ ])",
  cards: "ใช้ได้: JSON, CSV (หน้า,หลัง), บรรทัดแบบ หน้า :: หลัง หรือคู่ ถาม: / ตอบ:",
  tips: "ใช้ได้: JSON, CSV (หัวข้อ,รายละเอียด,วัดผล) หรือบรรทัดแบบ - หัวข้อ: รายละเอียด",
};
// ชื่อคีย์/หัวคอลัมน์ที่ยอมรับ
const KEYS = {
  q: ["question", "text", "q", "โจทย์", "คำถาม"],
  ans: ["answer", "ans", "a", "คำตอบ", "เฉลย"],
  wrong: ["wrong", "distractors", "distractor", "ตัวลวง", "ลวง"],
  options: ["options", "option", "choices", "choice", "ตัวเลือก"],
  why: ["explain", "explanation", "why", "เหตุผล", "คำอธิบาย"],
  front: ["front", "หน้า"], back: ["back", "หลัง"],
  title: ["title", "หัวข้อ"], detail: ["detail", "why", "รายละเอียด"], measure: ["measure", "วัดผล"],
};
const FIELDS = { quiz: ["q", "ans", "wrong", "options", "why"], cards: ["front", "back"], tips: ["title", "detail", "measure"] };
const LETTERS = ["abcdef", "กขคงจฉ"];

const str = v => typeof v === "string" ? v.trim() : typeof v === "number" || typeof v === "boolean" ? String(v) : "";
const letterIndex = c => Math.max(...LETTERS.map(s => s.indexOf(c.toLowerCase())));

// หาเฉลยจากตัวเลือก: ข้อความตรงกัน > เลขลำดับเริ่ม 0 > ตัวอักษร
function pick(options, ans, labels) {
  if (typeof ans === "number") return Number.isInteger(ans) && ans >= 0 && ans < options.length ? ans : -1;
  const a = str(ans), exact = options.indexOf(a);
  if (exact >= 0) return exact;
  const m = a.match(/^\(?([a-fก-ฉ])(?:\s*[).]|\s*$)/i);
  if (!m) return -1;
  const i = letterIndex(m[1]);
  return labels ? labels.indexOf(i) : i < options.length ? i : -1;
}

// ตรวจหนึ่งรายการ คืน { item } หรือ { bad: ข้อความ }
function check(kind, r) {
  if (kind === "cards") {
    const front = str(r.front), back = str(r.back);
    return front && back ? { item: { front, back } } : { bad: "หน้าหรือหลังการ์ดว่าง" };
  }
  if (kind === "tips") {
    const title = str(r.title), why = str(r.detail), measure = str(r.measure) || MEASURE;
    return title && why ? { item: { title, why, measure } } : { bad: "ต้องมีทั้งหัวข้อและรายละเอียด" };
  }
  const text = str(r.q);
  if (!text) return { bad: "โจทย์ว่าง" };
  let ans = str(r.ans), wrong = r.wrong;
  if (r.options !== undefined) {
    if (!Array.isArray(r.options)) return { bad: "ตัวเลือกต้องเป็นรายการ" };
    const opts = r.options.map(str);
    if (r.correct !== undefined) {
      if (r.correct.length !== 1) return { bad: "ต้องมีข้อถูกข้อเดียว" };
      ans = opts[r.correct[0]];
    } else {
      if (str(r.ans) === "") return { bad: "คำตอบว่าง" };
      const i = pick(opts, r.ans, r.labels);
      if (i < 0) return { bad: "เฉลยไม่ตรงกับตัวเลือกใด" };
      ans = opts[i];
    }
    if (opts.some(o => !o)) return { bad: "มีตัวเลือกว่าง" };
    if (new Set(opts).size !== opts.length) return { bad: "ตัวเลือกซ้ำกัน" };
    wrong = opts.filter(o => o !== ans);
  }
  if (!ans) return { bad: "คำตอบว่าง" };
  wrong = Array.isArray(wrong) ? wrong.map(str).filter(Boolean) : [];
  if (wrong.length < 3) return { bad: "ต้องมีตัวลวงอย่างน้อย 3 ตัว" };
  if (new Set([ans, ...wrong]).size !== wrong.length + 1) return { bad: "ตัวเลือกซ้ำกัน" };
  return { item: { text, ans, wrong, why: str(r.why) || "คำตอบคือ " + ans } };
}

// ---------- JSON ----------
function fromObject(kind, o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const low = new Map(Object.entries(o).map(([k, v]) => [k.trim().toLowerCase(), v])), r = {};
  for (const f of FIELDS[kind]) { const k = KEYS[f].find(k => low.has(k)); if (k) r[f] = low.get(k); }
  return r;
}
function fromJson(parsed, kind, out) {
  const groups = Array.isArray(parsed) ? [[kind, parsed]]
    : [["quiz", parsed?.questions], ["cards", parsed?.cards], ["tips", parsed?.tips], ["tips", parsed?.books]].filter(g => Array.isArray(g[1]));
  for (const [k, list] of groups) list.forEach((o, i) => {
    const r = fromObject(k, o), at = `${k === "quiz" ? "ข้อ" : k === "cards" ? "การ์ด" : "ทิป"}ที่ ${i + 1}`;
    r ? out.add(k, r, at) : out.bad(at, "ไม่ใช่ข้อมูลแบบ { ... }");
  });
}

// ---------- CSV / TSV ----------
function delimiterOf(s) {
  const n = { "\t": 0, ",": 0, ";": 0 };
  let quoted = false;
  for (const c of s) { if (c === '"') quoted = !quoted; else if (!quoted) { if (c === "\n") break; if (c in n) n[c]++; } }
  return n["\t"] ? "\t" : n[";"] > n[","] ? ";" : ",";
}
// อ่านตาม RFC 4180 ถ้าแถวไหนคำพูดเสีย จะข้ามบรรทัดนั้นแล้วอ่านต่อ
function parseCsv(s, d, out) {
  const rows = [];
  let i = 0, line = 1;
  while (i < s.length && rows.length <= MAX_ITEMS + 1 && !out.full()) {
    const start = i, startLine = line, cells = [];
    let bad = "";
    for (;;) {
      let v = "";
      while (s[i] === " ") v += s[i++];
      if (s[i] === '"') {
        v = ""; i++;
        for (;;) {
          const j = s.indexOf('"', i);
          if (j < 0) { bad = "เครื่องหมายคำพูดไม่ได้ปิด"; break; }
          const part = s.slice(i, j); v += part; line += part.split("\n").length - 1; i = j + 1;
          if (s[i] !== '"') break;
          v += '"'; i++;
        }
        while (!bad && s[i] === " " && d !== " ") i++;
        if (!bad && i < s.length && s[i] !== d && s[i] !== "\n") bad = "มีข้อความต่อท้ายเครื่องหมายคำพูด";
      } else {
        const from = i;
        while (i < s.length && s[i] !== d && s[i] !== "\n") i++;
        v += s.slice(from, i);
      }
      if (bad) break;
      cells.push(v.trim());
      if (s[i] !== d) break;
      i++;
    }
    if (bad) {
      out.bad(`บรรทัด ${startLine}`, bad);
      const nl = s.indexOf("\n", start);
      i = nl < 0 ? s.length : nl + 1; line = startLine + 1;
      continue;
    }
    i++; line++;
    if (cells.some(Boolean)) rows.push({ cells, line: startLine });
  }
  return rows;
}
function headerOf(kind, cells) {
  const map = cells.map(c => {
    const name = c.slice(0, 40).toLowerCase().replace(/[\s_]*(\d+|[a-fก-ฉ])?$/, m => /\d|[\s_]/.test(m) ? "" : m).trim();
    return FIELDS[kind].find(f => KEYS[f].includes(name));
  });
  const has = f => map.includes(f);
  const ok = kind === "quiz" ? has("q") && has("ans") : kind === "cards" ? has("front") && has("back") : has("title") && has("detail");
  return ok ? map : null;
}
function fromCsv(s, kind, out) {
  const rows = parseCsv(s, delimiterOf(s), out);
  if (!rows.length) return;
  const head = headerOf(kind, rows[0].cells);
  for (const { cells, line } of head ? rows.slice(1) : rows) {
    const at = `บรรทัด ${line}`;
    let r = {};
    if (head) head.forEach((f, i) => {
      const v = cells[i] ?? "";
      if (f === "wrong" || f === "options") { r[f] ||= []; if (v) r[f].push(v); }
      else if (f) r[f] = v;
    });
    else {
      const max = { quiz: 6, cards: 2, tips: 3 }[kind];
      if (cells.slice(max).some(Boolean)) { out.bad(at, `คอลัมน์เกิน ${max} ช่อง (ถ้าข้อความมีตัวคั่นให้ครอบด้วย "...")`); continue; }
      r = kind === "quiz" ? { q: cells[0], ans: cells[1], wrong: cells.slice(2) }
        : kind === "cards" ? { front: cells[0], back: cells[1] } : { title: cells[0], detail: cells[1], measure: cells[2] };
    }
    out.add(kind, r, at);
  }
}

// ---------- Markdown / ข้อความ ----------
const ANSWER = /^(?:ตอบ|เฉลย|คำตอบ|answer|ans)\s*[:：]\s*(.*)$/i;
const WHY = /^(?:>\s?|(?:เหตุผล|why|explain)\s*[:：]\s*)(.*)$/i;
const join = (a, b) => a ? `${a}\n${b}` : b;

function mdQuiz(lines, out) {
  const hashes = lines.some(l => /^\s*##\s+/.test(l));
  const begin = hashes ? /^##\s+(?:\d+\s*[.)]\s+)?(.*)$/ : /^\d+\s*[.)](?:\s+(.*))?$/;
  let c = null, stray = false;
  const flush = () => {
    if (!c) return;
    const r = { q: c.q, why: c.why };
    if (c.opts.length) Object.assign(r, { options: c.opts, labels: c.labels.length ? c.labels : undefined, ans: c.ans });
    else Object.assign(r, { ans: c.ans, wrong: [] });
    if (c.marked) r.correct = c.correct;
    out.add("quiz", r, `บรรทัด ${c.line}`); c = null;
  };
  lines.forEach((raw, n) => {
    const l = raw.trim();
    let m;
    if (!l) return;
    if ((m = l.match(begin))) { flush(); stray = false; c = { q: m[1] || "", line: n + 1, opts: [], labels: [], correct: [], ans: "", why: "", last: "q" }; return; }
    if (/^#/.test(l)) return;
    if (!c) { if (!stray) out.bad(`บรรทัด ${n + 1}`, "ไม่พบจุดเริ่มข้อ (1. หรือ ##)"); stray = true; return; }
    if ((m = l.match(/^[-*+]\s*\[([ xX✓]?)\]\s*(.*)$/))) { c.marked = true; if (m[1].trim()) c.correct.push(c.opts.length); c.opts.push(m[2]); c.last = "opt"; }
    else if ((m = l.match(ANSWER))) { c.ans = m[1]; c.last = "ans"; }
    else if ((m = l.match(WHY))) { c.why = join(c.why, m[1]); c.last = "why"; }
    else if ((m = l.match(/^\(?([a-fก-ฉ])\s*[.)]\s*(.*)$/i))) { c.labels.push(letterIndex(m[1])); c.opts.push(m[2]); c.last = "opt"; }
    else if (c.last === "q") c.q = join(c.q, l);
    else if (c.last === "why") c.why = join(c.why, l);
    else out.bad(`บรรทัด ${n + 1}`, "อ่านบรรทัดนี้ไม่ออก จึงข้ามไป");
  });
  flush();
}

function mdCards(lines, out) {
  let c = null, blank = false;
  const flush = () => { if (c) out.add("cards", c, `บรรทัด ${c.line}`); c = null; };
  lines.forEach((raw, n) => {
    const l = raw.trim();
    let m;
    if (!l) { blank = true; if (c?.back) c.back += "\n"; return; }
    const two = l.match(/^(?:[-*+]\s+)?(.*?)(?:^|\s)::(?:\s|$)(.*)$/);
    if ((m = l.match(/^(?:Q|ถาม)\s*[:：]\s*(.*)$/i))) { flush(); c = { front: m[1], back: "", line: n + 1, side: "front" }; }
    else if (c && (m = l.match(/^(?:A|ตอบ)\s*[:：]\s*(.*)$/i))) { c.side = "back"; c.back = m[1]; }
    else if (two && (!c || c.side !== "back" || blank)) { flush(); out.add("cards", { front: two[1], back: two[2] }, `บรรทัด ${n + 1}`); }
    else if (c) c[c.side] = join(c[c.side], l);
    else if (!/^#/.test(l)) out.bad(`บรรทัด ${n + 1}`, "ไม่ใช่รูปแบบ หน้า :: หลัง");
    blank = false;
  });
  flush();
}

function mdTips(lines, out) {
  let c = null;
  const flush = () => { if (c) out.add("tips", c, `บรรทัด ${c.line}`); c = null; };
  lines.forEach((raw, n) => {
    const l = raw.trim();
    let m;
    if (!l) return;
    if (c && (m = l.match(/^(?:[-*+]\s+)?(?:วัดผล|measure)\s*[:：]\s*(.*)$/i))) c.measure = m[1];
    else if (/^[-*+]\s+/.test(raw)) {
      flush();
      const body = l.replace(/^[-*+]\s+/, ""), cut = body.match(/[:：](?!\/\/)/);
      c = { title: cut ? body.slice(0, cut.index) : body, detail: cut ? body.slice(cut.index + 1).trim() : "", line: n + 1 };
    } else if (c && /^\s/.test(raw)) c.detail = join(c.detail, l);
    else if (!/^#/.test(l)) { flush(); out.bad(`บรรทัด ${n + 1}`, "ไม่ใช่รูปแบบ - หัวข้อ: รายละเอียด"); }
  });
  flush();
}

function looksMarkdown(s, kind) {
  if (kind === "cards") return /\s::(\s|$)|^[ \t]*(Q|ถาม)\s*[:：]/im.test(s);
  if (kind === "tips") return /^[-*+]\s/.test(s.replace(/^(?:[ \t]*(?:#.*)?\n)*[ \t]*/, ""));
  return /^[ \t]*(##\s|[-*+]\s*\[[ xX✓]?\]|(ตอบ|เฉลย|answer)\s*[:：])/im.test(s) || /^[ \t]*\d+[.)]\s.*\n\s*\(?[a-fก-ฉ][.)]/im.test(s);
}

// ---------- ทางเข้าหลัก ----------
export function textToPack(text, { kind, area, topic, term, name, now = Date.now() } = {}) {
  const fail = msg => ({ data: null, err: [msg] });
  if (!LIST[kind]) return fail("ไม่รู้จักชนิดเนื้อหา: " + kind);
  let s = String(text ?? "");
  if (s.length > MAX_BYTES || new TextEncoder().encode(s).length > MAX_BYTES) return fail("ไฟล์ใหญ่เกิน 2 MB ให้แบ่งเป็นหลายไฟล์");
  s = s.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  s = s.match(/^\s*```[\w-]*\n([\s\S]*?)\n```\s*$/)?.[1] ?? s;
  if (!s.trim()) return fail(HELP[kind]);

  const err = [], got = { quiz: [], cards: [], tips: [] };
  let total = 0, dropped = 0;
  const out = {
    full: () => total > MAX_ITEMS,
    bad: (at, why) => { if (err.length < MAX_ERR) err.push(`${at}: ${why}`); else dropped++; },
    add(k, r, at) {
      if (++total > MAX_ITEMS) return;
      const { item, bad } = check(k, r);
      item ? got[k].push(item) : out.bad(at, bad);
    },
  };
  const ext = String(name ?? "").match(/\.(json|csv|tsv|md|markdown|txt)$/i)?.[1].toLowerCase();
  const head = s.trimStart();
  let parsed;
  if (/^[[{]/.test(head)) {
    try { parsed = JSON.parse(head); }
    catch { if (ext === "json" || /^(\{|\[\s*[{\]"])/.test(head)) return fail("ไฟล์ JSON เขียนผิดรูปแบบ ตรวจวงเล็บ จุลภาค และเครื่องหมายคำพูด"); }
  }
  if (parsed !== undefined) {
    if (NATIVE.includes(parsed?.format)) return { data: null, err: [], native: parsed };
    fromJson(parsed, kind, out);
  } else if (ext === "json") return fail("ไฟล์ JSON ต้องขึ้นต้นด้วย { หรือ [");
  else {
    const md = ext === "md" || ext === "markdown" ? !(/^[^\n]*[,;\t]/.test(head) && !looksMarkdown(s, kind))
      : ext === "csv" || ext === "tsv" ? false : looksMarkdown(s, kind);
    if (md) ({ quiz: mdQuiz, cards: mdCards, tips: mdTips })[kind](s.split("\n"), out);
    else fromCsv(s, kind, out);
  }
  if (out.full()) return fail(`เกิน ${MAX_ITEMS} รายการ ให้แบ่งเป็นหลายไฟล์`);
  if (dropped) err.push(`และข้อผิดพลาดอื่นอีก ${dropped} รายการ`);
  if (!got.quiz.length && !got.cards.length && !got.tips.length) return { data: null, err: [...err, HELP[kind]] };

  const id = `own-${now.toString(36)}`, t = `${id}-t`, subject = str(topic) || "นำเข้าเอง", src = "นำเข้าเอง";
  const data = {
    format: "life-rank-pack", version: 1, id, rev: 1, area: AREA.includes(area) ? area : null, title: subject,
    topics: got.quiz.length || got.cards.length ? [{ id: t, name: subject, subject, term: Number.isInteger(Number(term)) ? Number(term ?? 1) : 1 }] : [],
    questions: got.quiz.map((q, i) => ({ id: `${id}-q${i + 1}`, topic: t, lv: 2, ...q, src })),
    cards: got.cards.map((c, i) => ({ id: `${id}-c${i + 1}`, topic: t, ...c, src })),
    books: got.tips.map((b, i) => ({ id: `${id}-b${i + 1}`, area, title: b.title, author: "-", chapters: "", why: b.why, measure: b.measure })),
  };
  return data.area ? { data, err } : fail("ไม่รู้จักด้าน: " + area);
}
