// Arma la version de UN SOLO ARCHIVO de la presentacion.
//
// Tony: «una manera fácil de responder enviando un pdf bien bonito o un link».
// Son las dos cosas, y por eso hay dos salidas de UNA sola fuente:
//
//   presentacion.html            → el LINK. Pesa 12 KB, las fotos las pide al
//                                  servidor. Es lo que se manda por WhatsApp.
//   presentacion-un-archivo.html → EL ADJUNTO. Las fotos van adentro, en
//                                  base64. Se abre sin internet y se imprime
//                                  a PDF con Ctrl+P.
//
// ⚠️ UNA FUENTE, DOS SALIDAS. Si fueran dos archivos a mano, el dia que se
// corrija una frase se corrige en uno solo y el otro sale a un cliente con el
// texto viejo. Este script se corre despues de tocar `presentacion.html`:
//
//     node bin/armar-presentacion.mjs
//
// La fuente es `sitio/presentacion.html`; la salida queda en la raiz.
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// ⚠️ La landing vive en `sitio/`, no en la raiz del repositorio. Se movio
// cuando el sitio paso de SiteGround a Cloudflare Pages, y este script se
// quedo apuntando a la raiz: generaba contra un archivo que ya no estaba ahi.
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const sitio = join(raiz, "sitio");
const origen = join(sitio, "presentacion.html");
// El adjunto NO se publica: pesa 4,5 MB y el sitio no tiene por que servirlo.
// Se genera fuera de `sitio/` a proposito, y se manda por correo.
const destino = join(raiz, "presentacion-un-archivo.html");

let html = readFileSync(origen, "utf8");

const TIPO = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
               webp: "image/webp", avif: "image/avif", svg: "image/svg+xml" };

let metidas = 0, faltantes = [], bytes = 0;
html = html.replace(/src="(assets\/[^"]+)"/g, (todo, ruta) => {
  try {
    const datos = readFileSync(join(sitio, ruta));
    const ext = ruta.split(".").pop().toLowerCase();
    const tipo = TIPO[ext];
    if (!tipo) { faltantes.push(ruta + " (tipo desconocido)"); return todo; }
    metidas++; bytes += datos.length;
    return `src="data:${tipo};base64,${datos.toString("base64")}"`;
  } catch {
    faltantes.push(ruta);
    return todo;
  }
});

// ⚠️ Si quedo UNA foto sin meter, el archivo adjunto le llega al cliente con
// un cuadro roto. Mejor no escribirlo que escribirlo malo.
if (faltantes.length) {
  console.error("✗ no se pudieron meter estas fotos:\n   " + faltantes.join("\n   "));
  process.exit(1);
}
if (/src="(?!data:)/.test(html)) {
  console.error("✗ quedo algun src que no es data: el archivo no seria autosuficiente");
  process.exit(1);
}

writeFileSync(destino, html, "utf8");
const mb = (statSync(destino).size / 1024 / 1024).toFixed(1);
console.log(`✓ ${metidas} fotos adentro · ${mb} MB · presentacion-un-archivo.html`);
if (statSync(destino).size > 20 * 1024 * 1024) {
  console.error("⚠️ pasa de 20 MB: muchos correos lo rebotan. Hay que achicar las fotos.");
  process.exit(1);
}
