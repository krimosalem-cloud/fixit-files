{
const $ = (id) => document.getElementById(id), page = $("page"), sheet = $("sheet"), setup = $("setup"), player = $("player"), movie = $("film"), still = $("still"), over = $("over"), eye = $("eye");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, I = { find: svg('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>'), play: svg('<path d="M7 4l13 8-13 8z"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), ear: svg('<path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6"/>'), cam: svg('<path d="M4 7h11v10H4zM15 11l5-3v8l-5-3"/>'), man: svg('<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.5-4 3-6 7-6s6.500 2 7 6"/>'), bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>'), again: svg('<path d="M5 12a7 7 0 1 1 2.500 5.400M5 20v-4h4"/>') };
const DAY = 864e5, day = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return +x; }, today = () => day(Date.now()), date = (d, o = { weekday: "short", day: "numeric", month: "short" }) => new Intl.DateTimeFormat("en", o).format(d);
const cap = (s) => s[0].toUpperCase() + s.slice(1), many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---- People. Each person has everything of their own. It stays on this device, and in the person's own private storage when the page runs inside Claude. ---- */
const KEY = "fixit-people", COACH = { alex: "Alex", ryan: "Ryan" };
const fresh = (name = "", coach = "alex") => ({ name, coach, me: null, mode: "", step: 1, own: [], dose: {}, log: [], goals: [], tests: [], notes: [], remind: "", beat: 0, cam: false, size: 0, sound: true, saved: 0 });
let all = { cur: "p1", people: { p1: fresh() } }, mem;
try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s?.people) all = s; localStorage.removeItem("fixit-care-1"); } catch {}
const pick = (id) => { if (!all.people[id]) id = Object.keys(all.people)[0]; all.cur = id; mem = all.people[id] = { ...fresh(), ...all.people[id] }; size(); };
const size = () => { document.documentElement.dataset.size = mem.size; };
const local = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
let cloud = null, later = 0, server = null; // server: the own FixIt server, when the page is on one
const api = (path, method = "GET", body) => fetch("/api/fx/" + path, { method, credentials: "same-origin", cache: "no-store", headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined }).then(async (r) => { if (!r.ok) throw Object.assign(Error("no"), { status: r.status }); return r.status === 204 ? null : r.json(); });
const save = () => { mem.saved = Date.now(); if (server) try { mem.report = report(); } catch {} local(); clearTimeout(later); later = setTimeout(push, 1200); };
async function push() { if (!cloud) return; for (const [id, p] of Object.entries(all.people)) if (p.saved > (cloud.at[id] || 0)) { cloud.at[id] = p.saved; try { await cloud.box.doc(id).set({ json: JSON.stringify(p), saved: p.saved }); } catch { cloud.at[id] = 0; } } }
async function own() { // the own server keeps a copy for each signed-in person; this device keeps working without it
  const me = await api("me"); if (me?.fx !== 1) return; server = me; if (["#settings", "#clinician", "#patients"].includes(location.hash) || ROLE === "clinician") draw(); if (!me.signedIn) return;
  if (all.owner && all.owner !== me.id) { server.other = true; return; }
  const list = (await api("data")).docs;
  if (!all.owner) for (const d of list) { const here = all.people[d.id]; if (here?.mode && JSON.stringify(here) !== d.json) { const k = "p" + Date.now().toString(36) + d.id.slice(-4); all.people[k] = { ...here, saved: Date.now() }; delete all.people[d.id]; if (all.cur === d.id) { all.cur = k; mem = all.people[k]; } } } // two different people under one number: keep both
  all.owner = me.id;
  const at = {}; let news = false;
  for (const d of list) { let p; try { p = JSON.parse(d.json); } catch { continue; } at[d.id] = d.saved; if (p.gone) { if (all.people[d.id] && all.people[d.id].saved < d.saved && Object.keys(all.people).length > 1) { delete all.people[d.id]; news = true; } } else if (!all.people[d.id] || all.people[d.id].saved < d.saved) { all.people[d.id] = p; news = true; } }
  cloud = { at, box: { doc: (k) => ({ set: (v) => api("data/" + k, "PUT", v) }) } };
  if (news && !P && !Q && !sheet.open) { const cur = all.people[all.cur]; if (!cur || !cur.mode) { const o = Object.entries(all.people).filter(([, p]) => p.mode).sort((a, b) => b[1].saved - a[1].saved)[0]; if (o) all.cur = o[0]; } pick(all.cur); draw(); }
  if (mem.mode && !mem.report) save(); // the summary that a clinician reads
  local(); await push();
  askShare().catch(() => {});
}
addEventListener("online", () => { if (server) own().catch(() => {}); });
document.addEventListener("visibilitychange", () => { if (server && document.visibilityState === "visible" && !P && !Q && !sheet.open) own().catch(() => {}); });
async function connect() { // the same people on every device where this person is signed in to Claude
  try {
    if (!window.claude?.use) return await own(); const [db, user] = [await window.claude.use("db"), await window.claude.use("user")]; if (!db || !user) return; const id = await user.id(); if (!id) return;
    const box = db.collection("data/users/" + id), snap = await box.get(); cloud = { box, at: {} }; let news = false; const empty = !mem.mode && !mem.name && Object.keys(all.people).length === 1;
    for (const d of snap.docs) { const v = d.data(); let p; try { p = JSON.parse(v.json); } catch { continue; } const k = d.id; cloud.at[k] = v.saved; if (p.gone) { if (all.people[k] && all.people[k].saved < v.saved && Object.keys(all.people).length > 1) { delete all.people[k]; news = true; } continue; } if (!all.people[k] || all.people[k].saved < v.saved) { all.people[k] = p; news = true; } }
    if (news && !P && !Q && !sheet.open) { if (empty && !all.people[all.cur].mode) { const o = Object.entries(all.people).filter(([, p]) => p.mode).sort((a, b) => b[1].saved - a[1].saved)[0]; if (o) all.cur = o[0]; } pick(all.cur); local(); draw(); }
    push();
  } catch {}
}
const COLOR = ["#bfe8cf", "#cbeac5", "#d9ecba", "#e6ecb0", "#f3e6a2", "#f9db94", "#fbcb86", "#f9b67a", "#f59f72", "#ee876b", "#e56f64"];
const scale = (name, on) => `<div class="scale" role="group" aria-label="From 0 to 10">${(name.startsWith("goal") ? [...COLOR].reverse() : COLOR).map((c, i) => `<button style="--c:${c}" data-scale="${name}" data-v="${i}" aria-pressed="${on === i}">${i}</button>`).join("")}</div>`;
const PAIN = '<div class="ends"><span>0 = no pain</span><span>10 = the worst pain</span></div>';

/* ---- The plan ---- */
const brain = () => !!mem.mode && mem.me?.area === "stroke", who = () => (VID[mem.coach] ? mem.coach : "alex"), vid = (id) => VID[who()][id] || VID.alex[id] || { l: 5, p: 2.5, d: "f" };
// Which sides, and in which order. The weak or sore side comes first, while you are fresh.
const ONLYWEAK = ["foot-lift", "seat-march"], opposite = { right: "left", left: "right" };
function sides(it, e) { if (!(it.side ?? e.side)) return [""]; if (it.only) return [it.only]; const w = mem.me?.side || mem.weak; if (w === "right" || w === "left") return mem.mode === "starter" && brain() && ONLYWEAK.includes(it.id) ? [w] : [w, opposite[w]]; return ["right", "left"]; }
function line(it) {
  const e = EX[it.id] || { n: it.name, r: 10, s: 1 }, d = mem.mode === "own" ? {} : mem.dose[it.id] || {}, t0 = brain() && ["walk", "cane-walk"].includes(it.id) ? 120 : e.t;
  return { id: it.id, name: e.n, e, r: it.r ?? d.r ?? e.r, s: it.s ?? d.s ?? e.s ?? 1, h: it.h ?? e.h ?? 0, t: it.t ?? d.t ?? t0, sides: sides(it, e), side: it.side ?? e.side, note: it.note || "" };
}
const ids = () => { if (!mem.me) return []; const a = tailor(mem).list; return brain() && mem.me.aid === "cane" && !mem.me.walker ? a.map((x) => (x === "walk" ? "cane-walk" : x)) : a; };
const plan = () => (mem.mode === "own" ? mem.own : ids().map((id) => ({ id }))).map(line);
const amount = (l) => { const w = l.t && !l.r ? (l.t >= 120 ? `${Math.round(l.t / 60)} minutes` : `${l.t} seconds`) : many(l.r, "time"); return `${l.s > 1 ? `${l.s} × ` : ""}${w}${l.sides?.length > 1 ? ", each side" : l.sides?.[0] ? `, ${l.sides[0]} side` : ""}${l.h ? `, hold ${l.h} seconds` : ""}`; };
// The pictures come in one packet for each therapist
const PIC = {}, BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", asked1 = {};
const packet = (n) => (asked1[n] ??= fetch(`p/${n}.json?v=15`).then((r) => r.json()).then((o) => { PIC[n] = o; for (const i of document.querySelectorAll("img[data-pic]")) { const [a, k] = i.dataset.pic.split("|"); if (a === n && o[k]) i.src = o[k]; } }).catch(() => {}));
const picKey = (id, k = 1) => [VID[who()][id] ? who() : "alex", id + (k ? "" : "-0")];
const pic = (id, k = 1) => { if (!EX[id]) return "p/icon.png"; const [w, n] = picKey(id, k); if (!PIC[w]) { packet(w); return `${BLANK}" data-pic="${w}|${n}`; } return PIC[w][n] || BLANK; };
const musPic = (m) => { if (!PIC.body) { packet("body"); return `${BLANK}" data-pic="body|${m}`; } return PIC.body[m]; };
const secs = (l) => l.sides.length * l.s * ((l.r ? l.r * (vid(l.id).l + l.h) : l.t) + 6) + (l.s * l.sides.length - 1) * 12 + 25;
const minutes = (L) => Math.max(1, Math.round(L.reduce((a, l) => a + secs(l), 0) / 60));
// Less, or a little more. Only for the starting program: what a therapist wrote is never changed.
function change(id, up, why) {
  const l = line({ id }), d = mem.dose[id] ??= {}, was = amount(l), walk = ["walk", "cane-walk"].includes(id);
  if (l.r) { if (up && l.r >= 15 && l.s < 3) { d.r = 10; d.s = l.s + 1; } else d.r = up ? Math.min(15, l.r + 2) : Math.max(3, Math.ceil(l.r * 0.6)); } else d.t = up ? Math.min(walk ? 1200 : 120, Math.round(l.t * 1.2 / 5) * 5) : Math.max(10, Math.round(l.t * 0.6 / 5) * 5);
  if (!up && l.s > 1) d.s = l.s - 1;
  const now = amount(line({ id })); if (now !== was) mem.notes = [...mem.notes, { at: Date.now(), id, up, t: `${EX[id].n}: ${was} → ${now}. ${why}` }].slice(-12);
}
/* What was really done */
const did = (from = 0, to = Infinity) => { let reps = 0, walk = 0, stand = 0, min = 0; const days = new Set(); for (const l of mem.log) if (l.at >= from && l.at < to) { days.add(day(l.at)); min += l.min || 0; for (const [k, n] of Object.entries(l.did || {})) { if (["walk", "cane-walk", "tandem-walk", "back-walk", "stairs", "stairs-up", "stairs-down", "side-step", "march"].includes(k)) walk += n; else if (EX[k]?.r) { reps += n; if (k === "sit-stand") stand += n; } } } return { reps, walk: Math.round(walk / 60), stand, days: days.size, min }; };
const last = () => mem.log.at(-1);
function streak() { const d = new Set(mem.log.map((l) => day(l.at))); let n = 0, t = today(); if (!d.has(t)) t = day(t - DAY); while (d.has(t)) { n++; t = day(t - DAY); } return n; }

/* ---- Pages ---- */
const item = (l, i, own) => `<button class="item" ${own ? `data-edit="${i}"` : `data-move="${l.id || ""}" data-i="${i}"`}><img loading="lazy" src="${pic(l.id)}" alt=""><span><b>${esc(l.name)}</b><small>${amount(l)}${l.note ? `<br>${esc(l.note)}` : ""}</small></span>${own ? "" : I.play}</button>`;
const bar = () => `<div class="bar0"><button id="who" class="who" aria-label="People">${I.man}<b>${esc(mem.name || "Me")}</b></button><button data-search="" aria-label="Search">${I.find}</button><button id="learnb" aria-label="Learn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6zM12 6v13"/></svg></button></div>`;
const row = (at, title, text) => `<button class="item" ${at}><span><b>${title}</b><small>${text}</small></span><i aria-hidden="true">›</i></button>`;
const pick2 = (attr, now, list) => `<div class="chips">${list.map(([v, n]) => `<button data-${attr}="${v}" aria-pressed="${v === now}">${n}</button>`).join("")}</div>`;
const searchBox = (x) => `<button class="finder" data-search="">${I.find}<span>${x}</span></button>`;
const asked = () => { const l = last(); return l && !l.next && day(l.at) < today() && today() - day(l.at) < 4 * DAY; };
const good = (l) => l.next !== "red" && l.next !== "amber" && (l.kind === "brain" ? l.after <= 1 && !l.fell : l.after <= 3);
const greens = () => { let n = 0; for (const l of [...mem.log].reverse()) { if (l.extra) continue; if (l.step !== mem.step || !good(l)) break; n++; } return n; };
const LIGHT = [["#4fbf83", "<b>Green, 0 to 3.</b> A little pain is fine. It settles within an hour."], ["#f5c04a", "<b>Yellow, 4 to 6.</b> Do less. It should settle within a few hours."], ["#e0564b", "<b>Red, 7 to 10, or a new sharp pain.</b> Stop, and talk to your therapist or doctor."]];
const light = () => `<div class="light">${LIGHT.map(([c, x]) => `<p><i style="background:${c}"></i><span>${x}</span></p>`).join("")}</div>`;
const EMERGENCY = `<div class="box red"><p><b>Call your emergency number now</b> if you have chest pain, trouble breathing, sudden weakness or trouble speaking, or if you suddenly cannot control your bladder or bowels.</p></div>`;
/* After the therapy: stairs, weights, machines. The therapy always comes first */
const NOTFOR = { press: ["shoulder", "neck"], lateral: ["shoulder"], "lat-pulldown": ["shoulder", "neck"], "chest-press": ["shoulder", "wrist"], row: ["back"], hinge: ["back", "bone"], "seated-cable-row": ["back"], "leg-extension": ["knee", "kneej"], "leg-press": ["hip"], curl: ["wrist"], "stair-pushup": ["shoulder", "wrist"], "step-down": ["knee"] };
const have = () => { const A = mem.story || {}; return [mem.me?.area === "hand" ? "wrist" : mem.me?.area, ...(A.also || []), ...(A.health || [])]; };
const extra = (k) => { const h = have(); return EXTRA[k].list.filter((id) => EX[id] && !(NOTFOR[id] || []).some((x) => h.includes(x))); };
const unsure = () => brain() || (mem.story?.falls && mem.story.falls !== "no") || ["no", "bit"].includes(mem.story?.["t-stand"]);
const asks = (k) => EXTRA[k].lock || unsure(), allowed = (k) => !asks(k) || !!mem.ok?.[k];
const therapyDone = () => mem.log.some((l) => !l.extra && day(l.at) === today());
const extras = (h = "After your program") => `<section class="sec"><h2>${h}</h2><p class="note" style="margin:.3rem 0 .6rem">Your recovery program comes first. This is extra, to get stronger.</p><div>${Object.entries(EXTRA).filter(([, x]) => EX[x.pic]).map(([k, x]) => `<button class="item" data-extra="${k}"><img loading="lazy" src="${pic(x.pic)}" alt=""><span><b>${x.n}</b><small>${x.lock && !allowed(k) ? "Only when your clinician recommends it" : x.d}</small></span></button>`).join("")}</div></section>`;
const NAME = () => (brain() ? ["Wake the leg up", "Trust the leg", "Walk farther"] : ["Calm it down", "Make it strong", "Back to your life"]), STEPWHY = () => (brain() ? ["Sitting and first standing. The brain finds the muscles of the weak leg again.", "Weight on the weak leg, foot off the floor, first walking practice.", "Balance while you move, and more minutes on your feet."] : ["Small, easy movements. The pain gets quieter, and you move again.", "Now your muscles learn to carry you.", "Stairs, standing, balance: what you need every day."]);
function week() { const d = new Set(mem.log.map((l) => day(l.at))); return `<div class="week" role="group" aria-label="${did(today() - 6.5 * DAY).days} of the last 7 days. Touch a day to see it.">${[6, 5, 4, 3, 2, 1, 0].map((k) => { const t = day(today() - k * DAY); return `<button data-day="${t}" class="${d.has(t) ? "on" : ""}${k ? "" : " now"}" aria-label="${date(t, { weekday: "long", day: "numeric", month: "long" })}${d.has(t) ? ", trained" : ""}"><i></i>${date(t, { weekday: "narrow" })}</button>`; }).join("")}</div>`; }
function daySheet(t) { // what was done on one day
  const L = mem.log.filter((l) => day(l.at) === t);
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>${date(t, { weekday: "long", day: "numeric", month: "long" })}</h2>${L.length ? L.map((l) => `<p><b>${new Date(l.at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}</b>${l.min ? `, ${Math.max(1, Math.round(l.min))} min` : ""}${l.before != null && l.after != null ? `. Pain ${esc(l.before)} before, ${esc(l.after)} after` : ""}${l.fell ? ". <b>Lost balance</b>" : ""}</p><ul>${Object.entries(l.did || {}).map(([k, n]) => `<li>${esc(EX[k]?.n || k)}: ${EX[k] && EX[k].t && !EX[k].r ? `${esc(n)} seconds` : `${esc(n)} times`}</li>`).join("")}</ul>`).join("") : `<p>${t === today() ? "Nothing yet today." : "No session on this day."}</p>`}</div>`);
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (b) daySheet(+b.dataset.day); });
const testDue = () => brain() || ["balance", "stamina", "hip", "knee"].includes(mem.me?.area) ? !mem.tests.length || Date.now() - mem.tests.at(-1).at > 7 * DAY : false;
const grid = (list) => `<div class="grid">${list.filter((id) => EX[id]).map((id) => `<button data-move="${id}"><img loading="lazy" src="${pic(id)}" alt="">${EX[id].n}</button>`).join("")}</div>`;
const GROUP = [["Walking and stepping", ["walk", "cane-walk", "march", "side-step", "step-tap", "tandem-walk", "back-walk"]], ["Stairs", ["step-up", "side-step-up", "step-down", "stairs-up", "stairs-down", "stairs", "stair-heel", "stair-calf", "stair-pushup"]], ["Foot and ankle", ["foot-lift", "ankle-pumps", "heel-raise", "toe-raise", "calf-stretch", "calf-seated"]], ["Knee and thigh", ["quad-set", "heel-slide", "leg-raise", "knee-straighten", "seat-march", "sit-stand", "mini-squat", "heel-to-bottom", "knee-bend-prone"]], ["Hip", ["bridge", "clamshell", "side-leg-lift", "hip-side", "hip-back"]], ["Balance", ["weight-shift", "heel-toe-stand", "one-leg-stand", "trunk-lean"]], ["Back", ["pelvic-tilt", "knee-rolls", "knee-to-chest", "cat", "childs-pose", "press-up", "bird-dog", "spine-turn"]], ["Neck and shoulder", ["chin-tuck", "neck-turn", "neck-side", "blade-squeeze", "pendulum", "wand-lift", "wall-slide", "band-out"]], ["Arm and hand", ["reach", "pointing", "elbow-bend", "wrist-bend", "fist", "key"]], ["Breathing", ["belly-breath"]], ["With weights, if your clinician recommends it", EXTRA.weights.list], ["Machines, if your clinician recommends it", EXTRA.machines.list]];
const warn = () => (mem.from?.care?.length ? `<div class="box red"><h3>Your clinician said</h3><ul>${mem.from.care.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "");
const camHelp = () => `<figure class="camhelp"><svg viewBox="0 0 340 180" role="img" aria-label="The phone stands upright on a table at waist height. You stand three big steps away, facing it, with head and feet in the picture."><path d="M8 164H332" class="f"/><path d="M14 98H74M22 98V164M66 98V164" class="f"/><rect x="50" y="60" width="17" height="36" rx="4" class="ph"/><path d="M67 70L258 12M67 70L258 164" class="ray"/><circle cx="270" cy="36" r="15"/><path d="M270 51V108M270 66L248 92M270 66L292 92M270 108L256 164M270 108L284 164"/><path d="M66 176H262M74 171l-8 5 8 5M254 171l8 5-8 5" class="dim"/><text x="164" y="156">3 big steps (2 m, 7 ft)</text><text x="8" y="44">phone upright,</text><text x="8" y="58">waist high</text></svg><figcaption><b>Face the camera.</b> Head and feet in the picture. Light in front of you, not behind. Lean the phone on something steady.</figcaption></figure>`;
const planPick = () => (mem.story && mem.own.length ? `<section class="sec" data-flat><h2>Which plan?</h2>${pick2("which", mem.mode, [["own", "My clinician’s"], ["starter", "My FixIt plan"]])}</section>` : "");
document.addEventListener("click", (e) => { const b = e.target.closest("[data-which]"); if (!b || b.dataset.which === mem.mode) return; mem.mode = b.dataset.which; mem.rest = 0; save(); draw(true); });
const pages = {
  settings() {
    const share = server?.signedIn && ROLE !== "clinician" && !server.other; if (share) setTimeout(() => shareBox().catch(() => {}), 0);
    return `<header class="head sizes"><h1>Settings</h1><div role="group" aria-label="Text size">${[[0, "Normal text"], [1, "Large text"], [2, "Largest text"]].map(([v, n]) => `<button data-tsize="${v}" aria-label="${n}" aria-pressed="${(mem.size || 0) == v}">A</button>`).join("")}</div></header><div class="wrap">${ROLE === "clinician" ? "" : `<section class="sec" data-flat><h2>My circle</h2><p>You can use FixIt on your own. Add a clinician or family only if you want.</p>${share ? '<p class="note">Nobody sees your data unless you allow it here.</p><div id="a-plans"></div><div id="a-list"><p class="note">Loading…</p></div><div class="row"><button class="plain" id="a-clin">Invite a clinician</button><button class="plain" id="a-invite">Invite family</button></div><p id="a-msg" class="note" role="status"></p>' : `<p class="note">Sign in to invite a clinician or family. Nobody sees your data unless you allow it.</p>${server ? '<div class="row"><button class="plain" id="acct">Sign in</button></div>' : ""}`}</section>`}<section class="sec" data-flat><h2>I use FixIt as</h2>${pick2("role", ROLE || "patient", [["patient", "Patient"], ["clinician", "Clinician"]])}</section>
      ${CAMOK ? `<section class="sec" data-flat><h2>Camera</h2><p class="note">${COACH[mem.coach]} watches you train and counts. The picture stays on this device.</p>${pick2("eyes", mem.cam ? 1 : 0, [[1, "On"], [0, "Off"]])}<h3>Where to put the camera</h3>${camHelp()}</section>` : ""}
      <section class="sec" data-flat><h2>Voice</h2>${pick2("voice", mem.sound === false ? 0 : 1, [[1, "On"], [0, "Off"]])}</section>
      <section class="sec" data-flat><div>${server ? row('id="acct"', "My account", server.signedIn ? `Signed in as ${esc(server.email)}. Invite a clinician or a helper.` : "Sign in, share with a clinician or a helper.") : ""}${row('id="who2"', "Coach and people", `${esc(mem.name || "Me")} trains with ${COACH[mem.coach]}. Add a person, start from zero.`)}${server ? row(server.signedIn ? 'data-vc="start"' : 'id="acct"', "Video call", server.signedIn ? "With your clinician or helper, when you need it" : "Sign in first to start a call") : ""}${row('id="remind"', "Reminder", mem.remind ? `Every day at ${esc(mem.remind)}` : "Not set")}${row('data-sos=""', "If you fall", "Who the Help button calls")}${row('id="keep"', "Save and load", "Keep a copy of your data")}${row('id="learnb"', "Learn", "Understand what happens and why")}${row('data-clin=""', "I am a clinician", "Make a program and send it to your patient")}</div></section>
      ${server?.signedIn ? `<section class="sec" data-flat><h2>Log out</h2><p class="note">Signed in as ${esc(server.email)}. Your data stays in your account and is removed from this device.</p><div class="row"><button class="plain" id="a-out">Log out</button></div></section>` : ""}<section class="sec" data-flat><h2>About FixIt</h2><p class="note">FixIt is a helper for your recovery, not a clinician: it does not diagnose, and it does not treat. It cannot catch you if you fall.</p>${EMERGENCY}</section></div>`;
  },
  today() {
    if (!met()) return `${bar()}<section class="hero"><div class="pic"><img src="${pic("bridge")}" alt=""><video data-film="bridge" muted playsinline aria-hidden="true"></video></div><div class="in"><h1>${mem.draft ? `Welcome back${mem.name ? `, ${esc(mem.name)}` : ""}` : "First, I want to know you"}</h1><p>${mem.draft ? "We were still talking. Let us go on where we stopped." : "You can use FixIt on your own; a clinician is not needed. We talk for about five minutes: what happened, what is hard, what you want to do again. Then I make a program that is only for you, and I stay with you every day."}</p><div class="row"><button class="go" id="start">${mem.draft ? "Go on with our talk" : "Let us talk"}</button><button class="plain" id="own">I have a program from my clinician</button><button class="plain" data-role="clinician">I am a clinician</button></div></div></section>
      <div class="wrap"><section class="sec"><h2>Before anything else</h2><p>FixIt helps you to train well, every day. It is a helper for your recovery, not a clinician: it does not diagnose, and it does not treat. It cannot catch you if you fall. When your clinician gives you a program, FixIt follows that program exactly.</p>${EMERGENCY}</section></div>`;
    const L = plan(), done = last() && day(last().at) === today(), w = L.find((l) => EX[l.id]) || L[0], ready = mem.mode === "starter" && mem.step < 3 && greens() >= 5, st = streak(), W = did(today() - 6.5 * DAY);
    if (!L.length) return `${bar()}<div class="wrap"><section class="sec"><h1>Your list is empty</h1><p>Put in the program that your clinician gave you.</p><div class="row"><button class="go" id="paper">Put in my program</button></div></section></div>`;
    const news = mem.notes.filter((n) => n.at > (last()?.at || 0) - 6e4 && n.at > Date.now() - 4 * DAY);
    return `${bar()}<section class="hero"><div class="pic"><img src="${pic(w.id)}" alt="">${EX[w.id] ? `<video data-film="${w.id}" muted playsinline aria-hidden="true"></video>` : ""}</div><div class="in"><p>${mem.mode === "own" ? `Your clinician’s program${mem.from?.n ? `, ${esc(mem.from.n)}` : ""}` : `${AREA[mem.me.area].n} · step ${mem.step} of 3`}</p><h1>${blocked() ? "No training now" : done ? "Done for today" : mem.name ? `${esc(mem.name)}, your session is ready` : "Your session is ready"}</h1><p>${done ? brain() ? "A second short session later today helps the brain even more." : "Good work. Rest is part of getting better." : `${many(L.length, "exercise")}, about ${minutes(L)} minutes, with ${COACH[who()]}.`}</p><div class="row"><button class="${done ? "plain" : "go"}" id="begin">${I.play}${blocked() ? (closed() ? "Why not?" : "Measure again") : done ? "Do it again" : "Start"}</button></div>${CAMOK ? `<label class="switch"><input type="checkbox" id="cam" ${mem.cam ? "checked" : ""}><i></i><span>${COACH[who()]} watches me with the camera</span></label>` : ""}</div></section>
      <div class="wrap">${vitBox()}${warn()}${sosBox()}${asked() ? `<section class="box"><h2>How was it after last time?</h2><div class="opts"><button data-next="green">${brain() ? "Fine, or only a little tired" : "Same, or better"}</button><button data-next="amber">${brain() ? "Very tired, but it passed" : "More sore, but it settled"}</button><button data-next="red">${brain() ? "Worse, still today" : "Clearly worse, still today"}</button></div></section>` : ""}
      ${hrBox(1)}${mem.rest === today() ? `<section class="box"><h2>Take a quiet day</h2><p>${mem.mode === "own" ? "FixIt does not change your clinician’s program. Tell them that you felt worse." : "We do less next time."} Move gently, and rest. If it is not better in two days, call your therapist or doctor.</p></section>` : ""}
      ${ready ? `<section class="box yes"><h2>You may be ready for step ${mem.step + 1}</h2><p>Five good sessions in a row. Step ${mem.step + 1}, “${NAME()[mem.step]}”, is a bit harder.</p><div class="row"><button class="plain" id="up">Go to step ${mem.step + 1}</button></div></section>` : ""}
      <section class="sec">${week()}<p>${st > 1 ? `<b>${st} days in a row.</b> ` : ""}${W.days ? `This week: ${W.reps ? `${W.reps} good tries` : ""}${W.reps && W.walk ? " and " : ""}${W.walk ? `${many(W.walk, "minute")} on your feet` : ""}.` : "Your first session starts the week."}</p></section>
      ${news.length ? `<section class="sec"><h2>What I changed for you</h2>${news.map((n) => `<p class="note">${esc(n.t)}</p>`).join("")}</section>` : ""}
      ${testDue() ? `<section class="box"><h2>${mem.tests.length ? "A new week: let us measure" : "Where do you start from?"}</h2><p>A small test, two minutes. So we both see if you get better.</p><div class="row"><button class="plain" data-go="progress" data-to="tests">Do the test</button></div></section>` : ""}
      <section class="sec"><h2>What we do</h2><div>${L.map((l, i) => item(l, i)).join("")}</div></section>
      ${extras()}
      ${brain() && mem.me.drag ? `<section class="sec"><h2>The foot that drags</h2><p>Exercise helps, and there is more help: a light brace (AFO), or a small electric stimulator (FES), lifts the foot in each step. Ask the doctor for a test, and for a neurologic physical therapist.</p></section>` : ""}
      <section class="sec"><h2>Every day at the same time</h2><p>${mem.remind ? `Your time is ${esc(mem.remind)}.` : "People who train at a fixed time train more often."}</p><div class="row"><button class="plain" id="remind">${I.bell}${mem.remind ? "Change the reminder" : "Remind me"}</button></div></section>
      ${brain() ? "" : `<section class="sec"><h2>Listen to the pain</h2>${light()}<p class="note">From the traffic light guide of <a href="https://www.stgeorges.nhs.uk/wp-content/uploads/2025/01/PHY_EGMI.pdf">St George’s Hospital, NHS</a>.</p></section>`}</div>`;
  },
  plan() {
    if (!met()) return pages.today();
    if (mem.mode === "own") return `<header class="head"><h1>Your clinician’s program</h1><p>${mem.from ? `${mem.from.n ? `From ${esc(mem.from.n)}, put` : "Put"} in on ${date(mem.from.at, { day: "numeric", month: "long", year: "numeric" })}. ` : ""}FixIt follows it exactly, and never changes it.</p></header><div class="wrap">${planPick()}${warn()}<section class="sec"><div>${mem.own.map(line).map((l, i) => item(l, i, 1)).join("")}</div><div class="row"><button class="go" id="paper">A new program from my clinician</button><button class="plain" id="add">Add one exercise</button></div></section>${extras()}<section class="sec"><div class="row"><button class="plain" id="start">Use a FixIt program instead</button></div></section></div>`;
    const A = AREA[mem.me.area], N = NAME(), W = STEPWHY(), w = mem.me.side, T = tailor(mem);
    return `<header class="head"><h1>${A.n}</h1><p>${w && w !== "both" ? `${cap(w)} side first, while you are fresh. ` : ""}Three steps. Stay in a step as long as you need, often two to four weeks.</p></header><div class="wrap">${planPick()}${warn()}${A.steps.map((s, k) => `<section class="sec"><h2>${k + 1}. ${N[k]}${k + 1 === mem.step ? " · now" : ""}</h2><p class="note" style="margin:.3rem 0 .6rem">${W[k]}</p>${k + 1 === mem.step ? plan().map((l, i) => `${item(l, i)}<p class="why">${T.why.find((q) => q[0] === l.id) ? `<b>For you:</b> ${T.why.find((q) => q[0] === l.id)[1]}` : l.e.why}</p>`).join("") : `<p>${s.filter((id) => EX[id]).map((id) => EX[id].n).join(", ")}</p><button class="plain" data-step="${k + 1}" style="margin-top:.7rem">${k + 1 < mem.step ? "Go back to this step" : "Go to this step"}</button>`}</section>`).join("")}
      ${extras()}
      ${T.care.length ? `<section class="sec"><h2>What I watch out for</h2><ul>${[...new Set(T.care)].map((x) => `<li>${x}</li>`).join("")}</ul></section>` : ""}
      <section class="sec"><h2>What I know about you</h2><dl>${understood(mem).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl><div class="row"><button class="plain" id="start">Something has changed</button></div></section>
      <section class="sec"><h2>How often</h2><p>${brain() ? "Every day, in small pieces. Two short sessions are better than one long one. Walk a little in between, with somebody near you." : mem.step === 1 ? "Once or twice a day. Little and often is best." : "Once a day, four or five days a week."}</p><h3>When do I go to the next step?</h3><p>After five good sessions in a row, I tell you. ${brain() ? "A good session: you were steady, and it was not too hard." : "A good session: your pain stayed at 3 or less."}</p>${brain() ? "" : '<p class="note">If you are not better after six weeks, or if it gets worse, see a physical therapist or a doctor.</p>'}<div class="row"><button class="plain" id="own">Use my clinician’s program</button></div></section></div>`;
  },
  exercises() {
    const f = pages.part || "", list = Object.keys(EX).filter((k) => !f || AREA[f].steps.flat().includes(k) || (f === "stroke" && k === "cane-walk"));
    return `<header class="head"><h1>All the exercises</h1><p>Look, listen, and learn. Do only what is right for you.</p></header><div class="wrap">${searchBox("Search an exercise, a muscle, a problem")}<div class="chips slide"><button data-part="" aria-pressed="${!f}">All</button>${Object.entries(AREA).map(([k, a]) => `<button data-part="${k}" aria-pressed="${k === f}">${a.n}</button>`).join("")}</div>${f ? grid(list) : GROUP.map(([n, g]) => `<section class="sec"><h2>${n}</h2>${grid(g)}</section>`).join("")}</div>`;
  },
  learn() {
    const a = pages.topic || mem.me?.area || "stroke", k = KNOW[a], li = (x) => `<ul>${x.map((y) => `<li>${y}</li>`).join("")}</ul>`, mus = [...new Set(AREA[a].steps.flat().flatMap((i) => MORE[i][0]))];
    return `<header class="head"><h1>Understand it</h1><p>When you know what happens, you are less afraid, and you train better.</p></header><div class="wrap">${searchBox("Search: stairs, sleeping, cane, pain…")}<div class="chips slide">${Object.entries(AREA).map(([q, v]) => `<button data-topic="${q}" aria-pressed="${q === a}">${v.n}</button>`).join("")}</div>
      ${a === "stroke" ? `<div class="box red"><p><b>Suddenly worse?</b> ${FAST}</p></div>` : ""}
      <section class="sec"><h2>What is happening</h2><p class="read">${k.what}</p></section><section class="sec"><h2>Why these exercises</h2><p class="read">${k.why}</p></section><section class="sec"><h2>How long does it take?</h2><p class="read">${k.time}</p></section>
      <section class="sec"><h2>What helps, and what does not</h2><div class="cols2"><div class="box ok"><h3>This helps</h3>${li(k.helps)}</div><div class="box"><h3>Better not</h3>${li(k.avoid)}</div></div></section>
      <section class="sec"><h2>In your day</h2><dl>${k.day.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join("")}</dl></section>
      ${a === "stroke" ? `<section class="sec" id="helper"><h2>For the person who helps</h2><img class="wide" src="p/helper.jpg" alt="The helper stands on the weak side, half a step behind, with one hand at the waist" onerror="this.remove()"><dl>${HELPER.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join("")}</dl></section>` : ""}
      <section class="sec"><h2>The muscles we train</h2><div class="mus">${mus.map((m) => `<figure><img loading="lazy" src="${musPic(m)}" alt=""><figcaption><b>${MUSCLE[m][0]}</b><small>${MUSCLE[m][1]}</small>${MUSCLE[m][2]}</figcaption></figure>`).join("")}</div></section>
      <section class="sec"><h2>When to see a doctor</h2>${li(k.doctor)}</section></div>`;
  },
  progress() {
    const L = mem.log, g = mem.goals, W = did(today() - 6.5 * DAY), A = did(), prev = did(today() - 13.5 * DAY, today() - 6.5 * DAY), up = (a, b) => (b ? (a > b ? ` <em class="up">▲ ${a - b}</em>` : a < b ? ` <em>▼ ${b - a}</em>` : "") : "");
    const cams = {}; for (const l of L) for (const [k, c] of Object.entries(l.cam || {})) (cams[k] ??= []).push(c.avg);
    return `<header class="head"><h1>${mem.name ? `${esc(mem.name)}’s progress` : "Your progress"}</h1><p>${L.length ? `Since ${date(L[0].at, { day: "numeric", month: "long" })}.` : "It starts with your first session."}</p></header><div class="wrap">${hrBox()}<section class="sec top">${week()}<div class="nums"><div><b>${W.days}${up(W.days, prev.days)}</b><span>days this week</span></div><div><b>${W.reps}${up(W.reps, prev.reps)}</b><span>tries this week</span></div><div><b>${W.walk}${up(W.walk, prev.walk)}</b><span>minutes on your feet</span></div><div><b>${A.reps}</b><span>tries in all</span></div></div>${prev.days ? '<p class="note">The arrow compares with the week before.</p>' : ""}</section>
      <section class="sec" id="tests"><h2>Your tests, once a week</h2><p class="note">Do them always in the same place, with the same shoes, with somebody near you.</p>${Object.entries(TESTS).map(([k, t]) => { const v = mem.tests.filter((x) => x.k === k), b = v.at(-1), a = v[0]; return `<div class="box"><h3>${t.n}</h3>${b ? `<p class="big1">${b.v} <small>${t.unit}</small></p>${v.length > 1 ? `<p>${b.v === a.v ? "The same as at the start." : (b.v > a.v) === !!t.more ? `<b class="okc">Better.</b> At the start it was ${a.v}.` : `At the start it was ${a.v}. Some weeks are like this.`}</p>${trend(v.map((x) => x.v))}` : ""}` : `<p>${t.why}</p>`}<div class="row noprint"><button class="plain" data-test="${k}">${b ? "Measure again" : "Do this test"}</button></div></div>`; }).join("")}</section>
      ${Object.values(cams).some((c) => c.length) ? `<section class="sec"><h2>What the camera saw</h2>${Object.entries(cams).map(([k, c]) => { const [i, s] = k.split("|"); return `<div class="box"><h3>${EX[i]?.n}${s ? `, ${s}` : ""}</h3><p class="big1">${c.at(-1)}<small>${Coach.unit(i)}</small></p>${c.length > 1 ? `<p class="note">First time: ${c[0]}</p>${trend(c)}` : ""}</div>`; }).join("")}</section>` : ""}
      ${L.filter((l) => l.kind !== "brain").length > 1 ? `<section class="sec"><h2>Your pain</h2>${chart([[L.filter((l) => l.kind !== "brain").slice(-20).map((l) => l.before), "var(--dim)"], [L.filter((l) => l.kind !== "brain").slice(-20).map((l) => l.after), "var(--teal)"]])}<p class="note">Grey is before the session, blue is after. Down is better.</p></section>` : ""}
      ${vitPart()}
      <section class="sec"><h2>What you want to do again</h2>${g.map((x, i) => `<div class="box"><h3>${esc(x.n)}</h3>${x.v.length > 1 ? chart([[x.v.map((q) => q.v), "var(--ok)"]]) : ""}<p>How well can you do it today?</p>${scale("goal-" + i, day(x.v.at(-1)?.at || 0) === today() ? x.v.at(-1).v : -1)}<div class="ends"><span>0 = I cannot</span><span>10 = like before</span></div></div>`).join("")}${g.length < 3 ? `<label class="field noprint">Add something, like “climb the stairs”<input id="g-new" maxlength="80"></label><div class="row noprint"><button class="plain" id="g-add">Add</button></div>` : ""}</section>
      <section class="sec"><h2>For the doctor or therapist</h2><div class="box" id="report">${report().map((x) => `<p>${esc(x)}</p>`).join("")}</div><div class="row noprint"><button class="plain" id="copy">Copy this report</button><button class="plain" id="print">Print</button></div><p id="copied" class="note" role="status"></p></section>
      <section class="sec noprint"><h2>People and data</h2><div class="row"><button class="plain" id="who2">${I.man}People, save, start from zero</button></div></section></div>`;
  }
};
const trend = (v) => { const a = v.slice(-20), lo = Math.min(...a), hi = Math.max(...a), Y = (x) => 62 - (hi > lo ? (x - lo) / (hi - lo) : 0.5) * 50, X = (i) => 10 + (i * 380) / Math.max(1, a.length - 1); return `<svg class="line" viewBox="0 0 400 74" role="img" aria-label="${a.join(", ")}"><path style="stroke:var(--ok)" d="M${a.map((x, i) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join("L")}"/>${a.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x).toFixed(1)}" r="4" fill="var(--ok)" stroke="none"/>`).join("")}</svg>`; };
function chart(series) {
  const n = Math.max(...series.map(([v]) => v.length)), X = (i) => 26 + i * 366 / Math.max(1, n - 1), Y = (v) => 128 - v * 11.6;
  return `<svg class="line" viewBox="0 0 400 140" role="img" aria-label="From ${series.at(-1)[0][0]} to ${series.at(-1)[0].at(-1)}">${[0, 5, 10].map((v) => `<path class="g" style="stroke-width:1.500" d="M26 ${Y(v)}H392"/><text x="2" y="${Y(v) + 5}">${v}</text>`).join("")}${series.map(([v, c]) => `<path style="stroke:${c}" d="M${v.map((y, i) => `${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join("L")}"/>`).join("")}</svg>`;
}
function report() {
  const L = mem.log, me = mem.me, out = [`FixIt report${mem.name ? ` for ${mem.name}` : ""}, ${date(Date.now(), { day: "numeric", month: "long", year: "numeric" })}`], W = did(Date.now() - 28 * DAY);
  if (mem.mode === "starter" && me) { for (const [a, b] of mem.story ? understood(mem) : []) out.push(`${a}: ${b}`); } if (mem.mode === "starter" && me) out.push(brain() ? `Walking with a weak side (it began ${me.since}). Weak side: ${me.side}. Walks ${{ help: "only with help", cane: "with a cane or walker", alone: "alone" }[me.aid]}.${me.drag ? " The foot drags." : ""}${me.fell ? " Has fallen." : ""} Program step ${mem.step} of 3.` : `${AREA[me.area].n}${me.side && me.side !== "both" ? `, ${me.side} side` : ""}, since ${me.since}. General starting program, step ${mem.step} of 3.`); else if (mem.mode === "own") out.push(`Following the clinician’s program${mem.from?.n ? ` from ${mem.from.n}` : ""}${mem.from ? `, entered ${date(mem.from.at, { day: "numeric", month: "long", year: "numeric" })}` : ""}. Not changed by FixIt.${mem.from?.care?.length ? ` Warnings: ${mem.from.care.join("; ")}.` : ""}${brain() ? ` Weak side: ${me.side}.` : ""}`);
  if (L.length) out.push(`Last 4 weeks: trained on ${many(W.days, "day")}, ${W.reps} repetitions${W.stand ? ` (${W.stand} times standing up from a chair)` : ""}, ${W.walk} minutes of walking and stepping.`);
  for (const [k, t] of Object.entries(TESTS)) { const v = mem.tests.filter((x) => x.k === k); if (v.length) out.push(`${t.n}: ${v.map((x) => `${x.v} (${date(x.at, { day: "numeric", month: "short" })})`).slice(-6).join(", ")} ${t.unit}.`); }
  out.push(...plan().map((l) => `• ${l.name}: ${amount(l)}`)); if (mem.mode === "starter") out.push("This program was made by FixIt from the person’s own answers, not by a clinician. Please check it.");
  const a = L.filter((l) => l.kind !== "brain").slice(-7); if (a.length) out.push(`Pain, last ${many(a.length, "session")}: before ${a.map((l) => l.before).join(", ")}; after ${a.map((l) => l.after).join(", ")}.`);
  const V = vits().slice(-7); if (V.length) out.push(`Before the sessions: ${V.map((x) => `${date(x.at, { day: "numeric", month: "short" })} ${vitText(x)}${x.bad.length ? " (outside the limits, session not started)" : ""}`).join("; ")}.`);
  if (mem.helps?.length) out.push(`Pressed the Help button in a session: ${mem.helps.slice(-7).map((t) => date(t, { day: "numeric", month: "short" })).join(", ")}.`);
  const f = L.filter((l) => l.fell).length; if (f) out.push(`Lost balance in ${many(f, "session")}.`);
  const bad = {}; for (const l of L) for (const [k, q] of Object.entries(l.items || {})) if (q === 2) bad[k] = (bad[k] || 0) + 1; const b = Object.entries(bad); if (b.length) out.push(`Too much: ${b.map(([k, n]) => `${EX[k]?.n || k} (${n} times)`).join(", ")}.`);
  for (const g of mem.goals) if (g.v.length) out.push(`Goal “${g.n}”: ${g.v.map((x) => x.v).join(", ")} out of 10.`);
  if (brain()) out.push(`Questions: ${me.drag ? "Can I get a test for an AFO or FES for the foot that drags? " : ""}Can I see a neurologic physical therapist? ${me.fell ? "What can we do against the falls? Can one of my medicines be a reason? " : ""}Is the leg too stiff, and is there a treatment?`);
  return out;
}
/* Short pages: every part is a menu that opens when it is touched. One is open at a time. */
const opened = {};
function fold(root, page, first) {
  let n = 0;
  for (const sec of [...root.querySelectorAll("section.sec, section.box.fold")]) {
    const h = sec.firstElementChild; if (!h || h.tagName !== "H2" || sec.dataset.flat != null || sec.closest("details")) continue;
    const d = document.createElement("details"), s = document.createElement("summary"), b = document.createElement("div"), img = sec.querySelector("img[src]"), key = h.textContent, q = sec.querySelectorAll("[data-move],[data-open],[data-well]").length;
    if (img) { const i = document.createElement("img"); i.src = img.getAttribute("src"); if (img.dataset.pic) i.dataset.pic = img.dataset.pic; i.alt = ""; i.loading = "lazy"; s.append(i); }
    s.append(h); if (q > 1) { const c = document.createElement("small"); c.textContent = q; s.append(c); }
    s.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
    b.className = "in2"; b.append(...sec.childNodes); d.className = "fold"; if (sec.id) d.id = sec.id; d.name = "part"; d.append(s, b); sec.replaceWith(d);
    d.open = opened[page] === undefined ? (first === undefined ? false : first === n || (typeof first === "string" && key.startsWith(first))) : opened[page] === key; n++;
    d.addEventListener("toggle", () => { if (d.open) { opened[page] = key; const y = s.getBoundingClientRect().top; if (y < 0) d.scrollIntoView({ block: "start" }); } else if (opened[page] === key) opened[page] = ""; });
  }
}
let at = "today";
let ROLE = "", PT = null; try { ROLE = localStorage.getItem("fixit-role") || ""; } catch {}
function draw(up) {
  const h = location.hash.slice(1); at = typeof pages[h] === "function" ? h : "today"; if (ROLE === "clinician" && ["today", "plan", "progress"].includes(at) && pages.patients) at = "patients"; const f = document.activeElement?.id;
  page.innerHTML = pages[at]();
  fold(page, at, at === "learn" ? 0 : at === "plan" && mem.mode === "starter" ? mem.step - 1 : at === "plan" ? 0 : undefined);
  for (const a of $("nav").querySelectorAll("a")) a.dataset.p === (at === "patient" ? "patients" : at) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  for (const v of page.querySelectorAll("[data-film]")) { v.onplaying = () => v.classList.add("on"); film(v, v.dataset.film); }
  if (up) scrollTo(0, 0); else if (f) $(f)?.focus({ preventScroll: true });
}
addEventListener("hashchange", () => draw(true));

/* Videos are loaded whole, then played: this works in every browser */
const ready = new Map();
const whole = (id) => { const src = `v/${vid(id).d}/${id}.mp4${vid(id).real ? "?v=15" : ""}`; if (!ready.has(src)) ready.set(src, fetch(src).then((r) => r.ok ? r.blob() : Promise.reject(Error("no"))).then((b) => URL.createObjectURL(new Blob([b], { type: "video/mp4" }))).catch(() => src)); return ready.get(src); };
function film(v, id, go = true) { v.dataset.id = id; v.muted = v.loop = v.playsInline = true; return whole(id).then((u) => { if (v.dataset.id !== id) return; v.src = u; if (go) v.play().catch(() => {}); }); }

/* ---- The voice ---- */
let ac = null, talk = [], end = 0, turn = 0; const sounds = new Map();
function wake() { // phones allow sound only from a touch. The silent file makes an iPhone play the voice also when its side switch is on "silent".
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  try { if (!hum) { hum = new Audio("c/silence.mp3"); hum.loop = true; hum.setAttribute("playsinline", ""); } if (hum.paused) hum.play().catch(() => {}); } catch {}
  try { if (!ac || ac.state === "closed") ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== "running") { const p = ac.resume(); if (p?.catch) p.catch(() => {}); } } catch {}
}
let hum = null;
for (const e of ["touchend", "click", "keydown"]) document.addEventListener(e, () => { if (mem.sound !== false) wake(); }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) hum?.pause(); });
const raw = (f) => { const k = `c/${who()}-${f}.mp3?v=7`; if (!sounds.has(k)) sounds.set(k, fetch(k).then((r) => r.ok ? r.arrayBuffer() : Promise.reject(Error("no"))).catch((e) => { sounds.delete(k); throw e; })); return sounds.get(k); }; // guide: short lines; long: all the explanations, one after the other
const sound = (f) => { const w = who(), k = w + "/" + f, at = LONG[w]?.[f]; if (!sounds.has(k)) sounds.set(k, raw(f === "guide" ? "guide" : "long").then((b) => new Promise((a, c) => ac.decodeAudioData(f === "guide" ? b.slice(0) : b.slice(at[0], at[1]), a, c))).catch(() => { sounds.delete(k); return null; })); return sounds.get(k); };
const lag = () => Math.min(0.4, ac?.outputLatency || ac?.baseLatency || 0);
function hush() { turn++; for (const s of talk) try { s.stop(); } catch {} talk = []; end = 0; }
const put = (b, from, len) => { const s = ac.createBufferSource(), t0 = Math.max(ac.currentTime + 0.05, end); s.buffer = b; s.connect(ac.destination); s.start(t0, from, len); talk.push(s); end = t0 + len + 0.2; return t0; };
async function say(...k) { if (!mem.sound || !ac) return 0; const m = turn, b = await sound("guide"), S = SAY[who()]; if (!b || m !== turn) return 0; const t0 = ac.currentTime; for (const x of k) if (S[x]) put(b, S[x][0], S[x][1] - S[x][0]); return end - t0; }
async function explain(id, started = () => {}) { if (!mem.sound || !ac || !EX[id]) return 0; const m = turn, b = await sound(id); if (!b || m !== turn) return 0; const t0 = ac.currentTime; started(put(b, 0, b.duration)); return end - t0; }
const quiet = () => !ac || ac.currentTime > end - 0.15;
const count = (n) => { if (quiet()) { end = 0; say("n" + n); } };
function tick() { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.28, n + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.09); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + 0.1); }

/* ---- The questions ---- */
const FLAG = {
  acc: ["I had a fall or an accident, and I cannot put weight on it or use it", 1], hot: ["It is hot, red and very swollen, or I have a fever", 1], heart: ["I have chest pain, or I am short of breath when I rest", 2],
  calf: ["One calf is swollen, warm and painful", 1], numb: ["I have new numbness, or a leg or an arm got weak", 1], blad: ["I have new trouble with my bladder or bowels, or I am numb between my legs", 2],
  head: ["I have a sudden very strong headache, double vision, or trouble speaking or swallowing", 2], sick: ["I had cancer, or I lose weight without a reason, or the pain never stops at night", 0], faint: ["I faint, or I fall again and again", 0]
};
const FLAGS = { stroke: ["new", "grow", "heart", "head", "calf", "hot", "faint"], knee: ["heart", "acc", "hot", "calf", "numb"], hip: ["heart", "acc", "hot", "calf", "numb", "sick"], ankle: ["heart", "acc", "hot", "calf", "numb"], back: ["heart", "blad", "numb", "acc", "hot", "sick"], neck: ["heart", "head", "blad", "numb", "acc", "hot", "sick"], shoulder: ["heart", "acc", "hot", "numb", "sick"], hand: ["acc", "hot", "numb"], balance: ["heart", "head", "acc", "faint", "numb"], stamina: ["heart", "calf", "hot", "faint"] };
FLAG.grow = ["The weakness gets worse, little by little", 1]; FLAG.new = ["In the last days, a weakness, my speech or my face got worse", 2]; FLAG.faint = ["I faint, or I feel very dizzy when I stand", 0];
let Q = null;
const met = () => mem.mode === "own" || (mem.mode === "starter" && mem.story);
const talkList = () => TALK.filter((q) => !q.when || q.when(Q.A)), voiceKey = (q) => "q-" + q.id + (TALK.filter((x) => x.id === q.id).indexOf(q) || "");
function ask0(at) { Q = { A: { coach: mem.coach, name: mem.name, ...(mem.draft || mem.story || {}) }, at: at || (mem.draft && mem.draftAt) || "coach", one: !!at }; if (!talkList().some((q) => q.id === Q.at)) Q.at = "coach"; document.body.style.overflow = "hidden"; setup.hidden = false; wake(); hush(); ask(); if (Q.at === "coach") say("meet"); }
function ask() {
  const L = talkList(), n = L.findIndex((q) => q.id === Q.at), q = L[n], A = Q.A, text = typeof q.q === "function" ? q.q(A) : q.q, v = A[q.id], opt = (k, x, small, on) => `<button data-a="${k}" aria-pressed="${on}">${x}${small ? `<small>${small}</small>` : ""}</button>`;
  const flags = q.kind === "flags" ? FLAGS[A.area].map((f) => [f, FLAG[f][0]]) : q.o || [], many = ["many", "flags"].includes(q.kind), ok = { one: v, coach: v, area: v, scale: v >= 0, text: 1, long: 1, goal: 1, age: 1, many: v, flags: v }[q.kind];
  const body = q.kind === "coach" ? `<div class="two">${Object.entries(COACH).map(([k, x]) => `<button class="face" data-a="${k}" aria-pressed="${v === k}"><img src="p/face-${k}.jpg" alt=""><b>${x}</b><small>${k === "alex" ? "female" : "male"}</small></button>`).join("")}</div><p class="note">From now on, this one is with you: in every question and every exercise. You can change it later.</p>`
    : q.kind === "area" ? `<div class="opts two">${Object.entries(AREA).map(([k, a]) => opt(k, a.n, "", v === k)).join("")}</div>`
    : q.kind === "one" ? `${q.pic ? `<div class="show"><video data-id="" muted playsinline></video></div>${q.safe ? '<p class="note">Only with a counter in front, a chair behind, and somebody near you. If you are not sure, choose the last answer.</p>' : ""}` : ""}<div class="opts">${q.o.map(([k, x, s]) => opt(k, x, s, v === k)).join("")}</div>`
    : many ? `<div class="opts">${flags.map(([k, x]) => opt(k, x, "", !!v?.includes(k))).join("")}${opt("", q.kind === "flags" ? "None of these" : q.none ? "Nothing else" : "None of these", "", Array.isArray(v) && !v.length)}</div>`
    : q.kind === "scale" ? `${scale("q", v ?? -1)}${PAIN}`
    : q.kind === "goal" ? `<div class="opts two">${GOALS[A.area === "stroke" ? "stroke" : "other"].map((x) => opt(x, x, "", v === x)).join("")}</div><label class="field">Or in your own words<input id="q-in" maxlength="80" value="${esc(v)}"></label>`
    : q.kind === "long" ? `<label class="field"><span class="note">${q.hint}</span><textarea id="q-in" rows="6" maxlength="1200">${esc(v)}</textarea></label>`
    : `<label class="field"><input id="q-in" ${q.kind === "age" ? 'type="number" inputmode="numeric" min="1" max="110" style="max-width:9rem"' : `maxlength="${q.max}" autocomplete="off"`} value="${esc(v)}" aria-label="${esc(text)}"></label><p id="q-err" class="err" role="alert"></p>`;
  setup.innerHTML = `<div class="top"><button class="round" id="q-x" aria-label="Close">${I.x}</button><div class="meter"><i style="width:${((n + 1) / (L.length + 1)) * 100}%"></i></div><button class="round" id="q-ear" aria-label="Hear the question">${I.ear}</button></div><div class="body"><div class="asks">${q.kind === "coach" ? "" : `<img src="p/face-${A.coach || "alex"}.jpg" alt="${COACH[A.coach || "alex"]}">`}<h2>${esc(text)}</h2></div>${body}</div><div class="foot">${n ? '<button class="plain" id="q-back">Back</button>' : ""}<button class="go" id="q-next"${ok ? "" : " disabled"}>${Q.one ? "Save" : "Next"}</button></div>`;
  const f = setup.querySelector(".show video"); if (f) film(f, q.pic);
}
const speak = () => { const q = talkList().find((x) => x.id === Q?.at); if (q) { hush(); say(voiceKey(q)); } };
const keepQ = () => { const e = $("q-in"); if (e) Q.A[Q.at] = Q.at === "age" ? +e.value || "" : e.value.trim(); };
// An answer was touched
function answer(v) {
  const q = talkList().find((x) => x.id === Q.at), b = setup.querySelector(".body"), y = b.scrollTop; wake();
  if (["many", "flags"].includes(q.kind)) { const a = Q.A[q.id] || []; Q.A[q.id] = !v ? [] : a.includes(v) ? a.filter((x) => x !== v) : [...a, v]; ask(); setup.querySelector(".body").scrollTop = y; return; }
  Q.A[q.id] = q.id === "pain" ? +v : v; if (q.id === "coach") { mem.coach = v; ask(); hush(); return say("meet"); }
  if (q.kind === "area" && Q.A.area !== Q.was) { for (const x of ["side", "since", "flags"]) delete Q.A[x]; Q.was = v; }
  ask(); setup.querySelector(".body").scrollTop = y; if (q.kind === "one" || q.kind === "area") { const at = Q.at; setTimeout(() => Q?.at === at && setup.querySelector(".meter") && nextQ(), 380); }
}
const stopHere = (title, text, more = "") => { setup.innerHTML = `<div class="top"><button class="round" id="q-x" aria-label="Close">${I.x}</button></div><div class="body"><h2>${title}</h2>${text}${more}</div><div class="foot"><button class="plain" id="q-back">Back</button></div>`; };
const shutQ = () => { hush(); setup.hidden = true; setup.innerHTML = ""; Q = null; document.body.style.overflow = ""; };
const draft = () => { if (Q.one) return; mem.name = Q.A.name || mem.name; mem.coach = Q.A.coach || mem.coach; mem.draft = Q.A; mem.draftAt = Q.at; save(); };
function nextQ() {
  keepQ(); const A = Q.A, k = Q.at, ownWay = (x) => stopHere("Your clinician makes this program", `<p>${x}</p><p>FixIt helps you with the rest: put in the program they gave you, and I show it, explain it and count with you.</p>`, `<div class="row"><button class="go" id="own">Put in my program</button></div><p class="note">No therapist yet? Ask your doctor, or in many US states call a physical therapist directly.</p>`);
  hush();
  if (k === "name" && !A.name) { $("q-err").textContent = "Please write a first name."; return $("q-in").focus(); }
  if (k === "doc" && A.doc === "no") return stopHere("First, one call to the doctor", `<p>With a weak side, the doctor has to say that your heart and your blood pressure are ready for exercise. One phone call is enough. Ask:</p><ul><li>May I train at home, sitting, standing and walking?</li><li>Is there a limit for my blood pressure or my pulse?</li><li>Can I get a test for a brace (AFO) or an electric stimulator (FES), if my foot drags?</li><li>Can I see a neurologic physical therapist?</li></ul><p>Come back when the answer is yes. I remember everything that you told me.</p>`, `<div class="row"><button class="plain" data-go="learn">Understand the weakness</button></div>`);
  if (k === "how" && A.how === "op") return ownWay("After an operation or a broken bone, some movements are not allowed for a while. Only your surgeon or your therapist knows which ones.");
  if (k === "health" && A.health.includes("baby")) return ownWay("Some exercises are good for you now, and some are not. A midwife, a doctor or a therapist can tell you.");
  if (k === "flags" && A.flags.length) { const n = Math.max(...A.flags.map((f) => FLAG[f][1])), f = A.flags; delete A.flags; return stopHere(["See a doctor first", "See a doctor today", "Call your emergency number now"][n], `<div class="box red"><p>${["This needs a check by a doctor before you exercise. Make an appointment this week.", "Please do not exercise. Call your doctor now, or go to urgent care today.", "This can be serious. Do not exercise, and do not wait. In the US, call 911. In Europe, call 112."][n]}</p><p>You said: ${f.map((x) => FLAG[x][0]).join("; ")}.</p></div>`); }
  if (k === "pain" && A.pain >= 7) return stopHere("This pain is too strong for exercises", `<p>With pain of 7 or more, please talk to a doctor or a physical therapist first. They can find out what it is.</p><p>Until then: move a little, gently, if you can. Breathing slowly can help.</p>`, `<div class="row"><button class="plain" data-move="belly-breath">${I.play}Belly breathing</button></div>`);
  if (k === "age") { if (!(A.age > 0 && A.age <= 110)) { $("q-err").textContent = "Please write the age."; return $("q-in").focus(); } if (A.age < 18) return stopHere("Bodies that still grow need their own therapist", "<p>These programs are for adults. Please see a doctor or a physical therapist with your parent. They can give you exercises, and you can put them in here together.</p>"); }
  const L = talkList(), n = L.findIndex((q) => q.id === k);
  if (Q.one) { const miss = L.find((q) => A[q.id] === undefined && !["story", "goal"].includes(q.id)); if (!miss) return summary(); Q.at = miss.id; ask(); return speak(); }
  if (n < L.length - 1) { Q.at = L[n + 1].id; draft(); ask(); return speak(); }
  draft(); summary();
}
// "This is what I understood." Nothing begins before the person says yes.
function summary() {
  const A = Q.A, u = understood({ story: A }); Q.at = "sum";
  setup.innerHTML = `<div class="top"><button class="round" id="q-x" aria-label="Close">${I.x}</button><div class="meter"><i style="width:100%"></i></div></div><div class="body"><div class="asks"><img src="p/face-${A.coach}.jpg" alt=""><h2>This is what I understood${A.name ? ` about ${esc(A.name)}` : ""}. Is it right?</h2></div><dl class="sum1">${u.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl><details class="fold"><summary><h2>Correct an answer</h2><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="in2"><div class="opts">${talkList().filter((q) => q.id !== "flags").map((q) => `<button data-fix="${q.id}">${esc(typeof q.q === "function" ? q.q({}) : q.q)}</button>`).join("")}</div></div></details></div><div class="foot"><button class="go" id="q-yes">Yes, that is right</button></div>`; hush(); say("under");
}
// The program is ready: why these exercises, and then the first session
function readyPage() {
  const T = tailor(mem), L = plan(); document.body.style.overflow = "hidden"; setup.hidden = false;
  setup.innerHTML = `<div class="top"><button class="round" id="r-x" aria-label="Close">${I.x}</button></div><div class="body"><div class="asks"><img src="p/face-${mem.coach}.jpg" alt=""><h2>${mem.name ? `${esc(mem.name)}, your` : "Your"} program is ready</h2></div><p>${many(L.length, "exercise")}, about ${minutes(L)} minutes. I chose them for you:</p><div>${L.map((l) => { const w = T.why.find((x) => x[0] === l.id); return `<div class="item flat"><img src="${pic(l.id)}" alt=""><span><b>${l.name}</b><small>${w ? cap(w[1]) : l.e.why}</small></span></div>`; }).join("")}</div>${T.care.length ? `<div class="box"><h3>What I watch out for</h3><ul>${[...new Set(T.care)].map((x) => `<li>${x}</li>`).join("")}</ul></div>` : ""}</div><div class="foot"><button class="plain" id="r-x">Later</button><button class="go" id="r-go">${I.play}Start the first session</button></div>`; hush(); say("made");
}
function accept() {
  const A = Q.A, st = A.area === "stroke", old = mem.me?.area; mem.name = A.name; mem.coach = A.coach; mem.story = A; mem.draft = null; mem.mode = "starter";
  mem.me = { area: A.area, since: A.since, side: A.side || "", age: A.age, ...(st ? { aid: A.aid === "walker" ? "cane" : A.aid, walker: A.aid === "walker", drag: !!A.hard?.includes("drag"), fell: A.falls && A.falls !== "no" } : { pain: A.pain }) };
  if (old !== A.area) { mem.dose = {}; mem.step = st ? (A.aid === "help" || A["t-chair"] === "no" ? 1 : A.far === "more" && A["t-stand"] === "yes" && A.falls === "no" && !mem.me.drag ? 3 : 2) : A.pain <= 3 && A.since !== "a few days" && A.age < 75 && A["t-chair"] !== "no" ? 2 : 1; }
  if (A.goal && !mem.goals.some((g) => g.n === A.goal)) mem.goals = [...mem.goals, { n: A.goal, v: [] }].slice(-3);
  save(); shutQ(); pages.topic = ""; opened.plan = undefined; location.hash = "today"; draw(true); readyPage();
}
/* The clinician's program. The person writes, pastes or scans the instructions. FixIt finds the exercises, the person compares with the paper, and then FixIt follows it exactly. */
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, once: 1, twice: 2 };
// The names that clinicians write, most exact first. When a name is not here, FixIt says so. It never guesses.
const NAMES = [
  ["stairs-down", /(down|descend\w*)( the)? (stairs|steps)|stairs? (down|descent)/], ["stairs-up", /(up|climb\w*|ascend\w*)( the)? (stairs|steps)|stairs? (up|climb\w*)/],
  ["stair-calf", /calf stretch\w*.*(stair|step)/], ["stair-heel", /(heel|calf) raise\w*.*(stair|step)/], ["stair-pushup", /push ?ups?.*(stair|step)/],
  ["side-step-up", /(lateral|side) step ?ups?|step ?ups?.*side/], ["step-down", /step ?downs?/], ["step-tap", /(step|toe|foot|stair) taps?|taps?.*(step|stair)/], ["step-up", /step ?ups?/],
  ["foot-lift", /(seated|sitting).*(toe raise|toe lift|dorsiflex|foot lift|lift.*(toes|foot))|(toe raise|toe lift|dorsiflex\w*|foot lift|lift.*(toes|foot)).*(seated|sitting|chair)|ankle dorsiflex/],
  ["seat-march", /(seated|sitting|chair).*(march|knee lift|knee raise|hip flex)|(march\w*|knee lift|knee raise|hip flex\w*).*(seated|sitting|chair)/],
  ["calf-seated", /(seated|sitting|towel).*calf|calf.*(seated|sitting|towel)/], ["calf-stretch", /calf stretch|gastroc\w*|soleus|stretch.*cal(f|ves)/],
  ["ankle-pumps", /ankle pumps?|foot pumps?/], ["quad-set", /quad\w* (set|squeeze|isometric)|thigh squeeze/], ["heel-slide", /heel slides?/], ["leg-raise", /straight leg (raise|lift)|\bslrs?\b/],
  ["clamshell", /clam ?shells?|\bclams?\b/], ["side-leg-lift", /side ?lying.*(leg|hip|abduct)|(leg lift|leg raise|hip abduct\w*).*(side ?lying|lying on)/], ["bridge", /\bbridg(e|es|ing)\b/],
  ["leg-extension", /leg extension.*machine|machine.*leg extension/], ["leg-press", /leg press/], ["knee-straighten", /(long|short) arc quad\w*|\blaqs?\b|(seated|sitting).*knee ext\w*|knee ext\w*|straighten.*knee/],
  ["knee-bend-prone", /(prone|on (your|the) stomach).*(knee|hamstring)|(knee (flex\w*|bend)|hamstring curl).*(prone|stomach|lying)/], ["heel-to-bottom", /hamstring curl|(standing).*knee (flex|bend)|heel to (bottom|butt|buttocks)/],
  ["sit-stand", /sit ?(to|2) ?stands?|\bsts\b|chair (stand|rise)s?|stand(ing)? up from/], ["mini-squat", /(mini|small|partial|wall|half)? ?squats?/],
  ["hip-side", /hip abduct\w*|(leg|hip) (lift|kick|raise)?s? ?(out )?to the side|side (leg|hip) (lift|raise|kick)/], ["hip-back", /hip ext\w*|leg (lift|kick)?s? ?(to the )?back|back(ward)? (leg )?kick/],
  ["heel-raise", /(heel|calf) (raise|lift|rise)s?/], ["toe-raise", /toe (raise|lift)s?/], ["heel-toe-stand", /tandem stan\w*|heel to toe stan\w*/], ["tandem-walk", /tandem (walk|gait)\w*|heel to toe walk\w*|walk.*line/],
  ["one-leg-stand", /(single|one) leg (stan\w*|balance)|stand.*one leg/], ["weight-shift", /weight shift\w*/], ["back-walk", /(backward|retro)s? ?walk\w*|walk\w* backwards?/], ["side-step", /side ?step\w*|lateral (step|walk)\w*|side ?walk\w*/],
  ["cane-walk", /walk\w*.*\bcane|\bcane.*walk\w*|gait.*cane/], ["march", /march\w*/], ["walk", /\bwalk(ing)?\b|gait training/],
  ["pelvic-tilt", /pelvic tilts?/], ["knee-rolls", /(knee|trunk) (roll|rock)s?|(lower )?trunk rotation.*(lying|supine)|\bltrs?\b/], ["knee-to-chest", /knees? to chest/], ["cat", /cat ?(cow|camel|stretch)?\b/], ["childs-pose", /child ?s? pose/],
  ["stair-pushup", /push ?ups? on.*stairs/], ["press-up", /(prone )?press ?ups?|mckenzie|cobra/], ["bird-dog", /bird ?dogs?/], ["trunk-lean", /(trunk|seated) lean\w*/], ["spine-turn", /(trunk|spine|seated).*(rotation|turn|twist)/],
  ["chin-tuck", /chin tucks?/], ["neck-turn", /(neck|cervical|head) (rotation|turn)s?|turn\w* (your |the )?head/], ["neck-side", /ear to shoulder|(neck|cervical) (side ?bend\w*|lateral flex\w*)/], ["blade-squeeze", /(scapula\w*|shoulder blades?) (squeeze|retract\w*|set\w*|pinch\w*)/],
  ["pendulum", /pendulums?|codman/], ["wand-lift", /(wand|stick|cane|dowel).*(flex|lift|raise)/], ["wall-slide", /wall (slide|walk|crawl)s?/], ["band-out", /external rotation|band.*(turn out|rotat)/],
  ["wrist-bend", /wrist (flex\w*|ext\w*|bend|curl)/], ["fist", /\bfists?\b|(open|close).*hand|hand (open|clos)\w*/], ["elbow-bend", /elbow (flex\w*|bend|ext\w*)/], ["curl", /bicep\w* curls?/],
  ["lat-pulldown", /lat pull ?downs?|pull ?downs?/], ["seated-cable-row", /(cable|seated|machine) rows?/], ["row", /\brows?\b/], ["chest-press", /chest press/], ["press", /(overhead|shoulder) press/], ["lateral", /lateral raises?/], ["hinge", /hip hinge|deadlifts?/],
  ["belly-breath", /(belly|diaphragm\w*|deep|abdominal) breath\w*/], ["key", /turn.*key|key turn/], ["pointing", /pointing|touch.*targets?/], ["reach", /\breach(es|ing)?\b/],
];
const inRange = (v, a, b) => (v >= a && v <= b ? v : undefined);
const simple = (s) => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// What is not allowed is never an exercise. It is kept as a warning.
const CARE = /^(please )?(do not|dont|never|avoid|no|stop|precautions?|caution|warning|restrictions?|(non|partial|toe touch|full) weight ?bearing|weight ?bearing|nwb|pwb|ttwb|wbat)\b/;
function readLine(raw) {
  const q = " " + raw.toLowerCase().replace(/[’']/g, "").replace(/[-–—_](?=[a-z])/g, " ").replace(/[–—]/g, "-").replace(/×|\*/g, "x").replace(/\b[a-z]+\b/g, (w) => NUMW[w] ?? w) + " ";
  const words = ` ${simple(raw)} `, own = Object.keys(EX).filter((k) => / /.test(simple(EX[k].n)) && words.startsWith(` ${simple(EX[k].n)} `)).sort((a, b) => EX[b].n.length - EX[a].n.length).slice(0, 1).map((k) => [k])[0], hit = own || NAMES.find(([id, r]) => EX[id] && r.test(words));
  // How often in a day or a week is no number of repetitions. It stays in the note.
  const d = q.replace(/\d+\s*(-\s*\d+\s*)?(x|times?|sessions?)?\s*(\/|per|a|each|every)\s*(day|week|wk|hour)\b/g, " ").replace(/\b\d+\s*(x|times?|sessions?)\s*(daily|weekly|hourly)\b/g, " ").replace(/\d+\s*(days|weeks|pounds?|lbs?|kg|inch\w*|degrees?|feet|ft|steps)\b/g, " "), o = {}; let m;
  if ((m = d.match(/hold\w*\s*(?:for\s*|it\s*|each\s*)*(\d+)/)) || (m = d.match(/(\d+)\s*(?:-\s*\d+\s*)?(?:s|secs?|seconds?)\s*holds?\b/))) o.h = inRange(+m[1], 1, 120);
  const e = d.replace(/hold\w*\s*(?:for\s*|it\s*|each\s*)*\d+\s*(-\s*\d+\s*)?(s|secs?|seconds?)?\b/, " ").replace(/\d+\s*(-\s*\d+\s*)?(s|secs?|seconds?)\s*holds?\b/, " ");
  if ((m = e.match(/(\d+)\s*(?:-\s*\d+\s*)?(?:min|mins|minutes?)\b/))) o.t = inRange(m[1] * 60, 10, 3600); else if ((m = e.match(/(\d+)\s*(?:-\s*\d+\s*)?(?:s|secs?|seconds?)\b/))) o.t = inRange(+m[1], 3, 3600);
  if ((m = e.match(/(\d+)\s*sets?\b/))) o.s = inRange(+m[1], 1, 10);
  if ((m = e.match(/(\d+)\s*(?:-\s*\d+\s*)?(?:reps?|repetitions?|times)\b/))) o.r = inRange(+m[1], 1, 100);
  if (!o.r && !o.t && (m = e.match(/sets?\s*(?:of|x|,)?\s*(\d+)\b/))) o.r = inRange(+m[1], 1, 100);
  if ((m = e.match(/(\d+)\s*x\s*(\d+)\b(?!\s*(?:s|secs?|seconds?|mins?|minutes?)\b)/)) && !o.r) { const a = +m[1], b = +m[2], turn = a > 5 && b <= 5; o.s ??= inRange(turn ? b : a, 1, 10); o.r = inRange(turn ? a : b, 1, 100); }
  if (o.t && !o.s && ((m = e.match(/\b(\d+)\s*x\s*\d+/)) || (m = e.match(/\bx\s*(\d+)\b/)) || (m = e.match(/\b(\d+)\s*x\b/)))) o.s = inRange(+m[1], 1, 10);
  if (!o.r && !o.t && (m = e.match(/\bx\s*(\d+)\b/) || e.match(/\b(\d+)\s*x\b/))) o.r = inRange(+m[1], 1, 100);
  if (o.t && o.r) { o.h ??= o.t <= 120 ? o.t : undefined; delete o.t; } // “10 times, 5 seconds” is a hold
  if (o.r && o.h === undefined) o.h = 0;
  for (const k in o) if (o[k] === undefined) delete o[k];
  if (/\b(both|each|either|left and right|right and left|l\/r|r\/l)\b/.test(q)) o.side = 1; else if (/\b(right|rt)\b/.test(q)) Object.assign(o, { side: 1, only: "right" }); else if (/\b(left|lt)\b/.test(q)) Object.assign(o, { side: 1, only: "left" });
  return { id: hit?.[0], dose: o };
}
// A paper is a list ("Bridge 3 x 10"), or a printed sheet: a name, some sentences, and then "Repeat 10 times. Complete 3 sets."
const DOSE = /^(repeat|complete|perform|hold|duration|reps?|repetitions?|sets?|frequency|times|do \d|\d+\s*(x|sets?|reps?|repetitions?|times|secs?|seconds?|mins?|minutes?)\b)/;
const numbers = (s) => s.toLowerCase().replace(/\b[a-z]+\b/g, (w) => NUMW[w] ?? w);
function join(x, raw, d) { x.name ??= x.raw; x.raw = `${x.raw}, ${raw}`.slice(0, 260); const o = { ...d, ...x.dose }; if (o.t && o.r) { if (o.t <= 120) o.h = x.dose.h || d.h || o.t; delete o.t; } if (!x.dose.h && d.h) o.h = d.h; x.dose = o; if (o.r || o.t) { x.on = true; x.junk = false; } }
function readPaper(text) {
  const out = [], rows = String(text).split(/\n|;|•|●/), sheet1 = rows.some((r) => DOSE.test(numbers(r.trim()))); let head = null;
  for (const row of rows) {
    const no = /^\s*\d{1,2}[.)]\s+/.test(row), raw = row.replace(/^\s*(?:\d{1,2}[.)]\s+|[-*·–☐✓.]\s*)/, "").replace(/\s+/g, " ").trim(); if (raw.replace(/[^a-z0-9]/gi, "").length < 2) continue;
    if (CARE.test(simple(raw))) { out.push({ raw: raw.slice(0, 200), care: 1, dose: {}, on: true }); continue; }
    const { id, dose } = readLine(raw), has = !!(dose.r || dose.t), any = has || dose.h || dose.s, talk = !no && (/[.!?]$/.test(raw) || /^[a-z]/.test(raw) || raw.split(" ").length > 8);
    if (!no && !id && DOSE.test(numbers(raw)) && head && (any || /\b(day|daily|week)\b/i.test(raw))) { join(head, raw, dose); continue; } // the numbers of the exercise above
    if (sheet1 && talk && head && !(id && has && id !== head.id)) { if (any) join(head, raw, dose); else out.push({ raw: raw.slice(0, 200), id, dose, on: false, junk: true }); continue; } // the explanation of the exercise above
    const x = { raw: raw.slice(0, 200), id, dose, on: !!(id || has), junk: !(id || has) }; out.push(x); if (id || has || no || (!talk && !/:/.test(raw))) head = x;
  }
  return out.slice(0, 80);
}
let paper0 = null, reading = 0;
/* Reading a photo or a PDF. Everything happens on this phone or computer: the paper is never sent, and never saved. */
const lib = {}, addScript = (src) => (lib[src] ??= new Promise((ok, no) => { const x = document.createElement("script"); x.src = src; x.onload = ok; x.onerror = () => { delete lib[src]; x.remove(); no(Error("load")); }; document.head.append(x); }));
const here2 = (f) => new URL(`read/${f}`, document.baseURI).href;
async function letters(tell) { // the reader of printed letters (Tesseract, English)
  await addScript("read/tesseract.min.js"); const data = new Uint8Array(await (await fetch("read/eng.wasm")).arrayBuffer());
  return window.Tesseract.createWorker([{ code: "eng", data }], 1, { workerPath: here2("worker.min.js"), corePath: here2("").replace(/\/$/, ""), workerBlobURL: false, cacheMethod: "none", logger: (m) => m.status === "recognizing text" && tell(m.progress) });
}
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function even(c) { // shadows away: each point is compared with the paper around it
  const w = c.width, h = c.height, g = c.getContext("2d"), s = canvasOf(w / 40, h / 40), b = canvasOf(w, h); s.getContext("2d").drawImage(c, 0, 0, s.width, s.height);
  const q = s.getContext("2d").getImageData(0, 0, s.width, s.height), o = q.data.slice(); // the lightest point nearby is the paper
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) for (let k = 0; k < 3; k++) { let m = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < s.width && Y < s.height) m = Math.max(m, o[(Y * s.width + X) * 4 + k]); } q.data[(y * s.width + x) * 4 + k] = m; }
  s.getContext("2d").putImageData(q, 0, 0); const B = b.getContext("2d"); B.imageSmoothingEnabled = true; B.imageSmoothingQuality = "high"; B.drawImage(s, 0, 0, w, h);
  const P1 = g.getImageData(0, 0, w, h), a = P1.data, z = B.getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i += 4) { const v = Math.min(255, (255 * (a[i] * 0.3 + a[i + 1] * 0.6 + a[i + 2] * 0.1)) / Math.max(30, z[i] * 0.3 + z[i + 1] * 0.6 + z[i + 2] * 0.1)); a[i] = a[i + 1] = a[i + 2] = v; }
  g.putImageData(P1, 0, 0); return c;
}
async function photoCanvas(file) {
  const url = URL.createObjectURL(file); try { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(2600 / Math.max(i.naturalWidth, i.naturalHeight), Math.max(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight))), c = canvasOf(i.naturalWidth * k, i.naturalHeight * k), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(url); }
}
async function readFiles(files) {
  const my = ++reading, say1 = (t) => { if (my === reading && $("pp-msg")) $("pp-msg").textContent = t; }, alive = () => { if (my !== reading) throw Error("stopped"); }; let W = null, job = null, weak = false, out = [], pics = [], step = "";
  const late = (x, ms) => Promise.race([x, new Promise((_, no) => setTimeout(() => no(Error("late")), ms))]);
  const ocr = async (c) => { W ??= await late(letters((p) => say1(`Reading ${step}… ${Math.round(p * 100)}%`)), 60000); alive(); const r = await late(W.recognize(even(c), {}, { blocks: true, text: true }), 90000); alive(); if (r.data.confidence < 65) weak = true;
    // Spots and shadows give letters that are not there. An unclear number stays, and the person is told.
    return (r.data.blocks || []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines).map((l) => l.words.filter((w) => { if (w.confidence >= 60) return true; if (/\d/.test(w.text) && w.confidence >= 20) return (weak = true); return w.confidence >= 35 && /^[a-z]{4,}/i.test(w.text); }).map((w) => w.text).join(" ")).join("\n"); };
  const show1 = (c) => { const t = canvasOf(...(c.width > 1100 ? [1100, (c.height * 1100) / c.width] : [c.width, c.height])); t.getContext("2d").drawImage(c, 0, 0, t.width, t.height); pics.push(t.toDataURL("image/jpeg", 0.75)); };
  $("pp-in").value && out.push($("pp-in").value.trim()); $("pp-err").textContent = ""; $("pp-read").disabled = true; say1("Getting the reader ready…");
  try {
    for (const [n, f] of files.entries()) {
      step = files.length > 1 ? `paper ${n + 1} of ${files.length}` : "the paper"; if (f.size > 4e7) throw Error("big");
      if (f.type === "text/plain" || /\.txt$/i.test(f.name)) { out.push((await f.text()).trim()); continue; }
      if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { const c = await photoCanvas(f); alive(); show1(c); out.push((await ocr(c)).trim()); continue; }
      const L = await import(here2("pdf.js")); L.GlobalWorkerOptions.workerSrc = here2("pdf.worker.js"); alive();
      job = L.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false, enableXfa: false, useWasm: false, disableFontFace: true, useSystemFonts: true, useWorkerFetch: false }); const doc = await job.promise, N = Math.min(doc.numPages, 10);
      for (let p = 1; p <= N; p++) {
        alive(); step = N > 1 ? `page ${p} of ${N}` : "the paper"; say1(`Reading ${step}…`); const pg = await doc.getPage(p), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2200 / Math.max(v0.width, v0.height) }), c = canvasOf(v.width, v.height);
        await pg.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: v, background: "#fff" }).promise; alive(); show1(c);
        const t = (await pg.getTextContent()).items.map((x) => (typeof x.str === "string" ? x.str + (x.hasEOL ? "\n" : "") : "")).join("").trim(); out.push(t.replace(/\s/g, "").length > 25 ? t : (await ocr(c)).trim());
      }
      if (doc.numPages > N) weak = true; await job.destroy(); job = null;
    }
    alive(); const text = out.filter(Boolean).join("\n").replace(/\n{2,}/g, "\n").slice(0, 8000); if (text.replace(/[^a-z]/gi, "").length < 4) throw Error("empty");
    paper0 = { ...paper0, text, pics: [...(paper0?.pics || []), ...pics].slice(-12), weak1: weak || paper0?.weak1 }; paper0.L = readPaper(text); if (paper0.L.some((x) => x.on)) paperCheck(); else { paperPage(); $("pp-err").textContent = "I read the paper, but I found no exercise in it. Look at the text, and correct it."; }
  } catch (e) { if (my === reading && $("pp-msg")) { say1(""); $("pp-err").textContent = { password: "This PDF is locked. Take a photo of the paper.", big: "This file is too big. Take a photo of the paper." }[/password/i.test(e.name + e.message) ? "password" : e.message] || "I could not read it. Take a new photo: good light, the paper flat, and close. Or write the exercises."; } }
  finally { if ($("pp-read") && my === reading) $("pp-read").disabled = false; W?.terminate(); job?.destroy().catch(() => {}); }
}
const clean = (raw) => cap(raw.replace(/\s*[-:,(]?\s*\b\d.*$/, "").trim().slice(0, 60) || raw.slice(0, 60));
const fromPaper = (x) => { const e = EX[x.id] || {}, d = x.dose, it = { ...(x.id ? { id: x.id } : { name: clean(x.name || x.raw) }), ...d, note: x.raw.slice(0, 160) }; if (d.t) it.r = 0; else if (d.r) it.t = 0; else if (e.t) { it.t = e.t; it.r = 0; } else it.r = e.r || 10; it.s ??= 1; if (!it.t) it.h ??= e.h || 0; else it.h = 0; it.side ??= e.side ? 1 : 0; return it; };
const askSide = () => !mem.me?.side && !mem.weak;
function paperPage() {
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Your clinician’s program</h2><p>Give me the paper. I read it, and you check it. FixIt follows it exactly, and never changes it.</p><div class="row"><label class="go filebtn">Take a photo<input type="file" data-paper accept="image/*" capture="environment"></label><label class="plain filebtn">Choose photos or a PDF<input type="file" data-paper multiple accept="image/*,application/pdf,.pdf,text/plain"></label></div><p id="pp-msg" class="note" role="status">Printed English. The paper is read on this device. It is not sent to anybody.</p><p class="err" id="pp-err" role="alert"></p><label class="field">Or write it: one exercise on each line, with the numbers<textarea id="pp-in" rows="6" maxlength="8000" placeholder="Sit to stand, 3 sets of 10&#10;Heel raises 2 x 15&#10;Calf stretch, hold 30 seconds">${esc(paper0?.text || "")}</textarea></label><div class="row"><button class="go" id="pp-read">Find my exercises</button><button class="plain" id="add">Choose from the list</button></div></div>`);
}
function paperCheck() {
  const card = (x, i) => { if (x.care) return `<div class="item flat pp${x.on ? "" : " off"}"><span><b>${esc(x.raw)}</b><small>A warning. You see it before every session.</small><span class="chips"><button data-pp="${i}">${x.on ? "Take away" : "Keep it"}</button></span></span></div>`; const it = fromPaper(x), l = line(it), no = !(x.dose.r || x.dose.t); return `<div class="item flat pp${x.on ? "" : " off"}">${x.id ? `<img src="${pic(x.id)}" alt="">` : ""}<span><b>${esc(l.name)}</b><small>The paper says: “${esc(x.raw)}”</small><small>${x.on ? `<b>${amount(l)}</b>${no ? " This number is not on your paper. Ask your clinician." : ""}` : "Not in your program"}${x.on && !x.id ? " No video for this one." : ""}</small><span class="chips"><button data-pp="${i}">${x.on ? "Take away" : "Put it in"}</button>${x.id && x.on ? `<button data-ppno="${i}">Wrong video</button>` : ""}</span></span></div>`; };
  const L = paper0.L, n = L.filter((x) => x.on && !x.care).length, back = mem.own.length;
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Compare with the paper</h2><p>Look at every line and every number. Take away what is not right.</p>${paper0.weak1 ? `<div class="box"><p><b>The paper was hard to read.</b> Compare every number.</p></div>` : ""}${paper0.pics?.length ? `<details class="fold"><summary><h3>See my paper</h3></summary><div class="in2">${paper0.pics.map((p) => `<img class="pp-pic" src="${p}" alt="Your paper">`).join("")}</div></details>` : ""}<div>${L.map((x, i) => (x.junk ? "" : card(x, i))).join("")}</div>${L.some((x) => x.junk) ? `<details class="fold"><summary><h3>Lines that I did not use</h3><small>${L.filter((x) => x.junk).length}</small></summary><div class="in2">${L.map((x, i) => (x.junk ? card(x, i) : "")).join("")}</div></details>` : ""}
    ${askSide() ? `<h3>Which side is weak or sore?</h3><div class="chips">${[["right", "Right"], ["left", "Left"], ["none", "None, or both"]].map(([k, x]) => `<button data-weak="${k}" aria-pressed="${paper0.weak === k}">${x}</button>`).join("")}</div>` : ""}
    <label class="field">Who gave it to you? If you like<input id="pp-who" maxlength="60" autocomplete="off" value="${esc(paper0.who ?? mem.from?.n ?? "")}"></label>
    <div class="row"><button class="go" id="pp-ok" ${n ? "" : "disabled"}>${back ? "Replace my old program" : "It is the same as the paper"}</button>${back ? `<button class="plain" id="pp-plus" ${n ? "" : "disabled"}>Add to my program</button>` : ""}<button class="plain" id="pp-back">Change the text</button></div></div>`);
}
function paperSave(plus) {
  const L = paper0.L.filter((x) => x.on && !x.care).map(fromPaper), care = paper0.L.filter((x) => x.on && x.care).map((x) => x.raw); if (!L.length) return;
  mem.own = plus ? [...mem.own, ...L] : L; mem.from = { n: $("pp-who").value.trim(), at: Date.now(), care: [...new Set([...(plus && mem.from?.care || []), ...care])] }; if (paper0.weak && paper0.weak !== "none") mem.weak = paper0.weak;
  mem.mode = "own"; mem.rest = 0; paper0 = null; save(); sheet.close(); location.hash = "plan"; draw(true);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return; const id = b.id, d = b.dataset, keep = () => { if ($("pp-who")) paper0.who = $("pp-who").value; const y = sheet.scrollTop; paperCheck(); sheet.scrollTop = y; };
  if (id === "pp-read") { const text = $("pp-in").value, L = readPaper(text); if (!L.length) { $("pp-err").textContent = "Write at least one exercise."; return $("pp-in").focus(); } paper0 = { ...paper0, text, L }; paperCheck(); }
  else if (id === "paper") paperPage(); else if (id === "pp-back") { paper0.who = $("pp-who").value; paperPage(); }
  else if (d.pp) { const x = paper0.L[d.pp]; x.on = !x.on; keep(); } else if (d.ppno) { paper0.L[d.ppno].id = undefined; keep(); } else if (d.weak) { paper0.weak = d.weak; keep(); }
  else if (id === "pp-ok" || id === "pp-plus") paperSave(id === "pp-plus");
});
document.addEventListener("change", (e) => { const x = e.target; if (x.dataset.paper === undefined || !x.files.length) return; const f = [...x.files]; x.value = ""; readFiles(f); });
sheet.addEventListener("close", () => { reading++; });
/* The numbers of the body, before every session: blood pressure, pulse, oxygen. With a number outside the limits, nothing starts. */
// The careful limits at rest. Pulse 50 to 120, and oxygen from 90: vital sign guide for physical therapists. Blood pressure 180/110: PMC7641036. A clinician can set other limits.
const LIM = { sHi: 180, dHi: 110, sLo: 90, pHi: 120, pLo: 50, oLo: 90 }, LIMN = { sHi: ["Blood pressure, upper number: stop from", 120, 200], dHi: ["Blood pressure, lower number: stop from", 80, 120], sLo: ["Blood pressure, upper number: stop below", 70, 120], pHi: ["Pulse: stop above", 80, 140], pLo: ["Pulse: stop below", 35, 70], oLo: ["Oxygen: stop below", 80, 97] };
const limits = () => ({ ...LIM, ...(mem.lim?.v || {}) }), vits = () => (mem.vit ??= []), lastVit = () => vits().at(-1);
function judge(r) {
  const l = limits(), o = [];
  if (r.s >= l.sHi || r.d >= l.dHi) o.push(`Your blood pressure is high: ${r.s}/${r.d}.`); else if (r.s && r.s < l.sLo) o.push(`Your blood pressure is low: ${r.s}/${r.d}.`);
  if (r.p > l.pHi) o.push(`Your pulse is fast: ${r.p}.`); else if (r.p && r.p < l.pLo) o.push(`Your pulse is slow: ${r.p}.`);
  if (r.o && r.o < l.oLo) o.push(`Your oxygen is low: ${r.o}%.`); if (r.w) o.push("Your watch gave a warning about your heart."); return o;
}
const blocked = () => !!lastVit()?.bad.length, vitText = (r) => [r.s && `${r.s}/${r.d}`, r.p && `pulse ${r.p}`, r.o && `oxygen ${r.o}%`, r.w && "watch warning"].filter(Boolean).join(", ");
// Two bad measurements on one day: no training until tomorrow
const closed = () => { const V = vits().slice(-2); return V.length === 2 && V.every((x) => x.bad.length && day(x.at) === today()); };
const SIGNS = "Chest pain, short of breath, back pain, a face that hangs, newly numb or weaker, or new trouble seeing or speaking";
let linkBand = null;
function vitals() { // true: the session waits
  const r = lastVit(); if (P.vit || (r && !r.bad.length && Date.now() - r.at < 18e5)) return false;
  if (blocked()) vitBad(r); else vitForm(); return true;
}
function vitForm() {
  const f = (k, n, a, b, ph) => `<label>${n}<input id="v-${k}" type="number" inputmode="numeric" min="${a}" max="${b}" placeholder="${ph}" autocomplete="off"></label>`;
  show(`<h2>First, your numbers</h2><p>Sit and rest for five minutes. Then read them from your watch, band or arm cuff.</p><div class="vit"><fieldset><legend>Blood pressure</legend>${f("s", "Upper", 50, 260, "120")}${f("d", "Lower", 30, 160, "80")}</fieldset><fieldset>${f("p", "Pulse", 25, 230, "70")}${f("o", "Oxygen %", 50, 100, "97")}</fieldset></div><div id="v-home"></div><p id="v-msg" class="note" role="status"></p>${navigator.bluetooth && own1() ? '<button class="plain dark" id="v-band">Take the pulse from my band</button>' : ""}<label class="vcheck"><input type="checkbox" id="v-w"><span>My watch warned me about my heart today</span></label><p class="err" id="v-err" role="alert"></p><div class="big"><button class="go" id="v-ok">Check my numbers</button></div><div class="row" ${center}>${blocked() ? "" : '<button class="plain dark" id="v-skip">I cannot measure today</button>'}<button class="plain dark" id="leave">Not now</button></div>`); say("vit");
  atHome().then((y) => { if (!y || !$("v-home")) return; $("v-home").innerHTML = '<button class="plain dark" id="v-sync">Read my band</button>'; if (mem.band) bandSync(); });
}
function vitBad(r) {
  const hi = r.s > 180 || r.d > 120, two = closed();
  show(`<h2>We do not train now</h2><p class="vbad">${r.bad.map(esc).join("<br>")}</p><div class="box red"><p><b>Call 911 now</b> with one of these: ${SIGNS.toLowerCase()}.${hi ? " With a blood pressure this high, do not wait." : ""}</p></div><p>${two ? "The second measurement is not good either. No exercise today. <b>Please call your physician today.</b>" : "Sit down and rest for five minutes. Then measure again. If it is the same, <b>please call your physician today.</b>"}</p><p>${two ? "FixIt opens again tomorrow, with good numbers." : "FixIt starts again when your numbers are back inside the limits."}</p><div class="row" ${center}>${two ? "" : '<button class="go" id="v-again">Measure again</button>'}<button class="${two ? "go" : "plain dark"}" id="leave">Close</button></div>`); say("vitbad");
}
const vitBox = () => { const r = lastVit(); return blocked() ? `<section class="box red"><h2>No training now</h2><p>${r.bad.map(esc).join(" ")} ${closed() ? "The second measurement was not good either. No exercise today. <b>Please call your physician today.</b>" : "Rest for five minutes and measure again. If it stays, call your physician today."}</p></section>` : ""; };
const vitPart = () => { const V = vits(), l = limits(), B = V.filter((x) => x.s).slice(-20); return `<section class="sec"><h2>Blood pressure, pulse, oxygen</h2>${V.length ? `${B.length > 1 ? `<p class="note">Upper blood pressure number, the newest on the right</p>${trend(B.map((x) => x.s))}` : ""}<ul>${V.slice(-7).reverse().map((x) => `<li>${date(x.at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}: <b>${vitText(x)}</b>${x.bad.length ? " · not started" : ""}</li>`).join("")}</ul>` : "<p>Before every session I ask for your numbers. You find them here.</p>"}<p class="note">I do not start with blood pressure from ${l.sHi}/${l.dHi} or below ${l.sLo}, pulse above ${l.pHi} or below ${l.pLo}, oxygen below ${l.oLo}%. ${mem.lim ? `Limits from your clinician, put in on ${date(mem.lim.at, { day: "numeric", month: "long", year: "numeric" })}.` : "These are general limits for adults at rest. Ask your physician for yours."}</p><div class="row noprint"><button class="plain" id="lim">Limits from my clinician</button></div></section>`; };
const limPage = () => { const l = limits(); open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Limits from your clinician</h2><p>Change these numbers only when your clinician gave you others.</p>${Object.entries(LIMN).map(([k, [n, a, b]]) => `<label class="field">${n}<input type="number" inputmode="numeric" data-lim="${k}" min="${a}" max="${b}" value="${l[k]}"></label>`).join("")}<label class="field check"><input type="checkbox" id="lim-yes"><span>My clinician gave me these numbers</span></label><p class="err" id="lim-err" role="alert"></p><div class="row"><button class="go" id="lim-ok">Save</button>${mem.lim ? '<button class="plain" id="lim-no">Back to the general limits</button>' : ""}</div></div>`); };
/* Health1 / G-Band: the Ready2Ware app on the iPhone reads the band and sends it to the FixIt server (/api/r2w). It works only where FixIt runs on that server. */
let home = null; // null: not asked yet
const own1 = () => !window.claude?.use && /^http/.test(location.protocol);
async function atHome() { if (home === null) { home = false; if (own1()) try { const r = await fetch("/api/r2w/readings?seen=x", { cache: "no-store" }); home = [200, 204, 304].includes(r.status) || (r.status === 401 && !r.headers.get("www-authenticate")); } catch {} } return home; }
const when = (at) => { const t = Date.parse(at.length === 10 ? `${at}T00:00:00` : at.replace(" ", "T").replace(/ ([+-]\d\d)(\d\d)$/, "$1:$2")); return t <= Date.now() + 6e4 ? t : 0; };
function newest(rows) { // only what the band measured in the last 30 minutes
  const got = {}, names = { "Heart rate": "p", "Blood oxygen": "o", Oxygen: "o", "Blood pressure estimate": "bp", "Blood pressure": "bp" };
  for (const r of rows) { const k = r?.section === "Health" && names[r.metric], t = k && when(String(r.at)); if (!k || !t || Date.now() - t > 18e5 || got[k]?.t >= t) continue; const n = String(r.value).match(/\d+(\.\d+)?/g)?.map(Number); if (n && (k !== "bp" || n[1])) got[k] = { t, n }; }
  return got;
}
async function bandSync() {
  const msg = (t, h = "") => { if ($("v-msg")) { $("v-msg").textContent = t; if (h) $("v-msg").insertAdjacentHTML("beforeend", h); } }, b = $("v-sync"); if (b) b.disabled = true; msg("Reading your band…");
  const help = "On your iPhone, open Ready2Ware. Tap Read band, then Connect FixIt, and Enable sync."; let asked = false, seen = "";
  try {
    for (let i = 0; i < 16 && $("v-msg"); i++) {
      const r = await fetch(`/api/r2w/readings?seen=${seen}`, { cache: "no-store" });
      if (r.status === 401) return msg("Sign in first, with the account of your band. ", `<a href="/auth/signin?return_to=${encodeURIComponent(location.pathname)}">Sign in</a>`);
      if (r.status === 200) { seen = r.headers.get("x-revision") || ""; const g = newest(await r.json()); if (!$("v-msg")) return;
        if (Object.keys(g).length) { if (g.bp) { $("v-s").value = Math.round(g.bp.n[0]); $("v-d").value = Math.round(g.bp.n[1]); } if (g.p) $("v-p").value = Math.round(g.p.n[0]); if (g.o) $("v-o").value = Math.round(g.o.n[0]); mem.band = true; save(); return msg(`From your band, ${new Date(Math.min(...Object.values(g).map((x) => x.t))).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. ${g.bp ? "Its blood pressure is an estimate. An arm cuff is better: write its numbers here if you have one." : "Blood pressure is missing. Use an arm cuff if you have one."}`); } }
      if (!asked) { asked = true; const q = await fetch("/api/r2w/request", { method: "POST", cache: "no-store" }); if (q.status === 409) return msg(help); if (q.status !== 202) throw 0; }
      msg("Measure on your band, and keep Ready2Ware open on the iPhone. I am waiting for new numbers…"); await new Promise((ok) => setTimeout(ok, 5000));
    }
    msg("No new numbers came. Open Ready2Ware and tap Read band, or write the numbers here.");
  } catch { msg("I cannot reach your band now. Write the numbers here."); } finally { if (b?.isConnected) b.disabled = false; }
}
async function bandPulse() { // the standard Bluetooth heart rate service: chest straps, arm bands, and watches that send their pulse
  const msg = (t) => { if ($("v-err")) $("v-err").textContent = t; };
  try {
    const dev = linkBand || (await navigator.bluetooth.requestDevice({ filters: [{ services: ["heart_rate"] }] })); linkBand = dev; msg("Sit still. I listen to your band…");
    const c = await (await (await dev.gatt.connect()).getPrimaryService("heart_rate")).getCharacteristic("heart_rate_measurement"), seen = [];
    c.addEventListener("characteristicvaluechanged", (e) => { const v = e.target.value, n = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1); if (n > 25 && n < 240) seen.push(n); if (seen.length === 10) { const m = [...seen].sort((a, b) => a - b)[5]; if ($("v-p")) $("v-p").value = m; msg(""); try { dev.gatt.disconnect(); } catch {} } }); await c.startNotifications();
  } catch (e) { linkBand = null; msg(e.name === "NotFoundError" ? "No band was chosen." : "I cannot connect here. Write the pulse that you see on your watch or band."); }
}
document.addEventListener("click", (e) => {
  const id = e.target.closest("button")?.id; if (!id) return;
  if (id === "v-ok") {
    const g = (k) => { const x = $("v-" + k); return x.value === "" ? 0 : +x.value; }, r = { at: Date.now(), s: g("s"), d: g("d"), p: g("p"), o: g("o"), w: $("v-w").checked ? 1 : 0 }, no = (t) => { $("v-err").textContent = t; };
    if (!r.s && !r.d && !r.p && !r.o && !r.w) return no("Write at least one number."); if (!r.s !== !r.d) return no("Blood pressure has two numbers. Write both.");
    if ((r.s && (r.s < 50 || r.s > 260 || r.d < 30 || r.d > 160 || r.d >= r.s)) || (r.p && (r.p < 25 || r.p > 230)) || (r.o && (r.o < 50 || r.o > 100))) return no("One number cannot be right. Please look again.");
    // After a bad number, the same thing has to be measured again
    const b = blocked() ? lastVit() : null; if (b && ((b.s && !r.s) || (b.p && !r.p) || (b.o && !r.o))) return no(`Measure the same things again: ${[b.s && "blood pressure", b.p && "pulse", b.o && "oxygen"].filter(Boolean).join(", ")}.`);
    r.bad = judge(r); mem.vit = [...vits(), r].slice(-200); save(); if (r.bad.length) { hush(); vitBad(r); } else { P.vit = 1; first(); }
  } else if (id === "v-skip" && !blocked()) { P.vit = 1; first(); } else if (id === "v-again") vitForm(); else if (id === "v-band") bandPulse(); else if (id === "v-sync") bandSync(); else if (id === "lim") limPage();
  else if (id === "lim-no") { delete mem.lim; save(); sheet.close(); draw(); }
  else if (id === "lim-ok") { const v = {}, no = (t) => { $("lim-err").textContent = t; }; if (!$("lim-yes").checked) return no("Only numbers from your clinician. Please confirm."); for (const x of sheet.querySelectorAll("[data-lim]")) { const [n, a, b] = LIMN[x.dataset.lim], y = +x.value; if (!(y >= a && y <= b)) return no(`${n}: between ${a} and ${b}.`); v[x.dataset.lim] = y; } mem.lim = { v, at: Date.now() }; save(); sheet.close(); draw(); }
});

/* Health readings: see them any time, add one any time, not only before a session */
function hrBox(short) {
  const V = vits().slice(short ? -1 : -14).reverse();
  const row = (r) => `<p><b>${vitText(r)}</b><br><small>${date(r.at, { weekday: "short", day: "numeric", month: "short" })}, ${new Date(r.at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}${r.bad.length ? ". Outside the limits" : ""}</small></p>`;
  return `<section class="sec" data-flat><h2>Health readings</h2>${V.length ? V.map(row).join("") : '<p class="note">No reading yet. Blood pressure, pulse and oxygen from your watch, band or arm cuff.</p>'}<div class="row"><button class="plain" id="hr-add">Add a reading</button></div></section>`;
}
function hrSheet() {
  const f = (k, n, a, b, ph) => `<label class="field">${n}<input id="v-${k}" type="number" inputmode="numeric" min="${a}" max="${b}" placeholder="${ph}" autocomplete="off"></label>`;
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Add a reading</h2><p class="note">Sit and rest for five minutes first.</p>${f("s", "Blood pressure, upper", 50, 260, "120")}${f("d", "Blood pressure, lower", 30, 160, "80")}${f("p", "Pulse", 25, 230, "70")}${f("o", "Oxygen %", 50, 100, "97")}<label class="vcheck"><input type="checkbox" id="v-w"><span>My watch warned me about my heart today</span></label><div id="v-home"></div><p id="v-msg" class="note" role="status"></p>${navigator.bluetooth && own1() ? '<button class="plain" id="v-band">Take the pulse from my band</button>' : ""}<p class="err" id="v-err" role="alert"></p><div class="row"><button class="go" id="hr-save">Save</button></div></div>`);
  atHome().then((y) => { if (y && $("v-home")) $("v-home").innerHTML = '<button class="plain" id="v-sync">Read my band</button>'; });
}
document.addEventListener("click", (e) => {
  const id = e.target.closest("button")?.id; if (id === "hr-add") return hrSheet(); if (id !== "hr-save") return;
  const g = (k) => { const x = $("v-" + k); return x.value === "" ? 0 : +x.value; }, r = { at: Date.now(), s: g("s"), d: g("d"), p: g("p"), o: g("o"), w: $("v-w").checked ? 1 : 0 }, no = (t) => { $("v-err").textContent = t; };
  if (!r.s && !r.d && !r.p && !r.o && !r.w) return no("Write at least one number."); if (!r.s !== !r.d) return no("Blood pressure has two numbers. Write both.");
  if ((r.s && (r.s < 50 || r.s > 260 || r.d < 30 || r.d > 160 || r.d >= r.s)) || (r.p && (r.p < 25 || r.p > 230)) || (r.o && (r.o < 50 || r.o > 100))) return no("One number cannot be right. Please look again.");
  const b = blocked() ? lastVit() : null; if (b && ((b.s && !r.s) || (b.p && !r.p) || (b.o && !r.o))) return no("Measure the same things again as last time.");
  r.bad = judge(r); mem.vit = [...vits(), r].slice(-200); save(); draw();
  if (!r.bad.length) return sheet.close();
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Do not train now</h2><div class="box red"><ul>${r.bad.map((x) => `<li>${x}</li>`).join("")}</ul></div><p>Rest, and speak with your doctor. If you have chest pain, are short of breath, or feel newly weak, call your emergency number.</p></div>`);
});
/* Help: a loud alarm for the people in the house, and big buttons to call. And how to turn on Fall Detection on the watch: the watch calls by itself, this page cannot. */
const sos = () => mem.sos || {}, digits = (s) => String(s || "").replace(/[^\d+]/g, ""), needSos = () => !mem.sos && (brain() || mem.me?.area === "balance" || (mem.story?.falls && mem.story.falls !== "no"));
let siren = null;
function alarm(on) {
  if (siren) { try { siren.o.stop(); siren.g.disconnect(); } catch {} siren = null; } if ($("sos-quiet")) $("sos-quiet").textContent = on ? "Stop the sound" : "Loud sound"; if (!on) return;
  wake(); if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = "square"; g.gain.value = 0.55; for (let i = 0; i < 240; i++) o.frequency.setValueAtTime(i % 2 ? 760 : 1040, t + i * 0.5); o.connect(g).connect(ac.destination); o.start(); o.stop(t + 120); siren = { o, g }; o.onended = () => { if (siren?.o === o) alarm(false); };
}
const callRow = () => { const s = sos(), n = digits(s.no) || "911", t = digits(s.tel); return `<a class="call red1" href="tel:${n}">Call ${n}<small>emergency</small></a>${t ? `<a class="call" href="tel:${t}">Call ${esc(s.n || "my helper")}<small>${esc(s.tel)}</small></a><a class="call" href="sms:${t}?&body=${encodeURIComponent("I need help now. Please come or call me.")}">Send a message to ${esc(s.n || "my helper")}</a>` : ""}`; };
const helpBody = () => `<h2>Call for help</h2><p>Nobody is called before you touch a button.</p><div class="calls">${callRow()}</div><p class="note">If a button does not open the phone, dial the number that you see. On an iPhone or a watch you can also say: “Hey Siri, call ${digits(sos().no) || "911"}”.</p><div class="box red"><p><b>Did you fall?</b> Do not get up fast. <b>Call ${digits(sos().no) || "911"}</b> if you hit your head, have strong pain, cannot move something, feel confused, or cannot get up.</p></div><div class="row" ${center}><button class="plain dark" id="sos-quiet">Stop the sound</button>`;
function helpNow() {
  if (P) { P.held = true; movie.pause(); hush(); clearTimeout(P.wait); player.classList.add("held"); if (!P.sos) { P.sos = 1; mem.helps = [...(mem.helps || []), Date.now()].slice(-50); save(); } show(`${helpBody()}<button class="plain dark" id="sos-ok">I am OK, stop for today</button></div>`); }
  else open(`<div class="bd sosbd" style="padding-top:1.6rem">${shut}${helpBody()}</div></div>`);
  alarm(true);
}
function sosPage() {
  const s = sos(); open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>If you fall</h2><p>Let us get ready once. Then help is one touch away.</p>
    <h3>1. Who comes to help?</h3><label class="field">Name<input id="sos-n" maxlength="30" autocomplete="off" value="${esc(s.n || "")}"></label><label class="field">Phone number<input id="sos-tel" type="tel" maxlength="24" autocomplete="off" value="${esc(s.tel || "")}"></label><label class="field">Emergency number<input id="sos-no" type="tel" maxlength="8" value="${esc(s.no || "911")}"></label>
    <h3>2. The watch calls by itself</h3><p>An Apple Watch (Series 4 or later, SE or Ultra) can feel a hard fall. If you do not move for about a minute, it calls the emergency number, and tells your emergency contacts where you are. FixIt cannot do this: it is the watch.</p><ol><li>On the iPhone, open the <b>Watch</b> app, and tap <b>My Watch</b>.</li><li>Tap <b>Emergency SOS</b>. Turn on <b>Fall Detection</b>, and choose <b>Always on</b>.</li><li>In the <b>Health</b> app, open <b>Medical ID</b>, and add your emergency contact.</li><li>Wear the watch in every session, and keep the phone near you.</li></ol><p class="note">The watch does not feel every fall. A slow fall, or sliding from a chair, can be missed. So somebody should still be near you. <a href="https://support.apple.com/en-us/108896">How it works, from Apple</a></p>
    <label class="field check"><input type="checkbox" id="sos-w" ${s.watch ? "checked" : ""}><span>Fall Detection is on, and I wear the watch</span></label><p class="err" id="sos-err" role="alert"></p><div class="row"><button class="go" id="sos-save">Save</button><button class="plain" id="sos-try">Try the Help button</button></div></div>`);
}
const sosBox = () => (needSos() ? `<section class="box"><h2>If you fall</h2><p>Let us get ready once: who to call, and how the watch can call by itself.</p><div class="row"><button class="plain" data-sos>Get ready</button></div></section>` : "");
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return; const id = b.id;
  if (id === "sos") helpNow(); else if (id === "sos-try") { if (sosSave()) helpNow(); } else if (b.dataset.sos !== undefined) sosPage();
  else if (id === "sos-quiet") alarm(!siren); else if (id === "sos-ok") { alarm(false); leave(); }
  else if (id === "sos-save" && sosSave()) { sheet.close(); draw(); }
});
function sosSave() { const t = $("sos-tel").value.trim(), n = digits($("sos-no").value); if (t && digits(t).length < 7) { $("sos-err").textContent = "This phone number is too short."; $("sos-tel").focus(); return false; } if (n.length < 2) { $("sos-err").textContent = "Write the emergency number."; return false; } mem.sos = { n: $("sos-n").value.trim(), tel: t, no: n, watch: $("sos-w").checked ? 1 : 0 }; save(); return true; }
sheet.addEventListener("close", () => alarm(false));
/* The clinician version: make a program, send a link. The program travels inside the link; nothing goes to a server. */
const RXHOME = "https://fixit.vitaponte.com/recovery/index.html", RXKEY = "fixit-rx";
let RX = { by: "", care: "", items: [] };
try { const o = JSON.parse(localStorage.getItem(RXKEY)); if (o?.items) RX = { by: String(o.by || ""), care: String(o.care || ""), items: o.items }; } catch {}
const rxKeep = () => { try { localStorage.setItem(RXKEY, JSON.stringify(RX)); } catch {} };
const rxClean = (o) => { // a program that comes from outside: only known fields, only sensible numbers
  const num = (x, max) => Math.max(0, Math.min(max, Math.round(+x || 0))), txt = (x, n) => String(x ?? "").slice(0, n);
  const items = (Array.isArray(o?.items) ? o.items : []).slice(0, 30).map((x) => {
    const e = EX[x?.id]; if (!e) return null;
    const only = x.only === "right" || x.only === "left" ? x.only : "";
    return { id: x.id, r: num(x.r, 100), s: Math.max(1, num(x.s, 10)), h: num(x.h, 120), t: num(x.t, 3600), side: e.side ? 1 : 0, only, note: txt(x.note, 160) };
  }).filter((x) => x && (x.r || x.t));
  return { by: txt(o?.by, 60).trim(), care: (Array.isArray(o?.care) ? o.care : []).slice(0, 8).map((x) => txt(x, 160).trim()).filter(Boolean), items };
};
const rxLink = () => { const o = rxClean({ by: RX.by, care: RX.care.split("\n"), items: RX.items }); return RXHOME + "#rx=" + btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const rxRead = (s) => rxClean(JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))));
// Ready-made plans: starting points only. The clinician reads, changes and decides.
const RXSTOP = "Stop if you feel chest pain, dizziness, new pain or new weakness.", RXHOLD = "Stand next to a counter or a rail you can hold.";
const RXPLANS = [
  ["In bed or chair, gentle", "belly-breath ankle-pumps quad-set heel-slide seat-march", []],
  ["Leg strength, sitting and lying", "ankle-pumps quad-set heel-slide knee-straighten seat-march bridge", []],
  ["Foot that drags, and walking", "foot-lift toe-raise heel-raise calf-seated step-tap walk", [RXHOLD]],
  ["Standing up and balance", "sit-stand weight-shift heel-raise side-step march heel-toe-stand", [RXHOLD, "Have someone near you for balance work."]],
  ["Hips and walking", "bridge clamshell hip-side hip-back sit-stand walk", [RXHOLD]],
  ["Stairs", "heel-raise step-tap step-up step-down stairs-up stairs-down", ["Hold the rail. Have someone with you on the stairs."]],
  ["Strength and balance for older adults", "sit-stand mini-squat heel-raise toe-raise side-step tandem-walk walk", [RXHOLD]],
  ["Arm and hand", "blade-squeeze elbow-bend wrist-bend fist reach key", []],
  ["Shoulder", "pendulum wand-lift wall-slide blade-squeeze", []],
  ["Knee", "quad-set heel-slide leg-raise knee-straighten mini-squat", []],
  ["Low back", "belly-breath pelvic-tilt knee-rolls knee-to-chest cat bird-dog", []],
  ["Neck", "chin-tuck neck-turn neck-side blade-squeeze", []],
];
const rxItem = (id) => { const e = EX[id]; return { id, r: e.r || 0, s: e.s || 1, h: e.h || 0, t: e.r ? 0 : e.t || 30, side: e.side ? 1 : 0, only: "", note: "" }; };
let RXMINE = []; try { const o = JSON.parse(localStorage.getItem("fixit-rx-plans")); if (Array.isArray(o)) RXMINE = o; } catch {}
const rxKeepMine = () => { try { localStorage.setItem("fixit-rx-plans", JSON.stringify(RXMINE)); } catch {} };
const rxRow = (k, i, name, n) => `<button class="item" data-rx="${k}" data-i="${i}"><span><b>${esc(name)}</b><small>${n} exercises</small></span><i aria-hidden="true">›</i></button>`;
function rxShow(kind, i) { // look at a ready plan before using it
  const p = kind === "mine" ? RXMINE[i] : RXPLANS[i]; if (!p) return;
  const items = kind === "mine" ? rxClean({ items: p.items }).items : p[1].split(" ").filter((id) => EX[id]).map(rxItem);
  rxSheet(`<h2>${esc(kind === "mine" ? p.name : p[0])}</h2><ul>${items.map((x) => `<li>${esc(EX[x.id].n)}: ${amount(line(x))}</li>`).join("")}</ul>${RX.items.length ? '<p class="note">It replaces the program you are making now.</p>' : ""}<div class="row"><button class="go" data-rx="load" data-kind="${kind}" data-i="${i}">Use and change it</button>${kind === "mine" ? `<button class="plain" data-rx="drop" data-i="${i}">Delete this plan</button>` : ""}</div>`);
}
pages.clinician = () => `<header class="head"><h1>${PT ? `Plan for ${esc(PT.name)}` : "Plans"}</h1><p>Pick a ready plan, change it, send it to your patient.</p></header><div class="wrap">
  ${server ? `<div class="row">${server.signedIn ? '<button class="plain" data-vc="start">Video call with a patient</button>' : '<button class="plain" id="acct">Sign in for video calls</button>'}</div>` : ""}
  <section class="sec" data-flat><h2>1. Start from a ready plan</h2><p class="note">Starting points only. Check each exercise and dose for your patient.</p>${RXMINE.length ? `<h3>My plans</h3><div>${RXMINE.map((p, i) => rxRow("mine", i, p.name, p.items.length)).join("")}</div><h3>Ready plans</h3>` : ""}<div>${RXPLANS.map((p, i) => rxRow("ready", i, p[0], p[1].split(" ").length)).join("")}</div></section>
  <section class="sec" data-flat id="rx-prog"><h2>2. Change it</h2><p class="note">${RX.items.length ? "Touch an exercise to change sets, repetitions, side or note, or to take it away." : "No exercise yet. Pick a ready plan, or add your own."}</p><div>${RX.items.map((it, i) => `<button class="item" data-rx="edit" data-i="${i}"><img loading="lazy" src="${pic(it.id)}" alt=""><span><b>${esc(EX[it.id].n)}</b><small>${amount(line(it))}${it.note ? `<br>${esc(it.note)}` : ""}</small></span><i aria-hidden="true">›</i></button>`).join("")}</div>
  <div class="row"><button class="go" data-rx="pick">Add exercises</button>${RX.items.length ? '<button class="plain" data-rx="keep">Save as my plan</button>' : ""}</div><label class="field">Your name, as the patient knows you<input data-rxf="by" maxlength="60" value="${esc(RX.by)}"></label><label class="field">Warnings, one per line<textarea data-rxf="care" rows="4" maxlength="900">${esc(RX.care)}</textarea></label></section>
  <section class="sec" data-flat><h2>3. Send it</h2>${PT ? `<p class="note">It arrives in the patient’s FixIt. Nothing changes until they accept it.</p><div class="row"><button class="go" data-rx="push" ${RX.items.length ? "" : "disabled"}>Send to ${esc(PT.name)}</button></div><p class="note" id="rx-pushed" role="status"></p><h3>Or send a link</h3>` : ""}<p class="note">The link holds only the program. Do not write the patient’s name or health details in it.</p><div class="row"><button class="go" data-rx="send" ${RX.items.length ? "" : "disabled"}>Send to my patient</button><button class="plain" data-rx="new">Clear</button></div><p class="note" id="rx-msg" role="status"></p><label class="field" id="rx-box" hidden>The link<textarea id="rx-url" rows="3" readonly></textarea></label></section></div>`;
const rxSheet = (html) => open(`<div class="bd" style="padding-top:1.6rem">${shut}${html}</div>`);
const rxPick = () => rxSheet(`<h2>Add exercises</h2><p class="note">Touch to add or take away.</p>${GROUP.map(([n, g]) => `<h3>${n}</h3><div class="grid">${g.filter((id) => EX[id]).map((id) => `<button data-rx="tog" data-id="${id}" aria-pressed="${RX.items.some((x) => x.id === id)}"><img loading="lazy" src="${pic(id)}" alt="">${EX[id].n}</button>`).join("")}</div>`).join("")}<div class="row"><button class="go" data-rx="done">Done</button></div>`);
function rxEdit(i) {
  const it = RX.items[i], e = EX[it.id], f = (k, label, v) => `<label class="field">${label}<input type="number" inputmode="numeric" min="0" id="rx-${k}" value="${v}"></label>`;
  rxSheet(`<h2>${esc(e.n)}</h2>${f("s", "Sets", it.s)}${it.t && !it.r ? f("t", "Seconds", it.t) : f("r", "Repetitions", it.r) + f("h", "Hold, seconds", it.h)}${e.side ? `<label class="field">Side<select id="rx-only">${[["", "Each side"], ["right", "Right only"], ["left", "Left only"]].map(([v, n]) => `<option value="${v}" ${v === it.only ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}<label class="field">A note for the patient<input id="rx-note" maxlength="160" value="${esc(it.note)}"></label><div class="row"><button class="go" data-rx="save" data-i="${i}">Save</button><button class="plain" data-rx="del" data-i="${i}">Take away</button></div>`);
}
async function rxSend() {
  const url = rxLink(), say1 = (t) => { if ($("rx-msg")) $("rx-msg").textContent = t; };
  $("rx-box").hidden = false; $("rx-url").value = url;
  try { if (navigator.share) { await navigator.share({ title: "Your exercise program", text: `Your exercise program${RX.by ? ` from ${RX.by}` : ""}. Open this link:`, url }); return say1("Sent."); } } catch (e) { if (e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); say1("Link copied. Paste it in a text or an email to your patient."); } catch { say1("Copy the link below, and send it to your patient."); $("rx-url").select(); }
}
let rxIn = null; // a program that just arrived
function rxArrive() {
  if (!location.hash.startsWith("#rx=")) return;
  const s = location.hash.slice(4); history.replaceState(null, "", location.pathname + location.search + "#today");
  try { rxIn = rxRead(s); if (!rxIn.items.length) throw 0; } catch { rxIn = null; draw(true); return rxSheet("<h2>This link does not work</h2><p>Ask your clinician to send it again.</p>"); }
  draw(true);
  rxOffer(rxIn, null);
}
function rxOffer(o, from) { // from: the clinician who sent it inside the app
  rxIn = o; rxFrom = from;
  rxSheet(`<h2>A program ${rxIn.by ? `from ${esc(rxIn.by)}` : "for you"}</h2><p><b>Accept it only if your clinician sent it to you.</b></p><ul>${rxIn.items.map((x) => `<li>${esc(EX[x.id].n)}: ${amount(line(x))}${x.note ? `. ${esc(x.note)}` : ""}</li>`).join("")}</ul>${rxIn.care.length ? `<div class="box red"><h3>Warnings</h3><ul>${rxIn.care.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}<p class="note">It is for ${esc(mem.name || "you")}.${mem.own.length ? " It replaces the clinician program you have now." : ""}</p><div class="row"><button class="go" data-rx="use">Use this program</button><button class="plain" data-rx="no">No</button></div>`);
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-rx]"); if (!b) return; const k = b.dataset.rx, i = +b.dataset.i;
  if (k === "pick") rxPick();
  else if (k === "tog") { const id = b.dataset.id, at = RX.items.findIndex((x) => x.id === id); if (at >= 0) RX.items.splice(at, 1); else if (RX.items.length < 30) RX.items.push(rxItem(id)); b.setAttribute("aria-pressed", at < 0); rxKeep(); }
  else if (k === "done") { sheet.close(); draw(); }
  else if (k === "edit") rxEdit(i);
  else if (k === "ready" || k === "mine") rxShow(k, i);
  else if (k === "load") {
    const mine = b.dataset.kind === "mine", p = mine ? RXMINE[i] : RXPLANS[i];
    RX.items = mine ? rxClean({ items: p.items }).items : p[1].split(" ").filter((id) => EX[id]).map(rxItem);
    RX.care = (mine ? p.care : [...p[2], RXSTOP].join("\n")) || ""; rxKeep(); sheet.close(); draw(); $("rx-prog")?.scrollIntoView();
  }
  else if (k === "drop") { RXMINE.splice(i, 1); rxKeepMine(); sheet.close(); draw(); }
  else if (k === "keep") rxSheet('<h2>Save as my plan</h2><p class="note">Stays on this device. Do not use a patient’s name.</p><label class="field">Name of the plan<input id="rx-pn" maxlength="50"></label><div class="row"><button class="go" data-rx="keepit">Save</button></div>');
  else if (k === "keepit") { const name = $("rx-pn").value.trim(); if (!name) return $("rx-pn").focus(); RXMINE = [{ name, items: RX.items.map((x) => ({ ...x })), care: RX.care }, ...RXMINE.filter((p) => p.name !== name)].slice(0, 20); rxKeepMine(); sheet.close(); draw(); }
  else if (k === "save") { const it = RX.items[i], v = (n) => ($("rx-" + n) ? $("rx-" + n).value : it[n]); RX.items[i] = rxClean({ items: [{ ...it, r: v("r"), s: v("s"), h: v("h"), t: v("t"), only: v("only"), note: v("note") }] }).items[0] || it; rxKeep(); sheet.close(); draw(); }
  else if (k === "del") { RX.items.splice(i, 1); rxKeep(); sheet.close(); draw(); }
  else if (k === "send") rxSend();
  else if (k === "push" && PT) api(`helping/${PT.id}/program`, "POST", rxClean({ care: RX.care.split("\n"), items: RX.items })).then(() => { $("rx-pushed").textContent = "Sent. Waiting for the patient to accept."; }, () => { $("rx-pushed").textContent = "Not sent. The patient may have stopped sharing."; });
  else if (k === "new") { if (b.dataset.sure) { RX = { by: RX.by, care: "", items: [] }; rxKeep(); draw(); } else { b.dataset.sure = 1; b.textContent = "Touch again to clear"; } }
  else if (k === "no") { rxIn = null; sheet.close(); if (rxFrom) api("programs/" + rxFrom, "POST", { use: false }).catch(() => {}); rxFrom = null; }
  else if (k === "use" && rxIn) { mem.own = rxIn.items; mem.from = { n: rxIn.by, at: Date.now(), care: rxIn.care }; mem.mode = "own"; mem.rest = 0; rxIn = null; save(); if (rxFrom) api("programs/" + rxFrom, "POST", { use: true }).catch(() => {}); rxFrom = null; sheet.close(); location.hash = "plan"; draw(true); }
});
document.addEventListener("input", (e) => { const k = e.target.dataset?.rxf; if (k) { RX[k] = e.target.value; rxKeep(); } });
addEventListener("hashchange", rxArrive);
setTimeout(rxArrive, 0);
/* Video call: a patient and a clinician or helper, only when needed. One link, two people, nothing recorded. */
let VC = null;
const vcApi = async (path, method = "GET", body, token) => { const r = await fetch("/api/fx/" + path, { method, credentials: "same-origin", cache: "no-store", keepalive: method === "DELETE", headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { "x-fx-token": token } : {}) }, body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw Object.assign(Error("no"), { status: r.status }); return r.status === 204 ? null : r.json(); };
const vcSay = (t) => { const e = $("vc-say"); if (e) e.textContent = t; };
function vcScreen(host) {
  const d = document.createElement("dialog"); d.id = "vc";
  d.innerHTML = `<video id="vc-far" autoplay playsinline></video><video id="vc-me" autoplay playsinline muted></video><p id="vc-say" role="status"></p><p class="vc-keys">${host ? '<button class="go" data-vc="share">Send the link</button>' : ""}<button class="plain" data-vc="mic">Mute</button><button class="plain" data-vc="cam">Camera off</button><button class="plain end" data-vc="end">End</button></p>`;
  document.body.append(d); d.addEventListener("cancel", (e) => e.preventDefault()); d.showModal();
}
async function vcStart(room) { // no room: I call. A room: I was invited.
  if (VC) return; const host = !room; let media;
  try { media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true }); }
  catch { return open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>No camera or microphone</h2><p>Allow them for this site in the settings of your browser, then try again.</p></div>`); }
  const c = (VC = { host, media, pc: null, wait: [], mine: true }); hush(); sheet.close(); vcScreen(host); $("vc-me").srcObject = media;
  try {
    const o = host ? await vcApi("call", "POST") : await vcApi(`call/${room}/join`, "POST");
    if (VC !== c) return; c.room = o.room || room; c.token = o.token; c.ice = o.ice;
    vcSay(host ? "Send the link, then wait here." : "Connecting…"); if (!host) await vcSend({ t: "hello" }); vcPoll(c);
  } catch (e) { vcStop(); open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>The call did not start</h2><p>${{ 401: "Sign in first, in Settings, My account.", 404: "This call has ended. Ask for a new link.", 409: "Two people are already in this call.", 429: "Too many calls just now. Try again later." }[e.status] || "Check the internet and try again."}</p></div>`); }
}
const vcSend = (m) => vcApi(`call/${VC.room}/send`, "POST", m, VC.token);
function vcPeer(c) {
  c.pc?.close(); c.wait = c.wait || [];
  const pc = (c.pc = new RTCPeerConnection({ iceServers: c.ice }));
  c.media.getTracks().forEach((t) => pc.addTrack(t, c.media));
  pc.onicecandidate = (e) => { if (e.candidate && VC === c) vcSend({ t: "ice", c: e.candidate }).catch(() => {}); };
  pc.ontrack = (e) => { $("vc-far").srcObject = e.streams[0]; $("vc-far").play().catch(() => {}); };
  pc.onconnectionstatechange = () => { if (VC !== c) return; vcSay({ connected: "", connecting: "Connecting…", disconnected: "The line is weak…", failed: "The line was lost. End, and call again." }[pc.connectionState] ?? ""); };
  return pc;
}
async function vcPoll(c) {
  while (VC === c) {
    try {
      for (const m of (await vcApi("call/" + c.room, "GET", null, c.token)).msgs) {
        if (VC !== c) return;
        if (m.t === "hello" && c.host) { const pc = vcPeer(c); await pc.setLocalDescription(await pc.createOffer()); await vcSend({ t: "offer", d: pc.localDescription }); }
        else if (m.t === "offer" && !c.host) { const pc = vcPeer(c); await pc.setRemoteDescription(m.d); await pc.setLocalDescription(await pc.createAnswer()); await vcSend({ t: "answer", d: pc.localDescription }); for (const x of c.wait.splice(0)) await pc.addIceCandidate(x).catch(() => {}); }
        else if (m.t === "answer" && c.host) { await c.pc.setRemoteDescription(m.d); for (const x of c.wait.splice(0)) await c.pc.addIceCandidate(x).catch(() => {}); }
        else if (m.t === "ice") { if (c.pc?.remoteDescription) await c.pc.addIceCandidate(m.c).catch(() => {}); else c.wait.push(m.c); }
        else if (m.t === "bye") { c.pc?.close(); c.pc = null; c.wait = []; $("vc-far").srcObject = null; vcSay("The other person left."); }
      }
    } catch (e) { if (e.status === 404 || e.status === 403) return vcSay("The call has ended."); }
    await new Promise((ok) => setTimeout(ok, 900));
  }
}
function vcStop() {
  const c = VC; if (!c) return; VC = null;
  if (c.room && c.token) vcApi("call/" + c.room, "DELETE", null, c.token).catch(() => {});
  c.pc?.close(); c.media.getTracks().forEach((t) => t.stop()); $("vc")?.remove();
}
async function vcShare() {
  const url = location.origin + location.pathname + "#call=" + VC.room;
  try { if (navigator.share) { await navigator.share({ title: "FixIt video call", text: "Join my video call:", url }); return vcSay("Sent. Wait here."); } } catch (e) { if (e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); vcSay("Link copied. Paste it in a text or an email."); } catch { vcSay(url); }
}
function vcArrive() {
  const m = /^#call=([A-Za-z0-9_-]{24})$/.exec(location.hash); if (!m) return;
  history.replaceState(null, "", location.pathname + location.search + "#today"); draw(true);
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Video call</h2><p>Join only if you know who sent you this link. Your camera and microphone turn on. Nothing is recorded.</p><div class="row"><button class="go" data-vc="join" data-room="${m[1]}">Join the call</button></div></div>`);
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-vc]"); if (!b) return; const k = b.dataset.vc;
  if (k === "start") vcStart();
  else if (k === "join") vcStart(b.dataset.room);
  else if (k === "end") vcStop();
  else if (k === "share") vcShare();
  else if (k === "mic" || k === "cam") { const t = VC?.media.getTracks().find((x) => x.kind === (k === "mic" ? "audio" : "video")); if (!t) return; t.enabled = !t.enabled; b.textContent = k === "mic" ? (t.enabled ? "Mute" : "Unmute") : t.enabled ? "Camera off" : "Camera on"; }
});
addEventListener("hashchange", vcArrive);
addEventListener("pagehide", vcStop);
setTimeout(vcArrive, 0);
/* One app, two ways in: patient or clinician. A clinician sees only patients who said yes. */
const cl = { list: [], msg: "" };
function setRole(r) {
  ROLE = r; PT = null; try { localStorage.setItem("fixit-role", r); } catch {}
  document.body.classList.toggle("clin", r === "clinician");
}
const signIn = () => `<div class="row"><a class="go" href="/auth/signin?return_to=${encodeURIComponent(location.pathname)}">Sign in</a></div>`;
const roleSheet = () => rxSheet('<h2>How do you use FixIt?</h2><p class="note">You can change this in Settings.</p><div class="row"><button class="go" data-role="patient">I train myself</button><button class="plain" data-role="clinician">I am a clinician</button></div>');
pages.patients = () => {
  if (!server) return '<header class="head"><h1>My patients</h1></header><div class="wrap"><p class="note">This needs the FixIt server and the internet.</p></div>';
  if (!server.signedIn) return `<header class="head"><h1>My patients</h1><p>Sign in to see the patients who allowed you.</p></header><div class="wrap">${signIn()}</div>`;
  setTimeout(clList, 0);
  return `<header class="head"><h1>My patients</h1><p>${esc(server.email)}</p></header><div class="wrap"><section class="sec" data-flat><div id="cl-list"><p class="note">Loading…</p></div></section>
  <section class="sec" data-flat><h2>Add a patient</h2><p class="note">Ask the patient to open FixIt, Settings, Invite a clinician, and send you the link. Or type a code here. Then the patient must allow you.</p><label class="field">Code<input id="cl-code" autocomplete="off" maxlength="12" autocapitalize="characters"></label><div class="row"><button class="go" data-cl="add">Add</button></div><p class="note" id="cl-msg" role="status">${esc(cl.msg)}</p></section></div>`;
};
async function clList() {
  try {
    cl.list = (await api("helpers")).helping.filter((h) => h.role === "clinician");
    if ($("cl-list")) $("cl-list").innerHTML = cl.list.length ? cl.list.map((h) => `<button class="item" data-cl="${h.ok ? "open" : "drop"}" data-id="${h.id}"><span><b>${esc(h.name)}</b><small>${h.ok ? `Shared until ${date(h.until)}` : "Waiting for the patient to allow you. Touch to cancel."}</small></span><i aria-hidden="true">›</i></button>`).join("") : '<p class="note">No patient yet.</p>';
  } catch { if ($("cl-list")) $("cl-list").innerHTML = '<p class="note">Could not load. Check the internet.</p>'; }
}
const nice = (k) => EX[k]?.n || k.replace(/-/g, " ");
function clReport(p) {
  const L = (p.log || []).slice(-30).reverse(), week = (p.log || []).filter((l) => l.at > Date.now() - 7 * DAY);
  return `<p><b>${esc(p.name || "Patient")}</b>: trained on ${new Set(week.map((l) => day(l.at))).size} of the last 7 days.</p>${(p.report || []).map((t) => `<p>${esc(t)}</p>`).join("")}
  <h3>Health readings</h3>${(p.vit || []).length ? `<ul>${p.vit.slice(-14).reverse().map((r) => `<li><b>${date(r.at)}</b>: ${esc(vitText(r))}${r.bad?.length ? " <b>(outside the limits)</b>" : ""}</li>`).join("")}</ul>` : '<p class="note">No reading yet.</p>'}
  <h3>Sessions, newest first</h3>${L.length ? `<ul>${L.map((l) => `<li><b>${date(l.at)}</b>${l.min ? `, ${Math.round(l.min)} min` : ""}${l.before != null && l.after != null ? `, pain ${esc(l.before)} → ${esc(l.after)}` : ""}${l.fell ? ", <b>lost balance</b>" : ""}<br><small>${esc(Object.entries(l.did || {}).map(([k, n]) => `${nice(k)} ${n}`).join(", "))}</small></li>`).join("")}</ul>` : '<p class="note">No session yet.</p>'}<p class="note">Entered by the patient in FixIt. Not checked. FixIt is not a medical device.</p>`;
}
pages.patient = () => {
  if (!PT) return pages.patients();
  setTimeout(clOpen, 0);
  const [, nm = PT.name, mail = ""] = /^(.*) \((.*)\)$/.exec(PT.name) || [];
  return `<header class="head"><h1>${esc(nm)}</h1><p>${esc(mail)}</p></header><div class="wrap"><div class="row"><button class="go" data-cl="plan">Send a plan</button><button class="plain" data-vc="start">Video call</button></div><p class="note" id="cl-plan"></p><section class="sec" data-flat><h2>Progress</h2><div id="cl-rep"><p class="note">Loading…</p></div></section><div class="row"><button class="plain" data-cl="back">All patients</button><button class="plain" data-cl="stop">Remove this patient</button></div></div>`;
};
async function clOpen() {
  const id = PT?.id; if (!id) return;
  try {
    const r = await api("helping/" + id); if (PT?.id !== id || !$("cl-rep")) return;
    $("cl-rep").innerHTML = r.docs.map((d) => { try { const p = JSON.parse(d.json); return p.gone ? "" : clReport(p); } catch { return ""; } }).join("") || '<p class="note">Nothing yet. It comes when the patient next opens FixIt.</p>';
    if (r.program) $("cl-plan").textContent = `Plan sent ${date(r.program.at)}: ${{ waiting: "waiting for the patient to accept", accepted: "accepted", declined: "declined" }[r.program.state]}.`;
  } catch { if ($("cl-rep")) $("cl-rep").innerHTML = '<p class="note">This patient is not shared with you now.</p>'; }
}
document.addEventListener("click", async (ev) => {
  const r = ev.target.closest("[data-role]");
  if (r) { setRole(r.dataset.role); sheet.close(); location.hash = ROLE === "clinician" ? "patients" : "today"; draw(true); return; }
  const b = ev.target.closest("[data-cl]"); if (!b) return; const k = b.dataset.cl, id = b.dataset.id;
  try {
    if (k === "add") { cl.msg = ""; try { await api("accept", "POST", { code: $("cl-code").value }); cl.msg = "Sent. The patient must now allow you."; } catch (e) { cl.msg = e.status === 429 ? "Too many tries. Wait one hour." : "That code did not work. Ask for a new one."; } draw(); }
    else if (k === "open") { PT = cl.list.find((h) => h.id === id); if (location.hash === "#patient") draw(true); else location.hash = "patient"; }
    else if (k === "plan") location.hash = "clinician";
    else if (k === "back") { PT = null; location.hash = "patients"; }
    else if (k === "stop" || k === "drop") { if (!b.dataset.sure) { b.dataset.sure = 1; (b.querySelector("small") || b).textContent = "Touch again to remove"; return; } await api("helping/" + (id || PT.id), "DELETE"); PT = null; cl.msg = ""; if (location.hash === "#patients") draw(); else location.hash = "patients"; }
  } catch { cl.msg = "That did not work. Check the internet and try again."; draw(); }
});
setTimeout(() => { setRole(ROLE); draw(); }, 0);
/* My circle: one link invites a clinician or family. They join, then the patient still has to allow them. */
let joinUrl = "";
const JOIN = "fixit-join";
const joinStored = () => { try { const j = JSON.parse(localStorage.getItem(JOIN)); if (j && Date.now() - j.at < 48 * 3600e3) return j.code; localStorage.removeItem(JOIN); } catch {} return ""; };
const joinDrop = () => { try { localStorage.removeItem(JOIN); } catch {} };
async function joinInvite(role) {
  const say1 = (t) => { if ($("a-msg")) $("a-msg").textContent = t; };
  try {
    if (role === "clinician") { save(); await api("data/" + all.cur, "PUT", { json: JSON.stringify(mem), saved: mem.saved }).catch((e) => { if (e.status !== 409) throw e; }); }
    const { code } = await api("invite", "POST", role === "clinician" ? { role, person: all.cur } : { role });
    joinUrl = `${location.origin}${location.pathname}#join=${code}`;
    open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Invite ${role === "clinician" ? "your clinician" : "a family member"}</h2><p>Send this link to one person you trust. It works once, for 2 days. After they join, FixIt asks you to allow them.</p><div class="row"><button class="go" data-join="send">Send the link</button></div><p class="note" id="join-msg" role="status"></p><p class="note" style="overflow-wrap:anywhere">${esc(joinUrl)}</p></div>`);
  } catch { say1("That did not work. Check the internet, sign in again, and retry."); }
}
async function joinShow() {
  const code = joinStored(); if (!code) return;
  let me; try { me = await api("me"); } catch { return; }
  const top = `<div class="bd" style="padding-top:1.6rem">${shut}<h2>You are invited</h2>`;
  open(me.signedIn ? `${top}<p>Someone invites you to their FixIt circle. Join only if you know who sent you this link.</p><p class="note">You are signed in as ${esc(me.email)}. They see this name and must allow you.</p><div class="row"><button class="go" data-join="yes">Join</button><button class="plain" data-join="no">No</button></div></div>`
    : `${top}<p>Someone invites you to their FixIt circle. Sign in first.</p><div class="row"><a class="go" href="/auth/signin?return_to=${encodeURIComponent(location.pathname)}">Sign in</a><button class="plain" data-join="no">No</button></div></div>`);
}
async function joinYes() {
  const code = joinStored(); joinDrop();
  try {
    const r = await api("accept", "POST", { code });
    if (r.role === "clinician") { setRole("clinician"); location.hash = "patients"; draw(true); }
    open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Sent</h2><p><b>${esc(r.name)}</b> must now allow you. Nothing is shared until then.</p>${r.role === "clinician" ? "" : '<div class="row"><a class="go" href="helper.html">Open the family page</a></div>'}</div>`);
  } catch { open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>This invitation does not work</h2><p>It was used, it is too old, or it is your own. Ask for a new link.</p></div>`); }
}
function joinArrive() {
  const m = /^#join=([A-Z0-9]{10})$/.exec(location.hash);
  if (m) { try { localStorage.setItem(JOIN, JSON.stringify({ code: m[1], at: Date.now() })); } catch {} history.replaceState(null, "", location.pathname + location.search + "#today"); draw(true); }
  joinShow();
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-join]"); if (!b) return; const k = b.dataset.join;
  if (k === "yes") joinYes();
  else if (k === "no") { joinDrop(); sheet.close(); }
  else if (k === "send") {
    const say1 = (t) => { if ($("join-msg")) $("join-msg").textContent = t; };
    try { if (navigator.share) { await navigator.share({ title: "FixIt", text: "Join my FixIt circle:", url: joinUrl }); return say1("Sent."); } } catch (x) { if (x.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(joinUrl); say1("Link copied. Paste it in a text or an email."); } catch { say1("Copy the link below."); }
  }
});
addEventListener("hashchange", () => { if (location.hash.startsWith("#join=")) joinArrive(); });
setTimeout(joinArrive, 0);
/* ---- Voice to text: a Speak button under every box where a person types words ---- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) {
  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  let rec = null, on = null;
  const wants = (el) => el.matches("textarea:not([readonly]), input:not([type]), input[type=text], input[type=search]") && !el.dataset.mic && !/code/i.test(el.id);
  const label = (b, t) => { b.innerHTML = `${MIC}<span>${t}</span>`; };
  const stop = () => { try { rec?.stop(); } catch {} };
  function listen(el, b, msg) {
    if (on === b) return stop();
    try { rec?.abort(); } catch {}
    const r = new SR(), before = el.value.trim();
    r.lang = "en-US"; r.interimResults = true; r.continuous = true;
    r.onresult = (e) => {
      if (rec !== r) return;
      if (!el.isConnected) return stop();
      const said = [...e.results].map((x) => x[0].transcript.trim()).join(" ");
      el.value = [before, said].filter(Boolean).join(" ").slice(0, el.maxLength > 0 ? el.maxLength : 4000);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    r.onerror = (e) => { if (e.error !== "aborted") msg.textContent = e.error === "not-allowed" || e.error === "service-not-allowed" ? "The microphone is not allowed. Allow it, or use the microphone on your keyboard." : e.error === "no-speech" ? "I heard nothing. Try again." : "Speaking did not work. Use the microphone on your keyboard."; };
    r.onend = () => { label(b, "Speak"); b.removeAttribute("aria-pressed"); if (rec === r) { rec = null; on = null; } if (el.isConnected && el.value.trim() !== before) el.dispatchEvent(new Event("change", { bubbles: true })); };
    msg.textContent = "";
    try { r.start(); } catch { msg.textContent = "Speaking did not work. Use the microphone on your keyboard."; return; }
    rec = r; on = b; label(b, "Stop"); b.setAttribute("aria-pressed", "true");
  }
  const add = () => document.querySelectorAll("textarea, input").forEach((el) => {
    if (!wants(el)) return;
    el.dataset.mic = "1";
    const box = document.createElement("div"), b = document.createElement("button"), msg = document.createElement("p");
    box.className = "mic"; b.type = "button"; b.className = "plain"; msg.className = "note"; msg.setAttribute("role", "status");
    label(b, "Speak");
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); listen(el, b, msg); });
    box.append(b, msg);
    (el.closest("label") || el).after(box);
  });
  new MutationObserver(() => { add(); if (on && !on.isConnected) stop(); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("close", stop, true);
  add();
}

/* ---- Sheets ---- */
const CAMOK = !!navigator.mediaDevices?.getUserMedia;
const shut = `<button class="round" id="shut" aria-label="Close">${I.x}</button>`;
function open(h) { sheet.innerHTML = h; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const kindOf = (e) => (e.breath ? "breath" : e.hold || (e.h && e.h >= 5) ? "hold" : e.r ? "reps" : "time");
function openMove(id) {
  const e = EX[id]; if (!e) return; const s = SRC[e.src], l = line({ id }), [works, bad] = MORE[id], steps = e.say.match(/[^.]+\./g).map((x) => x.trim()), turn = flipFor(id) ? " turn" : "";
  open(`<div class="pic${turn}"><img src="${pic(id)}" alt=""><video></video>${shut}</div><div class="bd"><h2>${e.n}</h2><p>${e.why}</p><button class="plain" data-hear="${id}">${I.ear} Hear it and see it</button>
    <h3>Step by step</h3><div class="pair${turn}"><figure><img src="${pic(id, 0)}" alt="" onerror="this.parentNode.remove()"><figcaption>Start</figcaption></figure><figure><img src="${pic(id)}" alt=""><figcaption>There</figcaption></figure></div><ol>${steps.map((x) => `<li>${x}</li>`).join("")}</ol>
    <h3>What works</h3><div class="mus">${works.map((m) => `<figure><img loading="lazy" src="${musPic(m)}" alt=""><figcaption><b>${MUSCLE[m][0]}</b><small>${MUSCLE[m][1]}</small>${MUSCLE[m][2]}</figcaption></figure>`).join("")}</div>
    <dl><div><dt>You feel</dt><dd>${e.feel}</dd></div><div><dt>Be careful</dt><dd>${e.care}</dd></div></dl>
    <div class="box"><h3>Mistakes that many people make</h3><ul>${bad.map((x) => `<li>${x}</li>`).join("")}</ul></div>
    <dl><div><dt>Too hard?</dt><dd>${e.easy}</dd></div><div><dt>Too easy?</dt><dd>${e.more}</dd></div><div><dt>How much, to begin</dt><dd>${amount({ ...l, r: e.r, s: e.s, t: e.t, h: e.h || 0 })}. ${WHY[kindOf(e)]}</dd></div>${CAMOK && Coach.can(id) ? `<div><dt>Camera</dt><dd>${COACH[who()]} can watch this one, count it and correct you.</dd></div>` : ""}</dl>
    <p class="note">${s[1] ? `Source: <a href="${s[1]}">${s[0]}</a>` : s[0]}${vid(id).real || (e.film && (e.both || who() === "alex")) ? "" : " The person in the video is a 3D figure."}</p>${mem.mode === "own" ? `<div class="row"><button class="go" data-put="${id}">Add to my plan</button></div>` : ""}</div>`);
  film(sheet.querySelector("video"), id);
}
let E0 = null;
function edit() { // one exercise from the therapist
  const it = E0.it, l = line(it), st = (k, n, v) => `<div class="step"><span>${n}</span><button data-less="${k}" aria-label="Less">−</button><b>${v}</b><button data-plus="${k}" aria-label="More">+</button></div>`, now = !l.side ? "" : it.only || "each";
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>${esc(l.name)}</h2><p class="note">Write exactly what your clinician told you.</p>${l.t && !l.r ? st("t", "Seconds", l.t) : st("r", "Times", l.r)}${st("s", "Sets", l.s)}${l.t && !l.r ? "" : st("h", "Hold, in seconds", l.h)}<div class="chips">${[["", "Both together"], ["each", "Each side"], ["right", "Right only"], ["left", "Left only"]].map(([k, n]) => `<button data-sides="${k}" aria-pressed="${now === k}">${n}</button>`).join("")}</div><label class="field">A note, for example “red band”<textarea id="e-note" rows="2" maxlength="160">${esc(it.note || "")}</textarea></label><div class="row"><button class="go" id="e-save">Save</button>${E0.i >= 0 ? '<button class="plain" id="e-del">Remove</button>' : ""}</div></div>`);
}
const add = () => open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Add an exercise</h2><label class="field">Search<input id="find" autocomplete="off" placeholder="bridge, heel, shoulder…"></label><div id="found">${found("")}</div><h3>Is it not here?</h3><label class="field">Write its name<input id="new-name" maxlength="60"></label><div class="row"><button class="plain" id="new-add">Add it without a video</button></div></div>`);
const found = (q) => Object.keys(EX).filter((k) => (EX[k].n + " " + k + " " + Object.entries(AREA).filter(([, a]) => a.steps.flat().includes(k)).map(([, a]) => a.n).join(" ")).toLowerCase().includes(q.trim().toLowerCase())).map((k) => `<button class="item" data-put="${k}"><img loading="lazy" src="${pic(k)}" alt=""><span><b>${EX[k].n}</b></span></button>`).join("") || "<p>I do not know this one. You can add it below.</p>";
/* Search: exercises, muscles, and everything that FixIt explains */
const plainText = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ");
// Words that people use, and the words of the app
const ALSO = { stroke: "weak", paralysis: "weak", paralyzed: "weak", hemiplegia: "weak", squat: "mini-squat sit-stand", deadbug: "bird-dog", "foot drop": "foot-lift toe-raise", dorsiflexion: "foot-lift toe-raise", gait: "walk", stick: "cane", crutch: "cane", sciatica: "back", arthritis: "knee hip hand", "frozen shoulder": "shoulder pendulum", "rotator cuff": "shoulder band-out", "tennis elbow": "hand wrist-bend", "plantar fasciitis": "ankle calf", heel: "ankle heel-raise", abs: "stomach", core: "stomach", glutes: "buttocks", butt: "buttocks", relax: "belly-breath", stress: "belly-breath", breath: "belly-breath", chair: "sit-stand sitting", bed: "lying", fall: "balance fall", dizzy: "balance", posture: "chin-tuck blade-squeeze", lie: "lying", tired: "tired rest", brace: "afo", physio: "therapist" };
let index = null, lastFind = "";
function makeIndex() {
  const o = [], add = (kind, n, text, go, img = "") => o.push({ kind, n, go, img, a: ` ${plainText(n)} `, b: ` ${plainText(text)} `, text });
  for (const [id, e] of Object.entries(EX)) add("Exercises", e.n, [id, id.replace(/-/g, " "), e.why, e.feel, MORE[id][0].map((m) => MUSCLE[m].slice(0, 2).join(" ")).join(" "), Object.values(AREA).filter((x) => x.steps.flat().includes(id)).map((x) => x.n).join(" ")].join(" "), `data-move="${id}"`, id);
  for (const [k, x] of Object.entries(KNOW)) { const A = AREA[k].n, to = (s) => `data-learn="${k}" data-part2="${s}"`; add("Explanations", A, x.what, to("What is happening")); for (const [n, s] of x.day) add("Explanations", `${n} · ${A}`, s, to("In your day")); for (const s of x.helps) add("Explanations", `This helps · ${A}`, s, to("What helps, and what does not")); for (const s of x.avoid) add("Explanations", `Better not · ${A}`, s, to("What helps, and what does not")); for (const s of x.doctor) add("Explanations", `See a doctor · ${A}`, s, to("When to see a doctor")); add("Explanations", `How long does it take? · ${A}`, x.time, to("How long does it take?")); }
  for (const [n, s] of HELPER) add("Explanations", `${n} · for the helper`, s + " helper caregiver", 'data-learn="stroke" data-part2="For the person who helps"');
  add("Explanations", "If you fall: call for help", "Apple Watch fall detection, emergency contact, alarm, SOS", "data-sos");
  for (const [k, x] of Object.entries(TESTS)) add("Tests", x.n, x.why + " test measure", `data-test="${k}"`);
  for (const [k, x] of Object.entries(EXTRA)) if (EX[x.pic]) add("Programs", x.n, `${x.d} ${k} ${x.lock ? "strength strong gym dumbbell dumbbells" : "stairs steps climb"}`, `data-extra="${k}"`, x.pic);
  return o;
}
function results(v) {
  lastFind = v; index ??= makeIndex(); const w = plainText(v).split(" ").filter((x) => x && !["the", "a", "an", "my", "of", "to", "for", "and", "in", "how", "do", "i"].includes(x));
  if (!w.length) return `<h3>Try one of these</h3><div class="chips">${["foot drags", "stairs", "balance", "cane", "sleeping", "knee pain", "thigh", "helper"].map((x) => `<button data-search="${x}">${x}</button>`).join("")}</div>`;
  const p = plainText(v).trim(), more = Object.entries(ALSO).filter(([k]) => ` ${p} `.includes(` ${k}`) || (p.length > 3 && k.startsWith(p))).flatMap(([, x]) => x.split(" ")), stem = (x) => (x.length > 4 ? x.replace(/(ing|es|s)$/, "") : x), hit = (s, x) => s.includes(" " + stem(x));
  const R = index.map((e) => { let s = 0; for (const x of w) s += hit(e.a, x) ? 5 : hit(e.b, x) ? 2 : -9; if (s < 0) s = more.some((x) => e.go.includes(`"${x}"`)) ? 4 : more.some((x) => hit(e.a, x)) ? 2 : 0; return [s, e]; }).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0]);
  if (!R.length) return `<p>I found nothing for “${esc(v)}”. Try a shorter word, a part of the body, or what is hard for you.</p>`;
  const cut = (s) => (s.length > 90 ? s.slice(0, 88).replace(/\s\S*$/, "") + "…" : s);
  return ["Exercises", "Programs", "Explanations", "Tests"].map((k) => { const g = R.filter((x) => x[1].kind === k).slice(0, k === "Exercises" ? 12 : 8); return g.length ? `<h3>${k}</h3><div>${g.map(([, e]) => `<button class="item" ${e.go}>${e.img ? `<img loading="lazy" src="${pic(e.img)}" alt="">` : ""}<span><b>${e.n}</b><small>${e.kind === "Exercises" ? EX[e.img].why : cut(e.text)}</small></span></button>`).join("")}</div>` : ""; }).join("");
}
function search(v = lastFind) { open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Search</h2><input id="s-in" type="search" enterkeyhint="search" autocomplete="off" aria-label="Search" placeholder="Exercise, muscle, problem…" value="${esc(v)}"><div id="s-out" class="out">${results(v)}</div></div>`); const i = $("s-in"); i.focus(); i.setSelectionRange?.(v.length, v.length); }
/* The account on the own server, and the helpers who may look */
function account() {
  if (!server.signedIn) return `<h2>My account</h2><p>Sign in to keep a copy on the FixIt server. You then find it on your other devices, and you can let a helper look.</p><div class="row"><a class="go" href="/auth/signin?return_to=${encodeURIComponent(location.pathname)}">Sign in</a></div>`;
  if (server.other) return `<h2>My account</h2><p>You are signed in as ${esc(server.email)}, but this device holds the data of another account. Nothing was sent.</p><div class="row"><button class="plain" id="a-switch">Use my account, and remove the other data from this device</button></div><p id="a-msg" class="note" role="status"></p>`;
  return `<h2>My account</h2><p>Signed in as ${esc(server.email)}. A copy is kept on the FixIt server.</p><p class="note">Who may see your data, and your approvals, are in Settings.</p><div class="row"><a class="plain" href="helper.html">I help someone in my family</a></div><p id="a-msg" class="note" role="status"></p><div class="row"><button class="plain" id="a-out">Sign out</button><button class="plain" id="a-erase">Delete the server copy</button></div>`;
}
const shareAsks = (x) => (x.role === "clinician" ? `the data of ${esc(all.people[x.person]?.name || "Me")}, as your clinician, for 90 days` : "the data of everyone on your account, as your helper");
const seenAsk = new Set();
let rxFrom = null;
async function askShare() { // somebody typed your code: you decide, with their name in front of you
  if (P || Q || sheet.open) return;
  const x = (await api("helpers")).helpers.find((h) => !h.ok && !seenAsk.has(h.id)); if (sheet.open) return;
  if (!x) return askPlan();
  seenAsk.add(x.id);
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Do you allow this?</h2><p><b>${esc(x.name)}</b> asks to see ${shareAsks(x)}: the plan, sessions, pain, tests, vital signs, falls, goals and answers.</p><p class="note">Say yes only if you know this person. You can stop at any time.</p><div class="row"><button class="go" data-okhelp="${x.id}">Allow</button><button class="plain" data-unhelp="${x.id}">No</button></div></div>`);
}
async function askPlan() { // a plan from a clinician changes nothing until you accept it
  if (ROLE === "clinician") return;
  const g = (await api("programs")).programs.find((p) => !seenAsk.has(p.from + p.at)); if (!g) return !ROLE && server?.signedIn && !sheet.open ? roleSheet() : undefined;
  if (sheet.open) return; seenAsk.add(g.from + g.at);
  if (all.people[g.person] && all.cur !== g.person) { pick(g.person); local(); draw(); }
  rxOffer(rxClean({ ...JSON.parse(g.json), by: g.name }), g.from);
}
async function shareBox() { // Settings: who asks, who sees, and plans waiting for your yes
  await helpers();
  const g = (await api("programs")).programs;
  if ($("a-plans")) $("a-plans").innerHTML = g.map((p) => `<p><b>${esc(p.name)}</b><br>Sent a plan on ${date(p.at)}. It is not used yet.<br><button class="go" data-openplan="${p.from}">Look at it</button></p>`).join("");
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-openplan]"); if (!b) return;
  try { const g = (await api("programs")).programs.find((p) => p.from === b.dataset.openplan); if (!g) return draw(); if (all.people[g.person] && all.cur !== g.person) { pick(g.person); local(); draw(); } rxOffer(rxClean({ ...JSON.parse(g.json), by: g.name }), g.from); } catch {}
});
async function helpers() { try { const h = (await api("helpers")).helpers; if ($("a-list")) $("a-list").innerHTML = h.length ? h.map((x) => !x.ok ? `<p><b>${esc(x.name)}</b><br>Asks to see ${shareAsks(x)}. Nothing is shared yet.<br><button class="go" data-okhelp="${x.id}">Allow</button> <button class="plain" data-unhelp="${x.id}">No</button></p>` : `<p><b>${esc(x.name)}</b><br>${x.role === "clinician" ? `Clinician: sees ${esc(all.people[x.person]?.name || "Me")} only, until ${date(x.until)}` : "Helper: sees everyone"}. ${x.seen ? `Last looked ${date(x.seen)}.` : "Has not looked yet."}<br><button class="plain" data-unhelp="${x.id}">Stop sharing</button></p>`).join("") : "<p>Nobody.</p>"; } catch {} }
const gone = () => { clearTimeout(later); try { localStorage.removeItem(KEY); } catch {} };
const signOut = () => { const f = document.createElement("form"); f.method = "post"; f.action = "/auth/google/signout"; f.target = "_top"; document.body.append(f); f.submit(); };
async function accountTap(id, d) {
  const say1 = (t) => { if ($("a-msg")) $("a-msg").textContent = t; };
  try {
    if (id === "a-clin") await joinInvite("clinician");
    else if (id === "a-invite") await joinInvite("helper");
    else if (d.unhelp) { await api("helpers/" + d.unhelp, "DELETE"); if ($("a-list")) helpers(); else sheet.close(); }
    else if (d.okhelp) { await api("helpers/" + d.okhelp, "POST"); if ($("a-list")) helpers(); else sheet.close(); }
    else if (id === "a-out") { if (server.other) return signOut(); clearTimeout(later); for (const [k, p] of Object.entries(all.people)) if (p.saved > (cloud?.at[k] || 0)) await api("data/" + k, "PUT", { json: JSON.stringify(p), saved: p.saved }); gone(); signOut(); }
    else if (id === "a-erase") { if (!confirm("Delete your copy on the server and remove all helpers? The data on this device stays.")) return; await api("data", "DELETE"); cloud = null; delete all.owner; local(); signOut(); }
    else if (id === "a-switch") { gone(); location.reload(); }
  } catch { say1("That did not work. Check the internet, sign in again, and retry."); }
}
/* People: change, add, begin again, save, load */
function people(msg = "") {
  open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Who trains now?</h2><div class="opts">${Object.entries(all.people).map(([id, p]) => `<button data-person="${id}" aria-pressed="${id === all.cur}">${esc(p.name || "Me")}<small>${p.me ? AREA[p.me.area].n : p.mode === "own" ? "Own plan" : "New"}${p.log?.length ? ` · ${many(p.log.length, "session")}` : ""}</small></button>`).join("")}</div><div class="row"><button class="plain" id="p-add">Add a person</button></div>
    <h2>${esc(mem.name || "Me")}</h2><label class="field">Name<input id="p-name" maxlength="24" value="${esc(mem.name)}"></label><p>Coach</p><div class="two">${Object.entries(COACH).map(([k, n]) => `<button class="face" data-coach="${k}" aria-pressed="${mem.coach === k}"><img src="p/face-${k}.jpg" alt=""><b>${n}</b></button>`).join("")}</div>
    <div class="row"><button class="plain" id="reset">${I.again}Start from zero</button>${Object.keys(all.people).length > 1 ? '<button class="plain" id="p-del">Remove this person</button>' : ""}</div>
    <h2>If you fall</h2><p>${sos().n || sos().tel ? `The Help button calls ${esc(sos().n || sos().tel)}, or ${esc(sos().no || "911")}.` : "Who comes to help? And how the watch can call by itself."}</p><div class="row"><button class="plain" data-sos>${mem.sos ? "Change it" : "Get ready"}</button><button class="plain" id="sos">Help now</button></div>
    ${server ? account() : ""}
    <h2>Keep it safe</h2><p>${cloud ? "Everything is saved in your own private storage. You find it on every device where you open this page with your account." : "Everything is saved in this browser. Save a file now and then, and you can load it on another phone or computer."}</p><div class="row"><button class="plain" id="d-save">Save to a file</button><label class="plain filebtn">Load a file<input type="file" id="d-load" accept=".json,application/json"></label></div><p id="p-msg" class="note" role="status">${esc(msg)}</p></div>`);
}
async function give(name, text, type) { // a file for the person, inside Claude or on an own site
  try { const d = window.claude?.use && (await window.claude.use("downloads")); if (d) { await d.save({ filename: name, data: new Blob([text], { type }) }); return true; } } catch { return false; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); return true;
}
function reminder() { open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Remind me</h2><p>Choose the time when you are most awake. Your phone or computer then reminds you every day, in your own calendar.</p><label class="field">First session<input type="time" id="r-1" value="${esc(/^\d\d:\d\d$/.test(mem.remind) ? mem.remind : mem.story?.best || "10:00")}" style="max-width:11rem"></label>${brain() ? `<label class="field">Second session, if you like<input type="time" id="r-2" value="" style="max-width:11rem"></label>` : ""}<div class="row"><button class="go" id="r-save">Put it in my calendar</button></div><p class="note" id="r-msg" role="status">You get a small calendar file. Open it, and touch “Add”.</p></div>`); }
const ics = (T) => { const n = new Date(), z = (x) => String(x).padStart(2, "0"), d = `${n.getFullYear()}${z(n.getMonth() + 1)}${z(n.getDate())}`; return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FixIt//EN", ...T.flatMap((t, i) => ["BEGIN:VEVENT", `UID:fixit-${all.cur}-${i}-${Date.now()}@fixit`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T${t.replace(":", "")}00`, "DURATION:PT20M", "RRULE:FREQ=DAILY", `SUMMARY:FixIt${mem.name ? ` with ${mem.name}` : ""}: time to train`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Time to train", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"]), "END:VCALENDAR"].join("\r\n"); };
/* The weekly tests */
let T0 = null;
function test(k) { clearInterval(T0?.id); T0 = { k, on: 0, n: 0 }; const t = TESTS[k]; open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>${t.n}</h2><p>${t.why}</p><p>${t.how}</p><div class="box"><p><b>Safe first.</b> Somebody stands next to you. A counter or a wall is near. Shoes on.</p></div><p class="watch" id="t-n" role="timer">${k === "chair" ? "30" : "0.0"}</p><div class="row"><button class="go" id="t-go">Start</button></div><div id="t-end"></div></div>`); }
function testRun() {
  const k = T0.k, b = $("t-go"); wake();
  if (!T0.on) { T0.on = performance.now(); b.textContent = k === "chair" ? "Stop" : "Stop"; say("begin"); T0.id = setInterval(() => { if (!$("t-n")) return clearInterval(T0.id); const s = (performance.now() - T0.on) / 1000; if (k === "chair") { const r = 30 - s; $("t-n").textContent = Math.max(0, Math.ceil(r)); if (r <= 0) testStop(); } else $("t-n").textContent = s.toFixed(1); }, 100); }
  else testStop();
}
function testStop() {
  const s = (performance.now() - T0.on) / 1000, k = T0.k; clearInterval(T0.id); T0.on = 0; $("t-go").parentNode.remove(); tick(); setTimeout(tick, 200);
  if (k === "chair") { T0.n = 5; $("t-n").textContent = ""; $("t-end").innerHTML = `<h3>How many times did you stand up?</h3><div class="step"><span>Times</span><button data-tn="-1" aria-label="Less">−</button><b id="t-v">5</b><button data-tn="1" aria-label="More">+</button></div><div class="row"><button class="go" id="t-save">Save</button></div>`; }
  else { T0.n = Math.round(s * 10) / 10; $("t-n").textContent = T0.n.toFixed(1); $("t-end").innerHTML = `<p>${k === "tug" ? T0.n >= 12 ? "12 seconds or more: be careful, and hold on when you turn. It can get better." : "Under 12 seconds. That is good." : `That is ${(6.1 / Math.max(0.5, T0.n)).toFixed(2)} meters in one second.`}</p><div class="row"><button class="go" id="t-save">Save</button><button class="plain" data-test="${k}">Again</button></div>`; }
}
sheet.addEventListener("close", () => { if (!sheet.open) { hush(); clearInterval(T0?.id); sheet.innerHTML = ""; } });
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });

/* ---- The session ---- */
let P = null, lock = null;
const setPic = (img, id) => { const [w, n] = picKey(id); delete img.dataset.pic; if (PIC[w]) img.src = PIC[w][n] || BLANK; else { img.src = BLANK; img.dataset.pic = `${w}|${n}`; packet(w); } };
const awake = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch {} };
document.addEventListener("visibilitychange", () => { if (P && !document.hidden) awake(); });
const show = (html) => { over.innerHTML = `<div>${html}</div>`; over.hidden = false; over.scrollTop = 0; };
const center = 'style="justify-content:center"';
function openExtra(k) {
  const x = EXTRA[k], L = extra(k).map((id) => line({ id })), ok = mem.ok?.[k], fit = have().includes("fit") && !x.lock, left = x.list.length - L.length, A = asks(k);
  open(`<div class="pic"><img src="${pic(x.pic)}" alt=""><video></video>${shut}</div><div class="bd"><h2>${x.n}</h2><p>${x.d}</p>${therapyDone() ? "" : `<div class="box"><h3>First your program</h3><p>Do today’s session first, while you are fresh. Then come back here.</p><div class="row"><button class="go" id="therapy">Start my program</button></div></div>`}
    ${fit ? '<div class="box"><h3>Not for you</h3><p>You told me about seizures. So no training on stairs, unless your doctor shows you how.</p></div>' : `${A ? `<label class="field check"><input type="checkbox" id="x-ok" data-k="${k}" ${ok ? "checked" : ""}><span>${x.lock ? "My doctor or my physical therapist recommended this to me" : "My doctor or my physical therapist said that I can practice stairs"}${ok ? `<small>Confirmed on ${new Date(ok.at).toLocaleDateString()}</small>` : ""}</span></label>` : ""}
    ${x.lock ? `<label class="field">The weight they told me<input id="x-w" data-k="${k}" maxlength="60" autocomplete="off" placeholder="for example 2 pounds" value="${esc(mem.kg?.[k] || "")}"></label>` : ""}
    ${x.lock ? "" : `<ul class="checks"><li>A strong rail, good light, shoes on</li><li>${unsure() ? "Somebody stands one step below you" : "Nothing lies on the stairs"}</li><li>Dizzy or very tired? Not today</li></ul>`}<div class="row"><button class="${therapyDone() ? "go" : "plain"}" id="x-go" data-k="${k}" ${allowed(k) ? "" : "disabled"}>Start, about ${minutes(L)} minutes</button></div>
    ${A && !ok ? '<p class="note">Not sure? Show this list to your clinician and ask.</p>' : ""}`}<p><b>${x.tip}</b></p><h3>What we do</h3><div>${L.map((l, i) => item(l, i)).join("")}</div>${left ? `<p class="note">I left out ${many(left, "exercise")}, because of what you told me about your body.</p>` : ""}<p class="note">${x.lock ? "In the videos you see how the movement goes, not how heavy it should be. Stop with chest pain, dizziness, or when you cannot breathe easily." : ""}</p></div>`);
  film(sheet.querySelector("video"), x.pic);
}
function begin(k) {
  wake(); hush(); sound("guide");
  P = { extra: k || "", L: k ? extra(k).map((id) => ({ ...line({ id }), note: mem.kg?.[k] || "" })) : plan(), q: [], i: -1, items: {}, did: {}, cam: {}, before: 0, held: true, start: Date.now(), last: performance.now(), spent: 0, seen: new Set(), brain: brain(), eye: false };
  P.L.forEach((l, n) => { for (let a = 1; a <= l.s; a++) l.sides.forEach((side, k) => P.q.push({ k: "work", l, n, set: a, side, first: !k, end: a === l.s && k === l.sides.length - 1 })); });
  $("bars").innerHTML = P.L.map(() => "<i></i>").join(""); $("snd").classList.toggle("off", !mem.sound); $("hurts").textContent = P.brain ? "I need to stop" : "It hurts"; player.hidden = false; player.classList.remove("held", "eyes"); document.body.style.overflow = "hidden"; awake(); eye.hidden = true;
  first();
}
function first() {
  if (vitals()) return;
  if (P.brain) { show(`<h2>How do you feel right now?</h2><div class="big"><button data-now="0" style="--c:#bfe8cf">Good<small>rested and clear</small></button><button data-now="1" style="--c:#f9db94">Tired<small>we do a shorter session</small></button><button data-now="2" style="--c:#f59f72">Not well<small>dizzy, headache, or weaker than yesterday</small></button></div><button class="plain dark" id="leave">Not now</button>`); say("hello", "feelnow"); }
  else { show(`<h2>How is your pain now?</h2>${scale("before", -1)}${PAIN}<div class="row" ${center}><button class="plain dark" id="leave">Not now</button></div>`); say("hello", "before"); }
}
const STAND = ["step-tap", "weight-shift", "side-step", "walk", "cane-walk", "tandem-walk", "back-walk", "toe-raise", "hip-side", "sit-stand", "stairs", "step-up", ...EXTRA.learn.list, ...EXTRA.climb.list, "curl", "lateral", "hinge", "row"];
function safe() { // before the first standing exercise, for somebody who can fall
  if (P.brain) { show(`<h2>Make it safe</h2><ul class="checks"><li>A counter in front of you, a stable chair behind you</li><li>Shoes on, no carpet, good light</li><li>${sos().watch ? "The watch on your wrist, the phone near you" : "The phone near you"}</li><li>${mem.me.aid === "help" ? "Your helper stands on your weak side. Without a helper, we do only the sitting exercises." : `Somebody is in the house, best ${mem.me.side === "both" ? "next to you" : `on your ${mem.me.side} side`}`}</li></ul><div class="big"><button class="go" id="safe-ok">I am ready</button>${mem.me.aid === "help" ? '<button id="safe-sit">I am alone today</button>' : ""}</div>`); say("helper", "standsafe"); }
  else camera();
}
async function camera() {
  if (!mem.cam || !CAMOK || !P.q.some((s) => Coach.can(s.l.id))) return go(0);
  show(`<h2>${COACH[who()]} wants to see you</h2><p>Set it up like this. The picture stays on this device.</p>${camHelp()}<div class="eyebox"></div><p id="eye-msg" role="status">Starting the camera…</p><div class="row" ${center}><button class="plain dark" id="cam-no">Go on without the camera</button></div>`);
  over.querySelector(".eyebox").append(eye); eye.hidden = false; say("camsetup");
  try {
    await Coach.start($("eye-v"), $("eye-c"), tell); if (!P) return Coach.stop(); P.eye = true; const m = $("eye-msg"); if (!m) return; m.textContent = "Step back, until I see your feet."; Coach.watch("sit-stand", "");
    let ok = 0; P.look = setInterval(() => { if (!P || !$("eye-msg")) return clearInterval(P?.look); ok = Coach.sees ? ok + 1 : 0; if (ok > 6) { clearInterval(P.look); hush(); $("eye-msg").textContent = "I can see you."; say("camsee"); setTimeout(() => P && $("eye-msg") && toEyes(), 1500); } }, 250);
  } catch (e) {
    if (!P || !$("eye-msg")) return; eye.hidden = true; $("eye-msg").textContent = e.name === "NotAllowedError" ? "The camera is not allowed here. You can allow it in the settings of the browser. We go on without it." : e.name === "NotFoundError" ? "I find no camera here. We go on without it." : "The camera does not work here. We go on without it."; Coach.stop(); P.eye = false; $("cam-no").textContent = "Go on";
  }
}
const toEyes = () => { clearInterval(P.look); $("screen").append(eye); eye.hidden = !P.eye; go(0); };
// What the coach says when it sees something. Not too often: three tries, then one word.
function tell(k, n) {
  if (!P || P.i < 0 || P.held || P.resting || P.lead > 0) return;
  if (k === "rep") { P.rep = n; const l = P.q[P.i].l, left = l.r - n; if (left === 3 && l.r >= 8) { end = 0; say("last3"); } else count(n); return paint(); }
  if (!quiet() || performance.now() - (P.told || 0) < 6500) return; P.told = performance.now(); $("cue").textContent = { tall: "Stand up all the way.", straight: "A little straighter.", higher: "A little higher.", deeper: "A little lower.", over: "Move your hips a bit more to the side.", slow: "Slower on the way down.", good: "Yes. That was a good one.", middle: "Keep your body in the middle." }[k] || ""; say(k === "good" ? ["good", "good2", "good3"][Math.floor(Math.random() * 3)] : k);
}
const flipFor = (id, side) => (side && EX[id] ? side !== (vid(id).side || "right") : ["cane-walk", "stairs-up", "stairs-down"].includes(id) ? (mem.me?.side || mem.weak) === "right" : false);
function go(i) {
  hush(); over.hidden = true; clearTimeout(P.wait);
  if (i >= P.q.length) return ending();
  const s = P.q[P.i = Math.max(0, i)], l = s.l, e = l.e, x = "x-" + l.id, isNew = !P.seen.has(l.id || l.name), timed = !l.r, walk = ["walk", "cane-walk", "tandem-walk", "back-walk", "march", "stairs", "stairs-up", "stairs-down"].includes(l.id);
  Object.assign(P, { held: false, lead: 90, at: 0, loops: 0, clip: 0, rep: 0, stay: 0, half: false, left: l.t || 0, rest: 0, phase: "", eyes: P.eye && !timed && Coach.can(l.id), nextTick: 0, said: 0, frozen: null, lostAt: 0 });
  P.eyes ? Coach.watch(l.id, s.side) : Coach.watch(""); player.classList.toggle("eyes", P.eyes); eye.hidden = !P.eyes;
  $("screen").classList.toggle("flip", flipFor(l.id, s.side)); player.classList.remove("held");
  $("name").textContent = l.name; $("cue").textContent = l.note || e.feel || ""; $("circle").hidden = !e.breath; $("beat").hidden = !walk; beatText();
  const info = [l.s > 1 ? `Set ${s.set} of ${l.s}` : "", s.side ? `${cap(s.side)} side` : "", timed ? amount({ s: 1, t: l.t }) : many(l.r, "time")].filter(Boolean).join(" · ");
  $("kind").textContent = info;
  if (l.id && EX[l.id]) { setPic(still, l.id); if (P.id !== l.id) { movie.classList.remove("on"); film(movie, l.id, false); P.id = l.id; } } else { still.src = "p/icon.png"; movie.removeAttribute("src"); movie.dataset.id = P.id = ""; movie.classList.remove("on"); }
  const nx = P.q.slice(P.i + 1).find((q) => q.l !== l); if (nx?.l.id) { whole(nx.l.id); if (ac && mem.sound) sound(nx.l.id); }
  player.classList.remove("learn"); $("title").innerHTML = `<b>${esc(l.name)}</b><span>${info}</span>`; $("title").hidden = false;
  const here = () => P && P.q[P.i] === s && !P.held && !P.resting, w = () => { movie.pause(); try { movie.currentTime = 0; } catch {} }; w(); movie.onloadeddata = () => { if (P?.lead > 0) w(); };
  P.go = () => { $("title").hidden = true; movie.playbackRate = l.h && vid(l.id).l > 5 ? 1.2 : 1; try { movie.currentTime = 0; } catch {} movie.play().catch(() => {}); P.clip = P.loops = P.at = 0; if (P.eyes) Coach.watch(l.id, s.side); if (walk && mem.beat) say("beat"); };
  // The name, large and spoken. The first time also how to do it: picture and voice start together. Then we begin.
  (async () => {
    const t0 = await say(...(s.set > 1 && s.first ? [s.set === l.s ? "set4" : "set" + s.set] : []), x, ...(s.side ? [s.side] : [])), here0 = performance.now();
    if (isNew && here()) {
      P.seen.add(l.id || l.name); if (ac && mem.sound && EX[l.id]) await Promise.race([sound(l.id), new Promise((ok) => setTimeout(ok, 9000))]);
      const wait = Math.max(300, (t0 || 1.5) * 1000 - (performance.now() - here0)); await new Promise((ok) => (P.wait = setTimeout(ok, wait))); if (!here()) return;
      $("title").hidden = true; $("cue").textContent = l.note || e.say || ""; $("kind").textContent = "Watch and listen"; player.classList.add("learn"); movie.playbackRate = 0.8;
      const long = await explain(l.id, () => setTimeout(() => here() && movie.play().catch(() => {}), 50 + lag() * 1000)); if (!long && here()) movie.play().catch(() => {});
      await new Promise((ok) => (P.wait = setTimeout(ok, Math.max(long || Math.min(14, 3 + (e.say || "").length / 14), 1) * 1000 + 300))); if (!here()) return;
      player.classList.remove("learn"); w(); $("kind").textContent = info; $("cue").textContent = l.note || e.feel || ""; $("title").hidden = false; if (walk && P.brain) await say("walk1"); else await say("ready");
    }
    if (!here()) return; const b = await say("begin"); if (here()) P.lead = Math.max(1.2, (ac ? end - ac.currentTime : 0) || b || t0 || 1.2);
  })();
  paint();
}
function paint() {
  if (!P) return; const s = P.q[P.i]; if (!s) return; const l = s.l, n = Math.max(0, Math.ceil(P.resting ? P.rest : P.left));
  $("clock").textContent = P.resting ? n : l.r ? P.lead > 0 ? l.r : P.eyes ? P.rep : P.rep || 1 : n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : n;
  if (P.eyes) $("meter").style.setProperty("--m", Coach.level);
  [...$("bars").children].forEach((b, k) => b.style.setProperty("--w", (k < s.n ? 100 : k > s.n ? 0 : P.q.filter((q, j) => q.n === k && j < P.i).length / P.q.filter((q) => q.n === k).length * 100) + "%"));
}
function rest(sec) {
  P.resting = true; P.rest = sec; $("title").hidden = true; player.classList.remove("learn"); const n = P.q[P.i + 1], s = P.q[P.i]; movie.pause(); $("circle").hidden = true; $("beat").hidden = true;
  $("kind").textContent = "Rest"; $("name").textContent = n ? n.l === s.l && n.side && n.side !== s.side ? `Then the ${n.side} side` : n.l === s.l ? "Then once more" : `Next: ${n.l.name}` : ""; $("cue").textContent = "Let your muscles relax. Breathe."; say(["rest", "rest2", "rest3"][P.i % 3]); paint();
}
// Write down what was really done
function log1() { const s = P.q[P.i]; if (!s || s.logged) return; const n = s.l.r ? P.rep : Math.round(s.l.t - Math.max(0, P.left)); if (n > 0) { s.logged = true; const k = s.l.id || s.l.name; P.did[k] = (P.did[k] || 0) + n; if (P.eyes) { const c = Coach.result(); if (c) P.cam[k + (s.side ? "|" + s.side : "")] = c; } } }
function doneOne() {
  const s = P.q[P.i]; log1(); hush(); movie.pause(); if (!s.end) return rest(P.q[P.i + 1]?.side !== s.side ? 7 : P.brain ? 25 : 15); P.held = true;
  show(`<h2>${esc(s.l.name)}</h2><p>How did that feel?</p><div class="big">${P.brain ? '<button data-feel="0" style="--c:#bfe8cf">Good<small>I could do a little more</small></button><button data-feel="1" style="--c:#f9db94">Hard, but I did it<small>this is the right amount</small></button><button data-feel="2" style="--c:#f59f72">Too much<small>pain, or I was not steady</small></button>' : '<button data-feel="0" style="--c:#bfe8cf">Fine<small>no pain, or very little</small></button><button data-feel="1" style="--c:#f9db94">Some pain<small>4 to 6, it gets better when I stop</small></button><button data-feel="2" style="--c:#f59f72">Too much<small>sharp, or 7 and more</small></button>'}</div>`); say("how");
}
const beatText = () => { $("beat-n").textContent = mem.beat ? `${mem.beat} steps a minute` : "Rhythm off"; };
setInterval(() => {
  if (!P) return; const now = performance.now(), dt = Math.min(1.5, (now - P.last) / 1000); P.last = now; if (P.held || P.i < 0) return; P.spent += dt;
  const s = P.q[P.i], l = s.l, e = l.e;
  if (P.resting) { const was = Math.ceil(P.rest); P.rest -= dt; const n = Math.ceil(P.rest); if (n !== was && n <= 3 && n > 0) count(n); if (P.rest <= 0) { P.resting = false; const to = P.to ?? P.i + 1; P.to = null; go(to); } return paint(); }
  if (P.lead > 0) { if (P.lead < 80) { P.lead -= dt; if (P.lead <= 0) { P.lead = 0; P.go(); } } return paint(); }
  const D0 = movie.duration || vid(l.id).l || 5, peak = vid(l.id).p ?? D0 / 2;
  if (l.r && P.eyes) { // the camera counts
    if (!Coach.sees) { P.lostAt ||= now; if (now - P.lostAt > 4000 && now - (P.lostSaid || 0) > 14000) { P.lostSaid = now; $("cue").textContent = "I cannot see you. Step back a little."; end = 0; say("camlost"); } if (now - P.lostAt > 25000) { P.eyes = false; player.classList.remove("eyes"); eye.hidden = true; P.at = P.rep * D0; P.loops = P.rep; P.clip = 0; try { movie.currentTime = 0; } catch {} } } else P.lostAt = 0;
    if (P.rep >= l.r && Coach.level < 0.35) return doneOne();
  } else if (l.r) {
    // The clock is the video: one movement on the screen is one number. A hold stops the picture at its highest point.
    if (P.stay) { P.stay -= dt; const n = Math.ceil(P.stay); if (P.stay <= 0) { P.stay = 0; movie.play().catch(() => {}); if (l.h >= 3) { end = 0; say("relax"); } } else if (l.h >= 8 && n === Math.ceil(l.h / 2) && quiet()) say("breathe"); $("kind").textContent = P.stay ? `Hold: ${n}` : many(l.r, "time"); return paint(); }
    if (movie.readyState >= 2 && !movie.paused) { const c = movie.currentTime; if (c < P.clip - 1) P.loops++; P.clip = c; P.at = P.loops * D0 + c; } else P.at += dt;
    const rep = Math.floor((P.at + 0.15 + lag() - peak) / D0 + 1e-3) + 1;
    if (rep > P.rep && rep <= l.r) { P.rep = rep; count(rep); if (l.h) { P.stay = l.h; movie.pause(); setTimeout(() => P?.stay && say("hold"), 750); } }
    if (P.at >= l.r * D0 - 0.05) return doneOne();
  } else {
    P.left -= dt; const walk = !$("beat").hidden;
    if (e.hold && !P.frozen && movie.currentTime >= peak) { P.frozen = s; movie.pause(); if (quiet()) say("stay"); }
    if (P.frozen && P.frozen !== s) P.frozen = null;
    if (walk && mem.beat && ac && now >= P.nextTick) { P.nextTick = Math.max(P.nextTick || now, now - 60) + 60000 / mem.beat; tick(); }
    if (e.breath) { const c = (l.t - P.left) % 10, p = c < 4 ? "in" : "out"; if (p !== P.phase) { P.phase = p; const o = $("circle").querySelector("i"); o.style.transitionDuration = p === "in" ? "4s" : "6s"; o.style.transform = `scale(${p === "in" ? 1.1 : 0.55})`; $("circle").querySelector("b").textContent = p === "in" ? "Breathe in" : "Breathe out"; end = 0; say(p); } }
    else if (walk && P.brain && l.t >= 60) { const k = Math.floor((l.t - P.left) / 20); if (k > P.said && P.left > 12) { P.said = k; if (quiet()) say(["walk2", "walk3", "walk4", "half"][(k - 1) % 4]); } }
    else if (!P.half && l.t >= 45 && P.left < l.t / 2) { P.half = true; say("half"); }
    const n = Math.ceil(P.left); if (n !== P.was) { P.was = n; if (n > 0 && n <= 3 && !e.breath) count(n); }
    if (P.left <= 0) { P.frozen = null; if (walk && P.brain) say("walkend"); return doneOne(); }
  }
  paint();
}, 80);
movie.addEventListener("playing", () => movie.classList.add("on"));
function hold(on) { P.held = on; player.classList.toggle("held", on); $("pause").setAttribute("aria-label", on ? "Play" : "Pause"); if (on) { movie.pause(); hush(); clearTimeout(P.wait); } else if (P.lead > 0 && !P.resting) go(P.i); else if (!P.stay && !P.frozen && !P.resting) movie.play().catch(() => {}); }
function ending() {
  P.held = true; movie.pause(); Coach.stop(); eye.hidden = true;
  if (P.brain) { show(`<h2>Were you steady?</h2><div class="big"><button data-steady="0" style="--c:#bfe8cf">Yes, steady</button><button data-steady="1" style="--c:#f9db94">Once or twice not</button><button data-steady="2" style="--c:#f59f72">I almost fell, or I fell</button></div>`); say("steady"); }
  else { show(`<h2>How is your pain now?</h2>${scale("after", -1)}${PAIN}`); say("before"); }
}
function finish(v) {
  const l = P, own = mem.mode === "own", W0 = did(today() - 6.5 * DAY);
  mem.log.push({ at: Date.now(), before: l.before, after: v, items: l.items, did: l.did, cam: l.cam, min: Math.max(1, Math.round(l.spent / 60)), step: mem.step, mode: mem.mode, ...(l.extra ? { extra: l.extra } : {}), ...(l.brain ? { kind: "brain", fell: v === 2 } : {}) }); if (mem.log.length > 500) mem.log = mem.log.slice(-500);
  if (!own) for (const [k, f] of Object.entries(l.items)) if (EX[k]) { if (f === 2) change(k, false, "You said it was too much."); else { const need = l.brain ? 2 : 3, h = mem.log.slice(-need).map((x) => x.items[k]); if (h.length === need && h.every((x) => x === 0) && (l.brain ? v < 2 : v <= 3)) change(k, true, "It was easy the last times."); } }
  save(); const n = Object.entries(l.did).filter(([k]) => EX[k]?.r).reduce((a, [, x]) => a + x, 0), m = Math.round(Object.entries(l.did).filter(([k]) => EX[k] && !EX[k].r && ["walk", "cane-walk", "tandem-walk", "back-walk", "stairs", "stairs-up", "stairs-down", "side-step", "march"].includes(k)).reduce((a, [, x]) => a + x, 0) / 60), worse = !l.brain && (v >= 7 || v >= l.before + 3), bad = Object.values(l.items).includes(2);
  show(`<h2>${worse || (l.brain && v === 2) ? "Rest now" : "That is all for today"}</h2>${n || m ? `<p class="sum">${n ? `<b>${n}</b> good tries` : ""}${n && m ? " and " : ""}${m ? `<b>${m}</b> ${m === 1 ? "minute" : "minutes"} on your feet` : ""}</p>` : ""}<p>${l.brain && v === 2 ? "If you fell, or hit your head, call the doctor today. Tomorrow we stay closer to the counter, and somebody stands next to you. Write it down for the therapist: it is already in your report." : worse ? "Your pain went up a lot. Rest, and move gently. If it is not better tomorrow, or if you worry, call your therapist or doctor." : l.brain ? "Each good try is one message from the brain to the leg. That is how the new way is built." : v < l.before ? `Your pain went from ${l.before} to ${v}. Good work.` : "You did your exercises. That is what makes the difference."}</p>${bad ? `<p>${own ? "Tell your therapist which exercise was too much. It is in your report." : "Next time there is less of what was too much."}</p>` : ""}<div class="row" ${center}><button class="go" id="leave">Done</button></div>`); hush(); say("done");
}
function leave() { clearInterval(P?.look); Coach.stop(); $("screen").append(eye); eye.hidden = true; P = null; hush(); movie.pause(); movie.removeAttribute("src"); movie.dataset.id = ""; movie.load(); lock?.release?.().catch(() => {}); player.hidden = true; document.body.style.overflow = ""; draw(true); }
function next() { const to = P.to ?? P.i + 1; P.to = null; P.resting = false; P.frozen = null; go(to); }
$("pause").onclick = () => hold(!P.held);
$("skip").onclick = () => { if (P.resting) next(); else if (P.lead > 0) { clearTimeout(P.wait); hush(); P.held = false; player.classList.remove("held", "learn"); P.lead = 0.2; } else { P.held = false; player.classList.remove("held"); doneOne(); } };
$("prev").onclick = () => { P.resting = false; P.frozen = null; go(P.i - (P.at > 3 || P.rep > 1 || (P.lead === 0 && P.left && P.left < P.q[P.i].l.t - 3) ? 0 : 1)); };
$("snd").onclick = () => { mem.sound = !mem.sound; save(); $("snd").classList.toggle("off", !mem.sound); if (!mem.sound) hush(); };
const beat = (d) => { mem.beat = !mem.beat ? (d > 0 ? 60 : 0) : mem.beat + d < 30 ? 0 : Math.min(130, mem.beat + d); P.nextTick = 0; beatText(); save(); };
$("beat-up").onclick = () => beat(5); $("beat-down").onclick = () => beat(-5);
$("hurts").onclick = () => { if (!P || P.i < 0) return; P.held = true; movie.pause(); hush(); clearTimeout(P.wait); show(`<h2>We stop. What do you feel?</h2><div class="big"><button data-hurt="2" style="--c:#f59f72">${P.brain ? "Pain, or not steady" : "Sharp, or 7 and more"}<small>We leave this exercise</small></button><button data-hurt="1" style="--c:#f9db94">${P.brain ? "Too tired" : "Uncomfortable, 4 to 6"}<small>We do it smaller, or fewer times</small></button><button data-hurt="0" style="--c:#bfe8cf">It is fine, go on</button></div><p>${P.brain ? "Suddenly weaker, face hangs, speech not clear, chest pain or trouble breathing? Sit down, and call 911." : "Chest pain, trouble breathing or dizziness? Stop everything, and call for help."}</p><button class="plain dark" id="quit">Stop the session</button>`); };
$("x").onclick = () => { if (P.i < 0) return leave(); P.held = true; movie.pause(); hush(); clearTimeout(P.wait); show('<h2>Stop the session?</h2><div class="big"><button data-hurt="0">Keep going</button><button id="quit">Stop here</button></div>'); };
addEventListener("keydown", (e) => { if (!P || !over.hidden) return; if (e.key === "Escape") $("x").click(); else if (e.key === " " && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); hold(!P.held); } });

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return; const d = b.dataset, id = b.id;
  if (d.scale) {
    const v = +d.v;
    if (d.scale === "q") answer(v);
    else if (d.scale === "before") { P.before = v; hush(); if (v >= 7) return show(`<h2>Not today</h2><p>With pain of 7 or more, exercises can make it worse. Rest, and breathe slowly. If it stays so strong, call your therapist or doctor today.</p><div class="row" ${center}><button class="go" id="leave">OK</button></div>`); safe(); }
    else if (d.scale === "after") finish(v);
    else { const g = mem.goals[+d.scale.slice(5)]; if (day(g.v.at(-1)?.at || 0) === today()) g.v.pop(); g.v.push({ at: Date.now(), v }); save(); draw(); }
  }
  else if (d.a !== undefined) answer(d.a);
  else if (d.fix) { Q.one = true; Q.at = d.fix; ask(); speak(); }
  else if (id === "q-ear") { mem.sound = true; wake(); Q.at === "coach" ? (hush(), say("meet")) : speak(); }
  else if (id === "q-yes") accept();
  else if (id === "r-x") shutQ();
  else if (id === "r-go") { shutQ(); begin(); }
  else if (d.now) { P.before = +d.now; hush(); if (d.now === "2") return show(`<h2>Not today</h2><div class="box red"><p><b>Weaker than yesterday, face hangs, speech not clear, or a sudden strong headache?</b> Call 911 now. Do not wait to see if it goes away.</p></div><p><b>A fever, or slowly weaker?</b> Call your care team today.</p><p>If you are only dizzy or not well: sit or lie down, drink something, and call the doctor if it stays.</p><div class="row" ${center}><button class="go" id="leave">OK</button></div>`); if (d.now === "1") { P.q = P.q.filter((q) => q.set === 1); for (const l of P.L) { if (l.r) l.r = Math.max(4, Math.ceil(l.r * 0.7)); else l.t = Math.max(20, Math.round(l.t * 0.6)); l.s = 1; } for (const q of P.q) q.end = q.side === q.l.sides.at(-1); } safe(); }
  else if (id === "safe-ok") { hush(); camera(); }
  else if (id === "safe-sit") { hush(); P.q = P.q.filter((q) => !STAND.includes(q.l.id)); P.L = P.L.filter((l) => !STAND.includes(l.id)); P.q.forEach((q) => (q.n = P.L.indexOf(q.l))); $("bars").innerHTML = P.L.map(() => "<i></i>").join(""); camera(); }
  else if (id === "cam-no") { Coach.stop(); P.eye = false; toEyes(); }
  else if (d.steady) finish(+d.steady);
  else if (id === "q-x") { if (Q.at !== "sum") keepQ(); shutQ(); draw(); } else if (id === "q-back") { if (!setup.querySelector(".meter")) { ask(); } else { keepQ(); hush(); const L = talkList(), n = L.findIndex((x) => x.id === Q.at); if (Q.one) return summary(); Q.at = L[Math.max(0, n - 1)].id; ask(); } } else if (id === "q-next") nextQ();
  else if (id === "start") { if (mem.story && mem.mode === "starter") { ask0("coach"); summary(); } else ask0(); }
  else if (id === "own") { if (Q) shutQ(); mem.mode = "own"; save(); location.hash = "plan"; draw(true); if (!mem.own.length) paperPage(); }
  else if (id === "add") add();
  else if (d.search !== undefined) search(d.search || undefined);
  else if (d.extra) openExtra(d.extra);
  else if (id === "therapy") { sheet.close(); begin(); }
  else if (id === "x-go") { if (allowed(d.k)) { sheet.close(); begin(d.k); } }
  else if (d.learn) { sheet.close(); pages.topic = d.learn; opened.learn = d.part2; location.hash = "learn"; draw(true); setTimeout(() => page.querySelector("details.fold[open]")?.scrollIntoView({ block: "start" }), 80); }
  else if (id === "who" || id === "who2") people();
  else if (id === "learnb") location.hash = "learn";
  else if (id === "acct" || id === "keep") { people(); const t = id === "acct" ? "My account" : "Keep it safe"; [...sheet.querySelectorAll("h2")].find((h) => h.textContent === t)?.scrollIntoView({ block: "start" }); }
  else if (d.tsize !== undefined) { mem.size = +d.tsize; size(); save(); draw(); }
  else if (d.eyes !== undefined) { mem.cam = d.eyes === "1"; save(); draw(); }
  else if (d.clin !== undefined) location.hash = "clinician";
  else if (d.voice !== undefined) { mem.sound = d.voice === "1"; save(); if (!mem.sound) hush(); draw(); }
  else if (d.person) { pick(d.person); local(); sheet.close(); location.hash = "today"; draw(true); }
  else if (id === "p-add") { const k = "p" + Date.now().toString(36); all.people[k] = fresh(); pick(k); save(); sheet.close(); location.hash = "today"; draw(true); ask0("coach"); Q.one = false; }
  else if (d.coach) { mem.name = $("p-name").value.trim(); mem.coach = d.coach; save(); people(); draw(); }
  else if (id === "reset") open(`<div class="bd" style="padding-top:1.6rem">${shut}<h2>Start from zero?</h2><p>The plan, the sessions, the tests and the goals of ${esc(mem.name || "this person")} are erased, and the questions begin again. If you want to keep them, save them to a file first.</p><div class="row"><button class="go" id="reset-yes">Yes, start from zero</button><button class="plain" id="who">Go back</button></div></div>`);
  else if (id === "reset-yes") { const keep = { name: mem.name, coach: mem.coach, size: mem.size }; all.people[all.cur] = { ...fresh(), ...keep }; pick(all.cur); try { localStorage.removeItem("fixit-care-1"); } catch {} save(); sheet.close(); location.hash = "today"; draw(true); }
  else if (id === "p-del") { const k = all.cur, t = Date.now(); delete all.people[k]; if (cloud) cloud.box.doc(k).set({ json: '{"gone":1}', saved: t }).catch(() => {}); pick(Object.keys(all.people)[0]); local(); sheet.close(); location.hash = "today"; draw(true); }
  else if (id === "d-save") give(`FixIt-${(mem.name || "me").replace(/[^\p{L}\p{N}]+/gu, "-")}.json`, JSON.stringify({ app: "fixit", people: all.people }), "application/json").then((ok) => { if ($("p-msg")) $("p-msg").textContent = ok ? "Saved. Keep this file in a safe place." : "The file was not saved."; });
  else if (/^a-(clin|invite|out|erase|switch)$/.test(id) || d.unhelp || d.okhelp) accountTap(id, d);
  else if (id === "remind") reminder();
  else if (id === "r-save") { const T = [$("r-1").value, $("r-2")?.value].filter((x) => /^\d\d:\d\d$/.test(x || "")); if (!T.length) return $("r-1").focus(); mem.remind = T.join(" and "); save(); give("FixIt-reminder.ics", ics(T), "text/calendar").then((ok) => { if ($("r-msg")) $("r-msg").textContent = ok ? "Done. Open the file “FixIt-reminder”, and touch “Add”." : "The file was not saved. You can also set an alarm on your phone."; draw(); }); }
  else if (d.test) { if (sheet.open && T0) clearInterval(T0.id); test(d.test); } else if (id === "t-go") testRun(); else if (d.tn) { T0.n = Math.max(0, T0.n + +d.tn); $("t-v").textContent = T0.n; }
  else if (id === "t-save") { mem.tests = mem.tests.filter((x) => !(x.k === T0.k && day(x.at) === today())); mem.tests.push({ k: T0.k, at: Date.now(), v: T0.n }); save(); sheet.close(); draw(); }
  else if (d.go) { if (Q) shutQ(); location.hash = d.go; if (d.go === "learn") { pages.topic = "stroke"; } draw(true); if (d.to) setTimeout(() => { const e = $(d.to); if (e) { e.open = true; e.scrollIntoView({ behavior: "smooth" }); } }, 60); }
  else if (d.topic) { pages.topic = d.topic; draw(); }
  else if (d.put) { wake(); E0 = { i: -1, it: { id: d.put } }; edit(); }
  else if (id === "new-add") { const n = $("new-name").value.trim(); if (n) { E0 = { i: -1, it: { name: n, r: 10, s: 1 } }; edit(); } else $("new-name").focus(); }
  else if (d.edit) { E0 = { i: +d.edit, it: { ...mem.own[+d.edit] } }; edit(); }
  else if (d.plus || d.less) { E0.it.note = $("e-note").value; const k = d.plus || d.less, l = line(E0.it), st = k === "t" ? l.t >= 120 ? 30 : 5 : 1; E0.it[k] = Math.max(k === "h" ? 0 : 1, Math.min(k === "t" ? 1800 : 60, (l[k] || 0) + (d.plus ? st : -st))); edit(); }
  else if (d.sides != null) { E0.it.note = $("e-note").value; E0.it.side = d.sides ? 1 : 0; E0.it.only = ["right", "left"].includes(d.sides) ? d.sides : ""; edit(); }
  else if (id === "e-save") { const l = line(E0.it); const it = { id: E0.it.id, name: E0.it.name, r: l.r, s: l.s, h: l.h, t: l.t, side: l.side ? 1 : 0, only: E0.it.only || "", note: $("e-note").value.trim() }; if (E0.i >= 0) mem.own[E0.i] = it; else mem.own.push(it); mem.mode = "own"; save(); sheet.close(); draw(); }
  else if (id === "e-del") { mem.own.splice(E0.i, 1); save(); sheet.close(); draw(); }
  else if (d.move) { wake(); openMove(d.move); }
  else if (d.hear) { wake(); hush(); const v = sheet.querySelector("video"); v.pause(); say("x-" + d.hear).then(() => explain(d.hear, (t) => setTimeout(() => { try { v.currentTime = 0; } catch {} v.play().catch(() => {}); }, Math.max(0, t - ac.currentTime + lag()) * 1000))).then((n) => { if (!n) v.play().catch(() => {}); }); }
  else if (d.part != null) { pages.part = d.part; draw(); }
  else if (d.next) { last().next = d.next; if (d.next === "red") { if (mem.mode === "starter") for (const l of plan()) if (EX[l.id]) change(l.id, false, "You felt worse the day after."); mem.rest = today(); } save(); draw(); }
  else if (id === "up") { mem.step++; mem.dose = {}; save(); location.hash = "plan"; draw(true); }
  else if (d.step) { mem.step = +d.step; mem.dose = {}; save(); draw(true); }
  else if (id === "begin") begin(); else if (id === "leave") leave();
  else if (d.feel) { const s = P.q[P.i], f = +d.feel; P.items[s.l.id || s.l.name] = f; hush(); if (P.i + 1 >= P.q.length) return ending(); over.hidden = true; P.held = false; say(["ok", "less", "stop"][f]); rest(f === 2 || P.brain ? 30 : 15); }
  else if (d.hurt) { const s = P.q[P.i], h = +d.hurt; over.hidden = true; if (h === 0) { P.held = false; if (P.resting) return; return P.lead > 0 ? go(P.i) : movie.play().catch(() => {}); } log1(); P.items[s.l.id || s.l.name] = h; if (h === 2) { let j = P.i; while (P.q[j + 1]?.n === s.n) j++; P.i = j; P.held = false; say("stop"); if (j + 1 >= P.q.length) return ending(); return rest(30); } if (s.l.r) s.l.r = Math.max(3, Math.ceil(s.l.r * 0.6)); else s.l.t = Math.max(10, Math.round(s.l.t * 0.6)); say("less"); P.held = false; P.resting = false; rest(15); $("cue").textContent = s.l.e.easy || ""; P.to = P.i; $("name").textContent = `Again: ${s.l.name}`; paint(); }
  else if (id === "quit") { log1(); if (Object.keys(P.did).length) ending(); else leave(); }
  else if (id === "shut") sheet.close();
  else if (id === "bigger") { mem.size = (mem.size + 1) % 3; size(); save(); }
  else if (id === "g-add") { const n = $("g-new").value.trim(); if (n) { mem.goals.push({ n, v: [] }); save(); draw(); } }
  else if (id === "copy") navigator.clipboard.writeText(report().join("\n")).then(() => { $("copied").textContent = "Copied. You can paste it in a message."; }, () => { $("copied").textContent = "Copying is not possible here. You can select the text."; });
  else if (id === "print") { try { window.print(); } catch {} $("copied").textContent = "If nothing opens, use Copy."; }
});
document.addEventListener("change", (e) => { const x = e.target; if (x.id !== "x-ok") return; mem.ok ??= {}; if (x.checked) mem.ok[x.dataset.k] = { at: Date.now() }; else delete mem.ok[x.dataset.k]; save(); openExtra(x.dataset.k); draw(); });
document.addEventListener("input", (e) => { if (e.target.id === "x-w") { (mem.kg ??= {})[e.target.dataset.k] = e.target.value.trim(); save(); return; } if (e.target.id === "s-in") $("s-out").innerHTML = results(e.target.value); if (e.target.id === "find") $("found").innerHTML = found(e.target.value); });
document.addEventListener("change", async (e) => {
  if (e.target.id === "cam") { mem.cam = e.target.checked; save(); }
  else if (e.target.id === "p-name") { mem.name = e.target.value.trim(); save(); draw(); }
  else if (e.target.id === "d-load") { try { const o = JSON.parse(await e.target.files[0].text()); if (o.app !== "fixit" || !o.people) throw 0; let k = ""; for (const [id, p] of Object.entries(o.people)) if (p && typeof p === "object" && !p.gone) { all.people[id] = { ...fresh(), ...p, saved: Date.now() }; k ||= id; } if (!k) throw 0; pick(k); local(); push(); draw(); people("Loaded. Welcome back."); } catch { $("p-msg").textContent = "This is not a FixIt file."; } }
});
pick(all.cur); draw(); connect(); raw("guide").catch(() => {});
}
