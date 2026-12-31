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

    function correr(cuanto) {
      apartarse();
      var destino = pista.scrollLeft + cuanto;
      if (vuelta > 0) {
        if (destino >= vuelta) destino -= vuelta;
        if (destino < 0) destino += vuelta;
      }
      pista.scrollTo({ left: destino, behavior: 'smooth' });
    }
    function anchoFoto() {
      var r = fotos[0].getBoundingClientRect();
      return r.width + 10;   // el gap de carrusel.css
    }
    if (ant) ant.addEventListener('click', function () { correr(-anchoFoto()); });
    if (sig) sig.addEventListener('click', function () { correr(anchoFoto()); });

    // mientras el puntero está encima no corre, para poder mirar una foto
    raiz.addEventListener('mouseenter', function () { encima = true; apagar(); });
    raiz.addEventListener('mouseleave', function () { encima = false; encender(); });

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
