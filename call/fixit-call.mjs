// FixIt video calls: introduces two browsers to each other. Picture and voice go directly, or through your TURN relay; nothing is stored.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const rooms = new Map(), made = new Map(); // memory only: a restart ends the calls
const LIFE = 2 * 3600e3, IDLE = 30 * 60e3;
const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
const rnd = () => randomBytes(18).toString("base64url");
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function ice() { // a password that works for two hours only, made from the relay's shared secret
  const secret = process.env.FIXIT_TURN_SECRET, urls = (process.env.FIXIT_TURN_URLS || "").split(",").filter(Boolean);
  if (!secret || !urls.length) return [];
  const username = `${Math.floor(Date.now() / 1000) + LIFE / 1000}:fixit-${randomBytes(6).toString("hex")}`;
  return [{ urls: urls.filter((u) => u.startsWith("stun:")) }, { urls: urls.filter((u) => u.startsWith("turn")), username, credential: createHmac("sha1", secret).update(username).digest("base64") }].filter((s) => s.urls.length);
}

export async function call(req, uid, origin, path) {
  const now = Date.now(), m = req.method;
  for (const [id, r] of rooms) if (now - r.at > LIFE || now - r.used > IDLE) rooms.delete(id);
  if (m !== "GET" && req.headers.get("origin") !== origin) return reply(403);
  if (path === "call" && m === "POST") {
    if (!uid) return reply(401);
    const recent = (made.get(uid) || []).filter((t) => now - t < 3600e3);
    if (recent.length >= 10 || rooms.size >= 100) return reply(429);
    made.set(uid, [...recent, now]);
    const room = rnd(), token = rnd();
    rooms.set(room, { at: now, used: now, tokens: [token, ""], box: [[], []] });
    return reply(200, { room, token, ice: ice() });
  }
  const x = /^call\/([A-Za-z0-9_-]{24})(\/join|\/send)?$/.exec(path), r = x && rooms.get(x[1]);
  if (!r) return reply(404);
  if (x[2] === "/join" && m === "POST") { // one guest only
    if (r.tokens[1]) return reply(409);
    r.tokens[1] = rnd(); r.used = now;
    return reply(200, { token: r.tokens[1], ice: ice() });
  }
  const token = req.headers.get("x-fx-token") || "", me = r.tokens.findIndex((t) => t && same(t, token));
  if (me < 0) return reply(403);
  r.used = now;
  if (x[2] === "/send" && m === "POST") {
    const text = await req.text();
    if (text.length > 20_000 || r.box[1 - me].length > 200) return reply(413);
    try { r.box[1 - me].push(JSON.parse(text)); } catch { return reply(400); }
    return reply(204);
  }
  if (!x[2] && m === "GET") return reply(200, { msgs: r.box[me].splice(0) });
  if (!x[2] && m === "DELETE") { r.box[1 - me].push({ t: "bye" }); if (me === 0) r.at = now - LIFE + 15e3; else { r.tokens[1] = ""; r.box[1] = []; } return reply(204); }
  return reply(404);
}
