/* HUMAYA · carrusel de fotos
   -------------------------------------------------------------------------
   Tony, 28 de diciembre de 2026: «Debe moverse en automático y también
   poderse deslizar».

   El deslizamiento es scroll nativo con scroll-snap y vive en carrusel.css.
   Este archivo sólo hace tres cosas:

     1. avanzarlo solo cada POR_SEGUNDO segundos,
     2. parar el automático en cuanto la persona lo toca —y no volver a
        arrancarlo, porque reanudarlo le pelea el dedo al que está mirando,
     3. pintar los puntos y las flechas según dónde va.

   No arranca el automático si:
     - la persona pidió menos movimiento (prefers-reduced-motion),
     - el carrusel no se ve en pantalla,
     - la pestaña está en segundo plano.

   Si este archivo no carga, el carrusel sigue deslizándose a mano.

   Hay tres remiendos que parecen de más y no lo son. El scroll suave, el
   evento 'scroll' y requestAnimationFrame los mueve el RENDER, y un navegador
   que desprioriza la pestaña los congela: sin ellos el carrusel se queda
   quieto y callado, que es el peor de los fallos. Por eso el automático se
   apoya en temporizadores, que sí corren, y cada remiendo dice por qué está.
   Se comprobaron uno por uno con el render congelado a propósito. */

(function () {
  'use strict';

  var POR_SEGUNDO = 5200;

  var menosMovimiento =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function arrancar(raiz) {
    var pista = raiz.querySelector('[data-pista]');
    if (!pista) return;

    var dias = Array.prototype.slice.call(pista.children);
    if (dias.length < 2) return;

    var ant = raiz.querySelector('[data-ant]');
    var sig = raiz.querySelector('[data-sig]');
    var cajaPuntos = raiz.querySelector('[data-puntos]');
    var reloj = null;
    // lo pone el latido de más abajo, mirando la geometría
    var visible = true;
    var tocado = false;
    var actual = 0;

    /* ---------- puntos ---------- */
    var puntos = [];
    if (cajaPuntos) {
      dias.forEach(function (dia, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'carrusel-punto';
        var pie = dia.querySelector('figcaption');
        b.setAttribute(
          'aria-label',
          'Ir a la foto ' + (i + 1) + (pie ? ': ' + pie.textContent.trim() : '')
        );
        b.addEventListener('click', function () {
          detener();
          irA(i);
        });
        cajaPuntos.appendChild(b);
        puntos.push(b);
      });
    }

    /* offsetLeft se mide contra el offsetParent, que no tiene por qué ser la
       pista: eso dejaba el encuadre corrido. Los rect sí son exactos. */
    function dondeEmpieza(dia) {
      return pista.scrollLeft + (dia.getBoundingClientRect().left - pista.getBoundingClientRect().left);
    }

    /* Las fotos van con loading="lazy" para no pesar en la carga de la página,
       pero entonces la siguiente puede no estar lista cuando el carrusel
       avanza y se vería un hueco negro. Se pide siempre una por delante. */
    function adelantar(i) {
      [i, i + 1].forEach(function (n) {
        var dia = dias[n];
        if (!dia) return;
        var img = dia.querySelector('img');
        if (img && img.loading === 'lazy') img.loading = 'eager';
      });
    }

    function irA(i) {
      adelantar(i);
      var meta = dondeEmpieza(dias[i]);
      pista.scrollTo({ left: meta, behavior: 'smooth' });

      /* El scroll suave lo anima el render, y un navegador que desprioriza la
         pestaña lo congela: la petición se pierde y el carrusel se queda
         pegado sin decir nada. Si a 1,2 s no llegó, se salta sin animación.
         Más vale un salto seco que un carrusel muerto. */
      setTimeout(function () {
        if (Math.abs(pista.scrollLeft - meta) > 8) {
          // asignar scrollLeft a secas TAMBIÉN se anima, porque el suave está
          // en el CSS de la pista: hay que apagarlo mientras dura el salto.
          var tenia = pista.style.scrollBehavior;
          pista.style.scrollBehavior = 'auto';
          pista.scrollLeft = meta;
          pista.style.scrollBehavior = tenia;
        }
        // y se repinta aquí mismo: el evento 'scroll' lo despacha el render,
        // así que tampoco se puede contar con él para mover el punto dorado.
        pintar();
      }, 1200);
    }

    function pintar() {
      // cuál está más cerca del centro de la pista
      var centro = pista.scrollLeft + pista.clientWidth / 2;
      var mejor = 0;
      var menor = Infinity;
      dias.forEach(function (dia, i) {
        var c = dondeEmpieza(dia) + dia.offsetWidth / 2;
        var d = Math.abs(c - centro);
        if (d < menor) { menor = d; mejor = i; }
      });
      actual = mejor;

      puntos.forEach(function (p, i) {
        if (i === mejor) p.setAttribute('aria-current', 'true');
        else p.removeAttribute('aria-current');
      });
      if (ant) ant.disabled = mejor === 0;
      if (sig) sig.disabled = mejor === dias.length - 1;
    }

    /* ---------- automático ---------- */
    function siguiente() {
      // se mira dónde está AHORA en vez de confiar en lo último pintado: si el
      // repintado se atrasa, el automático pediría siempre la misma foto.
      pintar();
      // al llegar al final vuelve al principio
      irA(actual >= dias.length - 1 ? 0 : actual + 1);
    }

    function encender() {
      if (reloj || tocado || menosMovimiento || !visible || document.hidden) return;
      reloj = setInterval(siguiente, POR_SEGUNDO);
    }

    function apagar() {
      if (reloj) { clearInterval(reloj); reloj = null; }
    }

    // lo toca una persona: se detiene y no vuelve
    function detener() {
      tocado = true;
      apagar();
    }

    ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (ev) {
      pista.addEventListener(ev, detener, { passive: true });
    });

    if (ant) ant.addEventListener('click', function () { detener(); irA(Math.max(0, actual - 1)); });
    if (sig) sig.addEventListener('click', function () { detener(); irA(Math.min(dias.length - 1, actual + 1)); });

    // mientras el puntero está encima no avanza, para poder mirar
    raiz.addEventListener('mouseenter', apagar);
    raiz.addEventListener('mouseleave', encender);
    raiz.addEventListener('focusin', detener);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) apagar(); else encender();
    });

    /* ---------- se pausa cuando sale de pantalla ----------
       Esto lo hacía un IntersectionObserver, y se cambió a propósito: el
       observador depende del render, y un navegador que desprioriza la pestaña
       deja de reportar. Cuando eso pasa, el carrusel se queda quieto y callado
       —parece que funciona y no funciona—, que es el peor de los fallos.

       Un latido que mira la geometría es un camino solo, se ejercita siempre y
       no puede quedarse mudo. Cuesta un vistazo cada 1,2 s y se apaga en cuanto
       alguien toca el carrusel. */
    function seVe() {
      var r = raiz.getBoundingClientRect();
      var alto = window.innerHeight || document.documentElement.clientHeight;
      return r.bottom > alto * 0.15 && r.top < alto * 0.85;
    }

    var latido = setInterval(function () {
      if (tocado) { clearInterval(latido); return; }
      visible = seVe();
      if (visible) { adelantar(actual); encender(); } else apagar();
    }, 1200);

    visible = seVe();
    if (visible) adelantar(0);
    encender();

    /* ---------- seguir el scroll para pintar ----------
       Con setTimeout y no con requestAnimationFrame: rAF se detiene cuando el
       navegador congela el render, y entonces los puntos dejan de seguir a la
       foto sin avisar. pintar() recorre ocho elementos, no hace falta ir por
       frame. */
    var pendiente = null;
    pista.addEventListener('scroll', function () {
      if (pendiente) return;
      pendiente = setTimeout(function () {
        pendiente = null;
        pintar();
      }, 90);
    }, { passive: true });

    window.addEventListener('resize', pintar);
    pintar();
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
