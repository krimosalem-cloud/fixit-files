// Sign-in without Google: a 6-digit code by email, or Apple. Same session cookie as Google sign-in. No passwords are kept.
import { createHash, createHmac, createPrivateKey, randomBytes, randomInt, sign, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { connect } from "node:net";

const SESSION = "__Host-fixit-session", APPLE = "__Host-fixit-apple", AGE = 30 * 24 * 3600;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// DKIM: proves to Gmail and others that the mail really comes from this domain. Its own name ("fixit"), so other mail records stay.
export function dkim(headers, body, keyPem, { domain = "vitaponte.com", selector = "fixit" } = {}) {
  const head = (h) => { const i = h.indexOf(":"); return h.slice(0, i).trim().toLowerCase() + ":" + h.slice(i + 1).replace(/[ \t]+/g, " ").trim(); };
  const canon = body.replace(/[ \t]+/g, " ").replace(/ \r\n/g, "\r\n").replace(/(\r\n)*$/, "\r\n");
  const tag = `DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=${domain}; s=${selector}; h=${headers.map((h) => h.split(":")[0].toLowerCase()).join(":")}; bh=${createHash("sha256").update(canon).digest("base64")}; b=`;
  const data = headers.map(head).join("\r\n") + "\r\n" + head(tag);
  return tag + sign("sha256", Buffer.from(data), keyPem).toString("base64");
}
const dkimKey = () => { try { return readFileSync(new URL("../dkim.pem", import.meta.url), "utf8"); } catch { return null; } };

// Plain SMTP to the mail program of this same server.
export function mail(to, subject, text, { from = "no-reply@vitaponte.com", host = "127.0.0.1", port = 25, dry = false } = {}) {
  const headers = [`From: FixIt <${from}>`, `To: <${to}>`, `Subject: ${subject}`, `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`, `Message-ID: <${randomBytes(12).toString("hex")}@vitaponte.com>`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8"];
  const body = text.replace(/\n/g, "\r\n"), key = dkimKey();
  const msg = `${[...(key ? [dkim(headers, body, key)] : []), ...headers, "Auto-Submitted: auto-generated"].join("\r\n")}\r\n\r\n${body}\r\n.`;
  const steps = [["", 220], ["EHLO vitaponte.com", 250], [`MAIL FROM:<${from}>`, 250], [`RCPT TO:<${to}>`, 250], ...(dry ? [] : [["DATA", 354], [msg, 250]]), ["QUIT", 221]];
  return new Promise((ok, no) => {
    const s = connect(port, host); let buf = "", i = 0;
    const fail = (e) => { s.destroy(); no(e); };
    s.setTimeout(15000, () => fail(Error("mail timeout"))); s.on("error", fail);
    s.on("data", (d) => {
      buf += d; if (!/(^|\n)\d{3} [^\n]*\n$/.test(buf)) return;
      const got = Number(buf.trimEnd().split("\n").at(-1).slice(0, 3)), line = buf.trim().slice(0, 160); buf = "";
      if (got !== steps[i][1]) return fail(Error("mail said " + line));
      if (++i === steps.length) { s.end(); return ok(); }
      s.write(steps[i][0] + "\r\n");
    });
  });
}

export function createSignin({ origin, signingKey, env = process.env, send = mail, fetcher = fetch }) {
  const mac = (s) => createHmac("sha256", signingKey).update(s).digest();
  const seal = (data, name, age) => { const p = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + age * 1000 })).toString("base64url"); return `${p}.${mac(name + "." + p).toString("base64url")}`; };
  const cookie = (name, value, age, site = "Lax") => `${name}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=${site}`;
  const unseal = (req, name) => {
    const v = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(name + "="))?.slice(name.length + 1), [p, sig] = (v || "").split(".");
    if (!p || !sig) return null;
    const a = Buffer.from(sig, "base64url"), b = mac(name + "." + p); if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try { const d = JSON.parse(Buffer.from(p, "base64url")); return d.exp > Date.now() ? d : null; } catch { return null; }
  };
  const back = (v) => { if (!v?.startsWith("/") || v.startsWith("//")) return "/recovery/index.html"; const u = new URL(v, origin); return u.origin === origin && !u.pathname.startsWith("/auth/") ? u.pathname + u.search : "/recovery/index.html"; };
  const redirect = (to, ...cookies) => { const h = new Headers({ location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" }); for (const c of cookies) h.append("set-cookie", c); return new Response(null, { status: 303, headers: h }); };
  const signedIn = (who, to, ...more) => redirect(to, cookie(SESSION, seal(who, SESSION, AGE), AGE), ...more);
  const page = (body, status = 200) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>Sign in to FixIt</title><style>body{margin:0;font:18px/1.5 system-ui,sans-serif;background:#fff;color:#14222e}header{background:#0a4a57;color:#fff;padding:calc(1.2rem + env(safe-area-inset-top)) 1.2rem 1.2rem}h1{margin:0;font-size:1.7rem}main{max-width:26rem;margin:auto;padding:1.2rem;display:grid;gap:1rem}form{display:grid;gap:.6rem;margin:0}input{font:inherit;padding:.8rem;border:1px solid #8a9aa4;border-radius:12px}button,a.b{font:inherit;font-weight:700;padding:.85rem;border-radius:14px;border:0;background:#ffc53d;color:#14222e;text-align:center;text-decoration:none;cursor:pointer}a.g{background:#eef3f4}a.a{background:#000;color:#fff}p{margin:0}small{color:#4c5b66}</style><header><h1>Sign in to FixIt</h1></header><main>${body}</main></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "referrer-policy": "same-origin", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });

  const appleKey = () => { try { return env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_KEY_FILE ? createPrivateKey(readFileSync(env.APPLE_KEY_FILE)) : null; } catch { return null; } };
  const choose = (to, note = "") => page(`${note ? `<p role="alert"><b>${esc(note)}</b></p>` : ""}${appleKey() ? `<a class="b a" href="/auth/apple/start?return_to=${encodeURIComponent(to)}">Sign in with Apple</a>` : ""}<a class="b g" href="/auth/google/start?return_to=${encodeURIComponent(to)}">Continue with Google</a>
    <form method="post" action="/auth/email/start"><p>Or use your email. No password: we send you a code. A new account is made the first time.</p><input type="hidden" name="return_to" value="${esc(to)}"><input type="email" name="email" required maxlength="120" autocomplete="email" placeholder="you@example.com" aria-label="Email"><button>Email me a code</button></form><small>Your exercise data is private. Nobody else sees it unless you allow it.</small>`);
  const enter = (email, to, note = "") => page(`<p>${note ? `<b>${esc(note)}</b>` : `We sent a code to <b>${esc(email)}</b>. It works for 10 minutes. Look in spam too.`}</p><form method="post" action="/auth/email/verify"><input type="hidden" name="return_to" value="${esc(to)}"><input type="hidden" name="email" value="${esc(email)}"><input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 numbers" aria-label="Code"><button>Sign in</button></form><a class="b g" href="/auth/signin?return_to=${encodeURIComponent(to)}">Start again</a>`);

  const codes = new Map(), sent = [];
  const recent = (key, ms) => sent.filter((x) => x.key === key && Date.now() - x.at < ms).length;

  return async function handle(req) {
    const url = new URL(req.url), path = url.pathname, m = req.method;
    if (path === "/auth/signin" && m === "GET") return choose(back(url.searchParams.get("return_to")));

    if (path === "/auth/apple/start" && m === "GET") {
      if (!appleKey()) return choose(back(url.searchParams.get("return_to")));
      const state = randomBytes(24).toString("base64url"), nonce = randomBytes(24).toString("base64url");
      const q = new URLSearchParams({ client_id: env.APPLE_CLIENT_ID, redirect_uri: origin + "/auth/apple/callback", response_type: "code", response_mode: "form_post", scope: "name email", state, nonce });
      // Apple answers with a POST from its own site, so this one short cookie must travel cross-site.
      return redirect("https://appleid.apple.com/auth/authorize?" + q, cookie(APPLE, seal({ state, nonce, to: back(url.searchParams.get("return_to")) }, APPLE, 600), 600, "None"));
    }
    if (m !== "POST") return new Response(null, { status: 404 });
    if (Number(req.headers.get("content-length") || 0) > 10000) return new Response(null, { status: 413 });
    const f = new URLSearchParams(await req.text());

    if (path === "/auth/apple/callback") {
      const flow = unseal(req, APPLE), key = appleKey(), clear = cookie(APPLE, "", 0, "None");
      const failed = () => redirect("/auth/signin", clear);
      if (!flow || !key || !f.get("code") || f.get("state") !== flow.state) return failed();
      try {
        const now = Math.floor(Date.now() / 1000), b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
        const head = `${b64({ alg: "ES256", kid: env.APPLE_KEY_ID })}.${b64({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: env.APPLE_CLIENT_ID })}`;
        const secret = `${head}.${sign("sha256", Buffer.from(head), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
        const r = await fetcher("https://appleid.apple.com/auth/token", { method: "POST", redirect: "error", signal: AbortSignal.timeout(8000), body: new URLSearchParams({ client_id: env.APPLE_CLIENT_ID, client_secret: secret, grant_type: "authorization_code", code: f.get("code"), redirect_uri: origin + "/auth/apple/callback" }) });
        if (!r.ok) return failed();
        // The identity token comes straight from Apple over TLS, so its claims are checked, not its signature.
        const c = JSON.parse(Buffer.from((await r.json()).id_token.split(".")[1], "base64url"));
        if (c.iss !== "https://appleid.apple.com" || c.aud !== env.APPLE_CLIENT_ID || c.nonce !== flow.nonce || c.exp < now || !c.sub || !c.email) return failed();
        let name = null; try { const n = JSON.parse(f.get("user"))?.name; name = [n?.firstName, n?.lastName].filter(Boolean).join(" ").slice(0, 60) || null; } catch {}
        return signedIn({ sub: "apple:" + c.sub, email: String(c.email), name }, flow.to, clear);
      } catch { return failed(); }
    }

    if (req.headers.get("origin") !== origin) return new Response(null, { status: 403 });
    const email = String(f.get("email") || "").trim().toLowerCase(), to = back(f.get("return_to"));
    if (!/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) || email.length > 120) return choose(to, "That email does not look right.");
    if (path === "/auth/email/start") {
      while (sent.length && Date.now() - sent[0].at > 86400e3) sent.shift();
      const ip = (req.headers.get("x-forwarded-for") || "").split(",").at(-1).trim() || "local";
      // Limits, so nobody can use this form to flood a mailbox.
      if (recent(email, 9e5) >= 3 || recent(email, 864e5) >= 8 || recent("ip:" + ip, 36e5) >= 10 || sent.length >= 600) return page("<p>Too many codes were asked for. Please try again later.</p>", 429);
      const code = String(randomInt(0, 1e6)).padStart(6, "0");
      sent.push({ key: email, at: Date.now() }, { key: "ip:" + ip, at: Date.now() });
      try { await send(email, `${code} is your FixIt code`, `Your FixIt code is ${code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this message.\n`); }
      catch (e) { console.warn("FixIt mail", e.message); return choose(to, "The email could not be sent. Try again later."); }
      codes.set(email, { hash: mac("code:" + email + code), exp: Date.now() + 6e5, tries: 0 });
      return enter(email, to);
    }
    if (path === "/auth/email/verify") {
      const c = codes.get(email), code = String(f.get("code") || "").replace(/\D/g, "");
      if (!c || c.exp < Date.now() || c.tries >= 5) { codes.delete(email); return choose(to, "That code is too old. Ask for a new one."); }
      c.tries++;
      if (!timingSafeEqual(c.hash, mac("code:" + email + code))) return enter(email, to, "That is not the code. Look again.");
      codes.delete(email);
      return signedIn({ sub: "email:" + email, email, name: null }, to);
    }
    return new Response(null, { status: 404 });
  };
}

let ready = null; // used by server.mjs
export function signin(req) { return (ready ||= createSignin({ origin: process.env.FIXIT_ORIGIN, signingKey: process.env.FIXIT_SESSION_KEY }))(req); }
