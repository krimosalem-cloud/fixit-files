// Adds the sign-in routes to server.mjs, and lets the band app use them too.
import { readFileSync, writeFileSync } from "node:fs";
const patch = (f, mark, find, repl) => { const s = readFileSync(f, "utf8"); if (s.includes(mark)) return; if (!s.includes(find)) throw new Error("STOP: cannot patch " + f); writeFileSync(f, s.replace(find, () => repl)); };
const route = 'const method = incoming.method;\n    const path = url.pathname;\n';
patch("inmotion/server.mjs", "signin(request)", route, route + '    if (path.startsWith("/auth/") && !path.startsWith("/auth/google/")) return signin(request);\n');
patch("inmotion/server.mjs", "./signin.mjs", 'import { sync } from "./fixit-sync.mjs";', 'import { sync } from "./fixit-sync.mjs";\nimport { signin } from "./signin.mjs";');
patch("inmotion/gateway.mjs", "/auth/signin", "'/auth/google/start?return_to='", "'/auth/signin?return_to='");
