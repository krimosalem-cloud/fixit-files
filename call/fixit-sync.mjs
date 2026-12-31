// FixIt sync: each signed-in person's own copy, and view-only helpers. Data is encrypted in the database.
import { DatabaseSync } from "node:sqlite";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { call } from "./fixit-call.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const MAX = 2_000_000, PEOPLE = 24;
let ready = null;

export function createSync(file, key) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS users(uid TEXT PRIMARY KEY, name BLOB);
    CREATE TABLE IF NOT EXISTS docs(owner TEXT, id TEXT, saved INTEGER, payload BLOB, PRIMARY KEY(owner,id));
    CREATE TABLE IF NOT EXISTS codes(code TEXT PRIMARY KEY, owner TEXT, role TEXT, person TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS shares(owner TEXT, helper TEXT, role TEXT, person TEXT, at INTEGER, until INTEGER, seen INTEGER, PRIMARY KEY(owner,helper));
    CREATE TABLE IF NOT EXISTS programs(owner TEXT, helper TEXT, at INTEGER, state TEXT, payload BLOB, PRIMARY KEY(owner,helper));
    CREATE TABLE IF NOT EXISTS tries(uid TEXT, at INTEGER);`);
  try { db.exec("ALTER TABLE shares ADD COLUMN ok INTEGER DEFAULT 0"); } catch {} // 0: asked, the owner has not said yes
  const mac = (s) => createHmac("sha256", key).update("fx:" + s).digest();
  const seal = (text, who) => { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", mac("data:" + who), iv); const b = Buffer.concat([c.update(text, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]); };
  const open = (blob, who) => { const b = Buffer.from(blob), d = createDecipheriv("aes-256-gcm", mac("data:" + who), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"); };
  const nameOf = (uid) => { const r = db.prepare("SELECT name FROM users WHERE uid=?").get(uid); return r ? open(r.name, uid) : ""; };
  const DAYS = 90, live = (o, h) => db.prepare("SELECT * FROM shares WHERE owner=? AND helper=? AND ok=1 AND (until=0 OR until>?)").get(o, h, Date.now());
  const docs = (owner) => db.prepare("SELECT id,saved,payload FROM docs WHERE owner=?").all(owner).map((r) => ({ id: r.id, saved: r.saved, json: open(r.payload, owner + "/" + r.id) }));

  return async function handle(req, session, origin) {
    const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store", "x-content-type-options": "nosniff", "referrer-policy": "same-origin" } });
    const path = new URL(req.url).pathname.slice("/api/fx/".length), m = req.method;
    const uid = session?.sub ? mac("user:" + session.sub).toString("hex") : null;
    if (path === "me" && m === "GET") {
      if (uid) db.prepare("INSERT OR REPLACE INTO users VALUES(?,?)").run(uid, seal(String(session.name ? `${session.name} (${session.email})` : session.email), uid));
      return reply(200, uid ? { fx: 1, signedIn: true, id: uid, email: session.email } : { fx: 1, signedIn: false });
    }
    if (path === "call" || path.startsWith("call/")) return call(req, uid, origin, path);
    if (!uid) return reply(401);
    if (m !== "GET" && req.headers.get("origin") !== origin) return reply(403);
    const body = async () => {
      if (Number(req.headers.get("content-length") || 0) > MAX * 2) return null;
      const reader = req.body?.getReader(); if (!reader) return null;
      const parts = []; let n = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > MAX * 2) { await reader.cancel(); return null; } parts.push(value); }
      try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return null; }
    };

    if (path === "data" && m === "GET") return reply(200, { docs: docs(uid) });
    if (path === "data" && m === "DELETE") {
      db.prepare("DELETE FROM docs WHERE owner=?").run(uid);
      db.prepare("DELETE FROM codes WHERE owner=?").run(uid);
      db.prepare("DELETE FROM shares WHERE owner=? OR helper=?").run(uid, uid);
      db.prepare("DELETE FROM programs WHERE owner=? OR helper=?").run(uid, uid);
      db.prepare("DELETE FROM users WHERE uid=?").run(uid);
      return reply(204);
    }
    let x = /^data\/([a-z0-9-]{1,32})$/.exec(path);
    if (x && m === "PUT") {
      const b = await body(), id = x[1];
      if (!b || typeof b.json !== "string" || b.json.length > MAX || !Number.isSafeInteger(b.saved)) return reply(400);
      const old = db.prepare("SELECT saved FROM docs WHERE owner=? AND id=?").get(uid, id);
      if (old && old.saved > b.saved) return reply(409);
      if (!old && db.prepare("SELECT count(*) AS n FROM docs WHERE owner=?").get(uid).n >= PEOPLE) return reply(413);
      db.prepare("INSERT OR REPLACE INTO docs VALUES(?,?,?,?)").run(uid, id, b.saved, seal(b.json, uid + "/" + id));
      return reply(204);
    }
    if (path === "invite" && m === "POST") {
      const b = await body(), role = b?.role === "clinician" ? "clinician" : "helper", person = String(b?.person || "");
      // A clinician is given one person only. A helper sees everyone on the account.
      if (role === "clinician" && !db.prepare("SELECT 1 FROM docs WHERE owner=? AND id=?").get(uid, person)) return reply(400);
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", code = [...randomBytes(10)].map((v) => A[v % 32]).join("");
      db.prepare("DELETE FROM codes WHERE (owner=? AND role=?) OR expires<?").run(uid, role, Date.now());
      db.prepare("INSERT INTO codes VALUES(?,?,?,?,?)").run(sha(code), uid, role, role === "clinician" ? person : "", Date.now() + 48 * 3600e3);
      return reply(200, { code });
    }
    if (path === "accept" && m === "POST") {
      db.prepare("DELETE FROM tries WHERE at<?").run(Date.now() - 3600e3);
      if (db.prepare("SELECT count(*) AS n FROM tries WHERE uid=?").get(uid).n >= 10) return reply(429);
      db.prepare("INSERT INTO tries VALUES(?,?)").run(uid, Date.now());
      const b = await body(), code = String(b?.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const inv = db.prepare("SELECT * FROM codes WHERE code=? AND expires>?").get(sha(code), Date.now());
      if (!inv || inv.owner === uid) return reply(404);
      db.prepare("DELETE FROM codes WHERE code=?").run(sha(code));
      db.prepare("INSERT OR REPLACE INTO shares VALUES(?,?,?,?,?,?,0,0)").run(inv.owner, uid, inv.role, inv.person, Date.now(), inv.role === "clinician" ? Date.now() + DAYS * 864e5 : 0);
      return reply(200, { name: nameOf(inv.owner), role: inv.role });
    }
    if (path === "helpers" && m === "GET") {
      const now = Date.now(), row = (r) => ({ id: r.id, name: nameOf(r.id), role: r.role, person: r.person, until: r.until, seen: r.seen, ok: !!r.ok });
      return reply(200, {
        helpers: db.prepare("SELECT helper AS id,role,person,until,seen,ok FROM shares WHERE owner=? AND (until=0 OR until>?)").all(uid, now).map(row),
        helping: db.prepare("SELECT owner AS id,role,person,until,seen,ok FROM shares WHERE helper=? AND (until=0 OR until>?)").all(uid, now).map(row),
      });
    }
    x = /^(helpers|helping)\/([a-f0-9]{64})$/.exec(path);
    if (x && x[1] === "helpers" && m === "POST") { // the owner says yes; only then can anything be read
      const r = db.prepare("UPDATE shares SET ok=1, until=CASE WHEN role='clinician' THEN ? ELSE 0 END WHERE owner=? AND helper=? AND ok=0").run(Date.now() + DAYS * 864e5, uid, x[2]);
      return reply(r.changes ? 204 : 404);
    }
    if (x && m === "DELETE") {
      const [o, h] = x[1] === "helpers" ? [uid, x[2]] : [x[2], uid];
      db.prepare("DELETE FROM shares WHERE owner=? AND helper=?").run(o, h);
      db.prepare("DELETE FROM programs WHERE owner=? AND helper=?").run(o, h);
      return reply(204);
    }
    if (x && x[1] === "helping" && m === "GET") {
      const share = live(x[2], uid);
      if (!share) return reply(404);
      db.prepare("UPDATE shares SET seen=? WHERE owner=? AND helper=?").run(Date.now(), x[2], uid);
      const sent = db.prepare("SELECT at,state FROM programs WHERE owner=? AND helper=?").get(x[2], uid);
      return reply(200, { role: share.role, until: share.until, program: sent || null, docs: docs(x[2]).filter((d) => !share.person || d.id === share.person) });
    }
    // A clinician's program waits here until the patient says yes or no.
    x = /^helping\/([a-f0-9]{64})\/program$/.exec(path);
    if (x && m === "POST") {
      const share = live(x[1], uid);
      if (!share || share.role !== "clinician") return reply(404);
      const b = await body(), json = b ? JSON.stringify(b) : "";
      if (!b || !Array.isArray(b.items) || !b.items.length || json.length > 20000) return reply(400);
      db.prepare("INSERT OR REPLACE INTO programs VALUES(?,?,?,'waiting',?)").run(x[1], uid, Date.now(), seal(json, x[1] + "/program"));
      return reply(204);
    }
    if (path === "programs" && m === "GET") {
      const rows = db.prepare("SELECT helper,at,payload FROM programs WHERE owner=? AND state='waiting'").all(uid);
      return reply(200, { programs: rows.map((r) => ({ r, s: live(uid, r.helper) })).filter((o) => o.s && o.s.role === "clinician").map(({ r, s }) => ({ from: r.helper, name: nameOf(r.helper), person: s.person, at: r.at, json: open(r.payload, uid + "/program") })) });
    }
    x = /^programs\/([a-f0-9]{64})$/.exec(path);
    if (x && m === "POST") {
      const b = await body();
      const r = db.prepare("UPDATE programs SET state=?, payload=NULL WHERE owner=? AND helper=? AND state='waiting'").run(b?.use === true ? "accepted" : "declined", uid, x[1]);
      return reply(r.changes ? 204 : 404);
    }
    return reply(404);
  };
}

// Used by server.mjs: opens the database on the first request.
export function sync(req, session, origin) {
  if (!ready) {
    const key = process.env.FIXIT_SESSION_KEY, path = process.env.FIXIT_DB_PATH;
    if (!key || !path) return new Response(null, { status: 503 });
    ready = createSync(process.env.FIXIT_SYNC_DB || join(dirname(path), "fixit-sync.sqlite"), key);
  }
  return ready(req, session, origin);
}
