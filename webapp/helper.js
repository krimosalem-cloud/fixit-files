const $ = (id) => document.getElementById(id), out = $("out");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const api = (path, method = "GET", body) => fetch("/api/fx/" + path, { method, credentials: "same-origin", cache: "no-store", headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined }).then(async (r) => { if (!r.ok) throw Object.assign(Error("no"), { status: r.status }); return r.status === 204 ? null : r.json(); });
const date = (t) => new Date(t).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" });
const nice = (k) => k.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
function person(p) {
  const log = (p.log || []).slice(-10).reverse(), week = (p.log || []).filter((l) => l.at > Date.now() - 7 * 864e5);
  const falls = (p.log || []).filter((l) => l.fell && l.at > Date.now() - 30 * 864e5), helps = (p.helps || []).slice(-5).reverse();
  return `<section><h2>${esc(p.name || "Me")}</h2><p>Last 7 days: trained on <b>${new Set(week.map((l) => new Date(l.at).toDateString())).size}</b> days.</p>
  ${falls.length ? `<p class="bad">Lost balance in ${falls.length} session(s) in the last 30 days: ${falls.map((l) => date(l.at)).join(", ")}.</p>` : ""}
  ${helps.length ? `<p class="bad">Pressed Help in a session: ${helps.map(date).join(", ")}.</p>` : ""}
  <h3>Last sessions</h3>${log.length ? `<ul>${log.map((l) => `<li><b>${date(l.at)}</b>${l.min ? `, ${Math.round(l.min)} min` : ""}${l.before != null && l.after != null ? `, pain ${esc(l.before)} → ${esc(l.after)}` : ""}${l.fell ? ', <span class="bad">lost balance</span>' : ""}<br><small>${esc(Object.keys(l.did || {}).map(nice).join(", "))}</small></li>`).join("")}</ul>` : "<p>No session yet.</p>"}
  ${(p.tests || []).length ? `<h3>Tests</h3><ul>${p.tests.slice(-8).reverse().map((t) => `<li>${esc(nice(t.k))}: ${esc(t.v)} <small>${date(t.at)}</small></li>`).join("")}</ul>` : ""}</section>`;
}
function report(p) {
  const L = (p.log || []).slice(-30).reverse();
  return `<section><h2>${esc(p.name || "Patient")}</h2>${(p.report || []).map((t) => `<p>${esc(t)}</p>`).join("") || "<p>No summary yet. It comes when the patient next opens FixIt.</p>"}
  <h3>Sessions, newest first</h3>${L.length ? `<ul>${L.map((l) => `<li><b>${date(l.at)}</b>${l.min ? `, ${Math.round(l.min)} min` : ""}${l.before != null && l.after != null ? `, pain ${esc(l.before)} → ${esc(l.after)}` : ""}${l.fell ? ', <span class="bad">lost balance</span>' : ""}<br><small>${esc(Object.entries(l.did || {}).map(([k, n]) => `${nice(k)} ${n}`).join(", "))}</small></li>`).join("")}</ul><p><small>Numbers are repetitions, or seconds for timed exercises.</small></p>` : "<p>No session yet.</p>"}
  <p><small>Entered by the patient in FixIt. Not checked by a clinician. FixIt is not a medical device.</small></p></section>`;
}
async function load() {
  try {
    const me = await api("me");
    if (!me.signedIn) return void (out.innerHTML = `<p><a class="b" href="/auth/google/start?return_to=${encodeURIComponent(location.pathname)}">Sign in with Google</a></p>`);
    const { helping } = await api("helpers");
    let html = "";
    for (const h of helping) {
      if (!h.ok) { html += `<section><p><b>${esc(h.name)}</b></p><p>Waiting for this person to allow you. Nothing is shared yet.</p><button data-stop="${h.id}">Cancel</button></section>`; continue; }
      const { docs, role, until } = await api("helping/" + h.id);
      html += `<p class="soft">Shared by ${esc(h.name)} <button data-stop="${h.id}">Stop looking</button></p>`;
      if (role === "clinician") html += `<p class="soft">Shared with you as clinician until ${date(until)}. <button data-print>Print</button></p>`;
      for (const d of docs) { try { const p = JSON.parse(d.json); if (!p.gone && (p.mode || p.name)) html += role === "clinician" ? report(p) : person(p); } catch {} }
    }
    out.innerHTML = `${html}<section><h3>Add a person or a patient</h3><p>Type the code the person gave you. They must then allow you in their FixIt.</p><input id="code" autocomplete="off" maxlength="12" aria-label="Code"> <button id="add">Add</button></section>`;
  } catch { out.textContent = "This page needs the FixIt server, and the internet."; }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; $("msg").textContent = "";
  try {
    if (b.id === "add") { await api("accept", "POST", { code: $("code").value }); await load(); }
    else if (b.dataset.print != null) window.print();
    else if (b.dataset.stop) { await api("helping/" + b.dataset.stop, "DELETE"); await load(); }
  } catch (x) { $("msg").textContent = x.status === 429 ? "Too many tries. Wait one hour." : "That code did not work. Ask for a new one."; }
});
load();
