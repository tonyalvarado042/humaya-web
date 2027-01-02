// Prueba sitio/assets/pixel.js sin navegador y sin mandarle nada a Meta.
// node bin/probar-pixel.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
const fuente = readFileSync("sitio/assets/pixel.js", "utf8");
const ID = "1234567890123456";
async function correr({ id = ID, guardado, trace, antes, despues }) {
  const oyentes = {}, scripts = [];
  const document = {
    addEventListener: (n, f) => { oyentes[n] = f; },
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: (s) => scripts.push(s.src) } }],
  };
  const window = {};
  const ctx = { window, document, console,
    sessionStorage: { getItem: () => (guardado ? JSON.stringify({ pais: guardado }) : null) },
    fetch: async () => { if (trace === undefined) throw new Error("sin red"); return { ok: true, text: async () => trace }; } };
  vm.runInNewContext(fuente.replace(/var PIXEL = "\d*"/, `var PIXEL = "${id}"`), ctx);
  const acc = { lead: () => oyentes["humaya:lead"]?.({ detail: { id: "abc" } }),
    reservar: () => oyentes.click?.({ target: { closest: () => ({}) } }) };
  antes?.(acc); await new Promise((r) => setTimeout(r, 5)); despues?.(acc);
  const q = (window.fbq?.queue ?? []).map((a) => [...a]);
  return { scripts: scripts.length, q, ev: q.filter((a) => a[0] === "trackSingle").map((a) => a[2]) };
}
let malas = 0;
const ver = (n, ok, x) => { console.log(ok ? "ok   " : "MAL  ", n, ok ? "" : JSON.stringify(x)); if (!ok) malas++; };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let r;
r = await correr({ id: "", guardado: "CR" }); ver("sin numero no carga", r.scripts === 0, r);
r = await correr({ guardado: "CR" }); ver("Costa Rica: una PageView", r.scripts === 1 && igual(r.ev, ["PageView"]), r);
ver("no lee formularios solo", r.q.some((a) => a[0] === "set" && a[1] === "autoConfig" && a[2] === false), r);
r = await correr({ trace: "h=x\nloc=US\n" }); ver("EE. UU. por trace", igual(r.ev, ["PageView"]), r);
for (const p of ["DE", "FR", "GB", "CH"]) { r = await correr({ guardado: p, despues: (a) => a.lead() }); ver(`${p}: nada`, r.scripts === 0 && r.ev.length === 0, r); }
r = await correr({}); ver("pais desconocido: nada", r.scripts === 0, r);
r = await correr({ guardado: "CR", despues: (a) => { a.reservar(); a.lead(); } }); ver("reservar y lead", igual(r.ev, ["PageView", "InitiateCheckout", "Lead"]), r);
ver("el lead lleva su id", r.q.at(-1)[4]?.eventID === "abc", r);
r = await correr({ trace: "loc=CR", antes: (a) => a.lead() }); ver("lead antes de saber el pais no se pierde", igual(r.ev, ["PageView", "Lead"]), r);
// Donde va y donde no
const html = readdirSync("sitio", { recursive: true }).map(String).filter((f) => f.endsWith(".html"));
const sin = /^(checkin|confirmado|404|presentacion)\.html$|^exp[12][\\/]/;
for (const f of html) {
  const t = readFileSync(join("sitio", f), "utf8"), n = t.split("/assets/pixel.js").length - 1;
  if (n !== (sin.test(f) ? 0 : 1)) ver(`pixel en ${f}`, false, n);
  if (t.includes('form.classList.add("sent")') && t.split('"humaya:lead"').length !== 2) ver(`lead en ${f}`, false);
}
ver(`${html.length} paginas revisadas`, html.length > 30);
console.log(malas ? `${malas} malas` : "todo bien"); process.exit(malas ? 1 : 0);
