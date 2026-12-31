/* HUMAYA · carrusel de fotos
   -------------------------------------------------------------------------
   Tony, 28 de diciembre de 2026: «Debe moverse en automático y también
   poderse deslizar». Y el 30 de diciembre: «las imágenes pequeñas tal como
   arenal ridge y las pasaría automáticamente para mejorar la visual».

   Antes esto mostraba UNA foto del ancho de la pista y saltaba a la
   siguiente cada 5,2 s. El salto era tan grande que no se leía como un
   carrusel sino como un parpadeo: la página te cambiaba la foto. Ahora es
   una TIRA de fotos chicas que corre despacio y sin parar.

   El deslizamiento sigue sin estar programado: es scroll horizontal nativo,
   que da el arrastre del dedo, la inercia y el teclado de regalo. Si este
   archivo no carga, la tira se queda quieta pero se desliza igual.

   Este archivo hace tres cosas:

     1. duplicar las fotos, para que la tira no tenga final visible,
     2. correrla PX_POR_PASO píxeles cada MS_POR_PASO,
     3. apartarse cuando hay alguien: puntero encima, dedo, o teclado.

   No arranca si la persona pidió menos movimiento, si la tira no se ve en
   pantalla o si la pestaña está en segundo plano.

   Por qué temporizadores y no requestAnimationFrame: rAF lo mueve el RENDER,
   y un navegador que desprioriza la pestaña lo congela. Entonces la tira se
   queda quieta y callada —parece que funciona y no funciona—, que es el peor
   de los fallos. Los temporizadores sí corren. Lo mismo vale para el evento
   'scroll' y para IntersectionObserver, y por eso tampoco están. */

(function () {
  'use strict';

  var PX_POR_PASO = 2;
  var MS_POR_PASO = 32;      // ≈ 62 px/s: una foto cada ~4,4 s
  var TRAS_TOCAR  = 4000;    // lo que espera después de que alguien la movió

  var menosMovimiento =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function arrancar(raiz) {
    var pista = raiz.querySelector('[data-pista]');
    if (!pista) return;

    var fotos = Array.prototype.slice.call(pista.children);
    if (fotos.length < 2) return;

    /* ---------- la tira no tiene final ----------
       Se copian las fotos detrás de las originales. Cuando el scroll entra
       en la primera copia se le resta el largo de una vuelta, sin animación:
       como lo que se ve es idéntico, el ojo no registra el salto.

       Cuántas copias: las que hagan falta para que la tira mida al menos el
       doble que la pista. Con una sola copia alcanza en la portada, que
       tiene ocho fotos; NO alcanza en /llegar/ ni en /huerta/, que tienen
       seis, porque la vuelta quedaría más corta que lo que se ve y el salto
       de vuelta sería visible. Se mide en vez de suponerlo.

       Los clones no existen para quien usa lector de pantalla ni para el
       tabulador: son la misma foto otra vez. */
    function copiarUnaVez() {
      fotos.forEach(function (f) {
        var clon = f.cloneNode(true);
        clon.setAttribute('aria-hidden', 'true');
        clon.setAttribute('data-clon', '');
        Array.prototype.forEach.call(clon.querySelectorAll('a,button,[tabindex]'), function (e) {
          e.setAttribute('tabindex', '-1');
        });
        pista.appendChild(clon);
      });
    }

    copiarUnaVez();
    /* El tope de 6 es un cinturón: si una medida volviera 0 —pista oculta,
       fuentes sin cargar— esto sería un bucle infinito que cuelga la página. */
    for (var intento = 0; intento < 6 && pista.scrollWidth < pista.clientWidth * 2; intento++) {
      copiarUnaVez();
    }

    var primerClon = pista.querySelector('[data-clon]');

    /* El largo de una vuelta se MIDE, no se calcula: depende del gap, del
       clamp() del ancho y de la fuente, y cambia con el tamaño de ventana. */
    var vuelta = 0;
    function medir() {
      var a = fotos[0].getBoundingClientRect().left;
      var b = primerClon.getBoundingClientRect().left;
      vuelta = Math.round(b - a);
    }
    medir();

    var ant = raiz.querySelector('[data-ant]');
    var sig = raiz.querySelector('[data-sig]');
    var reloj = null;
    var visible = true;
    var quieto = false;      // alguien la está usando: no la movemos
    var encima = false;      // el puntero está sobre la tira
    var despertar = null;

    /* ---------- el avance ---------- */
    function paso() {
      pista.scrollLeft += PX_POR_PASO;
      // al entrar en la copia, se retrocede una vuelta entera sin que se note
      if (vuelta > 0 && pista.scrollLeft >= vuelta) pista.scrollLeft -= vuelta;
    }

    /* `encima` tiene que estar en esta lista y no solo colgando de
       'mouseenter'. El latido de más abajo llama a encender() cada 1,2 s, así
       que apagar sin dejar constancia no detiene nada: la tira se quedaba
       quieta un segundo y el latido la revivía con el puntero todavía encima.
       Se vio probándolo, no leyéndolo. */
    function encender() {
      if (reloj || quieto || encima || menosMovimiento || !visible || document.hidden) return;
      reloj = setInterval(paso, MS_POR_PASO);
    }

    function apagar() {
      if (reloj) { clearInterval(reloj); reloj = null; }
    }

    /* Alguien la movió con el dedo o la rueda: se aparta y vuelve sola unos
       segundos después. Antes se detenía para siempre, y eso tenía sentido
       cuando cada toque te llevaba una foto entera; en una tira que corre
       despacio, dejarla muerta es peor que reanudarla. */
    function apartarse() {
      quieto = true;
      apagar();
      if (despertar) clearTimeout(despertar);
      despertar = setTimeout(function () { quieto = false; encender(); }, TRAS_TOCAR);
    }

    /* Con el teclado sí se detiene y no vuelve: quien está tabulando por las
       fotos no quiere que el suelo se le mueva debajo. */
    function detener() {
      quieto = true;
      apagar();
      if (despertar) { clearTimeout(despertar); despertar = null; }
    }

    ['pointerdown', 'touchstart', 'wheel'].forEach(function (ev) {
      pista.addEventListener(ev, apartarse, { passive: true });
    });
    pista.addEventListener('keydown', detener);
    raiz.addEventListener('focusin', detener);

    /* Un paso de una foto, hacia donde diga la flecha.

       La versión anterior ajustaba el DESTINO en vez de la salida: si el
       paso se pasaba de la vuelta le restaba la vuelta entera, y si quedaba
       negativo se la sumaba. El número final era el correcto, pero el camino
       no: el navegador animaba desde donde estaba hasta ese punto, o sea la
       tira entera al revés. Medido: con la tira en el píxel 20, tocar
       «anterior» no retrocedía 178 px, se iba 1246 px hacia adelante, y ni
       siquiera suave —se quedaba un segundo quieta y pegaba el brinco.

       Lo que se ajusta ahora es la SALIDA, y sin animación: nos mudamos a la
       copia donde el paso cabe entero, cosa que el ojo no registra porque lo
       que se ve es idéntico, y recién entonces se anima. Así lo que se anima
       es siempre una foto, nunca la tira.

       El tope de los bucles es el mismo cinturón que el de las copias: si
       una medida volviera 0, esto colgaría la página.

       Y el movimiento se anima a mano, con un temporizador, en vez de pedir
       `scrollTo({behavior:'smooth'})`. No es capricho: ese smooth falló de
       tres maneras distintas al probarlo acá, todas calladas —se lo comía un
       scroll de la ventana que seguía en curso, se lo comía una asignación
       de scrollLeft hecha un instante antes, y a veces simplemente no hacía
       nada y la flecha quedaba muerta sin avisar—. El temporizador es el
       mismo mecanismo que mueve la tira sola diez líneas más arriba, y por
       la misma razón: es un camino solo, se ejercita siempre, y lo que hace
       se puede medir. Quien pidió menos movimiento recibe el salto seco. */
    var animacion = null;

    function correr(cuanto) {
      apartarse();
      if (animacion) { clearInterval(animacion); animacion = null; }

      if (vuelta > 0) {
        var maximo = pista.scrollWidth - pista.clientWidth;
        for (var i = 0; i < 6 && pista.scrollLeft + cuanto > maximo; i++) pista.scrollLeft -= vuelta;
        for (var j = 0; j < 6 && pista.scrollLeft + cuanto < 0; j++)      pista.scrollLeft += vuelta;
      }

      var desde = pista.scrollLeft;
      var hasta = desde + cuanto;
      if (menosMovimiento) { pista.scrollLeft = hasta; return; }

      var arranque = Date.now();
      var DURA = 320;
      animacion = setInterval(function () {
        var t = Math.min(1, (Date.now() - arranque) / DURA);
        var suave = 1 - Math.pow(1 - t, 3);   // frena al llegar, como el CSS
        pista.scrollLeft = Math.round(desde + (hasta - desde) * suave);
        if (t >= 1) { clearInterval(animacion); animacion = null; }
      }, 16);
    }
    function anchoFoto() {
      var r = fotos[0].getBoundingClientRect();
      return r.width + 10;   // el gap de carrusel.css
    }
    if (ant) ant.addEventListener('click', function () { correr(-anchoFoto()); });
    if (sig) sig.addEventListener('click', function () { correr(anchoFoto()); });

    /* Mientras el puntero está encima no corre, para poder mirar una foto.

       El filtro `pointerType !== 'mouse'` NO es decorativo: sin él la tira se
       muere en los teléfonos. Un navegador táctil, después de cada toque,
       dispara los eventos de ratón de mentira que esperan las páginas viejas
       —'mouseover', 'mouseenter', 'mousedown'…—, y el 'mouseleave' que haría
       el contrapeso no llega nunca, porque un dedo no se queda encima de
       nada. Resultado: `encima` se quedaba en true para siempre y la tira no
       volvía a arrancar.

       Esto se vio probándolo. Se midió el scroll, se simuló un toque en la
       flecha con la cadena completa de eventos de un teléfono, se esperaron
       7,5 s —casi el doble de TRAS_TOCAR— y la tira seguía exactamente en el
       mismo píxel. Antes del 31 de diciembre de 2026 no se notaba porque las
       flechas estaban escondidas en táctil y nadie tocaba el carrusel.

       Va con pointer y no con mouse porque un portátil con pantalla táctil
       cumple `(hover:hover) and (pointer:fine)` y recibe toques igual: mirar
       el medio no alcanza, hay que mirar de dónde viene cada evento. */
    raiz.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      encima = true; apagar();
    });
    raiz.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      encima = false; encender();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) apagar(); else encender();
    });

    /* ---------- se para cuando sale de pantalla ----------
       Un latido que mira la geometría, y no un IntersectionObserver: el
       observador depende del render y deja de reportar cuando el navegador
       congela la pestaña. Un latido es un camino solo, se ejercita siempre y
       no puede quedarse mudo. */
    function seVe() {
      var r = raiz.getBoundingClientRect();
      var alto = window.innerHeight || document.documentElement.clientHeight;
      return r.bottom > alto * 0.08 && r.top < alto * 0.92;
    }

    setInterval(function () {
      visible = seVe();
      if (visible) encender(); else apagar();
    }, 1200);

    window.addEventListener('resize', function () {
      medir();
      if (vuelta > 0 && pista.scrollLeft >= vuelta) pista.scrollLeft %= vuelta;
    });

    visible = seVe();
    encender();
  }

  function iniciar() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-carrusel]'), arrancar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
