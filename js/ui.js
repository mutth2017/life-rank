// หน้าจอทั้งหมด: อ่านสถานะจาก rules.js แล้ววาด ไม่มีกติกาอยู่ในไฟล์นี้
import * as R from "./rules.js";
import * as DB from "./store.js";
import { AREAS, AREA_IDS, CREDIT_PRESETS, CREDIT_SUM, CRIT, LADDER, TIERS, TIER_NAMES, setTierNames } from "./areas.js";
import { bust, crest, gem, gateCrest, flourish, setCrestSet } from "./art.js";
import { textToPack } from "./textimport.js";
import { fromMira, isMira } from "./mira.js";
import * as T from "./steady.js";
import * as X from "./stats.js";
import { eventsOn } from "./calendar.js";

const $ = s => document.querySelector(s), app = $("#app");
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const pct = x => Math.round(x * 100) + "%", sign = x => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x);
const D = (day, o = { day: "numeric", month: "short" }) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString("th-TH", o); };
const monthName = m => D(m + "-01", { month: "long", year: "numeric" });
const DAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const KIND = { free: "สอบประจำสัปดาห์ (ล่วงหน้า)", sun: "สอบประจำสัปดาห์", warm: "รอบซ้อม", gate: "ด่านเลื่อนแรงค์", drill: "ฝึก", vocab: "สุ่มทดสอบคำ", practice: "ควิซทบทวน" };
const local = { cards: null, result: null, draft: null, credits: null, week: null, vw: 52, pack: null, imp: { kind: "quiz", area: "pharm", topic: "", text: "", name: "" } };
let S, lib, W;

function refresh() { S = R.derive(DB.state.events); setTierNames(S.settings.tiers); setCrestSet(S.settings.crest || "3d", () => { if (!app.classList.contains("full") && !app.contains(document.activeElement)) render(); }); lib = R.libraryOf(DB.state.packs, S); W = R.focusWeek(R.weekState(S), lib, S); }
const go = h => { if (location.hash === h) render(); else location.hash = h; };
let sayT; function say(t) { $("#say").innerHTML = `<div class="toast">${esc(t)}</div>`; clearTimeout(sayT); sayT = setTimeout(() => { $("#say").innerHTML = ""; }, 2600); }
// ด้านที่เพิ่มเองใช้ส่วนของรูปปั้นที่ว่างจากด้านที่ไม่ได้เลือก ถ้าไม่มีส่วนว่างจะอยู่ในรายการอย่างเดียว
const partsOf = on => { const free = AREA_IDS.filter(k => !on.includes(k)).map(k => AREAS[k].part); return on.map(k => [k, AREAS[k].custom ? free.shift() : AREAS[k].part]).filter(x => x[1]); };
const tint = (on = S.on) => Object.fromEntries(partsOf(on).filter(([k]) => AREAS[k].custom).map(([k, p]) => [p, AREAS[k].color]));
const isNew = () => !S.picked && !S.hist.length && !S.rounds.length;
const lit = (pos, on = S.on) => Object.fromEntries(partsOf(on).map(([k, part]) => [part, Math.sqrt((pos[k] || 0) / 2700) * .98 + (pos[k] ? .02 : .03)]));

// บันทึกเหตุการณ์ แล้วฉลองถ้ามีด้านใดขึ้นขั้น
async function log(type, data) {
  const a = S; await DB.add(type, data); refresh();
  const step = p => Math.floor(p / 100), up = S.on.find(k => step(S.pos[k]) > step(a.pos[k]));
  if (up || step(S.overall) > step(a.overall)) celebrate(a, up);
}
function celebrate(a, area) {
  const all = Math.floor(S.overall / 100) > Math.floor(a.overall / 100), pos = all ? S.overall : S.pos[area], was = all ? a.overall : a.pos[area], r = R.rankAt(pos), bigUp = r.tier > R.rankAt(was).tier;
  const next = area && LADDER[area]?.[S.checks[area].length]?.[0], got = !area ? [] : area === "pharm" ? (bigUp ? ["ผ่านด่านด้วยเรื่องใหม่และของเก่า", "ข้อสอบยากขึ้นตามแรงค์", "โล่กันตกแรงค์ 1 ครั้ง"] : ["RR จากข้อที่ตอบถูก"]) : [`ผ่านเป้า: ${LADDER[area][S.checks[area].length - 1]?.[0]}`, next && `เป้าถัดไป: ${next}`].filter(Boolean);
  if (bigUp) got.unshift(`ตราแรงค์ ${TIERS[r.tier]}`);
  const sparks = [...Array(18)].map((_, i) => `<i style="--x:${Math.round(Math.cos(i * 1.1) * (90 + i % 4 * 22))}px;--y:${Math.round(Math.sin(i * 1.1) * (90 + i % 3 * 26))}px;animation-delay:${.3 + i * .06}s"></i>`).join("");
  $("#over").innerHTML = `<div class="up" role="dialog" aria-label="เลื่อนแรงค์"><small class="cap">${bigUp ? "PROMOTED" : "RANK UP"}</small><b class="ttl">${bigUp ? "เลื่อนแรงค์สำเร็จ!" : "ขึ้นขั้นแล้ว"}</b><small class="cap"><i>✦</i> ${all ? "แรงค์รวม" : AREAS[area].name} <i>✦</i></small><div class="stage">${flourish("l")}${crest(r.tier, r.step)}${flourish("r")}${sparks}</div><h1 class="rk">${R.rankName(pos)}</h1>${all || area === "pharm" ? `<p class="rr1">${r.rr} / 100 RR</p>` : ""}<span class="soft small">${R.rankName(was)} → ${R.rankName(pos)}</span>${got.length ? `<ul>${got.map(g => `<li>${esc(g)}</li>`).join("")}</ul>` : "<br>"}<button class="go" data-a="closeUp:${bigUp ? "home" : ""}">${bigUp ? "เข้าสู่หน้าแรก →" : "ไปต่อ →"}</button></div>`;
  $("#over button").focus();
}

// ---------- ชิ้นส่วนที่ใช้ซ้ำ ----------
const bar = (v, c) => `<div class="bar"><i style="transform:scaleX(${Math.max(0, Math.min(1, v))})${c ? `;background:${c}` : ""}"></i></div>`;
const rankRow = (pos, label, rr) => { const r = R.rankAt(pos); return `<div class="rank">${gem(r.tier, r.step)}<div><div class="num">${R.rankName(pos)}</div><span class="soft small">${label}</span></div><div class="rr">${rr ?? r.rr}<small> / 100 RR</small></div></div>`; };
const seg = items => `<div class="seg">${items.map(([href, t, on]) => href[0] === "#" ? `<a href="${href}" ${on ? `aria-current="true"` : ""}>${t}</a>` : `<button data-a="${href}" aria-pressed="${!!on}">${t}</button>`).join("")}</div>`;
const arrow = `<i aria-hidden="true">→</i>`;
const back = (h, t) => `<a class="back" href="${h}">‹ ${t}</a>`;
const topicName = id => esc(lib.topics[id]?.name || id);
const btn = (a, label, sub, cls = "") => `<button class="${cls}" data-a="${a}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`;

// เควสต์ประจำวัน: การ์ดของหัวข้อที่จะออกในรอบถัดไป
const deck = () => R.weekDeck(S, lib);
const deckLine = D => D.at < 0 ? `ดูครบ ${D.sets.length} ชุดแล้ว พร้อมสอบ ทวนได้ตลอด` : D.left ? `ชุดที่ ${D.at + 1} จาก ${D.sets.length} · เหลือ ${D.todo.length} ใบ` : `วันนี้ครบแล้ว ต่อไปชุดที่ ${D.at + 1} จาก ${D.sets.length}`;
const nextTopics = () => R.weekTopics(S, lib, W.quizWeek);
// งานเดียวที่ควรทำตอนนี้ [ลิงก์หรือคำสั่ง, ข้อความ, คำอธิบาย]
function todayNext() {
  const L = DB.state.live;
  if (L && !L.area) return ["resume", "ทำข้อสอบต่อ", `${KIND[L.kind]} ข้อ ${L.i + 1} จาก ${L.qs.length}`];
  if (isNew()) return ["#/prime", "เลือกด้านที่อยากพัฒนา", "ทุกคนเริ่มที่แรงค์แรกเหมือนกัน"];
  if (!lib.questions.length) return ["#/library", "นำเข้าข้อสอบชุดแรก", "เลือกไฟล์ที่ได้จาก Claude"];
  if (W.sunOpen) return ["#/exam", "เริ่มสอบ", "สอบประจำสัปดาห์ 20 ข้อ ก่อน 20:00 น."];
  if (W.gateOpen) return ["#/gate", "เริ่มด่านเลื่อนแรงค์", "เคสเภสัช 20 ข้อ ไม่ผ่านก็ไม่เสีย RR"];
  const C = deck();
  if (C.left) return ["cards", `ดูการ์ดชุดที่ ${C.at + 1}`, `${C.todo.length} ใบ ดูครบ 3 ชุดก็พร้อมสอบ`];
  if (W.pre) return ["#/exam", "เริ่มสอบ", `รอบซ้อม เริ่มนับ RR ${D(S.start)}`];
  if (W.freeOpen && !W.paused) return ["#/exam", "สอบประจำสัปดาห์", "ทำล่วงหน้าได้ หรือรอวันอาทิตย์"];
  return ["#/deck", "ทวนการ์ด", "เลือกชุดที่อยากทวน"];
}
const todayAction = (cls = "") => { const [a, t] = todayNext(); return a[0] === "#" ? `<a class="btn go ${cls}" href="${a}">${t} →</a>` : `<button class="go ${cls}" data-a="${a}">${t} →</button>`; };
// iPhone เก็บข้อมูลของแท็บ Safari กับแอปบนหน้าจอโฮมแยกกัน จึงต้องติดตั้งก่อนนำเข้าข้อสอบ
const inSafari = /iPhone|iPad/.test(navigator.userAgent) && navigator.standalone === false && location.protocol !== "file:";
const installTip = () => inSafari ? `<div class="note" style="margin-top:14px;text-align:left"><b>ติดตั้งก่อนเริ่มเล่น</b><p class="small">แตะปุ่มแชร์ใน Safari แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” จากนั้นเปิดจากไอคอน ข้อมูลที่เล่นในแท็บนี้จะไม่ตามไปในแอป</p></div>` : "";
function nudge() {
  if (!DB.state.events.length) return "";
  if (!DB.cloudReady || DB.localOnly()) return `<div class="note">ข้อมูลอยู่ในเครื่องนี้เครื่องเดียว ${DB.cloudReady ? `<a href="#/settings">ล็อกอินเพื่อสำรองออนไลน์</a>` : `<a href="#/settings">บันทึกไฟล์สำรอง</a>`}</div>`;
  return DB.state.sync === "off" ? `<p class="soft small" style="margin-top:14px">${esc(DB.state.error)}</p>` : "";
}

// วัดจุดเริ่มต้นครบ 6 ด้านในเดือนแรก
function placement() {
  const P = R.placement(S), left = P.filter(x => !x.done);
  if (!left.length || W.day > R.addDays(S.start, 28)) return "";
  const x = left.find(x => x.area !== "pharm") || left[0], k = x.area;
  return `<div class="note"><b>วัดจุดเริ่มต้น ${P.length - left.length}/${P.length} ด้าน</b><br>ต่อไป: <a href="#/${k === "pharm" ? "pharm" : "area/" + k}">${AREAS[k].short} · ${esc(k === "pharm" ? "ซ้อมหรือสอบรอบแรก" : LADDER[k][0][0])}</a></div>`;
}
// ---------- หน้าแรก ----------
function home() {
  const r = R.rankAt(S.overall);
  return `<div class="home"><header>ไต่แรงค์ชีวิต</header>${crest(r.tier, r.step)}<h1 class="rk">${R.rankName(S.overall)}</h1><p class="rr1">${r.rr} / 100 RR</p>${bar(S.overall % 100 / 100)}
  ${W.gate.full ? `<p style="margin-top:12px"><a class="promo" href="#/gate" style="text-decoration:none">PROMO READY · เภสัช</a></p>` : ""}${todayAction("cta")}${installTip()}</div>`;
}

// ---------- เภสัช ----------
function pharm() {
  const p = S.pharm, g = W.gate, plan = R.planOf(S, lib, W.day), st = R.stock(S, lib), rust = R.rustyCards(S, lib, W.day).length, tips = lib.books.filter(b => b.area === "pharm");
  const weekDays = DAYS.map((d, i) => { const day = R.addDays(W.week, i), done = S.rounds.find(r => r.day === day), c = S.cardDays[day]; return `<div class="${i === W.dow ? "now " : ""}${done ? "done " : ""}${i === 6 ? "lock" : ""}">${d}<i>${done ? done.right : c ? "การ์ด" : i === 6 ? "สอบ" : ""}</i></div>`; }).join("");
  const rusty = Object.entries(S.topics).filter(([, t]) => R.topicRusty(t)), q = (a, t, sub) => a[0] === "#" ? `<a href="${a}"><span>${t}<small>${sub}</small></span>${arrow}</a>` : `<button data-a="${a}"><span>${t}<small>${sub}</small></span>${arrow}</button>`;
  return `<h1>เควสต์</h1>
  <div style="margin-top:14px">${rankRow(S.pos.pharm, "เภสัช", g.full ? 100 : undefined)}${bar(g.full ? 1 : p.rr % 100 / 100, AREAS.pharm.color)}<p class="soft small">${g.full ? `<a class="promo" href="#/gate" style="text-decoration:none">PROMO READY</a>${p.stash ? ` ฝากไว้ ${p.stash} RR` : ""}` : `อีก ${300 - p.rr} RR ถึงด่านเลื่อนแรงค์`}</p></div>
  ${placement()}
  <section class="sec"><h2>สัปดาห์นี้</h2><div class="days">${weekDays}</div>
  <div class="quests">${DB.state.live && !DB.state.live.area ? q("resume", "ทำข้อสอบต่อ", `${KIND[DB.state.live.kind]} ข้อ ${DB.state.live.i + 1} จาก ${DB.state.live.qs.length}`) : q("#/exam", "สอบเภสัช", W.pre ? "ซ้อมได้ไม่จำกัด ยังไม่นับ RR" : W.sunOpen ? "เปิดอยู่ ถึง 20:00 น." : W.done ? "สัปดาห์นี้สอบแล้ว" : W.freeOpen ? "20 ข้อ วันอาทิตย์ หรือทำล่วงหน้าได้เลย" : "ดูรอบถัดไปและประวัติ")}
  ${lib.cards.some(c => c.area === "pharm") ? q("#/deck", "การ์ดประจำสัปดาห์", deckLine(deck())) + (rust ? q("cards:pharm:rust", "การ์ดที่เริ่มลืม", `${rust} ใบรอทวน`) : "") : ""}
  ${R.reviewIndex(S, lib).length ? q("#/review", "ทบทวน", "เลือกวิชาและบท: Short note, Flashcard, ควิซ") : ""}
  ${q("#/week", "ความสม่ำเสมอ", steadyLine())}${q("#/plan", "แผนรายสัปดาห์", plan.list.length ? `เน้น ${esc(plan.list.map(x => x.subject).join(", "))}` : "จัดเวลาจันทร์ถึงอาทิตย์")}${q("#/exams", "ตารางสอบ", W.exam ? `${esc(W.exam.subject)} ${W.examIn ? `อีก ${W.examIn} วัน` : "วันนี้"}` : "เพิ่มวันสอบเพื่อให้แอปเน้นวิชานั้น")}</div>
  <p class="small soft" style="margin-top:10px">${W.paused ? "กดพักไว้ สัปดาห์นี้ไม่ต้องสอบ" : W.done?.kind === "free" ? "ทำล่วงหน้าแล้ว วันอาทิตย์นี้ว่างได้เลย" : ""}</p>${W.pre ? "" : `<button class="link" data-a="pause">${W.paused ? "ยกเลิกการพัก" : "พักสัปดาห์นี้"}</button>`}</section>
  <section class="sec"><h2>เป้าของด้านอื่น</h2><div class="quests">${S.on.filter(k => k !== "pharm").map(k => q("#/area/" + k, AREAS[k].short, esc(LADDER[k][S.checks[k].length]?.[0] || "ผ่านครบทุกเป้าแล้ว"))).join("")}${q("#/prime", "ร่างไพรม์", "เลือกด้านที่อยากพัฒนา")}</div></section>
  ${rusty.length ? `<section class="sec"><h2>หัวข้อเริ่มลืม</h2><p class="soft small">พลาดบ่อย 2 รอบติด จะกลับมาในการ์ดและรอบหน้า</p><ul class="list">${rusty.map(([id, t]) => `<li class="row"><span>${topicName(id)}</span><span class="soft">${pct(t.ok / t.n)}</span></li>`).join("")}</ul></section>` : ""}
  ${tips.length ? `<section class="sec"><h2>คำแนะนำของเภสัช</h2><ul class="list">${tips.filter(b => S.books[b.id] !== 3).map(bookItem).join("") || `<li class="soft">ทำครบแล้ว</li>`}</ul></section>` : ""}
  ${st.all ? `<p class="soft small" style="margin-top:20px">ข้อที่ยังไม่เคยเจอเหลือ ${st.fresh} จาก ${st.all} ข้อ${st.weeks < 3 ? " ใกล้หมดแล้ว ขอชุดใหม่จาก Claude ได้เลย" : ` พอราว ${st.weeks} สัปดาห์`}</p>` : ""}`;
}
// ---------- เลือกรอบสอบ ----------
const leftText = () => { const n = new Date(), m = R.CFG.sunHour * 60 - n.getHours() * 60 - n.getMinutes(); return m > 0 ? `เหลือ ${Math.floor(m / 60)} ชม. ${m % 60} นาที ก่อน ${R.CFG.sunHour}:00 น.` : "ปิดรับแล้ว"; };
const roundItem = r => `<li class="row"><span>${KIND[r.kind]}<small>${D(r.day)}</small></span><span>${r.right}/${r.n} ${r.kind === "warm" || r.day < S.start ? `<span class="soft">ซ้อม</span>` : r.gate ? (r.gate.pass ? `<b class="good">ผ่าน</b>` : `<span class="soft">ยังไม่ผ่าน</span>`) : `<b class="${r.rr < 0 ? "down" : "good"}">${sign(r.rr)} RR</b>`}</span></li>`;
function exam() {
  const m = W.dow === 6 ? "sun" : "free", n = R.CFG.sizes[W.pre ? "warm" : m], mix = R.mixFor(W.pre ? "warm" : m, W), sum = mix[0] + mix[1] + mix[2], hist = S.rounds.filter(r => R.isWeekly(r) || (W.pre && r.kind === "warm")).slice(-5).reverse();
  const hasNew = lib.questions.some(q => q.area === "pharm" && q.term >= S.settings.term), open = W.sunOpen || (W.freeOpen && !W.paused);
  const status = W.pre ? `ซีซั่นเริ่ม ${D(S.start)} ตอนนี้ซ้อมได้ ไม่นับ RR` : W.done ? "สัปดาห์นี้สอบแล้ว รอบใหม่วันจันทร์" : m === "sun" ? leftText() : W.paused ? "กดพักสัปดาห์นี้ไว้" : "สอบวันอาทิตย์ก่อน 20:00 น. หรือถ้าไม่ว่าง ทำล่วงหน้าวันนี้ได้เลย ข้อสอบแบบเดียวกัน นับสัปดาห์ละ 1 รอบ";
  return `${back("#/pharm", "เควสต์")}<h1>สอบเภสัช</h1><p class="soft">พื้นฐานของยา เช่น กลไกและกลุ่มยา ส่วนเคสเก็บไว้ในด่านเลื่อนแรงค์</p>
  <div class="card" style="text-align:center"><div class="big">${n}<small> ข้อ</small></div><p class="soft" ${W.sunOpen ? "data-left" : ""}>${status}</p><div class="gap">${W.pre ? btn("start:warm", "ซ้อม 10 ข้อ →", "", "go") : `<button class="go" data-a="start:${m}" ${open ? "" : "disabled"}>${m === "free" ? "สอบล่วงหน้า" : "เริ่มสอบ"} →</button>`}</div></div>
  ${lib.questions.some(q => q.area === "pharm") ? `<section class="sec"><h2>${W.quizWeek === W.week ? "หัวข้อสัปดาห์นี้" : "หัวข้อสัปดาห์หน้า"}</h2><ul class="list" id="wt">${nextTopics().map(id => `<li><a href="${topicHref("review", id)}">${topicName(id)}</a></li>`).join("")}</ul><p class="soft small" style="margin-top:10px">ข้อส่วนใหญ่มาจากหัวข้อเหล่านี้ ที่เหลือเป็นของเก่าที่เคยออกแล้ว</p>${lib.cards.some(c => c.area === "pharm") ? `<div class="gap"><a class="btn" href="#/review">ทบทวนก่อนสอบ<small>Short note, Flashcard และควิซรายบท</small></a><a class="btn" href="#/deck">การ์ดของหัวข้อเหล่านี้<small>${deckLine(deck())}</small></a></div>` : ""}</section>` : ""}
  <section class="sec"><h2>รอบนี้ออกอะไร</h2>${hasNew ? `<div class="mix">${["--new", "--mid", "--old"].map((c, i) => mix[i] ? `<i style="--c:var(${c});flex:${mix[i]}"></i>` : "").join("")}</div><div class="key">${[["--new", W.examWeek ? W.exam.subject : "เรื่องใหม่"], ["--mid", "เทอมนี้ที่เรียนแล้ว"], ["--old", "เทอมก่อน"]].map(([c, t], i) => mix[i] ? `<span style="--c:var(${c})">${esc(t)} ${Math.round(mix[i] / sum * 100)}%</span>` : "").join("")}</div>` : `<p class="small soft">${lib.questions.length ? "ตอนนี้มีแค่เนื้อหาเทอมก่อน พอนำเข้าชุดของเทอมนี้ แอปจะแบ่งสัดส่วนให้เอง" : "ยังไม่มีข้อสอบในเครื่อง"}</p>`}</section>
  <section class="sec"><details><summary>ตาราง RR ของรอบ ${n} ข้อ</summary><table><tr><th>ถูก</th><th>RR</th></tr>${[...Array(n + 1)].map((_, i) => n - i).map(k => { const v = R.rrOf(k, n); return `<tr><td>${k}</td><td class="${v < 0 ? "down" : "good"}">${sign(v)}</td></tr>`; }).join("")}</table></details></section>
  <section class="sec"><h2>ประวัติ</h2>${hist.length ? `<ul class="list">${hist.map(roundItem).join("")}</ul>` : `<p class="soft small">ยังไม่มีรอบ</p>`}</section>`;
}
// ---------- ด่านเลื่อนแรงค์ ----------
function gate() {
  const p = S.pharm, g = W.gate, t = Math.min(8, p.tier + 1), rule = R.ruleAt(W.day), need = p.tier >= 2 ? rule.gatePassHigh : rule.gatePass, sun = S.rounds.filter(r => R.isWeekly(r) && r.day >= S.start).length, C = W.cases, rust = R.rustyCards(S, lib, W.day).length, li = (ok, a, b, st) => `<li class="${ok ? "ok" : ""}"><span>${a}<small>${b}</small></span><em>${ok ? "✓ สำเร็จแล้ว" : st || "ยังไม่ครบ"}</em></li>`;
  if (p.tier >= 8) return `${back("#/pharm", "เควสต์")}<h1>ถึง ${TIERS[8]} แล้ว</h1><p class="soft">ไม่มีด่านถัดไป</p>`;
  return `${back("#/pharm", "เควสต์")}<h2 style="text-align:center">ด่านเลื่อนแรงค์ เภสัช</h2>
  <div class="pg"><div>${gem(p.tier)}<b class="rk">${TIERS[p.tier]} III</b><small>${g.full ? "RR เต็มแล้ว" : "ตอนนี้"}</small></div>${gateCrest(p.tier, t)}<div>${gem(t)}<b class="rk">${TIERS[t]} I</b><small>เป้าหมาย</small></div></div>
  <div style="text-align:center">${g.full ? `<span class="promo">PROMO READY</span>` : ""}<h1 class="trial">PROMOTION TRIAL</h1><p><b>ด่านเลื่อนขึ้น ${TIERS[t]} I</b></p><p class="soft small">${g.full ? `100 / 100 RR${W.gateOpen ? " · เข้าสอบได้แล้ว" : ""}` : `อีก ${300 - p.rr} RR ถึงด่าน`}</p></div>
  <ul class="miss">${li(g.full, "สะสม RR ให้เต็มขั้น III", g.full ? `ครบแล้ว${p.stash ? ` และฝากไว้อีก ${p.stash} RR` : ""}` : `ตอนนี้ ${p.rr} จาก 300 RR ของแรงค์นี้`)}${li(g.ok, "4 รอบล่าสุดถูก 60% ขึ้นไป", sun ? `ตอนนี้ ${pct(g.avg)}` : "ยังไม่มีรอบที่นับ RR")}${li(C.ok, "ผ่านพื้นฐานของยาที่จะออกในด่าน", C.ok ? `ผ่านแล้ว ${C.topics} หัวข้อ มีเคสให้สอบ ${C.n} ข้อ` : `หัวข้อที่ผ่านแล้วมีเคส ${C.n} ข้อ ต้องมี ${Math.max(C.need, 1)} ข้อ ผ่านหัวข้อเพิ่มโดยทำรอบประจำสัปดาห์ให้ถูก 60%`)}${li(false, `สอบเคสและเนื้อหาลึก ถูก ${need} จาก 20 ข้อ`, "ออกเฉพาะหัวข้อที่ผ่านพื้นฐานแล้ว ของเก่าต้องถูก 70%", W.gateOpen ? "● พร้อมเข้าสอบ" : W.gateTried ? "รอวันจันทร์" : "ยังล็อกอยู่")}</ul>
  <div class="gap"><button class="go" data-a="start:gate" ${W.gateOpen ? "" : "disabled"}>เริ่มด่านเลื่อนแรงค์ →</button></div><p class="soft small" style="text-align:center;margin-top:10px">${W.gateTried ? "สัปดาห์นี้ลองแล้ว ลองใหม่ได้วันจันทร์" : "ไม่ผ่านก็ไม่เสีย RR"}</p>${rust ? `<p class="soft small" style="text-align:center;margin-top:8px">แนะนำก่อนเข้า: <button class="link" data-a="cards:pharm:rust">เคลียร์การ์ดที่เริ่มลืม ${rust} ใบ</button></p>` : ""}`;
}
const ICON = { lock: "M6 11h12v9H6zM9 11V8a3 3 0 016 0v3", open: "M6 11h12v9H6zM9 11V8a3 3 0 015.500-1.500", edit: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3", del: "M6 7h12M10 7V5h4v2M8 7l1 12h6l1-12" };
const ic = (a, k, label, on) => `<button data-a="${a}" aria-label="${label}" title="${label}" ${on === undefined ? "" : `aria-pressed="${on}"`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg></button>`;
function plan() {
  const saved = S.weeks[W.week], w = local.week ||= { tab: saved ? "mine" : "ai", edit: null }, mine = w.tab === "mine", B = mine ? R.weekPlan(S, lib, W.day) : R.suggestWeek(S, lib, W.day);
  const form = (b, d) => `<form data-f="block" data-k="${b?.id || ""}|${d}"><label>ทำอะไร<input name="text" required maxlength="120" value="${esc(b?.text || "")}"></label><div class="two"><label>เวลา<input name="at" type="time" required value="${esc(b?.at || "20:00")}"></label><label>กี่นาที<input name="min" type="number" min="5" max="600" step="5" required value="${+b?.min || 30}"></label></div><div class="two"><button type="button" data-a="wkEdit:">ยกเลิก</button><button class="go" style="min-height:48px;font-size:16px">บันทึก</button></div></form>`;
  const p = R.planOf(S, lib, W.day), on = new Set(local.draft || p.list.map(x => x.subject));
  return `${back("#/pharm", "เควสต์")}<h1>แผนรายสัปดาห์</h1><p class="soft small" style="margin-bottom:12px">${mine ? (saved ? "แผนที่แก้เอง ต้นฉบับยังอยู่ในแท็บแนะนำ" : "ยังไม่ได้แก้ เริ่มจากแผนแนะนำ") : "แอปจัดให้จากวันสอบ จุดอ่อน และเรื่องที่ไม่ได้ทวนนาน"}</p>${seg([["wkTab:ai", "แนะนำ", !mine], ["wkTab:mine", "แผนที่แก้", mine]])}
  ${DAYS.map((_, i) => { const day = R.addDays(W.week, i), L = B.filter(b => b.dow === i); return `<div class="day"><div class="row"><b class="${i === W.dow ? "gold" : ""}">${D(day, { weekday: "long", day: "numeric", month: "short" })}</b><span class="soft small">${L.length ? L.reduce((a, b) => a + +b.min, 0) + " นาที" : ""}</span></div>
  ${L.map(b => mine && w.edit === b.id ? form(b, i) : `<div class="blk"><time>${esc(b.at)}</time><span>${esc(b.text)}<small>${+b.min} นาที${b.lock ? " · ล็อกไว้" : ""}</small></span>${mine ? `<span class="ic">${ic("wkLock:" + b.id, b.lock ? "lock" : "open", b.lock ? "ปลดล็อก" : "ล็อก", !!b.lock)}${b.lock ? "" : ic("wkEdit:" + b.id, "edit", "แก้ไข") + ic("wkDel:" + b.id, "del", "ลบ")}</span>` : "<span></span>"}</div>`).join("")}${mine ? (w.edit === "+" + i ? form(null, i) : `<button class="link" data-a="wkEdit:+${i}">+ เพิ่มเวลา</button>`) : ""}</div>`; }).join("")}
  <div class="gap">${mine ? (saved ? btn("wkReset", "เริ่มใหม่จากแผนแนะนำ", "บล็อกที่ล็อกไว้จะยังอยู่") : "") : btn("wkTab:mine", saved ? "กลับไปแผนที่แก้" : "แก้แผนนี้", "", "go")}</div>
  <section class="sec"><h2>วิชาที่เน้นในข้อสอบ</h2><p class="soft small">เลือกได้ไม่เกิน 3 วิชา มีผลกับข้อสอบและการ์ด</p>
  ${p.all.length ? `<ul class="list">${p.all.map(x => `<li class="row"><span><b>${esc(x.subject)}</b><small>${esc(x.why)}</small></span><button data-a="pick:${esc(x.subject)}" aria-pressed="${on.has(x.subject)}" ${on.has(x.subject) ? `class="gold"` : ""}>${on.has(x.subject) ? "เลือกแล้ว" : "เลือก"}</button></li>`).join("")}</ul><div class="gap">${btn("savePlan", "ใช้วิชาที่เลือก")}</div>` : `<div class="note">ยังไม่มีเนื้อหาของเทอมนี้ พอนำเข้าแล้ววิชาจะขึ้นที่นี่ ส่วนเทอมก่อนถูกแบ่งไว้ทวนให้อัตโนมัติ</div>`}</section>`;
}
async function saveWeek(f) { await log("week", { week: W.week, blocks: f(R.weekPlan(S, lib, W.day).map(b => ({ ...b }))) }); local.week = { tab: "mine", edit: null }; render(); }
function exams() {
  const list = Object.values(S.exams).sort((a, b) => a.day < b.day ? -1 : 1), names = [...new Set([...Object.keys(lib.subjects), "PHR313", "PHR335", "PHR354", "PHR355", "PHR356", "PHR373", "PHR374", "PHR391"])];
  return `${back("#/pharm", "เควสต์")}<h1>ตารางสอบ</h1><p class="soft">7 วันก่อนสอบ แอปจะให้วิชานั้น 70% ขึ้นไป</p>
  ${list.length ? `<ul class="list">${list.map(x => `<li class="row"><span><b>${esc(x.subject)}</b><small>${D(x.day, { weekday: "long", day: "numeric", month: "long" })}${x.day < W.day ? " · สอบแล้ว" : ""}</small></span><button data-a="examDel:${esc(x.id)}">ลบ</button></li>`).join("")}</ul>` : ""}
  <form data-f="exam"><label>วิชา<input name="subject" list="subs" required maxlength="40" autocomplete="off"></label><datalist id="subs">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist><label>วันสอบ<input name="day" type="date" min="${W.day}" required></label><button class="go">เพิ่มวันสอบ</button></form>`;
}

// ---------- ทำข้อสอบ ----------
async function start(kind) {
  if (DB.state.live && !DB.state.live.area) return go("#/play");
  await keepDrill();
  const qs = R.buildRound(kind, S, lib);
  if (!qs && kind === "gate") return say("ยังผ่านพื้นฐานไม่พอสำหรับด่านนี้");
  if (!qs) return say(`ต้องมีข้อสอบอย่างน้อย ${R.CFG.sizes[kind]} ข้อ นำเข้าชุดใหม่ก่อน`);
  await DB.setLive({ kind, day: W.day, at: Date.now(), qs, i: 0, ans: [], pick: null });
  go("#/play");
}
// รอบฝึกที่ค้างอยู่: เก็บข้อที่ตอบไปแล้วเป็นสถิติ แล้วปิดรอบ
async function keepDrill() { const L = DB.state.live; if (!L?.area) return; await DB.setLive(null); if (L.ans.length) await logDrill(L); }
const logDrill = L => log(L.kind === "practice" ? "practice" : "drill", { area: L.area, ...(L.kind === "practice" ? { topic: L.topic } : { vocab: L.vocab }), day: L.day, sec: Math.round((Date.now() - L.at) / 1000), qs: L.ans.map(a => [a[0], a[1]]) });
// ควิซทบทวนของบท
async function startPractice(...id) {
  const topic = id.join(":"), L = DB.state.live;
  if (L && !L.area) { go("#/play"); return say("มีรอบเภสัชค้างอยู่ ทำให้จบก่อน"); }
  if (L?.topic === topic) return go("#/play");
  const qs = R.buildPractice(topic, S, lib); if (!qs) return say("บทนี้ยังไม่มีข้อฝึก นำเข้าไฟล์เพิ่มก่อน");
  await keepDrill(); local.result = null;
  await DB.setLive({ kind: "practice", area: lib.byId[qs[0].id].area, topic, day: W.day, at: Date.now(), qs, i: 0, ans: [], pick: null });
  go("#/play"); render();
}
function practiceResult() {
  const d = S.practices.at(-1), miss = d.qs.filter(q => !q[1]), id = esc(d.topic), n = R.reviewCards(S, lib, d.topic).length;
  return `<div class="top"><span>${KIND.practice}</span><span>${D(d.day)}</span></div><div class="res"><div class="big">${d.right}<small>/${d.n}</small></div><p class="delta soft">รอบฝึก ไม่นับ RR</p><p class="soft">${topicName(d.topic)}</p></div>
  <section class="sec"><h2>${miss.length ? `ข้อที่พลาด ${miss.length} ข้อ` : "ไม่มีข้อที่พลาด"}</h2>${miss.map(q => missItem(q[0])).join("")}</section>
  <div class="foot">${n ? btn("review:" + id, "ทวนการ์ดบทนี้") : ""}${btn("practice:" + id, "ทำอีกรอบ")}${btn("closeRes:topic:" + id, "กลับหน้าบทนี้", "", "go")}</div>`;
}
// ฝึกด้านอื่น: vocab = จำนวนคำที่จะสุ่มทดสอบ
async function startDrill(area, vocab = 0) {
  const L = DB.state.live;
  if (L && !L.area) { go("#/play"); return say("มีรอบเภสัชค้างอยู่ ทำให้จบก่อน"); }
  const qs = R.buildDrill(area, S, lib, +vocab);
  if (!qs) return say("ข้อสอบในเครื่องยังไม่พอ นำเข้าชุดใหม่ก่อน");
  await keepDrill();
  await DB.setLive({ kind: +vocab ? "vocab" : "drill", area, vocab: +vocab, day: W.day, at: Date.now(), qs, i: 0, ans: [], pick: null });
  go("#/play"); render();
}
function drillResult() {
  const d = S.drills.at(-1), miss = d.qs.filter(q => !q[1]), pass = d.vocab && R.vocabPassed(d);
  return `<div class="top"><span>${d.vocab ? KIND.vocab : KIND.drill} · ${AREAS[d.area].short}</span><span>${D(d.day)}</span></div><div class="res"><div class="big">${d.right}<small>/${d.n}</small></div>
  <p class="delta ${pass ? "good" : "soft"}">${d.vocab ? (pass ? "ผ่านเกณฑ์ 80%" : `เกณฑ์คือ ${Math.ceil(d.n * R.CFG.vocabPass)} ข้อ ลองใหม่ได้เสมอ`) : "รอบฝึก ไม่นับ RR"}</p>${pass ? `<p class="soft">กดผ่านเป้าได้ในหน้า${AREAS[d.area].short}</p>` : ""}</div>
  <section class="sec"><h2>${miss.length ? `ข้อที่พลาด ${miss.length} ข้อ` : "ไม่มีข้อที่พลาด"}</h2>${miss.map(q => missItem(q[0])).join("")}</section>
  <div class="foot">${btn("drill:" + d.area, "ฝึกอีก 10 ข้อ")}${btn("closeRes:" + d.area, `กลับหน้า${AREAS[d.area].short}`, "", "go")}</div>`;
}
const missItem = id => { const x = lib.byId[id]; return x ? `<details><summary style="font-family:var(--body);font-weight:400">${esc(x.text)}</summary><p><b class="good">${esc(x.ans)}</b><br>${esc(x.why)}<br><span class="soft small">${esc(x.src)}</span></p></details>` : ""; };
function play() {
  const L = DB.state.live; if (!L) return local.result ? (local.result.practice ? practiceResult() : local.result.drill ? drillResult() : result()) : (location.replace("#/pharm"), "");
  const q = L.qs[L.i], x = lib.byId[q.id];
  if (!x) return `<h1>เปิดรอบนี้ต่อไม่ได้</h1><p>ชุดข้อสอบของรอบนี้ถูกถอนออก RR ไม่เปลี่ยน</p><div class="gap">${btn("dropLive:" + homeArg(L), "ปิดรอบนี้", "", "go")}</div>`;
  const done = L.pick !== null, ok = done && q.opts[L.pick] === x.ans, n = L.qs.length, hit = L.ans.filter(a => a[1]).length, rest = n - L.ans.length, rr = v => `<b class="${v < 0 ? "down" : ""}">${sign(v)}</b>`;
  const fore = L.kind === "free" || L.kind === "sun" ? `<div class="fore"><span>ถูกแล้ว ${hit} ข้อ</span><span>คาดการณ์ ${rest ? `${rr(R.rrOf(hit, n))} ถึง ${rr(R.rrOf(hit + rest, n))}` : rr(R.rrOf(hit, n))} RR</span></div>` : L.kind === "gate" ? `<div class="fore"><span>ถูกแล้ว ${hit} ข้อ</span><span>ต้องได้ ${S.pharm.tier >= 2 ? 15 : 14} ข้อ</span></div>` : "";
  return `<div class="top"><span>${KIND[L.kind]}${L.area ? " · " + AREAS[L.area].short : ""}</span><span>ข้อ ${L.i + 1}/${L.qs.length}</span></div>
  <div class="qbar">${L.qs.map((_, i) => `<i class="${i < L.ans.length ? (L.ans[i][1] ? "y" : "n") : i === L.i ? "c" : ""}"></i>`).join("")}</div>
  <p class="soft small" style="margin-bottom:8px">${q.age === "old" ? `<span class="tag">${L.area ? "เคยเจอแล้ว" : "ทบทวนเนื้อหาเก่า • Spaced Repetition"}</span> ` : ""}${topicName(x.topic)}</p><h1 class="q" style="font-family:var(--body);font-weight:600">${esc(x.text)}</h1>
  <div class="opts">${q.opts.map((o, i) => `<button class="opt ${done ? (o === x.ans ? "right" : i === L.pick ? "bad" : "dim") : ""}" data-a="ans:${i}" ${done ? "disabled" : ""}>${done && o === x.ans ? "<b>คำตอบ</b>" : done && i === L.pick ? "<b>ที่คุณเลือก</b>" : ""}${esc(o)}</button>`).join("")}</div>
  ${done ? `<div id="why"><h2 class="${ok ? "good" : "down"}">${ok ? "ถูก" : "ยังไม่ใช่"}</h2><p>${esc(x.why)}</p><p class="soft small" style="margin-top:6px">${esc(x.src)}</p></div>
  <div class="foot">${fore}${btn("next", L.i + 1 < L.qs.length ? "ข้อต่อไป" : "ดูผล", "", "go")}<button class="link" data-a="flag:${esc(x.id)}">${S.flags[x.id] ? "ยกเลิกการแจ้งข้อนี้" : "ข้อนี้น่าสงสัย ไม่ต้องออกอีก"}</button></div>`
    : `<div class="foot">${fore}<button class="link" data-a="leave">พักไว้ก่อน กลับมาทำต่อได้</button>${L.area ? `<button class="link" data-a="dropLive:${homeArg(L)}">เลิกรอบนี้ ไม่บันทึก</button>` : ""}</div>`}`;
}
async function answer(i) {
  const L = DB.state.live; if (!L || L.pick !== null) return;
  const q = L.qs[L.i], x = lib.byId[q.id];
  await DB.setLive({ ...L, pick: i, ans: [...L.ans, [q.id, q.opts[i] === x.ans ? 1 : 0, q.age, x.topic, x.subject]] });
  render(); $("#why")?.scrollIntoView({ block: "nearest" }); $("[data-a=next]")?.focus({ preventScroll: true });
}
async function next() {
  const L = DB.state.live; if (!L || L.pick === null) return;
  if (L.i + 1 < L.qs.length) { await DB.setLive({ ...L, i: L.i + 1, pick: null }); render(); return scrollTo(0, 0); }
  local.result = { drill: !!L.area, practice: L.kind === "practice" };
  await DB.setLive(null);
  if (L.area) { await logDrill(L); render(); return scrollTo(0, 0); }
  await log("round", { kind: L.kind, day: L.day, sec: Math.round((Date.now() - L.at) / 1000), qs: L.ans });
  render(); scrollTo(0, 0);
}
function result() {
  const r = S.rounds.at(-1), neu = r.qs.filter(q => q[2] === "new"), old = r.qs.filter(q => q[2] === "old"), miss = r.qs.filter(q => !q[1]), c = a => a.filter(q => q[1]).length, counts = r.kind !== "warm" && r.day >= S.start;
  const line = !counts ? `<p class="delta soft">รอบซ้อม ไม่นับ RR</p>` : r.gate ? `<p class="delta ${r.gate.pass ? "good" : "gold"}">${r.gate.pass ? `ผ่านด่าน ขึ้น ${TIERS[r.to.tier]}` : "ยังไม่ผ่าน RR อยู่ครบ"}</p><p class="soft">ต้องถูกรวม ${r.gate.need} ข้อ และของเก่า ${r.gate.needOld} จาก ${r.gate.old} ข้อ${r.gate.pass ? "" : "<br>ลองใหม่ได้วันจันทร์"}</p>`
    : `<p class="delta ${r.rr < 0 ? "down" : "good"}">${sign(r.rr)} RR</p>${r.right === r.n ? `<p class="gold">ถูกครบ ได้โบนัส</p>` : r.rr < 0 ? `<p class="soft">ขาดครึ่งไป ${-r.rr} ข้อ รอบหน้าเอาคืนได้</p>` : ""}`;
  return `<div class="top"><span>${KIND[r.kind]}</span><span>${D(r.day)}</span></div><div class="res"><div class="big">${r.right}<small>/${r.n}</small></div>${line}</div>
  ${counts && W.gate.full ? `<div class="card" style="text-align:center"><span class="promo">PROMO READY</span><p>RR ของเภสัชเต็มแล้ว</p><div class="gap"><a class="btn" href="#/gate">ดูด่านเลื่อนแรงค์ →</a></div></div>` : ""}
  ${counts ? `<div style="margin-top:22px">${rankRow(S.pos.pharm, "เภสัช", W.gate.full ? 100 : undefined)}${bar(W.gate.full ? 1 : S.pharm.rr % 100 / 100, AREAS.pharm.color)}</div>` : ""}
  <section class="sec">${[["เรื่องใหม่", neu, "var(--new)"], ["ของเก่า", old, "var(--old)"]].filter(x => x[1].length).map(([t, a, col]) => `<div class="row"><span>${t}</span><span>${c(a)}/${a.length}</span></div>${bar(c(a) / a.length, col)}`).join("")}</section>
  <section class="sec"><h2>${miss.length ? `ข้อที่พลาด ${miss.length} ข้อ` : "ไม่มีข้อที่พลาด"}</h2>${miss.map(q => missItem(q[0])).join("")}</section>
  <div class="foot">${missCards(miss).length ? btn("cards:pharm:miss", `ทวนการ์ดของข้อที่พลาด ${missCards(miss).length} ใบ`) : ""}${btn("closeRes", "กลับหน้าเควสต์", "", "go")}</div>`;
}

// ---------- การ์ด ----------
const missCards = miss => { const id = new Set(miss.map(q => lib.byId[q[0]]?.card)); return lib.cards.filter(c => id.has(c.id)); };
const SETNAME = { next: "การ์ดสัปดาห์นี้", set: "ชุดที่ ", week: "ทั้งสัปดาห์", forgot: "ใบที่ลืม", rust: "ถึงกำหนดทวน", miss: "ข้อที่พลาด", topic: "" };
function weekCards() {
  const D = deck(), rust = R.rustyCards(S, lib, W.day).length;
  const row = (a, t, sub, end = arrow) => `<button data-a="${a}"><span>${t}<small>${sub}</small></span>${end}</button>`;
  if (!D.cards.length) return `${back("#/pharm", "เควสต์")}<h1>การ์ด</h1><div class="note">ยังไม่มีการ์ดเภสัชในเครื่อง นำเข้าไฟล์ก่อน</div>`;
  return `${back("#/pharm", "เควสต์")}<h1>การ์ดประจำสัปดาห์</h1><p class="soft">ดูวันละชุด 3 วันครบทุกเรื่องที่หัวข้อสัปดาห์นี้ออกสอบ แล้วกลับมาทวนได้ตลอด</p>
  <div style="margin-top:14px">${bar(D.seen / D.cards.length, AREAS.pharm.color)}<p class="soft small">ดูแล้ว ${D.seen} จาก ${D.cards.length} ใบ</p></div>
  <section class="sec"><h2>3 ชุดของ${W.quizWeek === W.week ? "สัปดาห์นี้" : "สัปดาห์หน้า"}</h2><div class="quests">${D.sets.map((s, i) => row(`cards:pharm:set:${i + 1}`, `ชุดที่ ${i + 1}`, `${s.cards.length} ใบ · ${[...new Set(s.cards.map(c => topicName(c.topic)))].join(", ")}`, s.done ? `<b class="good">✓ ครบ</b>` : s.seen ? `<span class="soft">${s.seen}/${s.cards.length}</span>` : arrow)).join("")}</div></section>
  <section class="sec"><h2>ทวน</h2><div class="quests">${row("cards:pharm:week", "ทวนทั้งสัปดาห์", `สุ่มลำดับ ${D.cards.length} ใบ`)}${D.forgot.length ? row("cards:pharm:forgot", "ใบที่ลืม", `${D.forgot.length} ใบที่กดว่าลืมแล้ว`) : ""}${rust ? row("cards:pharm:rust", "ถึงกำหนดทวน", `${rust} ใบ รวมของสัปดาห์ก่อนๆ`) : ""}</div></section>
  <section class="sec"><h2>เลือกตามบท</h2><div class="quests"><a href="#/review"><span>ทบทวน<small>Short note, Flashcard และควิซของทุกบท</small></span>${arrow}</a></div></section>`;
}
function startCards(area = "pharm", deck = "next", ...rest) {
  const arg = rest.join(":"), list = area !== "pharm" ? R.pickCards(S, lib, Date.now(), 12, Math.random, area, deck) : deck === "miss" ? missCards(S.rounds.at(-1)?.qs.filter(q => !q[1]) || []) : R.pharmDeck(S, lib, Date.now(), deck, arg);
  if (!list.length && deck !== "next") return say("ไม่มีการ์ดในชุดนี้แล้ว"); if (!list.length) return say("ยังไม่มีการ์ดในเครื่อง นำเข้าไฟล์ก่อน");
  local.cards = { area, deck, arg, list, i: 0, open: false, res: [] }; local.result = null; go("#/cards");
}
function cards() {
  const C = local.cards; if (!C) { location.replace("#/pharm"); return ""; }
  if (C.i >= C.list.length && C.deck === "review") { const id = esc(C.topic), again = new Set(C.res.filter(r => !r[1]).map(r => r[0])).size; return `<div class="res" style="margin:auto 0"><h1>จำได้ครบ ${C.total} ใบ</h1><p class="soft">${again ? `วนซ้ำ ${again} ใบ พรุ่งนี้จะขึ้นให้ทวนอีกครั้ง` : "จำได้ตั้งแต่รอบแรกทุกใบ"}</p></div><div class="foot">${btn("practice:" + id, "ไปทำควิซ", "", "go")}${btn("closeCards", "กลับหน้าบทนี้")}</div>`; }
  if (C.i >= C.list.length) {
    const ok = C.res.filter(r => r[1]).length, ph = C.area === "pharm", D = ph && deck();
    return `<div class="res" style="margin:auto 0"><h1>ดูครบ ${C.list.length} ใบ</h1><p class="soft">จำได้ ${ok} ใบ${ok < C.list.length ? ` ลืม ${C.list.length - ok} ใบ` : ""}</p>${D ? `<p>${deckLine(D)}</p>` : ""}</div><div class="foot">${btn("closeCards", "เสร็จแล้ว", "", "go")}${!ph ? btn("cards:" + C.area, "ทวนอีกชุด") : D.forgot.length ? btn("cards:pharm:forgot", `ทวนใบที่ลืม ${D.forgot.length} ใบ`) : D.at >= 0 ? btn("cards:pharm:next", `ดูชุดที่ ${D.at + 1} ต่อเลย`) : btn("cards:pharm:week", "ทวนทั้งสัปดาห์")}</div>`;
  }
  const c = C.list[C.i];
  const rust = R.rustyCards(S, lib, W.day, C.area).length;
  return `${C.area !== "pharm" && (rust || C.deck === "rust") ? seg([[`cards:${C.area}:next`, "ชุดถัดไป", C.deck !== "rust"], [`cards:${C.area}:rust`, `เริ่มลืม (${rust})`, C.deck === "rust"]]) : ""}<div class="top"><span>${topicName(c.topic)}</span><span>${C.deck === "review" ? `เหลือ ${new Set(C.list.slice(C.i).map(x => x.id)).size} จาก ${C.total} ใบ</span></div>${C.res.some(r => r[0] === c.id) ? `<p class="soft small">วนกลับมาอีกครั้ง</p>` : ""}` : `${C.area === "pharm" && SETNAME[C.deck] ? `${SETNAME[C.deck]}${C.arg} · ` : ""}${C.i + 1}/${C.list.length}</span></div>`}<button class="flip ${C.open ? "on" : ""}" data-a="flip">${C.open ? `<small>${esc(c.front)}</small>` : ""}<p>${esc(C.open ? c.back : c.front)}</p><small>${C.open ? esc(c.src) + "<br>ปัดซ้าย ยังไม่ได้ · ปัดขวา จำได้" : "ลองตอบในใจ แล้วแตะเพื่อพลิก"}</small></button>
  <div class="foot" style="margin-top:0">${C.open ? `<div class="two">${btn("card:0", "ยังไม่ได้")}${btn("card:1", "จำได้", "", "go")}</div>` : btn("flip", "ดูคำตอบ", "", "go")}<button class="link" data-a="closeCards">พอแค่นี้</button></div>`;
}
// ---------- ทบทวนตามบท ----------
function startReview(topic, more = false) {
  const list = R.reviewCards(S, lib, topic, more); if (!list.length) return say("บทนี้ยังไม่มีการ์ด");
  local.cards = { area: list[0].area, deck: "review", topic, more, arg: "", list, total: list.length, i: 0, open: false, res: [] }; go("#/cards");
}
const SUBJ = { "ENG-COUNTER": "อังกฤษ", "ZH-HSK1": "จีน HSK 1" };
function review(arg) {
  const all = R.reviewIndex(S, lib).filter(x => S.on.includes(x.area)), id = arg && decodeURIComponent(arg), t = id && all.flatMap(s => s.topics).find(t => t.id === id);
  const row = (a, name, sub, on = true) => a[0] === "#" ? `<a href="${a}"><span>${name}<small>${sub}</small></span>${arrow}</a>` : `<button data-a="${a}" ${on ? "" : "disabled"}><span>${name}<small>${sub}</small></span>${arrow}</button>`;
  if (t) {
    const e = esc(id), L = DB.state.live, last = S.practices.filter(p => p.topic === id).at(-1);
    return `${back("#/review", "ทบทวน")}<h1>${esc(t.name)}</h1><p class="soft">${esc(SUBJ[t.subject] || t.subject)}</p>${lib.packs.some(p => isAuto(p.data) && p.data.topics?.some(x => x.id === id)) ? `<p class="soft small">${AUTO} เทียบกับสไลด์ก่อนใช้สอบจริง</p>` : ""}
    <div class="quests" style="margin-top:18px">${t.notes ? row(topicHref("note", id), "Short note", `${t.notes} หัวข้อ`) : row("none", "Short note", "ยังไม่มีในบทนี้", false)}${t.cards ? row("review:" + e, "Flashcard", `จำได้ ${t.known} จาก ${t.cards} ใบ`) : row("none", "Flashcard", "ยังไม่มีในบทนี้", false)}${t.more ? row("more:" + e, "Flashcard เจาะลึก", `${t.more} ใบ ไม่ออกในสอบประจำสัปดาห์`) : ""}</div>
    <div class="gap" style="margin-top:28px">${t.quiz ? btn("practice:" + e, L?.topic === id ? "ทำควิซต่อ" : "ไปทำควิซ", "", "go") : `<button class="go" disabled>ไปทำควิซ</button>`}</div><p class="soft small" style="margin-top:10px;text-align:center">${!t.quiz ? "บทนี้ยังไม่มีข้อฝึก" : last ? `ครั้งล่าสุด ${last.right}/${last.n} · ${D(last.day)} · รอบฝึก ไม่นับ RR` : "สูงสุด 10 ข้อ รอบฝึก ไม่นับ RR"}</p>`;
  }
  if (!all.length) return `${back("#/pharm", "เควสต์")}<h1>ทบทวน</h1><div class="note">ยังไม่มีเนื้อหาในเครื่อง <a href="#/library">นำเข้าไฟล์ก่อน</a></div>`;
  const now = nextTopics(), s = all.find(x => x.subject === local.sub) || all.find(x => x.topics.some(t => now.includes(t.id))) || all[0];
  const line = t => [t.notes && "Short note", t.cards && `จำได้ ${t.known}/${t.cards} ใบ`, t.quiz && "ควิซ"].filter(Boolean).join(" · "), item = t => row(topicHref("review", t.id), esc(t.name), line(t)), week = s.topics.filter(t => now.includes(t.id)), rest = s.topics.filter(t => !now.includes(t.id));
  return `${back("#/pharm", "เควสต์")}<h1>ทบทวน</h1><p class="soft">เลือกวิชาและบท อ่านก่อนแล้วค่อยทำควิซ</p>
  ${all.length > 1 ? `<div class="chips" style="margin-top:14px">${all.map(x => `<button data-a="sub:${esc(x.subject)}" aria-pressed="${x === s}">${esc(SUBJ[x.subject] || x.subject)}</button>`).join("")}</div>` : ""}
  ${week.length ? `<section class="sec"><h2>บทที่จะสอบ${W.quizWeek === W.week ? "สัปดาห์นี้" : "สัปดาห์หน้า"}</h2><div class="quests">${week.map(item).join("")}</div></section>` : ""}
  ${rest.length ? `<section class="sec"><h2>${week.length ? "บทอื่น" : "ทุกบท"}</h2><div class="quests">${rest.map(item).join("")}</div></section>` : ""}`;
}
// บรรทัดแบบ "คำ: คำอธิบาย" ทำคำหน้าเป็นตัวหนา
const point = p => { const i = p.indexOf(": "); return i > 0 && i <= 48 ? `<b>${esc(p.slice(0, i))}:</b> ${esc(p.slice(i + 2))}` : esc(p); };
function note(arg) {
  const id = decodeURIComponent(arg || ""), N = lib.notes.filter(n => n.topic === id); if (!N.length) { location.replace("#/review"); return ""; }
  const e = esc(id), has = R.reviewCards(S, lib, id).length;
  return `${back(topicHref("review", id), "บทนี้")}<h1>${topicName(id)}</h1><article class="sn">${N.map(n => `<section><h2>${esc(n.title)}</h2><ul>${n.points.map(p => `<li>${point(p)}</li>`).join("")}</ul>${n.src ? `<p class="soft small">${esc(n.src)}</p>` : ""}</section>`).join("")}</article>
  <div class="gap" style="margin-top:28px">${has ? btn("review:" + e, "เปิด Flashcard") : ""}${btn("practice:" + e, "ไปทำควิซ", "", "go")}</div>`;
}
async function saveCards() { const C = local.cards; if (C?.res.length && !C.saved) { C.saved = true; await log("cards", { day: W.day, res: C.res, ...(C.area === "pharm" ? {} : { area: C.area }) }); } }

// ---------- ด้านอื่น ----------
function practice(k, vg) {
  const q = lib.questions.filter(x => x.area === k), c = lib.cards.filter(x => x.area === k), L = DB.state.live, d = S.drills.filter(x => x.area === k).slice(-4).reverse(), known = c.filter(x => S.cards[x.id]?.box >= 2).length;
  if (!q.length && !c.length) return "";
  return `<section class="sec"><h2>ฝึก</h2><p class="soft small">ฝึกกี่รอบก็ได้ ไม่นับ RR${c.length ? ` · การ์ดที่จำได้แล้ว ${known}/${c.length}` : ""}</p><div class="gap">
  ${L?.area === k ? btn("resume", "ทำต่อ", `${KIND[L.kind]} ข้อ ${L.i + 1} จาก ${L.qs.length}`) : ""}${c.length ? btn("cards:" + k, "ทวนการ์ด 12 ใบ") : ""}${q.length >= R.CFG.drill ? btn("drill:" + k, "ทำโจทย์ 10 ข้อ") : ""}
  ${vg && q.length >= vg ? btn(`drill:${k}:${vg}`, `สุ่มทดสอบ ${Math.min(R.CFG.vocab, vg)} คำ`, `จาก ${vg} คำแรก ผ่านที่ 80%`) : ""}</div>
  ${d.length ? `<ul class="list">${d.map(x => `<li class="row"><span>${x.vocab ? KIND.vocab : KIND.drill}<small>${D(x.day)}</small></span><span>${x.right}/${x.n}${x.vocab && R.vocabPassed(x) ? ` <b class="good">ผ่าน</b>` : ""}</span></li>`).join("")}</ul>` : ""}</section>`;
}
function area(k) {
  const A = AREAS[k]; if (!A || A.quiz || !S.on.includes(k)) { location.replace("#/"); return ""; }
  const n = S.checks[k].length, L = LADDER[k], cur = L[n], from = Math.floor(Math.min(n, L.length - 1) / 3) * 3, M = S.measures.filter(m => m.area === k), books = lib.books.filter(b => b.area === k), tips = books.filter(b => b.author === "-" && S.books[b.id] !== 3), book = books.find(b => b.author !== "-" && S.books[b.id] !== 3), read = books.filter(b => S.books[b.id] === 3);
  const vg = R.vocabGoal(S, k), vt = vg ? S.drills.filter(d => d.area === k && d.vocab && d.t > (S.checks[k].at(-1)?.t || 0) && R.vocabPassed(d)).at(-1) : null, proof = vt && /^รู้คำ/.test(cur?.[0] || "") ? `สุ่มทดสอบในแอป ${vt.right}/${vt.n} (${D(vt.day)})` : "";
  return `${back("#/pharm", "เควสต์")}<div style="--c:${A.color}">${rankRow(S.pos[k], `${A.name} · ${S.credits[k]} หน่วยกิต`, 0).replace(/<div class="rr">.*?<\/div>/, "")}
  <section class="sec"><h2>${n >= L.length ? "ผ่านเป้าที่วางไว้ครบแล้ว" : from >= 24 ? `ช่วงสุดท้ายของ ${TIERS[8]}` : `เส้นทางสู่ ${TIERS[Math.floor(from / 3) + 1]}`}</h2><ol class="path">${L.slice(from, from + 3).map(([t, how], i) => { const x = from + i, done = S.checks[k][x]; return `<li class="${x < n ? "ok" : x === n ? "cur" : ""} ${x % 3 === 2 ? "gate" : ""}"><b>${x % 3 === 2 ? "ด่าน: " : ""}${esc(t)}</b><small>${done ? `ผ่าน ${D(done.day)}${done.note ? ` · ${esc(done.note)}` : ""}` : esc(how)}</small></li>`; }).join("")}</ol>
  ${cur && n % 3 === 2 && !R.scoreOk(S, k, (n + 1) / 3, W.day) ? `<div class="note"><b>ด่านนี้ต้องมีผลสอบจริงก่อน</b><br>${esc(needText(k, (n + 1) / 3))} และยังไม่หมดอายุ</div>` : cur ? `<form data-f="check" data-k="${k}"><label>หลักฐานหรือตัวเลขที่ได้<input name="note" maxlength="200" required value="${esc(proof)}" placeholder="เช่น ค่าที่วัด วันที่ หรือลิงก์คลิป"></label><button class="go">ผ่านเป้า “${esc(cur[0])}”</button></form>` : (n >= 27 ? `<div class="note">ถึง ${TIERS[8]} 3 แล้ว ครบทุกเป้าของด้านนี้</div>` : `<div class="note"><a href="#/own/${k}">เพิ่มเป้าต่อไป</a> เพื่อไต่แรงค์ต่อ</div>`)}
  ${n ? `<button class="link" data-a="undoCheck:${k}">กดผิด ย้อนเป้าล่าสุด</button>` : ""}</section>
  ${scores(k)}
  ${practice(k, vg)}
  <section class="sec"><h2>บันทึกค่าที่วัดได้</h2><form data-f="measure" data-k="${k}"><label>วัดอะไร<select name="label">${A.measure.map(m => `<option>${esc(m)}</option>`).join("")}</select></label><label>ค่า<input name="value" type="number" step="any" inputmode="decimal" required></label><button>บันทึก</button></form>
  ${M.length ? A.measure.filter(l => M.some(m => m.label === l)).map(l => { const v = M.filter(m => m.label === l), a = v[0], b = v.at(-1); return `<ul class="list"><li class="row"><span>${esc(l)}<small>${v.length > 1 ? `วันแรก ${a.value} (${D(a.day)})` : D(a.day)}</small></span><b>${b.value}${v.length > 1 ? ` <span class="soft">(${sign(+(b.value - a.value).toFixed(1))})</span>` : ""}</b></li></ul>`; }).join("") : ""}</section>
  ${books.length ? `<section class="sec"><h2>แนะนำสำหรับจุดอ่อน</h2>${book || tips.length ? `<ul class="list">${tips.map(bookItem).join("")}${book ? bookItem(book) : ""}</ul>` : `<p class="soft small">วัดผลครบทุกเล่มแล้ว ขอเล่มใหม่จาก Claude ได้</p>`}${read.length ? `<details><summary>เล่มที่วัดผลแล้ว ${read.length}</summary><ul class="list">${read.map(bookItem).join("")}</ul></details>` : ""}</section>` : ""}</div>`;
}
// ---------- ผลสอบจริงและเกณฑ์ของแต่ละแรงค์ ----------
const needText = (k, tier) => R.needAt(S, k, tier).map(t => `${t.name} ${t.need[tier - 1]}${t.low ? " หรือต่ำกว่า" : " ขึ้นไป"}`).join(" หรือ ");
function scores(k) {
  const C = R.critOf(S, k), X = S.scores.filter(x => x.area === k).sort((a, b) => a.day < b.day ? 1 : -1), cap = R.scoreCap(S, k, W.day), next = [1, 2, 3, 4, 5, 6, 7, 8].find(t => t > cap && R.needAt(S, k, t).length), held = R.checkPos(S.checks[k].length) > S.pos[k];
  return `<section class="sec" id="scores"><h2>ผลสอบจริง</h2>${!C.tests.length ? `<p class="soft small">ด้านนี้ยังไม่ใช้ผลสอบ ผ่านแรงค์ด้วยเป้าด้านบน</p>` : `<p class="soft small">${next ? `เข้า ${TIERS[next]} ต้องได้ ${esc(needText(k, next))}` : "มีผลสอบถึงเกณฑ์สูงสุดแล้ว"} ผลสอบใช้ได้ ${C.years} ปีนับจากวันสอบ</p>
  ${held ? `<div class="note">ผ่านเป้าถึง ${R.rankName(R.checkPos(S.checks[k].length))} แล้ว แต่แรงค์อยู่ที่ ${R.rankName(S.pos[k])} จนกว่าจะมีผลสอบที่ถึงเกณฑ์และยังไม่หมดอายุ</div>` : ""}
  ${X.length ? `<ul class="list">${X.map(x => { const end = R.expires(S, x), live = end > W.day; return `<li class="row"><span><b>${esc(x.test)} ${x.value}</b><small>สอบ ${D(x.day, { dateStyle: "medium" })} · ${live ? `ใช้ได้ถึง ${D(R.addDays(end, -1), { dateStyle: "medium" })}` : `<span class="down">หมดอายุแล้ว</span>`}</small></span><button data-a="scoreDel:${esc(x.id)}">ลบ</button></li>`; }).join("")}</ul>` : ""}
  <form data-f="score" data-k="${k}"><label>การสอบ<select name="test">${C.tests.map(t => `<option>${esc(t.name)}</option>`).join("")}</select></label><label>ผลที่ได้<input name="value" type="number" step="any" min="0" inputmode="decimal" required></label><label>วันที่สอบ<input name="day" type="date" max="${W.day}" required></label><button>เพิ่มผลสอบ</button></form>`}
  <a class="back" href="#/crit/${k}">ตั้งเกณฑ์ของฉัน ›</a>${AREAS[k].custom ? `<a class="back" href="#/own/${k}">แก้ชื่อและเป้า ›</a>` : ""}</section>`;
}
function crit(k) {
  if (!AREAS[k] || AREAS[k].quiz || !S.on.includes(k)) { location.replace("#/prime"); return ""; }
  const C = R.critOf(S, k), T = [...C.tests, { name: "", need: [] }];
  return `${back("#/area/" + k, AREAS[k].name)}<h1>เกณฑ์ผ่านแรงค์ของฉัน</h1><p class="soft">ใส่ค่าที่ต้องได้ก่อนเข้าแต่ละแรงค์ ช่องที่เว้นว่างแปลว่าใช้การสอบนี้เข้าแรงค์นั้นไม่ได้ ถ้ามีหลายการสอบ ผ่านอย่างใดอย่างหนึ่งก็พอ แรงค์ที่ไม่มีเกณฑ์เลยใช้แค่เป้า</p>
  <form data-f="crit" data-k="${k}"><label>ผลสอบมีอายุ<select name="years">${[1, 2].map(n => `<option value="${n}" ${n === C.years ? "selected" : ""}>${n} ปี</option>`).join("")}</select></label>
  ${T.map((t, i) => `<fieldset><legend>${t.name ? esc(t.name) : "เพิ่มการสอบหรือค่าที่วัด"}</legend><label>ชื่อ<input name="n${i}" maxlength="40" value="${esc(t.name)}" placeholder="เช่น คะแนนผู้ฟังเต็ม 5"></label><label>นับว่าผ่านเมื่อ<select name="l${i}"><option value="">ได้เท่านี้ขึ้นไป</option><option value="1" ${t.low ? "selected" : ""}>ได้เท่านี้หรือต่ำกว่า</option></select></label><div class="need">${TIERS.slice(1).map((r, j) => `<label>${r}<input name="v${i}_${j}" type="number" step="any" min="0" inputmode="decimal" value="${t.need[j] ?? ""}"></label>`).join("")}</div></fieldset>`).join("")}
  <p class="soft small">ลบการสอบได้โดยลบชื่อออก</p><button class="go">บันทึกเกณฑ์</button></form>
  ${S.crit[k] && CRIT[k] !== S.crit[k] ? `<button class="link" data-a="critReset:${k}">กลับไปใช้เกณฑ์เริ่มต้น</button>` : ""}`;
}
// ---------- ร่างไพรม์: แรงค์สูงสุดของทุกด้านที่เลือก ----------
function prime() {
  const on = local.areas ||= [...S.on], same = on.length === S.on.length, c = same ? S.credits : R.spread(on), first = isNew();
  const top = Object.fromEntries(partsOf(on).map(([, p]) => [p, 1])), cur = lit(S.pos, on);
  const line = k => { const n = S.checks[k].length, cap = k === "pharm" ? 8 : R.scoreCap(S, k, W.day), t = Math.floor(S.pos[k] / 300) + 1; if (k === "pharm") return S.pharm.tier < 8 ? `ต่อไป ด่าน ${TIERS[S.pharm.tier + 1]} สอบในเกม` : "ถึงร่างไพรม์แล้ว"; return t > 8 ? "ถึงร่างไพรม์แล้ว" : `ต่อไป ${TIERS[t]}: ${cap < t && needText(k, t) || (LADDER[k][t * 3 - 1] || LADDER[k][n] || ["เพิ่มเป้าต่อไป"])[0]}`; };
  return `${first ? "" : back("#/rank", "รายละเอียดแรงค์")}<h1>ร่างไพรม์ของฉัน</h1><p class="soft">ทุกคนเริ่มที่ ${TIERS[0]} I และมี ${TIERS[8]} เป็นร่างไพรม์เหมือนกัน ต่างกันที่ด้านที่เลือกและเกณฑ์ของแต่ละด้าน</p>
  <div class="pb"><div>${bust(cur, cur, tint(on))}<span class="soft small">ตอนนี้</span><b class="rk">${R.rankName(S.overall)}</b></div><div>${bust(top, top, tint(on))}<span class="soft small">ร่างไพรม์</span><b class="rk">${TIERS[8]}</b></div></div>
  <section class="sec"><div class="row"><h2>ด้านที่พัฒนา ${on.length} ด้าน</h2><span class="soft small">หน่วยกิต</span></div>
  ${S.all.map(k => { const yes = on.includes(k); return `<div class="prow ${yes ? "" : "off"}" style="--c:${AREAS[k].color}"><button data-a="areaOn:${k}" role="switch" aria-checked="${yes}" aria-label="${AREAS[k].name}" ${k === "pharm" ? "disabled" : ""}><i></i></button><span><b>${AREAS[k].name}</b><small>${yes ? `${R.rankName(S.pos[k])}<br>${esc(line(k))}` : "ไม่ได้เลือก"}</small></span><output>${yes ? c[k] : ""}</output></div>`; }).join("")}
  <div class="gap"><a class="btn" href="#/own">+ เพิ่มด้านของฉันเอง</a></div>
  ${same && !first ? "" : `<div class="gap"><button class="go" data-a="saveAreas">${first ? "เริ่มเล่น" : "ใช้ด้านเหล่านี้"}</button></div>`}
  <p class="soft small" style="margin-top:10px">ด้านที่ปิดจะไม่แสดงและไม่ถ่วงแรงค์รวม หน่วยกิตแบ่งใหม่ให้ครบ ${CREDIT_SUM} แล้วปรับเองได้ในหน้ารายละเอียดแรงค์ เปิดกลับมาเมื่อไร แรงค์เดิมของด้านนั้นยังอยู่</p></section>`;
}
// ---------- เพิ่มหรือแก้ด้านของตัวเอง ----------
function own(k) {
  const A = AREAS[k]?.custom && S.all.includes(k) ? AREAS[k] : null, n = A ? S.checks[k].length : 0, L = A ? LADDER[k].map(g => g[0]) : [];
  return `${back(A ? "#/area/" + k : "#/prime", A ? A.name : "ร่างไพรม์")}<h1>${A ? "แก้ชื่อและเป้า" : "เพิ่มด้านของฉันเอง"}</h1><p class="soft">เช่น ดนตรี วิจัย เขียนโปรแกรม หรือภาษาอื่น เริ่มที่ ${TIERS[0]} I เหมือนด้านอื่น</p>
  <form data-f="own" data-k="${A ? k : ""}"><label>ชื่อด้าน<input name="name" maxlength="30" required value="${A ? A.name : ""}" placeholder="เช่น ดนตรี"></label>
  <label>เป้า${n ? `ที่เหลือ (ผ่านแล้ว ${n} ข้อ แก้ไม่ได้)` : ""} บรรทัดละข้อ เรียงจากง่ายไปยาก<textarea name="goals" ${n >= 27 ? "" : n ? "" : "required"} maxlength="5000" placeholder="เล่นเพลงแรกจบ 1 เพลง\nซ้อมครบ 12 ครั้งใน 6 สัปดาห์\nเล่นให้เพื่อนฟัง 1 เพลง">${esc(L.slice(n).join("\n"))}</textarea></label>
  <p class="soft small">ผ่าน 1 เป้าได้ 1 ขั้น ทุกข้อที่ 3 เป็นด่านขึ้นแรงค์ใหญ่ เริ่มจาก 3 ข้อก่อนแล้วค่อยเพิ่มได้ ครบ 27 ข้อคือ ${TIERS[8]} III</p><button class="go">${A ? "บันทึก" : "เพิ่มด้านนี้"}</button></form>`;
}
const BOOK = ["ยังไม่เริ่ม", "กำลังอ่าน", "พร้อมวัดผล", "วัดผลแล้ว"];
const bookItem = b => `<li><b>${esc(b.title)}</b><small>${b.author === "-" ? "" : esc(b.author)}${b.chapters ? " · " + esc(b.chapters) : ""}<br>${esc(b.why)}<br>วัดผล: ${esc(b.measure)}</small><button style="margin-top:8px" data-a="book:${esc(b.id)}">${BOOK[S.books[b.id] || 0]}</button></li>`;

// ---------- พัฒนาการ ----------
const series = pick => { const by = {}; for (const h of S.hist) by[R.dayOf(h.t)] = pick(h); const start = S.hist.length ? R.dayOf(S.hist[0].t) : S.start; const a = [[R.addDays(start, -1), 0], ...Object.entries(by).sort((x, y) => x[0] < y[0] ? -1 : 1)]; if (a.at(-1)[0] < W.day) a.push([W.day, a.at(-1)[1]]); return a; };
const pathOf = (a, X, Y) => a.map((p, i) => i ? `H${X(p[0])}V${Y(p[1])}` : `M${X(p[0])} ${Y(p[1])}`).join("");
let chartData = null;
// แรงค์ที่ควรได้ถ้าทำตามแผน 50% เปลี่ยนทุกครั้งที่จบสัปดาห์
const L50 = T.LEVELS.find(l => l.id === T.BASE), base = () => T.project(S.on, S.credits).find(l => l.id === T.BASE);
function expectedLine(t0) {
  const n = T.weeksDone(S, W.day), from = T.since(S); if (n < 1) return [];
  const O = base().overall, E = []; for (let w = 0; w <= n; w++) { const d = R.addDays(from, w * 7); E.push([d < t0 ? t0 : d, O[w]]); }
  if (E.at(-1)[0] < W.day) E.push([W.day, O[n]]); return E;
}
function mainChart() {
  const a = series(h => h.overall); if (T.weeksDone(S, W.day) > 0 && a[0][0] > T.since(S)) a.unshift([T.since(S), 0]);   // เริ่มวันเดียวกับเส้น 50%
  const t0 = a[0][0], span = Math.max(1, R.diffDays(t0, a.at(-1)[0])), E = expectedLine(t0), top = Math.max(100, Math.ceil(Math.max(...a.map(p => p[1]), ...E.map(p => p[1])) / 100) * 100), w = 350, h = 200, l = 46, b = 24;
  const X = d => +(l + R.diffDays(t0, d) / span * (w - l - 8)).toFixed(1), Y = v => +(24 + (1 - v / top) * (h - b - 24)).toFixed(1), gap = Math.ceil(top / 400) * 100;
  chartData = { a, E, X, Y, w };
  let g = ""; for (let v = 0; v <= top; v += gap) g += `<path d="M0 ${Y(v)}H${w}" stroke="var(--line)"/><text x="0" y="${+(Y(v) - 7).toFixed(1)}">${R.rankName(v)}</text>`;
  return `<figure class="chart" data-chart><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="กราฟแรงค์รวม ล่าสุด ${R.rankName(S.overall)}${E.length ? ` เส้นที่ควรได้ถ้าทำ 50% อยู่ที่ ${R.rankName(E.at(-1)[1])}` : ""}">${g}${E.length > 1 ? `<path d="${pathOf(E, X, Y)}" fill="none" stroke="${L50.color}" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round"/>` : ""}<path d="${pathOf(a, X, Y)}" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(a.at(-1)[0])}" cy="${Y(a.at(-1)[1])}" r="5" fill="var(--gold)"/><g data-cur></g><text x="${l}" y="${h - 4}">${D(t0)}</text><text x="${w}" y="${h - 4}" text-anchor="end">${D(a.at(-1)[0])}</text></svg></figure>${E.length > 1 ? `<div class="key"><span style="--c:var(--gold)">คุณ</span><span style="--c:${L50.color}">ควรได้ถ้าทำ 50% (เส้นประ)</span></div>` : ""}`;
}
// ---------- ค่าสถานะ 7 ด้าน (สูตรอยู่ใน stats.js) ----------
// ด้านที่ยังเป็น 0: บอกก้าวแรก
function statStart(s) {
  if (!s.on) return "ยังไม่ได้เปิดด้านนี้ แตะเพื่อเลือกในร่างไพรม์";
  if (s.id === "DIS") return W.day < T.since(S) ? `ทำตามแผนรายสัปดาห์ เริ่มนับ ${D(T.since(S))}` : "ทำตามแผนรายสัปดาห์ ค่าขึ้นเมื่อจบสัปดาห์";
  if (s.id === "INT") return !lib.questions.some(q => q.area === "pharm") ? "นำเข้าข้อสอบชุดแรก" : W.pre ? `สอบประจำสัปดาห์ เริ่มนับ ${D(S.start)}` : "สอบประจำสัปดาห์ 20 ข้อ";
  const k = X.areasOpen(S, s)[0], n = S.checks[k].length, goal = i => `“${esc(LADDER[k][i]?.[0])}”`;
  if (k !== "body") return `ผ่านเป้า ${goal(n)}`;
  let i = n; while (i < 26 && X.isStr(i + 1) !== (s.id === "STR")) i++;
  return i === n ? `ผ่านเป้า ${goal(n)}` : `ผ่านเป้า ${goal(n)} ก่อน แล้วต่อด้วย ${goal(i)}`;
}
const statHref = s => !s.on ? "#/prime" : s.id === "DIS" ? "#/week" : s.id === "INT" ? (lib.questions.some(q => q.area === "pharm") ? "#/pharm" : "#/library") : "#/area/" + X.areasOpen(S, s)[0];
function radar(P) {
  const cx = 160, cy = 142, r = 104, pt = (i, v, m = P.ring) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 7, d = r * v / m; return [+(cx + d * Math.cos(a)).toFixed(1), +(cy + d * Math.sin(a)).toFixed(1)]; };
  const poly = f => P.list.map((s, i) => pt(i, f(s)).join()).join(" ");
  return `<figure class="radar"><svg viewBox="0 0 320 278" role="img" aria-label="กราฟค่าสถานะ ${P.list.map(s => `${s.id} ${X.show(s.v)}${s.goal === null ? "" : ` เป้า ${X.show(s.goal)}`}`).join(", ")}">
  ${[.25, .5, .75, 1].map(k => `<polygon class="grid" points="${poly(() => P.ring * k)}"/>`).join("")}${P.list.map((s, i) => `<path class="grid" d="M${cx} ${cy}L${pt(i, P.ring).join(" ")}"/>`).join("")}
  <polygon class="goal" points="${poly(s => s.goal || 0)}"/><polygon class="now" points="${poly(s => s.v)}"/>
  ${P.list.map((s, i) => { const [x, y] = pt(i, s.v), [a, b] = pt(i, i === 0 ? 1.12 : 1.09, 1), side = Math.abs(a - cx) < 60 ? "middle" : a > cx ? "start" : "end"; return `<circle cx="${x}" cy="${y}" r="5" fill="${s.color}"/><text x="${a}" y="${+(b + (b > cy + 60 ? 10 : 4)).toFixed(1)}" text-anchor="${side}" fill="${s.color}">${s.id}</text>`; }).join("")}</svg>
  <figcaption><span class="k1">ตอนนี้</span><span class="k2">เป้า ${TIERS[P.next]}</span><span>วงนอก = <b>${P.ring}</b></span></figcaption></figure>`;
}
function progress() {
  const P = X.statsOf(S, lib, W.day), r = R.rankAt(S.overall);
  return `<div class="st"><header><div><h1>ค่าสถานะของฉัน</h1><p>เลเวลรวม <b>${P.level}</b></p></div><a href="#/ranks" aria-label="แรงค์ตอนนี้ ${R.rankName(S.overall)}"><b class="rk">${R.rankName(S.overall)}</b><small>${r.tier < 8 ? `ถัดไป <span>${TIERS[P.next]}</span>` : "แรงค์สูงสุด"}</small></a></header>
  ${radar(P)}
  <ul>${P.list.map(s => `<li><a href="${statHref(s)}" style="--c:${s.color}"><i class="code">${s.id}</i><span class="nm"><b>${s.name}</b><small>${s.from}</small></span><span class="val"><b>${X.show(s.v)}</b><small>${s.goal === null ? "ปิดอยู่" : s.v >= s.goal ? "ถึงเป้าแล้ว" : `เป้า ${X.show(s.goal)}`}</small></span>
  <span class="sb" aria-hidden="true"><i style="width:${s.v / X.MAX * 100}%"></i>${s.goal === null ? "" : `<s style="left:${s.goal / X.MAX * 100}%"></s>`}</span>${s.v ? "" : `<span class="how"><b>เริ่ม:</b> ${statStart(s)}</span>`}</a></li>`).join("")}</ul>
  <div class="quests"><a href="#/rank"><span>รายละเอียดแรงค์<small>กราฟแรงค์ หน่วยกิต รายสัปดาห์ รายเดือน และวิเคราะห์</small></span>${arrow}</a></div></div>`;
}
function rankDetail() {
  const old28 = R.accuracy(S.rounds.filter(r => R.diffDays(r.day, W.day) <= 28), "old"), tops = Object.entries(S.topics).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n);
  const c = local.credits ||= { ...S.credits }, sum = S.on.reduce((a, k) => a + c[k], 0), same = S.on.every(k => c[k] === S.credits[k]), at = T.weeksDone(S, W.day), E = at > 0 ? base() : null;
  return `${back("#/progress", "ค่าสถานะ")}<h1>รายละเอียดแรงค์</h1><div style="height:12px"></div>${dash("rank")}
  ${versus()}
  ${S.hist.length ? mainChart() + `<details style="margin-top:10px"><summary>ดูเป็นตาราง</summary><table><tr><th>วันที่</th><th>แรงค์รวม</th></tr>${series(h => h.overall).slice(1).slice(-20).reverse().map(([d, v]) => `<tr><td>${D(d)}</td><td>${R.rankName(v)} · ${Math.floor(v % 100)} RR</td></tr>`).join("")}</table></details>` : `<p class="soft small" style="margin-top:14px">กราฟจะขึ้นหลังสอบรอบแรกหรือผ่านเป้าแรก</p>`}
  <div class="quests" style="margin-top:20px">${[["#/levels", "เทียบกับตัวเอง 80% 50% 20%", "ใน 1 ปีจะถึงแรงค์ไหน"], ["#/prime", "ร่างไพรม์", "ด้านที่พัฒนาและแรงค์สูงสุด"], ["#/ranks", "ตราแรงค์", "ดูครบ 9 ขั้น"]].map(([h, t, sub]) => `<a href="${h}"><span>${t}<small>${sub}</small></span>${arrow}</a>`).join("")}</div>
  <section class="sec"><div class="row"><h2>${S.on.length} ด้าน</h2><span class="soft small">หน่วยกิต</span></div>
  ${S.on.map(k => { const r = R.rankAt(S.pos[k]), full = k === "pharm" && W.gate.full; return `<div class="arow">${gem(r.tier, r.step)}<a href="#/${k === "pharm" ? "pharm" : "area/" + k}">${AREAS[k].name}<small>${R.rankName(S.pos[k])}${k === "pharm" ? ` · ${full ? 100 : r.rr} RR` : ""}${E ? `<br>ควรอยู่ ${R.rankName(E.pos[k][at])}` : ""}</small>${bar(k === "pharm" ? (full ? 1 : r.rr / 100) : S.checks[k].length % 3 / 3, AREAS[k].color)}</a><div class="cr"><button data-a="cr:${k}:-1" aria-label="ลด${AREAS[k].name}" ${c[k] <= 1 ? "disabled" : ""}>−</button><output>${c[k]}</output><button data-a="cr:${k}:1" aria-label="เพิ่ม${AREAS[k].name}" ${c[k] >= R.creditMax(S.on.length) ? "disabled" : ""}>+</button></div></div>`; }).join("")}
  <p style="margin-top:12px" class="small ${sum === CREDIT_SUM ? "soft" : "down"}">รวม ${sum} หน่วยกิต${sum === CREDIT_SUM ? "" : sum > CREDIT_SUM ? ` ต้องลดอีก ${sum - CREDIT_SUM}` : ` ต้องเพิ่มอีก ${CREDIT_SUM - sum}`}</p>
  ${same ? "" : `<div class="gap"><button class="go" data-a="saveCredits" ${sum !== CREDIT_SUM ? "disabled" : ""}>ใช้หน่วยกิตนี้</button></div>`}
  <div class="chips" style="margin-top:12px">${!R.allDefault(S.on) ? `<button data-a="spread">แบ่งให้อัตโนมัติ</button>` : Object.entries(CREDIT_PRESETS).map(([n, v]) => `<button data-a="preset:${n}">${n === "ปกติ" ? `รีเซ็ต ${AREA_IDS.map(k => v[k]).join("/")}` : n}</button>`).join("")}</div>
  <p class="soft small" style="margin-top:10px">ค่าใหม่มีผลกับ RR ที่ได้หลังจากนี้ แรงค์ที่ได้มาแล้วไม่ลด</p></section>
  <section class="sec"><h2>ความจำของเก่า</h2>${old28.n ? `<div class="big" style="font-size:52px">${pct(old28.p)}</div><p class="soft small">ถูก ${old28.ok} จาก ${old28.n} ข้อใน 4 สัปดาห์ล่าสุด คลาดเคลื่อนได้ราว ±${Math.round(old28.pm * 100)} จุด</p>` : `<p class="soft small">ยังไม่มีข้อของเก่าใน 4 สัปดาห์นี้</p>`}</section>
  ${firstVsNow()}
  ${tops.length ? `<section class="sec"><details><summary>เภสัชแต่ละหัวข้อ (${tops.length})</summary><p class="soft small">เรียงจากที่ควรทวนก่อน</p>${tops.map(([id, t]) => `<div class="row" style="margin-top:14px"><span>${topicName(id)}${R.topicRusty(t) ? ` <span class="gold small">เริ่มลืม</span>` : ""}</span><span>${t.ok}/${t.n}</span></div>${bar(t.ok / t.n, AREAS.pharm.color)}`).join("")}</details></section>` : ""}
  ${W.pre ? "" : `<div class="gap" style="margin-top:24px"><a class="btn" href="#/act/${R.actOf(S, W.day)}">การ์ดสรุปแอคนี้</a></div>`}`;
}
// ---------- ความสม่ำเสมอ: เทียบกับแผนรายสัปดาห์ของตัวเอง (กติกาอยู่ใน steady.js ไม่กระทบแรงค์) ----------
const dash = on => seg([["#/rank", "ภาพรวม", on === "rank"], ["#/week", "1 สัปดาห์", on === "week"], ["#/month", "1 เดือน", on === "month"], ["#/coach", "วิเคราะห์", on === "coach"]]);
const dot = c => `<i class="dot" style="background:${c}"></i>`;
const lvName = t => { const l = T.levelOf(t); return l ? `ระดับ ${l.id}%` : t.n ? "ต่ำกว่า 20%" : "ยังไม่มีผล"; };
const lvColor = t => T.levelOf(t)?.color || "var(--soft)";
const span2 = (a, b) => `${D(a)} – ${D(b)}`;
// มาตรวัด 0-100 มีขีดที่ 20 50 80
const meter = t => `<div class="meter" role="img" aria-label="ทำตามแผน ${t.pct ?? 0}% ${lvName(t)}"><div><i style="width:${t.pct ?? 0}%;background:${lvColor(t)}"></i>${[20, 50, 80].map(x => `<s style="left:${x}%"></s>`).join("")}</div><p>${[20, 50, 80].map(x => `<span style="left:${x}%" ${T.levelOf(t)?.id === x ? `class="on"` : ""}>${x}%</span>`).join("")}</p></div>`;
const kindRows = items => Object.entries(T.KINDS).map(([k, name]) => [name, T.tally(items.filter(b => b.kind === k))]).filter(x => x[1].n).map(([name, t]) => `<div class="row" style="margin-top:12px"><span>${name}</span><span>${t.done}/${t.n}</span></div>${bar(t.done / t.n, lvColor(t))}`).join("");
const steadyLine = () => { const t = T.tally(T.weekItems(S, lib, W.day, W.day)); return t.all ? t.n ? `สัปดาห์นี้ทำแล้ว ${t.done} จาก ${t.all} · ${lvName(t)}` : `สัปดาห์นี้มี ${t.all} อย่างในแผน` : `เริ่มนับ ${D(T.since(S))}`; };
function versus() {
  const n = T.weeksDone(S, W.day), E = base().overall, row = (pos, color, name, sub) => { const k = R.rankAt(pos); return `<li class="vrow">${gem(k.tier, k.step)}<span>${dot(color)}${name}<small>${sub}</small></span><b class="rk">${R.rankName(pos)}</b></li>`; };
  const me = row(S.overall, "var(--gold)", "<b>คุณตอนนี้</b>", `${Math.floor(S.overall % 100)} / 100 RR`), at = n < 1 ? 4 : n, d = Math.floor(S.overall) - Math.floor(E[at]), all = T.tally(T.rangeItems(S, lib, T.since(S), W.day, W.day));
  return `<ul class="list">${me}${row(E[at], L50.color, "ควรได้ถ้าทำ 50%", n < 1 ? `เมื่อครบ 1 เดือน (${D(R.addDays(T.since(S), 28))})` : `${Math.floor(E[at] % 100)} / 100 RR · จบสัปดาห์ที่ ${n}`)}</ul>
  <div class="note" style="margin-top:6px"><b>${n < 1 ? (n < 0 ? `เริ่มเทียบ ${D(T.since(S))}` : "เทียบครั้งแรกเมื่อจบสัปดาห์นี้") : d > 0 ? `นำเส้น 50% อยู่ ${d} RR` : d < 0 ? `ตามเส้น 50% อยู่ ${-d} RR` : "อยู่บนเส้น 50% พอดี"}</b><p class="small">${all.n ? `ตั้งแต่เริ่มทำตามแผนจริง ${all.pct}% (${lvName(all)})` : "ทำตามแผนรายสัปดาห์แล้วระดับจะขึ้นที่นี่"} <a href="#/week">ดูรายสัปดาห์</a></p></div>`;
}
// ---------- Google Calendar: แสดงอย่างเดียว เก็บในหน่วยความจำ แยกตามบัญชี หายเมื่อปิดแอป ----------
const CAL_FRESH = 5 * 60000;
const cal = () => { const uid = DB.state.session?.uid || ""; if (local.cal?.uid !== uid) local.cal = { uid, linked: null, weeks: {}, error: "" }; return local.cal; };
const calShown = () => /^#\/(week|settings)/.test(location.hash) && !document.activeElement?.matches("input,textarea,select");
// โหลดเบื้องหลังแล้ววาดใหม่ ถ้าโหลดไม่ได้ยังแสดงของที่โหลดไว้ก่อนหน้า
function loadCal(w) {
  const C = cal(), k = w || "status", x = C.weeks[k] ||= { at: 0, events: [] };
  if (!DB.cloudReady || !C.uid || x.busy || Date.now() - x.at < CAL_FRESH || (w && C.linked === false)) return x;
  x.busy = true; x.at = Date.now();
  DB.calendar(w ? { action: "events", from: w, to: R.addDays(w, 6) } : { action: "status" })
    .then(j => { C.linked = !!j.linked; if (w) x.events = j.events || []; x.ok = true; x.error = ""; }, e => { x.error = e.message; })
    .then(() => { x.busy = false; if (local.cal === C && calShown()) render(); });
  return x;
}
const calNote = x => { const C = cal(); return !C.uid || !DB.cloudReady ? "" : x.error ? `<p class="soft small" role="status">${esc(x.error)}</p>` : C.linked === false ? `<a class="back" href="#/settings">เชื่อม Google Calendar ›</a>` : x.busy && !x.ok ? `<p class="soft small" role="status">กำลังดึงนัดจาก Google Calendar</p>` : ""; };
function week(arg) {
  const today = W.day, okDay = /^\d{4}-\d{2}-\d{2}$/.test(arg || ""), w = okDay && R.weekOf(arg) <= W.week ? R.weekOf(arg) : W.week, end = R.addDays(w, 6), now = w === W.week, items = T.weekItems(S, lib, w, today), t = T.tally(items), best = t.all ? Math.floor((t.done + t.open) * 100 / t.all) : 0, G = loadCal(w);
  const goals = T.LEVELS.map(l => { const k = T.need(t, l.id); return `<li class="row"><span>${dot(l.color)}จบที่ ${l.id}%</span><span class="${k === 0 ? "good" : k === null ? "soft" : ""}">${k === 0 ? "✓ ถึงแล้ว" : k === null ? "ไม่ทันแล้ว" : `ทำอีก ${k} อย่าง`}</span></li>`; }).join("");
  const tick = b => {
    if (b.state === "off") return `<span class="soft small">ไม่นับ</span>`;
    if (b.auto) return `<b class="good small">✓ จากในเกม</b>`;
    if (b.kind === "exam" || b.day > today || R.diffDays(b.day, today) > 7) return `<span class="soft small">${b.state === "done" ? "✓ ทำแล้ว" : b.state === "miss" ? "ไม่ได้ทำ" : b.day > today ? "ยังไม่ถึง" : "รอสอบ"}</span>`;
    return `<button class="tick" data-a="did:${esc(b.key)}" aria-pressed="${b.state === "done"}" aria-label="${esc(b.text)}">${b.state === "done" ? "✓ ทำแล้ว" : "ทำแล้ว"}</button>`;
  };
  return `${back("#/progress", "ค่าสถานะ")}<h1>รายละเอียดแรงค์</h1><div style="height:12px"></div>${dash("week")}
  <div class="row"><h2>${now ? "สัปดาห์นี้" : "สัปดาห์"} ${span2(w, end)}</h2><span style="flex:none"><a class="back" href="#/week/${R.addDays(w, -7)}" aria-label="สัปดาห์ก่อน">‹ ก่อน</a>${now ? "" : `<a class="back" href="#/week/${R.addDays(w, 7)}" aria-label="สัปดาห์ถัดไป">ถัดไป ›</a>`}</span></div>
  ${!t.all ? `<div class="note">${end < T.since(S) || w <= T.since(S) ? `เริ่มนับความสม่ำเสมอ ${D(T.since(S))} พร้อมกับแรงค์` : "สัปดาห์นี้ไม่มีรายการในแผน"} ด้านล่างคือแผนของสัปดาห์นี้</div>` : `<div class="card" style="text-align:center"><div class="big">${t.n ? t.pct : "–"}<small>${t.n ? "%" : ""}</small></div><p><b>${lvName(t)}</b></p>${meter(t)}<p class="soft small">${t.n ? `ทำแล้ว ${t.done} จาก ${t.n} อย่างที่ถึงกำหนด` : "ยังไม่มีอย่างที่ถึงกำหนด"}${t.open ? ` เหลืออีก ${t.open} อย่าง` : ""}</p></div>`}
  <div class="days">${DAYS.map((d, i) => { const day = R.addDays(w, i), x = T.tally(items.filter(b => b.day === day)); return `<div class="${day === today ? "now " : ""}${x.all && x.done === x.all ? "done" : ""}">${d}<i>${x.all ? `${x.done}/${x.all}` : ""}</i></div>`; }).join("")}</div>
  ${t.open ? `<section class="sec"><h2>อยากจบสัปดาห์ที่ระดับไหน</h2><ul class="list">${goals}</ul><p class="soft small">ทำที่เหลือครบจะจบที่ ${best}%</p></section>` : ""}
  <section class="sec"><h2>เช็ครายวัน</h2><p class="soft small">การ์ด ควิซ และการสอบในเกมนับให้เอง ส่วนที่ทำนอกเกมกดเองได้ ย้อนหลังไม่เกิน 7 วัน</p>
  ${calNote(G)}
  ${DAYS.map((_, i) => { const day = R.addDays(w, i), L = [...eventsOn(G.events, day).map(e => ({ at: e.at, html: `<div class="blk ev"><time>${e.at || "–"}</time><span>${esc(e.text)}${e.note ? `<small>${e.note}</small>` : ""}</span><span class="soft small">ปฏิทิน</span></div>` })), ...items.filter(b => b.day === day).map(b => ({ at: b.at, html: `<div class="blk"><time>${esc(b.at)}</time><span>${esc(b.text)}<small>${T.KINDS[b.kind]}</small></span>${tick(b)}</div>` }))].sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0); return L.length ? `<div class="day"><b class="${day === today ? "gold" : ""}">${D(day, { weekday: "long", day: "numeric", month: "short" })}</b>${L.map(x => x.html).join("")}</div>` : ""; }).join("")}<a class="back" href="#/plan">แก้แผนรายสัปดาห์ ›</a></section>
  ${t.n ? `<section class="sec"><h2>แยกตามประเภท</h2>${kindRows(items)}</section>` : ""}`;
}
function month(arg) {
  const today = W.day, cur = today.slice(0, 7), m = /^\d{4}-(0[1-9]|1[0-2])$/.test(arg || "") && arg <= cur ? arg : cur, first = m + "-01", nextM = R.addDays(first, 31).slice(0, 7), last = R.addDays(nextM + "-01", -1), start = T.since(S);
  const items = T.rangeItems(S, lib, first, last, today), t = T.tally(items), pad = R.dow(first), days = R.diffDays(first, last) + 1;
  const cell = i => { const day = R.addDays(first, i), x = T.tally(items.filter(b => b.day === day)), p = x.n ? x.done / x.n : 0; return `<a href="#/week/${day}" class="${x.n ? (p >= .75 ? "hi" : "") : "na"} ${day === today ? "now" : ""}" style="--p:${Math.round(p * 100)}%" aria-label="${D(day)} ${x.n ? `ทำ ${x.done} จาก ${x.n}` : "ยังไม่นับ"}">${i + 1}<small>${x.n ? `${x.done}/${x.n}` : ""}</small></a>`; };
  const weeks = []; for (let w = R.weekOf(first); w <= last && w <= today; w = R.addDays(w, 7)) { const x = T.tally(items.filter(b => b.week === w)); if (x.n) weeks.push([w, x]); }
  const weak = Object.keys(T.KINDS).map(k => [k, T.tally(items.filter(b => b.kind === k))]).filter(x => x[1].n && x[1].pct < 80).sort((a, b) => a[1].done / a[1].n - b[1].done / b[1].n)[0];
  // แรงค์ที่ขึ้นในเดือนนี้ เทียบกับที่ควรขึ้นของแต่ละระดับ นับเฉพาะสัปดาห์ที่จบแล้ว
  const upto = last < today ? R.addDays(last, 1) : today, w0 = Math.max(0, T.weeksDone(S, first)), w1 = T.weeksDone(S, upto), at = day => S.hist.filter(h => R.dayOf(h.t) < day).at(-1)?.overall || 0, gain = (last < today ? at(upto) : S.overall) - at(first);
  const gains = w1 > w0 ? [["<b>คุณ</b>", "var(--gold)", gain], ...T.project(S.on, S.credits).map(l => [l.name, l.color, l.overall[w1] - l.overall[w0]])] : [], top = Math.max(1, ...gains.map(g => g[2]));
  return `${back("#/progress", "ค่าสถานะ")}<h1>รายละเอียดแรงค์</h1><div style="height:12px"></div>${dash("month")}
  <div class="row"><h2>${monthName(m)}</h2><span style="flex:none"><a class="back" href="#/month/${R.prevMonth(m)}" aria-label="เดือนก่อน">‹ ก่อน</a>${m < cur ? `<a class="back" href="#/month/${nextM}" aria-label="เดือนถัดไป">ถัดไป ›</a>` : ""}</span></div>
  ${t.n ? `<div class="card" style="text-align:center"><div class="big">${t.pct}<small>%</small></div><p><b>${lvName(t)}</b></p>${meter(t)}<p class="soft small">ทำแล้ว ${t.done} จาก ${t.n} อย่างที่ถึงกำหนด</p></div>` : `<div class="note">${last < start ? "เดือนนี้อยู่ก่อนวันเริ่มนับ" : "ยังไม่มีอย่างที่ถึงกำหนดในเดือนนี้"} เริ่มนับ ${D(start)}</div>`}
  <section class="sec"><h2>รายวัน</h2><div class="cal">${DAYS.map(d => `<b>${d}</b>`).join("")}${"<span></span>".repeat(pad)}${Array.from({ length: days }, (_, i) => cell(i)).join("")}</div><p class="soft small" style="margin-top:8px">ยิ่งเข้มยิ่งทำครบ แตะวันเพื่อดูทั้งสัปดาห์</p></section>
  ${weeks.length ? `<section class="sec"><h2>รายสัปดาห์</h2>${weeks.map(([w, x]) => `<a class="wk" href="#/week/${w}"><span class="row"><span>${span2(w < first ? first : w, R.addDays(w, 6) > last ? last : R.addDays(w, 6))}<small>${lvName(x)}</small></span><b>${x.pct}%</b></span>${bar(x.done / x.n, lvColor(x))}</a>`).join("")}</section>` : ""}
  ${t.n ? `<section class="sec"><h2>แยกตามประเภท</h2>${kindRows(items)}${weak ? `<div class="note"><b>หลุดบ่อยสุด: ${T.KINDS[weak[0]]}</b><p class="small">ทำได้ ${weak[1].done} จาก ${weak[1].n} ครั้ง ${weak[1].n - weak[1].done > 1 ? "ถ้าหนักไป ลดหรือย้ายเวลา" : "ลองย้ายเวลา"}ใน<a href="#/plan">แผนรายสัปดาห์</a></p></div>` : ""}</section>` : ""}
  ${gains.length ? `<section class="sec"><h2>แรงค์รวมที่ขึ้นเดือนนี้</h2>${gains.map(([n, c, v]) => `<div class="row rvb"><span>${dot(c)}${n}</span><span>${sign(Math.round(v))} RR</span></div>${bar(v / top, c)}`).join("")}<p class="soft small">ของแต่ละระดับเป็นค่าประมาณ นับเฉพาะสัปดาห์ที่จบแล้ว</p></section>` : ""}`;
}
// ---------- ตัวเราที่ทำได้ 80% 50% 20% ใน 1 ปี (ประมาณการ) ----------
const YEAR = T.YEAR, myWeek = day => R.diffDays(T.since(S), day) / 7;
const mine = () => { const a = [[0, 0]]; for (const h of S.hist) { const w = myWeek(R.dayOf(h.t)); if (w >= 0 && w <= YEAR) a.push([w, h.overall]); } const now = Math.min(YEAR, myWeek(W.day)); if (now >= 0 && a.at(-1)[0] < now) a.push([now, a.at(-1)[1]]); return a; };
function levelsView() {
  const V = T.project(S.on, S.credits), at = local.vw, now = myWeek(W.day), me = mine(), w = 350, h = 236, l = 0, r = 66, b = 24;
  const top = Math.ceil(Math.max(...V.map(v => v.overall[YEAR]), ...me.map(p => p[1])) / 300 + 0.05) * 300;
  const X = x => +(l + x / YEAR * (w - l - r)).toFixed(1), Y = v => +(16 + (1 - v / top) * (h - b - 16)).toFixed(1);
  let g = ""; for (let v = 0; v <= top; v += 300) g += `<path d="M0 ${Y(v)}H${w - r}" stroke="var(--line)"/>${v && v < top ? `<text x="0" y="${+(Y(v) - 6).toFixed(1)}">${TIERS[v / 300]}</text>` : ""}`;
  // ป้ายท้ายเส้นห่างกันอย่างน้อย 17 หน่วย
  let last = 1e9; const label = Object.fromEntries(V.slice().sort((x, y) => x.overall[YEAR] - y.overall[YEAR]).map(v => [v.id, last = Math.min(Y(v.overall[YEAR]) + 4, last - 17)]));
  g += V.map(v => `<path d="${v.overall.map((o, x) => (x ? "L" : "M") + X(x) + " " + Y(o)).join("")}" fill="none" stroke="${v.color}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(YEAR)}" cy="${Y(v.overall[YEAR])}" r="4" fill="${v.color}"/><text x="${X(YEAR) + 8}" y="${label[v.id]}" style="fill:var(--ink)">${v.name}</text>`).join("");
  if (now >= 0) g += `<path d="${pathOf(me, X, Y)}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/><circle cx="${X(me.at(-1)[0])}" cy="${Y(me.at(-1)[1])}" r="5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>`;
  if (at < YEAR) g += `<path d="M${X(at)} 16V${h - b}" stroke="var(--soft)" stroke-dasharray="3 3"/>` + V.map(v => `<circle cx="${X(at)}" cy="${Y(v.overall[at])}" r="4" fill="${v.color}" stroke="var(--bg)" stroke-width="2"/>`).join("");
  g += `<text x="0" y="${h - 4}">เริ่ม</text><text x="${X(26)}" y="${h - 4}" text-anchor="middle">ครึ่งปี</text><text x="${X(YEAR)}" y="${h - 4}" text-anchor="end">1 ปี</text>`;
  const row = (pos, color, name, sub) => { const k = R.rankAt(pos); return `<li class="vrow">${gem(k.tier, k.step)}<span><i style="background:${color}"></i>${name}<small>${sub}</small></span><b class="rk">${R.rankName(pos)}</b></li>`; };
  const seen = me.filter(p => p[0] <= at + 0.99).at(-1)[1], past = now >= at;
  return `<figure class="chart"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="แรงค์รวมโดยประมาณเมื่อครบ 1 ปี ${V.map(v => `${v.name} ${R.rankName(v.overall[YEAR])}`).join(", ")}">${g}</svg></figure>
  <p class="soft small" style="margin-top:14px">แรงค์รวมในสัปดาห์ที่ ${at}${at === YEAR ? " (ครบ 1 ปี)" : ""}</p>
  <ul class="list">${V.map(v => row(v.overall[at], v.color, v.name, `${Math.floor(v.overall[at] % 100)} / 100 RR`)).join("")}${now < 0 ? row(S.overall, "var(--ink)", "คุณตอนนี้", `เริ่มนับ ${D(S.start)}`) : row(past ? seen : S.overall, "var(--ink)", past ? "คุณในสัปดาห์นั้น" : "คุณตอนนี้", past ? "แรงค์จริง" : `แรงค์จริง สัปดาห์ที่ ${Math.floor(now)}`)}</ul>`;
}
function levels() {
  const V = T.project(S.on, S.credits), end = v => R.rankName(v.overall[YEAR]), all = T.tally(T.rangeItems(S, lib, T.since(S), W.day, W.day)), me = T.levelOf(all);
  return `${back("#/rank", "รายละเอียดแรงค์")}<h1>ตัวคุณที่สม่ำเสมอต่างกัน</h1><p class="soft">คนเดิม แผนเดิม ต่างกันแค่ทำตามแผนได้ 80% 50% หรือ 20% ใน 1 ปีจะอยู่แรงค์ไหน</p>
  <div class="note"><b>${all.n ? `ตอนนี้คุณทำได้ ${all.pct}% · ${lvName(all)}` : `เริ่มนับ ${D(T.since(S))}`}</b><p class="small">${!all.n ? "ระดับของคุณจะขึ้นหลังวันแรกที่มีรายการในแผน" : me ? `ถ้ารักษาระดับนี้ไว้ ครบ 1 ปีจะอยู่ราว ${end(V.find(v => v.id === me.id))}` : `ขยับขึ้นมาที่ 20% ครบ 1 ปีจะอยู่ราว ${end(V[2])}`}</p></div>
  <div id="vs">${levelsView()}</div>
  <label style="margin-top:16px">เลื่อนดูทีละสัปดาห์<input type="range" min="0" max="${YEAR}" value="${local.vw}" data-vw></label>
  <section class="sec"><details><summary>แต่ละด้านเมื่อครบ 1 ปี</summary><table class="v3"><tr><th>ด้าน</th>${V.map(v => `<th>${v.id}%</th>`).join("")}</tr>${S.on.map(k => `<tr><td>${AREAS[k].short}</td>${V.map(v => `<td>${R.rankName(v.pos[k][YEAR])}</td>`).join("")}</tr>`).join("")}</table></details>
  <details><summary>ตัวเลขพวกนี้มาจากไหน</summary><p class="small">แอปจำลอง 1 ปีด้วยกติกา RR และด่านเลื่อนแรงค์จริงของเกม กับด้านและหน่วยกิตที่คุณตั้งไว้ตอนนี้ ต่างกันแค่ทำตามแผนได้กี่เปอร์เซ็นต์ แต่ความเร็วที่เก่งขึ้นและเวลาฝึกเป็น<b>ค่าที่ Claude ประมาณ</b> ไม่ได้มาจากข้อมูลของคุณ ใช้ดูทิศทาง ไม่ใช่คำทำนาย</p><p class="small">สมมติว่าตอบถูกวันแรก ${pct(T.chance(T.ME.base, 0))} ถ้าทำครบทั้งปีเภสัชเก่งขึ้น ${T.ME.gain} แรงค์ใหญ่ ด้านที่เพิ่มเองคิดเป้าละ 5 สัปดาห์ และมีผลสอบจริงถึงเกณฑ์เมื่อถึงแรงค์ที่ต้องใช้</p></details></section>`;
}
function firstVsNow() {
  const by = {}; for (const m of S.measures) (by[m.area + "|" + m.label] ||= []).push(m);
  const rows = Object.values(by).filter(v => v.length > 1);
  return rows.length ? `<section class="sec"><h2>วันแรกเทียบวันนี้</h2><table><tr><th>ค่าที่วัด</th><th>วันแรก</th><th>ล่าสุด</th></tr>${rows.map(v => `<tr><td>${esc(v[0].label)}</td><td>${v[0].value}</td><td>${v.at(-1).value}</td></tr>`).join("")}</table></section>` : "";
}
function act(n) {
  const now = R.actOf(S, W.day), i = Math.max(0, Math.min(now, parseInt(n) || 0)), x = R.actSummary(S, i), up = S.on.map(k => ({ k, gain: (x.b.pos[k] || 0) - (x.a.pos[k] || 0) })).sort((a, b) => b.gain - a.gain);
  return `${back("#/rank", "รายละเอียดแรงค์")}<p class="row">${i ? `<a class="back" href="#/act/${i - 1}">‹ แอค ${i}</a>` : "<span></span>"}${i < now ? `<a class="back" href="#/act/${i + 1}">แอค ${i + 2} ›</a>` : ""}</p>
  <div class="res"><p class="soft">แอค ${i + 1} · ${D(x.from)} – ${D(x.to)}${i === now ? " (ยังไม่จบ)" : ""}</p>${bust(lit(x.b.pos), lit(x.a.pos), tint())}<h1 class="rk" style="font-size:34px">${R.rankName(x.b.overall)}</h1><p class="soft">${R.rankName(x.a.overall)} → ${R.rankName(x.b.overall)}</p><p class="delta ${x.gain < 0 ? "down" : "good"}">${sign(+x.gain.toFixed(1))} RR รวม</p></div>
  <section class="sec"><h2>แต่ละด้าน</h2><ul class="list">${up.map(({ k, gain }) => `<li class="row"><span>${AREAS[k].name}<small>${R.rankName(x.b.pos[k] || 0)}</small></span><b class="${gain > 0 ? "good" : gain < 0 ? "down" : "soft"}">${gain ? sign(gain) : "เท่าเดิม"}</b></li>`).join("")}</ul></section>
  <section class="sec"><h2>เรื่องที่เกิดขึ้น</h2><ul class="list"><li class="row"><span>สอบเภสัช</span><b>${x.rounds} รอบ</b></li>${x.best ? `<li class="row"><span>รอบอาทิตย์ที่ดีที่สุด</span><b>${x.best.right}/${x.best.n}</b></li>` : ""}${x.old.n ? `<li class="row"><span>ของเก่าที่ยังจำได้</span><b>${pct(x.old.p)}</b></li>` : ""}${x.checks.map(c => `<li class="row"><span>${esc(LADDER[c.area][c.i]?.[0] || "ผ่านเป้า")}<small>${AREAS[c.area].short} · ${D(c.day)}</small></span></li>`).join("")}</ul></section>`;
}
function coach(m) {
  const now = W.day.slice(0, 7), month = /^\d{4}-\d{2}$/.test(m || "") ? m : (W.day.slice(8) < "08" ? R.prevMonth(now) : now), x = R.insights(S, lib, month);
  const v = R.velocity(S, W.day), weak = R.weakness(S, lib, W.day);
  return `${back("#/progress", "ค่าสถานะ")}<h1>รายละเอียดแรงค์</h1><div style="height:12px"></div>${dash("coach")}
  <div class="row"><h2>${monthName(month)}</h2><span><a class="back" href="#/coach/${R.prevMonth(month)}" aria-label="เดือนก่อน">‹ ก่อน</a>${month < now ? `<a class="back" href="#/coach/${now}">เดือนนี้ ›</a>` : ""}</span></div>
  <div class="card" style="text-align:center"><span class="soft small">ความเร็วการไต่แรงค์รวม 30 วันล่าสุด</span><p class="delta ${v < 0 ? "down" : "good"}">${sign(+v.toFixed(1))} RR/เดือน</p></div>
  <ul class="list"><li class="row"><span>สอบ</span><b>${x.rounds} รอบ</b></li><li class="row"><span>RR เภสัช</span><b>${sign(x.rr)}</b></li><li class="row"><span>แรงค์รวม</span><b>${sign(+x.gain.toFixed(1))} RR</b></li></ul>
  <section class="sec"><h2>ทำไมขึ้นช้าหรือเร็ว</h2><ul class="list">${x.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul></section>
  <section class="sec"><h2>จุดอ่อนที่ควรแก้ก่อน</h2>${weak.map(w => `<div class="card"><div class="row"><b>${esc(w.title)}</b><span class="tag" style="flex:none">${w.tag}</span></div><p class="soft small">${esc(w.why)}</p><p>${esc(w.todo)}</p><div class="two" style="margin-top:12px"><a class="btn" href="#/${w.go}">ไปแก้</a><button data-a="hide:${esc(w.key)}">ทำแล้ว</button></div></div>`).join("") || `<p class="soft small">ไม่มีจุดอ่อนค้างอยู่ตอนนี้</p>`}</section>
  <section class="sec"><h2>ให้ AI วิเคราะห์ (ฟรี)</h2><ol><li>กดคัดลอกสรุป</li><li>วางในแชท Claude ที่ใช้อยู่</li><li>คัดลอกคำตอบกลับมาวางด้านล่าง</li></ol><div class="gap">${btn("copyMonth:" + month, "คัดลอกสรุปให้ AI", "", "go")}</div>
  <form data-f="coach" data-k="${month}"><label>คำตอบจาก AI<textarea name="text" required maxlength="12000">${esc(S.coach[month] || "")}</textarea></label><button>เก็บไว้เทียบเดือนหน้า</button></form></section>`;
}

// ---------- คลังและตั้งค่า ----------
const AUTO = "ส่งอัตโนมัติ ยังไม่ได้ตรวจเอง", isAuto = d => d.checked === "auto";
const packLine = d => { const n = k => d[k]?.length || 0, parts = [n("questions") && `ข้อสอบ ${n("questions")} ข้อ`, n("cards") && `การ์ด ${n("cards")} ใบ`, n("notes") && `Short note ${n("notes")} หัวข้อ`, n("books") && `หนังสือ ${n("books")} เล่ม`].filter(Boolean); return `${n("questions") || n("cards") || n("notes") && AREAS[d.area] ? AREAS[d.area].name + " · " : ""}${parts.join(" · ")}`; };
const KINDS = { quiz: "ข้อสอบ", cards: "Flashcards", tips: "คำแนะนำ" };
const HOW = { quiz: "CSV: โจทย์,คำตอบ,ลวง1,ลวง2,ลวง3\nหรือ MD: ## โจทย์ แล้วตามด้วย - [x] ข้อถูก และ - [ ] ข้อลวง 3 ข้อ", cards: "CSV: หน้า,หลัง\nหรือบรรทัดละใบ: หน้า :: หลัง", tips: "CSV: หัวข้อ,รายละเอียด,วัดผล\nหรือบรรทัดละข้อ: - หัวข้อ: รายละเอียด" };
// อ่านข้อความหรือไฟล์ที่ไม่ใช่ชุดจาก Claude แล้วทำตัวอย่างก่อนบันทึก
function readImport() {
  const m = local.imp; let j; try { j = JSON.parse(m.text); } catch {}
  if (isMira(j)) { const r = fromMira(j, lib, DB.state.packs, S.settings.term); local.pack = { name: m.name || "mira", mira: r, list: r.packs.length ? R.checkFile({ format: "life-rank-bundle", packs: r.packs }, DB.state.packs) : [] }; return; }
  const x = textToPack(m.text, { kind: m.kind, area: m.area, topic: m.topic.trim() || "นำเข้าเอง", term: S.settings.term, name: m.name, now: m.at ||= Date.now() });
  if (x.native) { if (x.native.format === "life-rank-backup") throw new Error("นี่คือไฟล์สำรอง ให้ใช้ปุ่มกู้ในหน้าตั้งค่า"); local.pack = { name: m.name, list: R.checkFile(x.native, DB.state.packs) }; return; }
  local.pack = x.data ? { name: m.name, own: true, skip: x.err, list: R.checkFile(x.data, DB.state.packs) } : { name: m.name || "ข้อความที่วาง", own: true, list: [{ data: null, err: x.err, warn: [] }] };
}
const sample = d => [...(d.questions || []).map(q => [q.text, q.ans]), ...(d.cards || []).map(c => [c.front, c.back]), ...(d.books || []).map(b => [b.title, b.why]), ...(d.notes || []).map(n => [n.title, n.points.join(" ")])].slice(0, 3).map(([a, b]) => `<li>${esc(a)}<small>${esc(b)}</small></li>`).join("");
function preview(p) {
  const ok = p.list.filter(x => !x.err.length), chips = p.own ? `<p class="soft small" style="margin:12px 0 6px">อยู่ด้านไหน</p><div class="chips">${S.on.map(k => `<button data-a="impArea:${k}" aria-pressed="${local.imp.area === k}" style="margin:0">${AREAS[k].short}</button>`).join("")}</div>` : "";
  return `<div class="note">${p.list.map(x => `<b>${esc(x.data?.title || p.name)}</b>${x.err.length ? `<p class="down">นำเข้าไม่ได้ ${x.err.length} จุด</p><ul>${x.err.slice(0, 6).map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : `<p>${packLine(x.data)}${x.replaces ? `<br>แทนรุ่นเดิม (รุ่น ${x.replaces})` : ""}${x.warn.length ? `<br>ไม่มีเลขหน้าอ้างอิง ${x.warn.length} รายการ` : ""}</p>${p.own ? `<ul class="list">${sample(x.data)}</ul>` : ""}`}`).join("")}
  ${p.mira ? `<p class="small">รับเฉพาะรายการที่ verified: true ใช้ในหน้าทบทวนเท่านั้น ไม่ออกในข้อสอบที่นับ RR${p.mira.unverified ? `<br><b>ข้าม ${p.mira.unverified} รายการที่ยังไม่ verified</b>` : ""}${p.mira.same ? `<br>ข้าม ${p.mira.same} บทที่มีอยู่แล้วและเหมือนเดิม` : ""}</p>` : ""}${p.mira?.bad.length ? `<p class="down small">ข้าม ${p.mira.bad.length} รายการที่ข้อมูลไม่ครบ</p><ul class="small">${p.mira.bad.slice(0, 5).map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
  ${p.skip?.length ? `<p class="down small">ข้าม ${p.skip.length} รายการที่อ่านไม่ได้</p><ul class="small">${p.skip.slice(0, 5).map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}${chips}
  ${ok.length ? btn("importPack", "บันทึกลงคลังเนื้อหา", p.list.length > 1 ? `${ok.length} จาก ${p.list.length} ชุด` : "", "go") : p.list.length ? "" : `<p class="down">${p.mira ? "ไม่มีรายการใหม่ที่นำเข้าได้" : "ไฟล์นี้ไม่มีชุดเนื้อหา"}</p>`}${btn("cancelPack", "ยกเลิก")}</div>`;
}
function library() {
  const p = local.pack, m = local.imp, last = lib.packs.slice().sort((a, b) => b.t - a.t)[0], flags = Object.keys(S.flags);
  return `<h1>ฉัน</h1>${installTip()}${nudge()}
  <section class="sec" style="margin-top:20px"><h2>นำเข้าเนื้อหา</h2>${p ? preview(p) : `<p class="soft small">ชุดจาก Claude เลือกไฟล์ได้เลย ถ้าเป็นไฟล์ของคุณเอง เลือกประเภทก่อน</p><div style="height:10px"></div>${seg(Object.entries(KINDS).map(([k, t]) => ["impKind:" + k, t, m.kind === k]))}
  <label class="btn go" style="color:var(--on-dark)">เลือกไฟล์ .json .csv .md<input type="file" accept=".json,.csv,.tsv,.md,.txt,application/json,text/csv,text/plain,text/markdown" data-file="pack" hidden></label>
  <details style="margin-top:14px"><summary>วางข้อความเอง</summary><form data-f="paste" style="margin-top:0"><label>ชื่อหัวข้อหรือวิชา<input name="topic" maxlength="60" value="${esc(m.topic)}" placeholder="เช่น PHR354 ยาชา"></label><label>ข้อความ<textarea name="text" required maxlength="2000000" placeholder="${esc(HOW[m.kind])}">${esc(m.text)}</textarea></label><button>ดูตัวอย่างก่อนบันทึก</button></form></details>`}</section>
  <section class="sec"><h2>คลังในเครื่องนี้</h2><p class="soft small">เป็นข้อมูลส่วนตัว ไม่ได้อยู่บนเว็บ</p>${lib.packs.length ? `<ul class="list">${lib.packs.map(p => `<li><b>${esc(p.data.title || p.id)}</b><small>${packLine(p.data)} · รุ่น ${p.rev}${isAuto(p.data) ? " · " + AUTO : ""}</small></li>`).join("")}</ul>${last ? `<button class="link" data-a="undoPack">ถอนชุดที่นำเข้าล่าสุด</button>` : ""}` : `<p class="soft small">ยังไม่มีเนื้อหา</p>`}</section>
  ${flags.length ? `<section class="sec"><h2>ข้อที่แจ้งว่าน่าสงสัย ${flags.length} ข้อ</h2><p class="soft small">ไม่ออกสอบอีกจนกว่าจะยกเลิก ส่งให้ Claude ตรวจกับชีทได้</p><ul class="list">${flags.map(f => `<li class="row"><span>${esc(lib.byId[f]?.text || f)}</span><button data-a="flag:${esc(f)}">ยกเลิก</button></li>`).join("")}</ul>${btn("copyFlags", "คัดลอกให้ Claude ตรวจ")}</section>` : ""}
  <div class="quests" style="margin-top:28px"><a href="#/settings"><span>ตั้งค่า<small>บัญชี สำรองข้อมูล กติกา และชื่อแรงค์</small></span>${arrow}</a></div>`;
}
function calSettings() {
  if (!DB.cloudReady || DB.localOnly()) return "";
  const x = loadCal(), C = cal(), head = `<section class="sec"><h2>Google Calendar</h2>`;
  if (C.linked) return `${head}<p>เชื่อมแล้ว${C.name ? `: ${esc(C.name)}` : ""}</p><p class="soft small">นัดขึ้นในหน้าเช็ครายวัน แสดงอย่างเดียว ไม่นับเข้าวินัยหรือแรงค์</p><div class="gap"><a class="btn" href="#/week">ดูสัปดาห์นี้</a></div><button class="link" data-a="calOff">เลิกเชื่อมและลบลิงก์</button></section>`;
  if (C.linked === null) return `${head}<p class="soft small">${x.error ? esc(x.error) : "กำลังโหลด"}</p></section>`;
  return `${head}<p class="soft small">ดูนัดของคุณคู่กับแผนในเกม ไม่นับเข้าวินัยหรือแรงค์</p><details><summary>วิธีหาลิงก์ (ทำบนคอม)</summary><ol class="small"><li>เปิด calendar.google.com แล้วเข้า การตั้งค่า</li><li>เลือกปฏิทินทางซ้าย แล้วกด ผสานรวมปฏิทิน</li><li>คัดลอก “ที่อยู่ลับในรูปแบบ iCal”</li></ol></details>
  <form data-f="calendar"><label>ที่อยู่ลับในรูปแบบ iCal<input name="url" type="text" inputmode="url" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required placeholder="https://calendar.google.com/…/basic.ics"></label><p class="soft small">ใครมีลิงก์นี้จะเห็นนัดทั้งหมดในปฏิทิน อย่าส่งให้ใคร เพื่อนในเกมมองไม่เห็น${DB.state.role?.owner ? "" : " แต่เจ้าของเกมที่ดูแลฐานข้อมูลเปิดดูได้"}</p><button>เชื่อมปฏิทิน</button></form></section>`;
}
function settings() {
  const s = DB.state;
  return `${back("#/library", "ฉัน")}<h1>ตั้งค่า</h1>
  <section class="sec"><h2>สำรองออนไลน์</h2>${!DB.cloudReady ? `<p class="soft">ยังไม่ได้เชื่อมที่เก็บออนไลน์ ข้อมูลอยู่ในเครื่องนี้เครื่องเดียว ทำตามคู่มือตอนอยู่หน้าคอม</p>` : s.session ? `<p>${esc(DB.idOf(s.session.email) || "ล็อกอินแล้ว")}</p><p class="soft small">${s.sync === "busy" ? "กำลังซิงก์" : s.sync === "off" ? esc(s.error) : s.lastSync ? `ซิงก์ล่าสุด ${new Date(s.lastSync).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}` : ""}</p><div class="gap">${btn("sync", "ซิงก์ตอนนี้")}${btn("auth:pass", "เปลี่ยนรหัสผ่าน")}</div><button class="link" data-a="logout">ออกจากระบบในเครื่องนี้</button>` : `${s.error ? `<p class="down">${esc(s.error)}</p>` : ""}${btn("askLogin", "ล็อกอิน", "ให้ข้อมูลตรงกันทุกเครื่อง", "go")}`}</section>
  ${s.session && s.role?.owner ? `<div class="quests" style="margin-top:20px"><a href="#/friends"><span>เพื่อนและเนื้อหา<small>ดูว่าใครสมัครแล้ว และเลือกว่าใครเห็นชุดไหน</small></span>${arrow}</a></div>` : ""}
  ${calSettings()}
  <section class="sec"><h2>ไฟล์สำรอง</h2><p class="soft small">มีประวัติทั้งหมดและข้อสอบจากชีท เก็บไว้ในที่ส่วนตัว</p><div class="gap">${btn("export", "บันทึกไฟล์สำรอง")}<label class="btn" style="color:var(--ink);font-size:17px">กู้จากไฟล์สำรอง<input type="file" accept=".json,application/json" data-file="backup" hidden></label></div></section>
  <section class="sec"><h2>กติกา</h2><form data-f="rules"><label>เริ่มนับแรงค์<input type="date" name="start" value="${S.start}" required></label><label>ถ้าไม่ได้สอบทั้งสองรอบในสัปดาห์<select name="miss"><option value="0" ${S.settings.missBoth ? "" : "selected"}>ไม่หัก RR</option><option value="10" ${S.settings.missBoth ? "selected" : ""}>หัก 10 RR</option></select></label><label>เทอมที่กำลังเรียน<select name="term">${Array.from({ length: 12 }, (_, i) => i - 3).map(n => `<option value="${n}" ${n === S.settings.term ? "selected" : ""}>${R.termName(n)}</option>`).join("")}</select></label><p class="soft small">พอเปลี่ยนเทอม วิชาของเทอมก่อนจะกลายเป็นของเก่าไว้ทวน แรงค์ไม่เปลี่ยน</p><button>บันทึกกติกา</button></form></section>
  <section class="sec"><h2>ชุดตราแรงค์</h2><p class="soft small">สลับได้ตลอด แรงค์และ RR ไม่เปลี่ยน</p><div class="rk9 two">${[["3d", "ปั้น 3D โลหะ"], ["2d", "ปั้น 3D ลายเส้น"], ["draw", "วาดในเกม"], ["image", "รูปจากโค้ดของคุณ"]].map(([k, t]) => { const on = (S.settings.crest || "3d") === k; return `<button data-a="crest:${k}" aria-pressed="${on}"><span class="trio">${[0, 3, 8].map(i => crest(i, 0, true, k === "draw" ? "" : k)).join("")}</span><b>${t}</b><small>${on ? "✓ ใช้อยู่" : "แตะเพื่อใช้"}</small></button>`; }).join("")}</div></section>
  <section class="sec"><h2>ชื่อแรงค์</h2><p class="soft small">เปลี่ยนได้ตลอด แรงค์และ RR ไม่เปลี่ยน เว้นว่างไว้เพื่อใช้ชื่อเดิม</p><form data-f="names">${TIER_NAMES.map((t, i) => `<label>แรงค์ที่ ${i + 1}<input name="t${i}" maxlength="24" autocomplete="off" placeholder="${t}" value="${TIERS[i] === t ? "" : esc(TIERS[i])}"></label>`).join("")}<button>บันทึกชื่อแรงค์</button></form></section>`;
}

// ---------- ล็อกอิน ----------
// โหมด: login, signup (สมัครไอดี), pass (เปลี่ยนรหัส), setup (ตั้งไอดีให้บัญชีเดิมด้วยลิงก์ครั้งเดียว)
const gated = r => DB.cloudReady && (["pass", "setup"].includes(local.auth?.mode) || (DB.localOnly() && !DB.state.skip && r !== "play" && r !== "cards"));
const SHOWPW = `<label class="showpw"><input type="checkbox" data-showpw>แสดงรหัสผ่าน</label>`;
function loginView() {
  const a = local.auth ||= { mode: "login", email: "" }, ID = `autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required value="${esc(DB.idOf(a.email))}"`,
    make = `<label>ตั้งไอดี ใช้ a-z 0-9 _ ยาว 3-20 ตัว<input name="email" ${ID} minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="ใช้ a-z 0-9 และ _"></label><label>ตั้งรหัสผ่าน อย่างน้อย 8 ตัว<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>${SHOWPW}<p class="soft small">จดไอดีและรหัสผ่านไว้ ระบบนี้ไม่ใช้อีเมล จึงกู้รหัสทางอีเมลไม่ได้</p>`;
  const V = {
    login: ["ล็อกอินครั้งเดียวต่อเครื่อง แรงค์ การ์ด และชุดทบทวนจะตรงกันทั้งคอมและมือถือ", `${DB.state.google ? `<button class="go" data-a="google">เข้าด้วย Google</button><p class="soft small">เพื่อนใช้ Gmail ที่ได้รับเชิญ</p>` : ""}<form data-f="login"><label>ไอดี<input name="email" ${ID}></label><label>รหัสผ่าน<input name="password" type="password" autocomplete="current-password" required></label>${SHOWPW}<button ${DB.state.google ? "" : `class="go"`}>ล็อกอิน${DB.state.google ? "ด้วยรหัสผ่าน" : ""}</button></form>`, `<button data-a="auth:signup">สมัครไอดีใหม่</button><button class="link" data-a="skipLogin">เล่นในเครื่องนี้ก่อน ยังไม่ซิงก์</button>`],
    signup: ["ตั้งไอดีกับรหัสผ่านของตัวเอง แรงค์และความคืบหน้าจะเก็บไว้กับไอดีนี้ ใช้ได้ทุกเครื่อง", `<form data-f="signup">${make}<button class="go">สมัครและเข้าเกม</button></form>`, `<button class="link" data-a="auth:login">มีไอดีแล้ว ไปล็อกอิน</button>`],
    pass: ["ตั้งรหัสผ่านใหม่ แล้วใช้รหัสนี้ล็อกอินได้ทุกเครื่อง รวมถึงแอปบนหน้าจอโฮม", `<form data-f="pass"><input autocomplete="username" value="${esc(DB.idOf(DB.state.session?.email))}" hidden><label>รหัสผ่านใหม่ อย่างน้อย 8 ตัว<input name="password" type="password" autocomplete="new-password" minlength="8" required></label>${SHOWPW}<button class="go">บันทึกรหัสผ่าน</button></form>`, `<button class="link" data-a="auth:">ไว้ทีหลัง</button>`],
    setup: ["ลิงก์นี้สำหรับเจ้าของบัญชีเดิม ตั้งไอดีกับรหัสผ่าน แล้วแรงค์และข้อมูลเดิมจะอยู่กับไอดีนี้", `<form data-f="setup">${make}<button class="go">บันทึกและเข้าเกม</button></form>`, `<button class="link" data-a="auth:login">ตั้งไอดีแล้ว ไปล็อกอิน</button>`],
  }[a.mode];
  return `<div class="login"><header>ไต่แรงค์ชีวิต</header>${crest(R.rankAt(S.overall).tier, R.rankAt(S.overall).step)}<h1>${{ pass: "ตั้งรหัสผ่าน", setup: "ตั้งไอดีของคุณ", signup: "สมัครไอดี" }[a.mode] || "ล็อกอิน"}</h1><p class="soft">${V[0]}</p>${DB.state.error && a.mode !== "pass" ? `<p class="down" role="alert">${esc(DB.state.error)}</p>` : ""}${V[1]}<div class="alt">${V[2]}</div>${installTip()}</div>`;
}

// ---------- เพื่อนและเนื้อหา (เฉพาะเจ้าของ) ----------
const sees = (F, p, f) => F.except.find(e => e.pack === p.id && e.email === f.email)?.allow ?? (p.year === null || (f.year || 0) >= p.year);
async function loadFriends() { local.friends = await DB.rpc("friends_view"); if (location.hash === "#/friends") render(); }
function friends() {
  if (!DB.state.role?.owner || DB.localOnly()) { location.replace("#/settings"); return ""; }
  const F = local.friends; if (!F) { loadFriends().catch(e => { local.friends = null; say(e.message); }); return `${back("#/settings", "ตั้งค่า")}<h1>เพื่อนและเนื้อหา</h1><p class="soft">กำลังโหลด</p>`; }
  const name = f => esc(f.email.split("@")[0]);
  return `${back("#/settings", "ตั้งค่า")}<h1>เพื่อนและเนื้อหา</h1><p class="soft">ให้เพื่อนเปิดเกมแล้วกด “สมัครไอดีใหม่” รับได้ 10 ไอดีรวมของคุณ แต่ละคนไม่เห็นแรงค์และประวัติของกัน</p>
  <section class="sec"><h2>เพื่อน ${F.friends.length} คน</h2>${F.friends.length ? `<ul class="list">${F.friends.map((f, i) => `<li class="row"><span style="overflow-wrap:anywhere">${esc(DB.idOf(f.email))}<small>${f.year ? `เภสัชปี ${f.year}` : "ไม่ได้เรียนเภสัช"} · ${f.joined ? "เข้าเกมแล้ว" : "ยังไม่เคยเข้า"}</small></span><button data-a="friendDel:${i}">เอาออก</button></li>`).join("")}</ul>` : ""}
  <form data-f="friend"><label>ไอดีของเพื่อน<input name="email" required autocomplete="off" autocapitalize="none" spellcheck="false"></label><label>ชั้นปี<select name="year">${[1, 2, 3, 4, 5, 6].map(y => `<option value="${y}" ${y === 3 ? "selected" : ""}>เภสัชปี ${y}</option>`).join("")}<option value="">ไม่ได้เรียนเภสัช</option></select></label><button>บันทึกชั้นปี</button></form></section>
  ${F.friends.length && F.packs.length ? `<section class="sec"><h2>ใครเห็นชุดไหน</h2><p class="soft small">เนื้อหาเภสัชเปิดให้คนที่เรียนถึงปีนั้นแล้ว ด้านอื่นเปิดให้ทุกคน แตะชื่อเพื่อใส่ข้อยกเว้น แตะซ้ำเพื่อกลับไปใช้กฎ</p>
  ${F.packs.map((p, i) => `<div class="pk"><b>${esc(p.title)}</b><span class="soft small">${p.year === null ? "ทุกคน" : `เภสัชปี ${p.year} ขึ้นไป`}</span><div class="chips">${F.friends.map((f, j) => { const v = sees(F, p, f), x = F.except.some(e => e.pack === p.id && e.email === f.email); return `<button data-a="exc:${i}:${j}" aria-pressed="${v}">${name(f)} ${v ? "เห็น" : "ไม่เห็น"}${x ? " (ยกเว้น)" : ""}</button>`; }).join("")}</div></div>`).join("")}</section>` : ""}`;
}

// ---------- วาดหน้า ----------
// ตราครบ 9 ขั้น แตะตราเพื่อดูใบใหญ่
function ranks(arg) {
  const now = R.rankAt(S.overall).tier, i = Math.max(0, Math.min(8, Number.isInteger(+arg) && arg ? +arg : now));
  return `${back("#/rank", "รายละเอียดแรงค์")}<h1>ตราแรงค์ 9 ขั้น</h1><div class="rkbig">${crest(i, i < now ? 3 : i === now ? R.rankAt(S.overall).step : 0)}<h2 class="rk">${TIERS[i]}</h2><p class="soft small">${i === now ? `ตอนนี้อยู่ ${R.rankName(S.overall)}` : i < now ? "ผ่านมาแล้ว" : `อีก ${Math.ceil(i * 300 - S.overall)} RR จากแรงค์รวมตอนนี้`}</p></div>
  <div class="rk9">${TIERS.map((t, k) => `<a href="#/ranks/${k}" ${k === i ? `aria-current="true"` : ""}>${gem(k)}<b class="rk">${t}</b><small>${k === now ? "อยู่ตรงนี้" : k < now ? "✓ ผ่านแล้ว" : ""}</small></a>`).join("")}</div>`;
}
const ROUTES = { "": home, pharm, deck: weekCards, review, note, exam, gate, plan, exams, play, cards, area, progress, rank: rankDetail, act, coach, ranks, week, month, levels, library, settings, prime, crit, friends, own };
const TABS = [["", "หน้าแรก", "M4 11l8-7 8 7v9h-5v-6H9v6H4z"], ["pharm", "เควสต์", "M5 4h11l3 3v13H5zM9 10h6M9 14h6"], ["progress", "จัดอันดับ", "M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6zM9 12l2 2 4-4"], ["library", "ฉัน", "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6"]];
const PARENT = { deck: "pharm", review: "pharm", note: "pharm", exam: "pharm", gate: "pharm", plan: "pharm", exams: "pharm", area: "pharm", rank: "progress", coach: "progress", act: "progress", ranks: "progress", week: "progress", month: "progress", levels: "progress", settings: "library", prime: "progress", crit: "pharm", friends: "library", own: "progress" };
let lastRoute = null;
function render() {
  const [r = "", arg] = location.hash.replace(/^#\/?/, "").split("/"), f = ROUTES[r] || home, full = r === "play" || r === "cards";
  if (r !== "rank") local.credits = null; if (r !== "prime" && r !== "own") local.areas = null; if (r !== "friends") local.friends = null; if (r !== "plan") { local.draft = null; local.week = null; }
  W = R.focusWeek(R.weekState(S), lib, S); app.className = full ? "full" : ""; const gate = gated(r); if (gate) DB.checkGoogle(); app.innerHTML = gate ? loginView() : f(arg);
  $("#nav").innerHTML = full || gate ? "" : `<nav aria-label="เมนูหลัก"><div>${TABS.map(([h, t, d]) => `<a href="#/${h}" ${(PARENT[r] ?? r) === h ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${t}</a>`).join("")}</div></nav>`;
  if (lastRoute !== location.hash) { if (!(r === "ranks" && lastRoute?.startsWith("#/ranks"))) scrollTo(0, 0); lastRoute = location.hash; }
}
async function copy(t) { try { await navigator.clipboard.writeText(t); say("คัดลอกแล้ว"); } catch { const a = document.createElement("textarea"); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand("copy"); a.remove(); say(ok ? "คัดลอกแล้ว" : "คัดลอกไม่ได้ ลองอีกครั้ง"); } }
async function exportFile() {
  const name = `life-rank-backup-${W.day}.json`, file = new File([DB.backup()], name, { type: "application/json" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const topicHref = (r, id) => `#/${r}/${encodeURIComponent(id)}`;
const homeArg = L => L.topic ? "topic:" + esc(L.topic) : L.area || "";
const home4 = (a, ...id) => a === "topic" ? topicHref("review", id.join(":")) : a && a !== "pharm" ? "#/area/" + a : "#/pharm";
const ACT = {
  auth: m => { DB.state.error = ""; local.auth = m ? { mode: m, email: $("[data-f] [name=email]")?.value || local.auth?.email || "" } : null; render(); $(".login input:not([hidden])")?.focus(); },
  google: async () => { say("กำลังไปที่ Google"); location.assign(await DB.googleUrl()); },
  exc: async (i, j) => { const F = local.friends, p = F.packs[i], f = F.friends[j], cur = F.except.find(e => e.pack === p.id && e.email === f.email); await DB.rpc("pack_except", { p_pack: p.id, p_email: f.email, p_allow: cur ? null : !sees(F, p, f) }); await loadFriends(); },
  friendDel: async i => { const f = local.friends.friends[i]; if (!confirm(`เอา ${DB.idOf(f.email)} ออกใช่ไหม เพื่อนจะไม่เห็นเนื้อหาของคุณอีก แรงค์ของเพื่อนยังอยู่`)) return; await DB.rpc("friend_remove", { p_email: f.email }); await loadFriends(); say("เอาออกแล้ว"); },
  skipLogin: async () => { await DB.skipLogin(); local.auth = null; render(); }, askLogin: async () => { await DB.skipLogin(false); local.auth = null; render(); },
  did: async (...k) => { const key = k.join(":"); await log("did", { key, off: !!S.did[key] }); render(); },
  crest: async k => { await log("setting", { k: "crest", v: k }); render(); say("เปลี่ยนชุดตราแล้ว"); },
  start, resume: () => go("#/play"), ans: i => answer(+i), next, leave: () => go("#/"), closeUp: h => { $("#over").innerHTML = ""; if (h) { local.result = null; go("#/"); } },
  closeRes: (...a) => { local.result = null; go(home4(...a)); }, dropLive: async (...a) => { await DB.setLive(null); go(home4(...a)); },
  practice: startPractice, review: async (...id) => { await saveCards(); local.result = null; startReview(id.join(":")); render(); }, more: async (...id) => { await saveCards(); startReview(id.join(":"), true); render(); }, sub: (...s) => { local.sub = s.join(":"); render(); },
  flag: async id => { await log("flag", { qid: id, off: !!S.flags[id] }); say(S.flags[id] ? "จดไว้ในคลังแล้ว ข้อนี้จะไม่ออกอีก" : "ยกเลิกแล้ว"); render(); },
  cards: async (...a) => { await saveCards(); startCards(...a); render(); }, hide: async (...k) => { await log("hide", { key: k.join(":"), day: W.day }); render(); say("ซ่อนไว้ 4 สัปดาห์"); }, drill: startDrill, flip: () => { local.cards.open = !local.cards.open; render(); },
  card: async ok => { const C = local.cards; C.res.push([C.list[C.i].id, +ok]); if (C.deck === "review" && !+ok) C.list.push(C.list[C.i]); C.i++; C.open = false; if (C.i >= C.list.length) await saveCards(); render(); },
  closeCards: async () => { const a = local.cards?.area, t = local.cards?.topic; await saveCards(); local.cards = null; go(t ? topicHref("review", t) : a === "pharm" ? "#/deck" : home4(a)); },
  pause: async () => { await log("pause", { week: W.week, off: W.paused }); render(); },
  pick: (...a) => { const s = a.join(":"), cur = local.draft || R.planOf(S, lib, W.day).list.map(x => x.subject); if (!cur.includes(s) && cur.length >= 3) return say("เลือกได้ไม่เกิน 3 วิชา เอาออกก่อน 1 วิชา"); local.draft = cur.includes(s) ? cur.filter(x => x !== s) : [...cur, s]; render(); },
  wkTab: t => { local.week = { tab: t, edit: null }; render(); }, wkEdit: (...id) => { local.week = { tab: "mine", edit: id.join(":") || null }; render(); $("[data-f=block] input")?.focus(); },
  wkLock: (...id) => saveWeek(B => B.map(b => b.id === id.join(":") ? { ...b, lock: !b.lock } : b)), wkDel: (...id) => saveWeek(B => B.filter(b => b.id !== id.join(":") || b.lock)),
  wkReset: () => saveWeek(B => { const keep = B.filter(b => b.lock), has = new Set(keep.map(b => b.id)); return [...keep, ...R.suggestWeek(S, lib, W.day).filter(b => !has.has(b.id))]; }),
  impKind: k => { local.imp.kind = k; render(); }, impArea: k => { local.imp.area = k; readImport(); render(); },
  savePlan: async () => { const s = local.draft || R.planOf(S, lib, W.day).list.map(x => x.subject); if (!s.length) return say("เลือกอย่างน้อย 1 วิชา"); await log("plan", { week: W.week, subjects: s }); go("#/pharm"); say("ใช้แผนนี้แล้ว"); },
  examDel: async id => { await log("examDel", { eid: id }); render(); },
  undoCheck: async k => { await log("checkUndo", { area: k }); render(); say("ย้อนเป้าล่าสุดแล้ว"); },
  book: async id => { await log("book", { bid: id, status: ((S.books[id] || 0) + 1) % 4 }); render(); },
  copyMonth: m => copy(R.summaryForAI(S, lib, m)),
  copyFlags: () => copy("ช่วยตรวจข้อสอบเหล่านี้กับชีท แล้วแก้เป็นไฟล์รุ่นใหม่ให้หน่อย\n\n" + Object.keys(S.flags).map(f => { const x = lib.byId[f]; return x ? `${f}\nโจทย์: ${x.text}\nเฉลย: ${x.ans}\nอ้างอิง: ${x.src}` : f; }).join("\n\n")),
  cr: (k, d) => { local.credits[k] = Math.max(1, Math.min(R.creditMax(S.on.length), local.credits[k] + +d)); render(); }, preset: n => { local.credits = { ...CREDIT_PRESETS[n] }; render(); },
  saveCredits: async () => { if (!R.creditsOk(local.credits, S.on)) return; await log("credits", { credits: local.credits }); local.credits = null; render(); say("ปรับหน่วยกิตแล้ว"); },
  spread: () => { local.credits = R.spread(S.on); render(); },
  areaOn: k => { const on = local.areas || S.on; local.areas = S.all.filter(x => x === k ? !on.includes(x) : on.includes(x)); render(); },
  saveAreas: async () => { const on = local.areas || S.on, first = isNew(); await DB.add("areas", { on, credits: on.length === S.on.length && !first ? S.credits : R.spread(on) }); local.areas = null; if (first && DB.state.role?.year && DB.state.role.year !== 3) await DB.add("setting", { k: "term", v: R.CFG.curTerm + (DB.state.role.year - 3) * 2 }); refresh(); if (first) go("#/"); else render(); say("บันทึกด้านที่พัฒนาแล้ว"); },
  scoreDel: async (...id) => { if (!confirm("ลบผลสอบนี้ใช่ไหม แรงค์อาจลดลง")) return; await log("scoreDel", { sid: id.join(":") }); render(); say("ลบแล้ว"); },
  critReset: async k => { await log("crit", { area: k, ...(CRIT[k] || { years: 2, tests: [] }) }); render(); say("ใช้เกณฑ์เริ่มต้นแล้ว"); },
  importPack: async () => { const p = local.pack; const ok = p?.list.filter(x => !x.err.length); if (!ok?.length) return; for (const x of ok) await DB.addPack(x.data); local.pack = null; Object.assign(local.imp, { text: "", topic: "", name: "", at: 0 }); refresh(); render(); say("นำเข้าแล้ว"); },
  cancelPack: () => { local.pack = null; local.imp.at = 0; render(); },
  undoPack: async () => { const p = lib.packs.slice().sort((a, b) => b.t - a.t)[0]; if (!p || !confirm(`ถอน “${p.data.title || p.id}” ใช่ไหม ประวัติการสอบยังอยู่ แต่จะนำรุ่นนี้กลับมาอีกไม่ได้`)) return; await log("packOff", { pid: p.id, rev: p.rev }); render(); say("ถอนแล้ว"); },
  calOff: async () => { if (!confirm("เลิกเชื่อมและลบลิงก์ที่เก็บไว้ใช่ไหม นัดใน Google ไม่ถูกแตะ")) return; await DB.calendar({ action: "remove" }); local.cal = null; cal().linked = false; render(); say("เลิกเชื่อมแล้ว"); },
  export: exportFile, sync: async () => { await DB.sync(); say(DB.state.sync === "ok" ? "ซิงก์แล้ว" : DB.state.error); }, logout: async () => { await DB.logout(); say("ออกจากระบบแล้ว ข้อมูลในเครื่องยังอยู่"); },
};
const FORM = {
  block: (f, k) => { const [id, d] = k.split("|"), v = { at: f.at, min: Math.max(5, Math.min(600, +f.min || 30)), text: f.text.trim() }; return saveWeek(B => id ? B.map(b => b.id === id ? { ...b, ...v, area: v.text === b.text ? b.area : "" } : b) : [...B, { id: "u" + Date.now().toString(36), dow: +d, area: "", lock: false, ...v }]); },
  paste: f => { Object.assign(local.imp, { text: f.text, topic: f.topic, name: "", at: 0 }); readImport(); render(); },
  exam: async f => { await log("exam", { eid: crypto.randomUUID(), subject: f.subject.trim(), day: f.day }); render(); say("เพิ่มวันสอบแล้ว"); },
  check: async (f, k) => { await log("check", { area: k, n: S.checks[k].length + 1, note: f.note.trim(), day: W.day }); render(); },
  measure: async (f, k) => { await log("measure", { area: k, label: f.label, value: +f.value, day: W.day }); render(); say("บันทึกแล้ว"); },
  friend: async f => { await DB.rpc("friend_save", { p_email: DB.toEmail(f.email), p_year: +f.year || null }); await loadFriends(); say("บันทึกแล้ว"); },
  own: async (f, k) => {
    const id = k || "x-" + crypto.randomUUID().slice(0, 8), n = k ? S.checks[k].length : 0, goals = [...(k ? LADDER[k].slice(0, n).map(g => g[0]) : []), ...f.goals.split(/\n+/).map(g => g.trim()).filter(Boolean)], name = f.name.trim();
    if (goals.length < 3) throw new Error("ใส่เป้าอย่างน้อย 3 ข้อ"); if (goals.length > 27) throw new Error(`ใส่ได้ไม่เกิน 27 ข้อ ตอนนี้มี ${goals.length} ข้อ`);
    if (S.all.some(x => x !== id && AREAS[x].name === name)) throw new Error("มีด้านชื่อนี้แล้ว");
    const on = local.areas || S.on; if (!k && on.length >= 10) throw new Error("เลือกได้ไม่เกิน 10 ด้าน ปิดบางด้านก่อน");
    await DB.add("area", { k: id, name, goals }); refresh();
    if (k) { go("#/area/" + k); return say("บันทึกแล้ว"); }
    local.areas = [...on, id]; if (!isNew()) await ACT.saveAreas(); go("#/prime"); say(`เพิ่ม ${AREAS[id].name} แล้ว`);
  },
  score: async (f, k) => { if (f.day > W.day) throw new Error("วันที่สอบต้องไม่ใช่วันในอนาคต"); await log("score", { area: k, test: f.test, value: +f.value, day: f.day }); render(); say(R.expires(S, { area: k, day: f.day }) > W.day ? "เพิ่มผลสอบแล้ว" : "เพิ่มแล้ว แต่ผลนี้หมดอายุไปแล้ว"); },
  crit: async (f, k) => {
    const tests = []; for (let i = 0; `n${i}` in f; i++) { const name = f["n" + i].trim(), need = TIER_NAMES.slice(1).map((_, j) => f[`v${i}_${j}`] === "" ? null : +f[`v${i}_${j}`]); if (name) { if (tests.some(t => t.name === name)) throw new Error(`มี ${name} ซ้ำกัน`); if (need.every(v => v === null)) throw new Error(`ใส่ค่าของ ${name} อย่างน้อย 1 แรงค์`); tests.push({ name, need, ...(f["l" + i] ? { low: true } : {}) }); } }
    await log("crit", { area: k, years: +f.years, tests }); go("#/area/" + k); say("บันทึกเกณฑ์แล้ว");
  },
  coach: async (f, m) => { await log("coach", { month: m, text: f.text.trim() }); render(); say("เก็บไว้แล้ว"); },
  rules: async f => {
    if (f.start !== S.start) {   // เลื่อนวันเริ่มนับแล้วรอบก่อนหน้านั้นจะไม่นับ จึงเตือนก่อนถ้าแรงค์จะลด
      const x = R.derive([...DB.state.events, { id: "preview", t: Date.now() + 1000, type: "start", day: f.start }]);
      if ((x.overall < S.overall || x.pos.pharm < S.pos.pharm) && !confirm(`ถ้าเปลี่ยนวันเริ่มนับ รอบก่อนวันนั้นจะไม่นับ เภสัชจะเหลือ ${R.rankName(x.pos.pharm)} และแรงค์รวมจะเหลือ ${R.rankName(x.overall)} เปลี่ยนเลยไหม`)) return;
    }
    if (f.start !== S.start) await log("start", { day: f.start }); if (+f.miss !== S.settings.missBoth) await log("setting", { k: "missBoth", v: +f.miss }); if (+f.term !== S.settings.term) await log("setting", { k: "term", v: +f.term }); render(); say("บันทึกแล้ว"); },
  names: async f => { await log("setting", { k: "tiers", v: TIER_NAMES.map((_, i) => f["t" + i].trim()) }); render(); say("เปลี่ยนชื่อแรงค์แล้ว"); },
  login: async f => { say("กำลังล็อกอิน"); (local.auth ||= { mode: "login" }).email = f.email; try { await DB.login(f.email, f.password); } catch (e) { DB.state.error = e.message; render(); $("#say").textContent = ""; return; } local.auth = null; refresh(); render(); say(DB.state.sync === "ok" ? "ล็อกอินและซิงก์แล้ว" : DB.state.error); },
  signup: async f => { if (await DB.usedBefore() && !confirm("เครื่องนี้เคยล็อกอินบัญชีอื่น แรงค์และข้อมูลในเครื่องนี้จะไปอยู่กับไอดีใหม่ด้วย สมัครเลยไหม")) return; await register(f, id => DB.signup(id, f.password)); },
  setup: f => register(f, id => DB.setupAccount(local.auth.code, id, f.password)),
  calendar: async f => { say("กำลังตรวจลิงก์"); const j = await DB.calendar({ action: "save", url: f.url.trim() }); local.cal = null; Object.assign(cal(), { linked: true, name: j.name }); render(); say("เชื่อมปฏิทินแล้ว"); },
  pass: async f => { await DB.setPassword(f.password); local.auth = null; render(); say("ตั้งรหัสผ่านแล้ว"); DB.sync(); },
};
// สมัคร หรือตั้งไอดีให้บัญชีเดิม แล้วล็อกอินต่อทันที
async function register(f, create) {
  const id = f.email.trim().toLowerCase(); local.auth.email = id; say("กำลังบันทึก");
  try { await create(id); } catch (e) { DB.state.error = e.message; render(); $("#say").textContent = ""; return; }
  local.auth = { mode: "login", email: id }; await FORM.login({ email: id, password: f.password });
}
let busy = false;
const guard = async f => { if (busy) return; busy = true; try { await f(); } catch (e) { console.error(e); say(e.message || "มีบางอย่างผิดพลาด ลองอีกครั้ง"); } busy = false; };
document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const [a, ...args] = b.dataset.a.split(":"); if (ACT[a]) guard(() => ACT[a](...args)); });
document.addEventListener("submit", e => { const f = e.target.closest("[data-f]"); if (!f) return; e.preventDefault(); const d = Object.fromEntries(new FormData(f)); guard(() => FORM[f.dataset.f](d, f.dataset.k)); });
document.addEventListener("input", e => { if (e.target.matches("[data-showpw]")) e.target.form.password.type = e.target.checked ? "text" : "password"; if (e.target.matches("[data-vw]")) { local.vw = +e.target.value; $("#vs").innerHTML = levelsView(); } });
document.addEventListener("change", e => {
  const i = e.target.closest("[data-file]"); if (!i?.files[0]) return; const file = i.files[0];
  guard(async () => {
    const text = await file.text();
    if (i.dataset.file === "pack") { Object.assign(local.imp, { text, name: file.name, topic: file.name.replace(/\.[^.]+$/, "").slice(0, 60), at: 0 }); readImport(); render(); }
    else { let d = null; try { d = JSON.parse(text); } catch {} const r = await DB.restore(d); refresh(); render(); say(`กู้แล้ว ประวัติ ${r.events} รายการ เนื้อหา ${r.packs} ชุด`); }
    i.value = "";
  });
});
// การ์ด: ปัดซ้าย = ยังไม่ได้ ปัดขวา = จำได้ (หลังพลิกแล้ว)
let swipe = null;
document.addEventListener("touchstart", e => { const f = e.target.closest?.(".flip"), t = e.touches[0]; swipe = f && local.cards?.open ? [t.clientX, t.clientY, f] : null; }, { passive: true });
document.addEventListener("touchmove", e => { if (swipe) swipe[2].style.transform = `translateX(${(e.touches[0].clientX - swipe[0]) * .6}px)`; }, { passive: true });
document.addEventListener("touchend", e => { if (!swipe) return; const t = e.changedTouches[0], dx = t.clientX - swipe[0], dy = t.clientY - swipe[1]; swipe[2].style.transform = ""; swipe = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (e.cancelable) e.preventDefault(); guard(() => ACT.card(dx > 0 ? 1 : 0)); } }, { passive: false });
setInterval(() => { const x = $("[data-left]"); if (x) { x.textContent = leftText(); if (!R.weekState(S).sunOpen) render(); } }, 20000);
document.addEventListener("pointermove", hover); document.addEventListener("pointerdown", hover);
function hover(e) {
  const f = e.target.closest?.("[data-chart]"); if (!f) { document.querySelector(".tip")?.remove(); const c = $("[data-cur]"); if (c) c.innerHTML = ""; return; }
  const { a, E, X, Y, w } = chartData, b = f.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * w; let p = a[0]; for (const q of a) if (X(q[0]) <= x) p = q;
  f.querySelector("[data-cur]").innerHTML = `<path d="M${X(p[0])} 20V176" stroke="var(--soft)"/><circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="var(--gold)" stroke="var(--bg)" stroke-width="2"/>`;
  let t = f.querySelector(".tip"); if (!t) { t = document.createElement("div"); t.className = "tip"; f.append(t); }
  t.textContent = `${D(p[0])} · ${R.rankName(p[1])} ${Math.floor(p[1] % 100)} RR${(e => e ? ` · ควรได้ ${R.rankName(e[1])}` : "")(E.filter(q => X(q[0]) <= x).at(-1))}`; t.style.left = Math.max(80, Math.min(b.width - 80, X(p[0]) / w * b.width)) + "px";
}
addEventListener("hashchange", () => { if (location.hash.startsWith("#setup=")) return location.reload(); if (!S) return; if (local.cards && !location.hash.startsWith("#/cards")) { saveCards().then(() => { local.cards = null; }); } if (!location.hash.startsWith("#/play")) local.result = null; render(); });
// ซิงก์เสร็จ: วาดใหม่เฉพาะตอนที่ไม่ได้พิมพ์หรือทำข้อสอบอยู่
const quiet = () => { if (!S) return; refresh(); if (DB.state.fresh.length) { const n = DB.state.fresh.splice(0); say(n.length > 1 ? `มีเนื้อหาใหม่ ${n.length} ชุด` : `มีเนื้อหาใหม่: ${n[0].data.title || n[0].id}`); } const r = location.hash; if (!/^#\/(play|cards|progress|plan|prime|crit|own)/.test(r) && !local.pack && !document.activeElement?.matches("input,textarea,select")) render(); };
DB.subscribe(quiet);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { quiet(); DB.sync(); } });
addEventListener("online", () => DB.sync());
setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine !== false) DB.sync(true); }, 60000);

try {
  await DB.open();
  // ไฟล์ลองเล่นไฟล์เดียวแนบเนื้อหามาด้วย (tools/make-trial.mjs) เวอร์ชันเว็บไม่มีส่วนนี้
  if (!DB.state.packs.length && globalThis.LIFE_RANK_STARTER) for (const d of globalThis.LIFE_RANK_STARTER) await DB.addPack(d);
  if (!DB.state.events.length && globalThis.LIFE_RANK_DEMO) await DB.restore({ format: "life-rank-backup", events: globalThis.LIFE_RANK_DEMO(globalThis.LIFE_RANK_STARTER), packs: [] });
  const g = new URLSearchParams(location.search); let linkErr = "";
  // ลิงก์ตั้งรหัสผ่านครั้งเดียว
  if (location.hash.startsWith("#setup=")) { local.auth = { mode: "setup", code: location.hash.slice(7), email: "" }; history.replaceState(null, "", location.pathname); }
  // กลับมาจาก Google
  if (g.get("code") || g.get("error")) {
    history.replaceState(null, "", location.pathname);
    if (g.get("code")) try { await DB.finishGoogle(g.get("code")); } catch (e) { linkErr = e.message; }
    else DB.state.error = linkErr = g.get("error") === "access_denied" ? "ยกเลิกการเข้าด้วย Google แล้ว" : "เข้าไม่ได้ Gmail นี้อาจยังไม่ได้รับเชิญ ให้เจ้าของเกมเพิ่มอีเมลก่อน";
  }
  refresh(); render(); if (linkErr) say(linkErr); DB.sync(); }
catch (e) { console.error(e); app.innerHTML = `<h1>เปิดที่เก็บข้อมูลในเครื่องไม่ได้</h1><p>ถ้าใช้โหมดส่วนตัว ให้เปิดในหน้าต่างปกติแล้วลองใหม่</p>`; }
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
