/* HUMAYA · PIXEL DE META

   Para apagarlo: dejar PIXEL vacio. Sin numero no se carga nada.

   Que mide:
     PageView          cada pagina publica
     InitiateCheckout  tocaron un boton que abre el motor de reservas
     Lead              el servidor confirmo una solicitud (evento humaya:lead,
                       que lanza el formulario de la portada)

   Que NO hace:
   - No manda nombre, correo ni telefono. `autoConfig` va en false: encendido,
     Meta lee por su cuenta los botones y los formularios de la pagina.
   - No se carga en visitas de Europa, porque la web no tiene aviso de
     cookies. Si el pais no se puede saber, tampoco se carga.
   - No va en checkin.html, confirmado.html, 404, presentacion, exp1 ni exp2. */
(function () {
  "use strict";

  var PIXEL = "1333661472276680";

  if (!/^\d{10,20}$/.test(PIXEL)) return;

  var EUROPA = ("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL " +
    "PL PT RO SK SI ES SE IS LI NO GB CH").split(" ");

  var listo = false;
  var cola = [];

  function mandar(evento, opciones) {
    if (!listo) { cola.push([evento, opciones]); return; }
    window.fbq("trackSingle", PIXEL, evento, {}, opciones || {});
  }

  function cargar() {
    if (listo) return;
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
    document,"script","https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("set", "autoConfig", false, PIXEL);
    window.fbq("init", PIXEL);
    listo = true;
    mandar("PageView");
    cola.splice(0).forEach(function (x) { mandar(x[0], x[1]); });
  }

  function decidir(pais) {
    if (/^[A-Z]{2}$/.test(pais || "") && EUROPA.indexOf(pais) === -1) cargar();
    else cola = [];
  }

  /* origen.js ya pudo haber guardado el pais en esta visita. */
  function paisGuardado() {
    try { return (JSON.parse(sessionStorage.getItem("humaya.origen")) || {}).pais || ""; }
    catch (e) { return ""; }
  }

  document.addEventListener("humaya:lead", function (ev) {
    var id = ev.detail && ev.detail.id;
    mandar("Lead", id ? { eventID: id } : {});
  });
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest("[data-reservar]");
    if (b) mandar("InitiateCheckout");
  }, true);

  var pais = paisGuardado();
  if (pais) { decidir(pais); return; }
  fetch("/cdn-cgi/trace", { cache: "no-store" })
    .then(function (r) { return r.ok ? r.text() : ""; })
    .then(function (t) { decidir((/(?:^|\n)loc=([A-Z]{2})/.exec(t) || [])[1]); })
    .catch(function () { decidir(""); });
})();
