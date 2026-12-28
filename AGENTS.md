# Humaya Web — contrato del repositorio

Este repositorio contiene tres productos con ciclos de trabajo distintos:

- `sitio/` es la landing productiva de `stayhumaya.com`, construida con HTML, CSS y JavaScript.
  **Se publica sola:** es un proyecto de Cloudflare Pages (`humaya-web`) conectado a este
  repositorio, que despliega lo que entre a `main` dentro de `sitio/`. Ya no se sube nada a mano.
- `metodo-humaya/` es el frontend React/Vite del Método Humaya: app del huésped, recepción y PWA.
  Se publica igual de solo, por el Worker `humaya-experience`.

- `tv/` es la pantalla del televisor de cada villa, un Cloudflare Worker en
  `tv.stayhumaya.com`. **Esta NO se publica sola:** se publica con
  `npx wrangler deploy` desde esa carpeta. Lee su configuración de Supabase y no
  administra nada: lo que ve el huésped se edita en `/staff/admin`.

Leé también `metodo-humaya/AGENTS.md` antes de modificar la aplicación, y
`tv/LEEME.md` antes de tocar la pantalla del televisor.

## Regla principal

No reemplaces ni muevas `sitio/index.html`, `sitio/confirmado.html` o `sitio/assets/img/` al
trabajar en el MVP. La landing contiene formularios reales conectados a Supabase y está en línea:
cualquier cosa que entre a `main` sale al aire sin paso manual.

El contenido de `metodo-humaya/dist/` nunca se copia dentro de `sitio/`: su `index.html`
reemplazaría la landing y su service worker podría controlar todo el dominio. No hace falta,
además: la app tiene su propio origen.

## Qué puede decir la web que Humaya tiene

> **Agregado el 26 de diciembre de 2026.** La web declaraba gimnasio, sauna, cold plunge y
> terapia de luz infrarroja como amenidades existentes —en el texto, en las fotos y en el
> `amenityFeature` del Schema, que es legible por máquina— y no abren hasta 2027. Es el mismo
> error que la 1.7.6 corrigió para las aguas termales. Se escribe acá para que no vuelva a pasar.

Tres estados, y la web tiene que decir en cuál está cada cosa:

- **Disponible hoy:** las diez villas, el **jacuzzi compartido** y la **piscina compartida**
  con vista al volcán. Las aguas termales no son del hotel: están cerca y se reservan.
- **Entre febrero y marzo de 2027:** cold plunge, sauna, terapia de luz infrarroja y gimnasio.
- **Mediados de 2027:** la huerta y el comedor propio. **La huerta todavia no esta en el terreno.**
- **Las clases de cocina SI estan**, desde diciembre de 2026, con producto de la zona. No son de 2027.
- Mientras tanto se come al lado, donde **Dona Flor**: cocina costarricense, mas de 35 anos de oficio.
- **Desayuno incluido al reservar directo** en stayhumaya.com. Eso sí es de hoy y es la razón
  comercial para que la gente no reserve por una OTA.

Reglas que se siguen de eso:

- `amenityFeature` con `"value": true` significa «el hotel tiene esto» y lo leen Google y los
  motores de IA. **Nada entra ahí hasta que exista de verdad.** Cuando abra, se devuelve.
- Lo mismo aplica a `llms.txt`, que va dirigido a las IA, y al diccionario de `404.html`.
- Las fotos generadas del área de bienestar pueden salir —lo decidió Tony— pero la página
  tiene que decir arriba o abajo desde cuándo está disponible.
- `exp1/` y `exp2/` son propuestas pagadas que se mandan por enlace a una persona concreta:
  cada promesa del itinerario lleva su fecha pegada.

## HUMAYA Experience esta retirada hasta que abra el gimnasio

> **Agregado el 27 de diciembre de 2026.** Tony: *«yo la parte de experiencia ocultaria esa
> pagina y la dejaria para luego (...) recuerdame activarla despues de febrero que abra el gym»*.
> La pagina describe los cinco pilares y los Momentos HUMAYA, y casi todo lo que cuenta —el cold
> plunge, la huerta, el gimnasio— abre en 2027. No se borro nada: se le quitaron los enlaces.

Estado de `/experiencia/`, `/en/experience/`, `/fr/experience/` y `/de/erlebnis/`:

- **Las cuatro paginas siguen enteras en disco**, con `<meta name="robots" content="noindex,
  nofollow">` y un comentario arriba que dice por que. Quien tenga el enlace las abre.
- **Ninguna pagina publica las enlaza.** Fuera del menu y del pie de las 35 paginas, fuera de
  los dos botones del cuerpo (`/bienestar/` y `/huerta/`, en los cuatro idiomas), fuera de
  `sitemap.xml`, de `llms.txt` y de la ficha del `404.html`.
- `robots.txt` las bloquea, igual que `/exp1` y `/exp2`.
- En el `404.html` las claves `nav.exp`, `foot.exp`, `c.exp.t` y `c.exp.p` **se dejaron a
  proposito** en los cuatro diccionarios, para que volver sea solo devolver los enlaces.

**Para devolverla cuando abra el area de bienestar (febrero-marzo de 2027):** todo lo que se
quito esta en el commit `bb27bdb`, el anterior a esto. `git show bb27bdb -- sitio/` lo
muestra. Hay que devolver los enlaces del menu y del pie, los dos botones, las cuatro URLs del
sitemap, la linea de `llms.txt`, la ficha del 404 —que ahora tiene cuatro y pasaria a cinco:
decidir ahi si la rejilla sigue en `fichas dos`— y quitar el `noindex` y los `Disallow`.
Y revisar que los Momentos que hablan del cold plunge y de la huerta ya sean ciertos.

## Verificación de la landing

La landing no tiene build. Para verla localmente:

```powershell
python -m http.server 4321
```

Antes de entregar cambios que la toquen, comprobar navegación, cuatro idiomas, lista de espera y
solicitud de reserva. El despliegue actual se documenta en `README.md` y `DESPLIEGUES.md`.

## Verificación del Método Humaya

Desde la raíz:

```bash
npm --prefix metodo-humaya ci
npm --prefix metodo-humaya run lint
npm --prefix metodo-humaya run typecheck
npm --prefix metodo-humaya run test
npm --prefix metodo-humaya run build
```

Prettier se ejecuta antes de lint cuando haya cambios de código:

```bash
cd metodo-humaya
npx prettier --write "src/**/*.{ts,tsx,css}"
```

## Integración y despliegue

> **Corregido el 16 de noviembre de 2026.** Esta sección decía que la landing se subía a mano a
> SiteGround y que faltaba definir dónde viviría el MVP. Las dos cosas estaban viejas: desde el
> 1 de noviembre la landing es Cloudflare Pages, y desde el 15 el MVP tiene su propio Worker.
> Una instrucción vieja en el contrato del repositorio desinforma a todos los que lo lean después.

- El código vive aislado en `metodo-humaya/`; la landing vive en `sitio/`.
- **Un push a `main` publica.** No hay paso manual, y por eso tampoco hay forma de «guardar sin
  publicar»: lo que se commitea sale al aire. Se verifica antes, no después.
- No se configura Vercel.
- La landing: Cloudflare Pages, proyecto `humaya-web`, publica `sitio/`.
- La pantalla del TV: el Worker `humaya-tv`, en `tv.stayhumaya.com`. **Es la
  única pieza que no publica sola**: un push a `main` no la mueve. Se publica
  a mano con `npx wrangler deploy` desde `tv/`.
- La app: un solo Worker, `humaya-experience`, sirviendo los dos dominios —
  `experience.stayhumaya.com` (huésped) y `staff.stayhumaya.com` (recepción, agregado el 16 de
  noviembre de 2026). Quién ve qué lo decide `ladoDe()` en `src/marca.ts`, no la infraestructura.
- El service worker queda aislado de la landing porque vive en otro origen.
- `/exp1` y `/exp2` son propuestas de viaje que se mandan por enlace a una persona concreta. No
  van en el menú ni en `sitemap.xml`, llevan `noindex` y están en `robots.txt`. **Siguen siendo
  públicas para quien tenga el enlace:** no son privadas, son no anunciadas. Si alguna vez hace
  falta que sean privadas de verdad, es Cloudflare Access, no una ruta rara.
- Los secretos de Cloudflare, Supabase o GitHub nunca se guardan en el repositorio.

## Git

La rama que publica es `main`: Pages y el Worker construyen desde ahí. Conservá commits acotados
y no mezcles cambios de la landing con cambios de la aplicación salvo que sea indispensable y
quede explicado.

> **Corregido el 20 de noviembre de 2026.** Esta sección decía lo contrario: que no se commiteara
> ni se empujara por iniciativa propia. Tony la cambió ese día, textual: *«siempre push tú solo,
> preguntame y hazlo»*. Venía de que tres commits se quedaron dos días sin publicar mientras él
> veía las pantallas viejas en vivo y creía que estaban rotas.

**El push lo hace quien trabaja, avisando.** No se le pasa el comando a Tony: se le dice en una
línea qué va en el push y se empuja en el mismo turno. No hay que esperar un «dale».

Lo que NO cambia: **un push a `main` publica**, así que se verifica ANTES —prettier, lint,
typecheck, test y build— y las pruebas nuevas se rompen a propósito antes de creerles. Y sigue
haciendo falta autorización explícita para lo que no es publicar código ya probado: borrar datos,
mandar correos, tocar la bóveda.
