// Asks the relay for one relay address with a short-lived password, the way a phone does. Prints no passwords.
import dgram from "node:dgram";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
const conf = readFileSync("/etc/vitaponte-turn/turnserver.conf", "utf8"), val = (k) => (conf.match(new RegExp("^" + k + "=(.*)$", "m")) || [])[1]?.trim();
const user = `${Math.floor(Date.now() / 1000) + 600}:check`, pass = createHmac("sha1", val("static-auth-secret")).update(user).digest("base64");
const attr = (t, v) => { const h = Buffer.alloc(4); h.writeUInt16BE(t, 0); h.writeUInt16BE(v.length, 2); return Buffer.concat([h, v, Buffer.alloc((4 - (v.length % 4)) % 4)]); };
const msg = (attrs, key) => {
  const h = Buffer.alloc(20); h.writeUInt16BE(3, 0); h.writeUInt32BE(0x2112a442, 4); randomBytes(12).copy(h, 8);
  let body = Buffer.concat(attrs); h.writeUInt16BE(body.length + (key ? 24 : 0), 2);
  if (key) body = Buffer.concat([body, attr(8, createHmac("sha1", key).update(Buffer.concat([h, body])).digest())]);
  return Buffer.concat([h, body]);
};
const read = (b) => { const a = {}; for (let i = 20; i + 4 <= b.length; ) { const n = b.readUInt16BE(i + 2); a[b.readUInt16BE(i)] = b.subarray(i + 4, i + 4 + n); i += 4 + n + ((4 - (n % 4)) % 4); } return { type: b.readUInt16BE(0), a }; };
const s = dgram.createSocket("udp4"), ask = (m) => new Promise((ok, no) => { const t = setTimeout(() => no(Error("no answer")), 5000); s.once("message", (b) => { clearTimeout(t); ok(read(b)); }); s.send(m, +val("listening-port"), val("listening-ip")); });
const udp = attr(0x19, Buffer.from([17, 0, 0, 0]));
try {
  const first = await ask(msg([udp]));
  const realm = first.a[0x14], nonce = first.a[0x15];
  const key = createHash("md5").update(`${user}:${realm}:${pass}`).digest();
  const r = await ask(msg([udp, attr(6, Buffer.from(user)), attr(0x14, realm), attr(0x15, nonce)], key));
  console.log(r.type === 0x103 ? "RELAY OK" : "RELAY REFUSED " + (r.a[9] ? r.a[9][2] * 100 + r.a[9][3] : r.type));
} catch (e) { console.log("RELAY: " + e.message); }
s.close();
