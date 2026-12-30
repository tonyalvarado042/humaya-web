// HUMAYA Experience — los tres correos al huésped
//
// 15 de noviembre de 2026.
//
// 29 de diciembre de 2026: esta función vivía SOLO desplegada en Supabase, sin
// copia en el repositorio. Se trae acá al tocarla, porque una función que nadie
// puede leer ni revisar es una función que nadie puede arreglar.
//
// ── POR QUE NO SE MANDA DESDE CLOUDBEDS ─────────────────────────────────
// Se probo contra la API, con un metodo inventado como control para saber que
// significa cada respuesta:
//   getMessages / getGuestMessages  -> 404, igual que el metodo inventado
//   getEmailTemplates               -> 403 "restricted to third-party integrations"
// La mensajeria que se ve en el panel de Cloudbeds NO tiene API, y las
// plantillas de correo estan cerradas para una llave de propiedad. Asi que
// mandamos nosotros con Resend, que ya esta montado y funcionando.
//
// ── LOS TRES TOQUES ─────────────────────────────────────────────────────
//   1. confirmar_correo  al reservar     "una sola pregunta, un solo boton"
//   2. entrevista        7-10 dias antes  ocho preguntas, no obligatoria
//   3. check_in          al hacer el check-in en linea: la bienvenida
//
// El 3 cambio de naturaleza el 29 de diciembre de 2026. Antes PEDIA hacer el
// check-in y apuntaba a un formulario que no existia, asi que la funcion lo
// rechazaba con `falta_formulario` para no mandar un correo roto. Hoy el
// formulario existe —`stayhumaya.com/checkin`— y Tony escribio el texto el
// mismo: es un acuse de bienvenida para quien YA se registro. Ya no pide nada,
// asi que ya no hay nada que pueda rebotar, y el candado se quito.
//
// ── NINGUN ENVIO MASIVO, Y NINGUN ENVIO A SECAS ─────────────────────────
// A proposito no existe una accion "mandar a todos". Se manda de a uno, y
// antes hay `vista_previa`, que arma el correo y lo devuelve sin mandarlo.
// Regla de Tony, del 28 de diciembre, que reemplaza a la vieja de "ningun
// envio masivo": «primero dame el correo para verlo que vas a enviar, nunca
// envies nada sin te que confirme antes». De a uno tambien cuenta.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const REMITENTE = "HUMAYA <reservations@stayhumaya.com>";

// Aviso interno. Tony, 29 de diciembre: «a reservations debe venir los datos
// del cliente y confirmar que lleno el form». Al principio se hizo con un bcc
// de la bienvenida, y estaba mal: una copia ciega es el MISMO correo que lee el
// huesped, y no trae ni la alergia ni el telefono ni nada que recepcion
// necesite. Son dos correos distintos y van por caminos distintos.
//
// A QUIEN le llega NO se decide aca. Ya existe desde el 22 de octubre de 2026:
// `cta_avisos_formularios`, una fila por formulario, que Tony edita en el CRM
// en Ajustes -> «Ver a quien le avisa cada formulario». Hardcodear el buzon
// seria un segundo lugar donde cambiarlo, y dos lugares se desincronizan.
//
// Ojo con el respaldo: `checkin_stayhumaya` NO tenia fila, y sin fila la
// funcion cae al aviso global, que son los correos de Tony y NO incluye
// reservations@. O sea que confiar en el respaldo global habria mandado el
// aviso a otro lado. La fila se creo el 29 de diciembre con reservations@.
const FUENTE_CHECKIN = "checkin_stayhumaya";
const RECEPCION = "reservations@stayhumaya.com";

// Buzon de prueba de Resend: acepta el envio y no lo entrega a nadie. Sirve
// para correr el camino completo de "enviar" -- armado, llamada a Resend,
// registro, manejo de error -- sin escribirle a un huesped de verdad.
// Con `a_prueba: true` el correo va aca, el registro queda marcado "(prueba)"
// y por eso NO cuenta para el candado de "no dos veces el mismo toque".
const BUZON_CIEGO = "delivered@resend.dev";
const BASE_APP = "https://experience.stayhumaya.com";
const BASE_WEB = "https://stayhumaya.com";

type Toque = "confirmar_correo" | "entrevista" | "check_in";
type Idioma = "en" | "es";

const TOQUES: Toque[] = ["confirmar_correo", "entrevista", "check_in"];

/** Comparacion en tiempo constante, para que el secreto no se filtre por el reloj. */
function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

async function leerSecreto(db: SupabaseClient, nombre: string): Promise<string | null> {
  const { data } = await db.rpc("cta_leer_secreto", { p_nombre: nombre });
  return (data as string | null) ?? null;
}

/**
 * El idioma del huesped.
 *
 * Quien reservo en el sitio de Humaya lo hizo en espanol; quien entro por una
 * OTA casi siempre es de afuera: 53 de las 62 reservas reales vinieron de
 * Airbnb, Expedia y Booking. Es una apuesta, no un dato — por eso el primer
 * correo aprovecha para preguntarselo.
 */
function idiomaDe(fuente: string | null): Idioma {
  if (!fuente) return "en";
  return /website|booking engine/i.test(fuente) ? "es" : "en";
}

function nombrePila(completo: string | null): string {
  if (!completo) return "";
  const limpio = completo.trim().split(/\s+/)[0] ?? "";
  // "GALLOWAY" -> "Galloway". Las OTAs mandan de todo.
  return limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
}

function fechaLarga(iso: string, idioma: Idioma): string {
  // Mediodia UTC y timeZone UTC: una fecha sin hora no debe correrse un dia
  // por el huso de quien la lee.
  return new Intl.DateTimeFormat(idioma === "es" ? "es-CR" : "en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
}

function diasHasta(iso: string): number {
  const hoy = new Date(new Date().toISOString().slice(0, 10) + "T12:00:00Z").getTime();
  const dia = new Date(`${iso.slice(0, 10)}T12:00:00Z`).getTime();
  return Math.round((dia - hoy) / 86400000);
}

interface Reserva {
  id: string;
  cloudbeds_reservation_id: string;
  guest_name: string | null;
  email: string | null;
  checkin: string;
  checkout: string;
  estado: string;
  fuente: string | null;
  confirmacion_ota: string | null;
}

interface Armado {
  asunto: string;
  texto: string;
  boton: { etiqueta: string; url: string };
  cierre: string;
  /** Bloque practico aparte, bajo su propio titulo. Hoy solo lo usa la bienvenida. */
  seccion?: { titulo: string; texto: string };
  /** Imagen bajo la seccion. Enlazada, no adjunta: un adjunto pesa en cada envio. */
  imagen?: { url: string; alt: string; enlace: string };
}

function armar(toque: Toque, reserva: Reserva, idioma: Idioma): Armado {
  const nombre = nombrePila(reserva.guest_name);
  const hola = idioma === "es" ? `Hola ${nombre},` : `Hi ${nombre},`;
  const llegada = fechaLarga(reserva.checkin, idioma);
  const faltan = diasHasta(reserva.checkin);
  // `??` no atrapa la cadena vacia, y las reservas del sitio llegan con
  // confirmacion_ota = "" en vez de null: el enlace salia como "?c=".
  // Comprobado en la vista previa, no supuesto.
  const codigo = (reserva.confirmacion_ota || reserva.cloudbeds_reservation_id || "").trim();
  const enlace = codigo
    ? `${BASE_APP}/entrada?c=${encodeURIComponent(codigo)}`
    : `${BASE_APP}/entrada`;

  // Solo las OTAs mandan una direccion de reenvio. Quien reservo en el sitio
  // de Humaya dio SU correo: decirle que es un alias seria mentirle, y en la
  // primera prueba el correo en espanol decia "una direccion de reenvio de
  // Website/Booking Engine", que ademas es un nombre interno.
  const PROPIO = /website|booking engine|direct|phone|walk|email/i;
  const esAlias = !!reserva.fuente && !PROPIO.test(reserva.fuente);
  const ota = esAlias ? reserva.fuente!.replace(/\s*\(API\)\s*/i, "").trim() : null;

  if (toque === "confirmar_correo") {
    return idioma === "es"
      ? {
          asunto: "Tu estadía en HUMAYA — una sola cosa",
          texto: [
            hola,
            `Nos alegra que vengas. Llegás el ${llegada}, y de aquí a entonces nos gustaría preparar algunas cosas para vos.`,
            ota
              ? `Para eso necesitamos una cosa: un correo que de verdad leas. El que vino con tu reserva es una dirección de reenvío de ${ota}, y preferimos que nada se pierda en el camino.`
              : "Reservaste directo con nosotros, así que ya tenemos cómo escribirte. Dejamos acá la puerta de tu estadía: ahí vas a ir encontrando todo lo que necesités antes de llegar.",
          ].join("\n\n"),
          boton: { etiqueta: ota ? "Confirmar mi correo" : "Abrir mi estadía", url: enlace },
          cierre:
            "Toma diez segundos. Te volvemos a escribir más cerca de tu llegada — no antes.",
        }
      : {
          asunto: "Your stay at HUMAYA — one quick thing",
          texto: [
            hola,
            `We're glad you're coming. You arrive ${llegada}, and between now and then we'd like to prepare a few things for you.`,
            ota
              ? `For that we need one thing: an email address you actually read. The one your booking came with is a forwarding address from ${ota}, and we'd rather not have anything get lost on the way.`
              : "You booked with us directly, so we already know how to reach you. Here's the door to your stay: everything you need before you arrive will show up there.",
          ].join("\n\n"),
          boton: { etiqueta: ota ? "Confirm my email" : "Open my stay", url: enlace },
          cierre:
            "It takes ten seconds. We'll write again closer to your arrival — not before.",
        };
  }

  if (toque === "entrevista") {
    const cuantos = Math.max(faltan, 1);
    return idioma === "es"
      ? {
          asunto: "Antes de que llegués — para preparar tus días",
          texto: [
            hola,
            `Llegás en ${cuantos} ${cuantos === 1 ? "día" : "días"}. Antes de eso nos gustaría saber algunas cosas de vos: cómo dormís, cómo te movés, qué comés, qué esperás sacar de estos días.`,
            "No es un formulario para nuestros registros. Es lo que nos permite tener tu villa, tu comida y tu semana listas como las necesitás, en vez de entregarte un horario genérico cuando entrés por la puerta.",
            "Ocho preguntas. Como cuatro minutos.",
          ].join("\n\n"),
          boton: { etiqueta: "Contanos de vos", url: `${enlace}&ir=entrevista` },
          cierre:
            "Si preferís no hacerlo, no hay ningún problema: vamos a estar listos para vos igual.",
        }
      : {
          asunto: "Before you arrive — so we can prepare your days",
          texto: [
            hola,
            `You arrive in ${cuantos} ${cuantos === 1 ? "day" : "days"}. Before you do, we'd like to know a few things about you — how you sleep, how you move, what you eat, what you're hoping to get out of these days.`,
            "It's not a form for our records. It's what lets us have your villa, your food and your week ready the way you need it, instead of handing you a generic schedule when you walk in.",
            "Eight questions. About four minutes.",
          ].join("\n\n"),
          boton: { etiqueta: "Tell us about you", url: `${enlace}&ir=entrevista` },
          cierre: "If you'd rather not, that's completely fine — we'll still be ready for you.",
        };
  }

  // ── check_in: la bienvenida de quien YA se registro ─────────────────────
  //
  // El cuerpo en ingles lo escribio Tony el 28 de diciembre de 2026 y lo aprobo
  // el 29, palabra por palabra. NO se reescribe ni se "mejora": es la voz del
  // hotel, no la nuestra. El espanol es traduccion suya, para el huesped que
  // reservo en el sitio.
  //
  // El horario —3 p. m., 11 a. m., recepcion de 8 a 7— y la direccion son los
  // de la web, verificados contra `/llegar/`. El 6 a 9 que decia antes estaba
  // inventado y se corrigio el 28 de diciembre en trece lugares.
  //
  // El boton va a `/llegar/` y NO al pin de Google Maps: la ficha de Google
  // tiene la direccion equivocada y el pin esta corrido. Lo decidio Tony el 29
  // de diciembre. La pagina ademas se corrige sin reenviar un solo correo.
  const mapa = {
    url: `${BASE_WEB}/assets/img/mapa-locacion-movil.jpg`,
    alt:
      idioma === "es"
        ? "Mapa de cómo llegar a Humaya desde el parque central de La Fortuna"
        : "Map showing how to reach Humaya from the central park of La Fortuna",
    enlace: idioma === "es" ? `${BASE_WEB}/llegar/` : `${BASE_WEB}/en/getting-here/`,
  };

  return idioma === "es"
    ? {
        asunto: "Bienvenido a HUMAYA — tu check-in está listo",
        texto: [
          `Estimado ${nombre},`,
          "¡Una cálida bienvenida a HUMAYA!",
          "Gracias por elegir quedarte con nosotros y por ser parte de este nuevo proyecto en La Fortuna, Costa Rica.",
          "Como hotel recién abierto, todavía estamos terminando algunos detalles y mejoras. Agradecemos de verdad tu comprensión mientras seguimos dándole vida a nuestra visión.",
          "Tu comodidad y bienestar son nuestra mayor prioridad. Si algo te incomoda, hay ruido, o cualquier cosa que pueda afectar tu estadía, decíselo a nuestro equipo de inmediato para que lo resolvamos.",
          "También recibimos con gusto tus comentarios y sugerencias: nos ayudan a crecer y a crear una mejor experiencia para nuestros huéspedes.",
          "Gracias por ser parte de nuestro camino. Esperamos que tu estadía sea cómoda, memorable y realmente especial.",
          "¡Pura Vida!\nEl equipo de HUMAYA",
        ].join("\n\n"),
        seccion: {
          titulo: "Antes de llegar",
          texto: [
            "Ya tenemos los datos de tu check-in: cuando llegués solo te entregamos la llave.",
            "La entrada es a partir de las 3:00 p. m. y la salida hasta las 11:00 a. m. Recepción atiende de 8:00 a. m. a 7:00 p. m. Si vas a llegar fuera de ese horario, avisanos antes por WhatsApp al +506 6444 6939 o a reservations@stayhumaya.com y coordinamos para que alguien te espere.",
            "Estamos a 1,6 km al norte del parque central de La Fortuna y 400 metros al oeste por Calle Humaya. El último tramo es de lastre y cruza un puente, pero no necesitás 4x4.",
          ].join("\n\n"),
        },
        imagen: mapa,
        boton: { etiqueta: "Cómo llegar", url: mapa.enlace },
        cierre: `Nos vemos el ${llegada}.`,
      }
    : {
        asunto: "Welcome to HUMAYA — you're checked in",
        texto: [
          `Dear ${nombre},`,
          "A warm welcome to HUMAYA!",
          "Thank you for choosing to stay with us and for being part of this exciting new project in La Fortuna, Costa Rica.",
          "As a newly opened hotel, we are still completing a few final details and improvements. We truly appreciate your understanding as we continue bringing our vision to life.",
          "Your comfort and well-being are our highest priorities. If you experience any inconvenience, noise, or anything that could affect your stay, please let our team know immediately so we can take care of it.",
          "We also welcome your feedback and suggestions, as they help us grow and create an even better experience for our guests.",
          "Thank you for being part of our journey. We look forward to making your stay comfortable, memorable, and truly special.",
          "Pura Vida!\nThe HUMAYA Team",
        ].join("\n\n"),
        seccion: {
          titulo: "Before you arrive",
          texto: [
            "We have your check-in details — when you get here we just hand you the key.",
            "Check-in is from 3:00 p.m. and check-out is until 11:00 a.m. Reception is open from 8:00 a.m. to 7:00 p.m. If you will arrive outside those hours, let us know beforehand on WhatsApp at +506 6444 6939 or at reservations@stayhumaya.com, and we will arrange for someone to be there for you.",
            "We are 1.6 km north of the central park in La Fortuna and 400 metres west along Calle Humaya. The last stretch is gravel and crosses a bridge, but you do not need a 4x4.",
          ].join("\n\n"),
        },
        imagen: mapa,
        boton: { etiqueta: "How to get here", url: mapa.enlace },
        cierre: `See you on ${llegada}.`,
      };
}

function escapar(texto: string) {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── El aviso a recepcion ────────────────────────────────────────────────
//
// Lo que recepcion necesita saber de alguien que acaba de llenar el formulario,
// y NADA mas. En particular:
//
// **El numero de documento no va.** Ni aca ni al CRM. Vive solo en la tabla
// cerrada, con RLS prendida y permisos unicamente para service_role. Un correo
// se reenvia, se archiva y se filtra; un numero de pasaporte en un correo es un
// numero de pasaporte suelto para siempre. Se dice QUE lo entrego y de que tipo.
//
// La alergia va arriba y destacada: es lo unico de este correo que puede
// arruinarle la estadia a alguien si nadie lo lee. El primer check-in real de
// Humaya declaraba una restriccion alimentaria de dos menores y estuvo un dia
// entero sin que nadie la viera, porque este correo no existia todavia.
// (Lo que declara el huesped no se cita en el codigo ni en los commits: es
//  dato de salud de una persona identificable. Se cuenta la leccion, no el caso.)
interface Huesped {
  id: string;
  reserva_a_nombre_de: string | null;
  nombre_completo: string | null;
  email: string | null;
  telefono: string | null;
  documento_tipo: string | null;
  documento_numero: string | null;
  nacionalidad: string | null;
  fecha_nacimiento: string | null;
  alergias: string | null;
  emergencia_nombre: string | null;
  emergencia_telefono: string | null;
  acepta_privacidad: boolean | null;
  creado_el: string;
}

function tieneAlgo(v: string | null | undefined): v is string {
  // "none", "ninguna" y "n/a" son respuestas de formulario, no datos: si se
  // dejan pasar, recepcion lee «Alergias: none» en rojo y aprende a ignorar
  // el aviso justo donde no debe.
  if (!v) return false;
  const limpio = v.trim();
  if (!limpio) return false;
  return !/^(none|ninguna?|ninguno|n\/?a|no|nada|-)\.?$/i.test(limpio);
}

/**
 * La reserva de un check-in, o null si no se puede saber con certeza.
 *
 * **No adivina.** Se midió contra los cinco check-ins reales que habia:
 *
 *   por correo ................ 1 de 5   (los demas reservaron por OTA y
 *                                         llenaron el form con su correo real)
 *   + por nombre exacto ....... 3 de 5
 *   los otros dos fallaron por el nombre: uno puso su nombre completo y la
 *   reserva tenia el diminutivo; el otro omitio la inicial del segundo nombre
 *   que la OTA si mando.
 *
 * Emparejar por apellido arreglaria esos dos y romperia algo peor: una de esas
 * dos reservas comparte apellido y fecha con OTRA reserva, casi seguro la del
 * acompanante. Un emparejamiento difuso le mandaria a uno las fechas del otro,
 * o le ensenaria a uno los datos del otro. Mejor no mandar nada y decirlo.
 *
 * (Sin nombres de huespedes en el codigo: son personas identificables y esto
 *  queda en el historial para siempre. Se cuenta la forma del caso, no quien.)
 */
async function reservaDe(db: SupabaseClient, gente: Huesped[]): Promise<Reserva | null> {
  const COLUMNAS =
    "id,cloudbeds_reservation_id,guest_name,email,checkin,checkout,estado,fuente,confirmacion_ota";

  // 1. Por correo. Es el unico vinculo que no depende de como se escriba un nombre.
  const correos = gente.map((h) => h.email).filter(Boolean) as string[];
  if (correos.length) {
    const { data } = await db
      .from("humaya_cloudbeds_reservas")
      .select(COLUMNAS)
      .in("email", correos)
      .is("eliminada_en", null)
      .limit(2);
    const filas = (data ?? []) as Reserva[];
    if (filas.length === 1) return filas[0];
  }

  // 2. Por nombre exacto, y SOLO si hay una. Dos con el mismo nombre es
  //    justamente el caso en que no se puede elegir.
  const nombre = (gente[0].reserva_a_nombre_de ?? "").trim();
  if (nombre) {
    const { data } = await db
      .from("humaya_cloudbeds_reservas")
      .select(COLUMNAS)
      .ilike("guest_name", nombre)
      .is("eliminada_en", null)
      .limit(2);
    const filas = (data ?? []) as Reserva[];
    if (filas.length === 1) return filas[0];
  }

  return null;
}

function avisoRecepcion(gente: Huesped[], reserva: Reserva | null) {
  const cabeza = gente[0];
  const aNombreDe = cabeza.reserva_a_nombre_de || cabeza.nombre_completo || "sin nombre";
  const alergias = gente.filter((h) => tieneAlgo(h.alergias));

  // Cuando no hay reserva ligada, recepcion tiene que SABER que hay algo
  // pendiente de su parte: el huesped no recibio la bienvenida. Decir solo
  // «sin reserva ligada» seria un dato tecnico que nadie sabe que hacer con el.
  const fechas = reserva
    ? `${fechaLarga(reserva.checkin, "es")} → ${fechaLarga(reserva.checkout, "es")}`
    : "⚠ No se pudo identificar la reserva: el nombre y el correo del formulario no coinciden con ninguna. NO se le mandó la bienvenida — hay que buscarla en Cloudbeds y mandársela a mano.";

  const filas = gente
    .map((h) => {
      const campos: string[] = [];
      if (h.nacionalidad) campos.push(`Nacionalidad: ${h.nacionalidad}`);
      if (h.fecha_nacimiento) campos.push(`Nacimiento: ${h.fecha_nacimiento}`);
      if (h.telefono) campos.push(`Tel: ${h.telefono}`);
      if (h.email) campos.push(`Correo: ${h.email}`);
      // el tipo si, el numero NO
      if (h.documento_numero) campos.push(`Documento: ${h.documento_tipo ?? "sin tipo"} (entregado)`);
      else campos.push("Documento: NO entregado");
      if (tieneAlgo(h.emergencia_nombre)) {
        campos.push(
          `Emergencia: ${h.emergencia_nombre}${h.emergencia_telefono ? ` · ${h.emergencia_telefono}` : ""}`,
        );
      }
      return { nombre: h.nombre_completo ?? "sin nombre", campos, alergia: tieneAlgo(h.alergias) ? h.alergias : null };
    });

  const asunto = `Check-in completado — ${aNombreDe}${alergias.length ? " · CON ALERGIAS" : ""}`;

  const texto = [
    `${gente.length === 1 ? "Un huésped llenó" : `${gente.length} huéspedes llenaron`} el formulario de check-in en stayhumaya.com.`,
    `Reserva a nombre de: ${aNombreDe}`,
    `Fechas: ${fechas}`,
    alergias.length
      ? "ATENCION — ALERGIAS O RESTRICCIONES:\n" +
        alergias.map((h) => `· ${h.nombre_completo}: ${h.alergias}`).join("\n")
      : "Alergias o restricciones: ninguna declarada.",
    filas
      .map((f) => `${f.nombre}\n${f.campos.map((c) => `  ${c}`).join("\n")}`)
      .join("\n\n"),
    "El número de documento no se incluye en este correo a propósito: vive solo en la tabla cerrada del sistema.",
  ].join("\n\n");

  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(asunto)}</title></head>
<body style="margin:0;padding:0;background:#f4f0e8;font-family:Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f0e8">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:2px">
        <tr><td style="padding:30px 30px 6px">
          <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#c6a363">Humaya · recepción</div>
          <p style="margin:14px 0 0;font-size:19px;line-height:1.35;color:#1d2521"><strong>Check-in completado</strong></p>
          <p style="margin:6px 0 0;font-size:15px;color:#2c2c2c">${escapar(aNombreDe)}</p>
          <p style="margin:4px 0 0;font-size:14px;color:#6b6b6b">${escapar(fechas)}</p>
        </td></tr>
        ${
          alergias.length
            ? `<tr><td style="padding:18px 30px 0">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf4f3;border-left:3px solid #b3402f;border-radius:2px">
            <tr><td style="padding:14px 16px">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b3402f;margin-bottom:8px">Alergias o restricciones</div>
              ${alergias.map((h) => `<p style="margin:0 0 6px;font-size:15px;line-height:1.5;color:#2c2c2c"><strong>${escapar(h.nombre_completo ?? "")}:</strong> ${escapar(h.alergias ?? "")}</p>`).join("")}
            </td></tr>
          </table>
        </td></tr>`
            : `<tr><td style="padding:16px 30px 0"><p style="margin:0;font-size:14px;color:#6b6b6b">Alergias o restricciones: ninguna declarada.</p></td></tr>`
        }
        <tr><td style="padding:22px 30px 8px">
          ${filas
            .map(
              (f) => `<div style="border-top:1px solid #e8e2d6;padding:16px 0 4px">
            <p style="margin:0 0 8px;font-size:16px;color:#1d2521"><strong>${escapar(f.nombre)}</strong></p>
            ${f.campos.map((c) => `<p style="margin:0 0 4px;font-size:14px;line-height:1.5;color:#4a4a4a">${escapar(c)}</p>`).join("")}
          </div>`,
            )
            .join("")}
        </td></tr>
        <tr><td style="padding:10px 30px 30px;border-top:1px solid #e8e2d6">
          <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8a8a8a">
            El número de documento no va en este correo a propósito: vive solo en la tabla cerrada del sistema.<br>
            Formulario recibido el ${escapar(new Date(cabeza.creado_el).toISOString().slice(0, 10))}.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return { asunto, texto, html, con_alergias: alergias.length > 0 };
}

function parrafos(texto: string) {
  return texto
    .split("\n\n")
    .map(
      (p) =>
        `<p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#2c2c2c">${escapar(p).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

/**
 * El HTML del correo.
 *
 * El <meta charset> NO es opcional: sin el, los acuses en aleman y frances
 * salieron meses con los acentos rotos. Tablas y estilos en linea porque los
 * clientes de correo siguen sin entender flexbox.
 */
function html(armado: Armado, idioma: Idioma) {
  const cuerpo = parrafos(armado.texto);

  // El mapa va enlazado y no adjunto: adjuntarlo son 140 KB en cada envio, y
  // muchos clientes de correo lo meterian ademas al final como archivo suelto.
  // width y height van en el atributo porque Outlook ignora el CSS de la imagen.
  const imagen = armado.imagen
    ? `<tr><td style="padding:4px 32px 24px">
          <a href="${escapar(armado.imagen.enlace)}" style="text-decoration:none">
            <img src="${escapar(armado.imagen.url)}" alt="${escapar(armado.imagen.alt)}" width="476" style="display:block;width:100%;max-width:476px;height:auto;border:1px solid #e8e2d6;border-radius:2px">
          </a>
        </td></tr>`
    : "";

  const seccion = armado.seccion
    ? `<tr><td style="padding:8px 32px 0;font-family:Helvetica,Arial,sans-serif">
          <div style="border-top:1px solid #e8e2d6;padding-top:26px">
            <div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#c6a363;margin:0 0 14px">${escapar(armado.seccion.titulo)}</div>
            ${parrafos(armado.seccion.texto)}
          </div>
        </td></tr>`
    : "";

  return `<!doctype html>
<html lang="${idioma}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(armado.asunto)}</title></head>
<body style="margin:0;padding:0;background:#f4f0e8">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f0e8">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#ffffff;border-radius:2px">
        <tr><td style="padding:36px 32px 8px">
          <div style="font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#c6a363;font-family:Helvetica,Arial,sans-serif">Humaya</div>
        </td></tr>
        <tr><td style="padding:16px 32px 0;font-family:Helvetica,Arial,sans-serif">
          ${cuerpo}
        </td></tr>
        ${seccion}
        ${imagen}
        <tr><td style="padding:10px 32px 28px" align="left">
          <a href="${escapar(armado.boton.url)}" style="display:inline-block;background:#1d2521;color:#f4f0e8;text-decoration:none;padding:13px 26px;border-radius:999px;font-family:Helvetica,Arial,sans-serif;font-size:15px">${escapar(armado.boton.etiqueta)}</a>
        </td></tr>
        <tr><td style="padding:0 32px 36px;font-family:Helvetica,Arial,sans-serif">
          <p style="margin:0;font-size:14px;line-height:1.6;color:#6b6b6b">${escapar(armado.cierre).replace(/\n/g, "<br>")}</p>
        </td></tr>
        <tr><td style="padding:0 32px 32px;border-top:1px solid #e8e2d6;font-family:Helvetica,Arial,sans-serif">
          <p style="margin:20px 0 0;font-size:13px;color:#8a8a8a">
            <strong style="color:#2c2c2c">HUMAYA</strong><br>
            ${idioma === "es" ? "La Fortuna, al pie del Volcán Arenal, Costa Rica" : "La Fortuna, at the foot of the Arenal volcano, Costa Rica"}<br>
            reservations@stayhumaya.com
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function textoPlano(armado: Armado) {
  const bloques = [armado.texto];
  if (armado.seccion) {
    bloques.push(`${armado.seccion.titulo.toUpperCase()}\n\n${armado.seccion.texto}`);
  }
  bloques.push(`${armado.boton.etiqueta}: ${armado.boton.url}`);
  bloques.push(armado.cierre);
  bloques.push("—\nHUMAYA · La Fortuna, Costa Rica\nreservations@stayhumaya.com");
  return bloques.join("\n\n");
}

/**
 * Mandar un correo y dejar constancia. Un solo lugar.
 *
 * Antes esto estaba escrito dos veces \u2014 una por cada tipo de correo\u2014 y es
 * exactamente el error que se corrigio con el buzon de recepcion: dos lugares
 * donde cambiar lo mismo se desincronizan. Si manana hay que agregar un
 * reintento, o cambiar de proveedor, se toca aca y ya.
 *
 * **Registra pase lo que pase**, incluso si Resend falla: una fila con
 * `estado: 'error'` es como se entera alguien de que un correo no salio. Sin
 * ella el fallo es invisible, y un correo que falla callado cuesta mas que uno
 * que falla.
 */
async function mandar(
  db: SupabaseClient,
  correo: {
    para: string[];
    asunto: string;
    html: string;
    texto: string;
    deDonde: string;
    referencia: Record<string, unknown>;
    esPrueba: boolean;
  },
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "sin_resend" };

  const respuesta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: REMITENTE,
      to: correo.para,
      subject: correo.esPrueba ? `[PRUEBA] ${correo.asunto}` : correo.asunto,
      html: correo.html,
      text: correo.texto,
    }),
  });
  const res = (await respuesta.json().catch(() => ({}))) as { id?: string; message?: string };
  const fallo = respuesta.ok ? null : (res.message ?? `http_${respuesta.status}`);

  await db.from("cta_correos_enviados").insert({
    para: correo.para.join(", "),
    de: REMITENTE,
    asunto: correo.asunto,
    cuerpo_html: correo.html,
    cuerpo_texto: correo.texto,
    de_donde: correo.esPrueba ? `${correo.deDonde} (prueba)` : correo.deDonde,
    referencia: { ...correo.referencia, a_prueba: correo.esPrueba || undefined },
    id_resend: res.id ?? null,
    estado: fallo ? "error" : "enviado",
    error: fallo,
  });

  return fallo ? { ok: false, error: fallo } : { ok: true, id: res.id };
}

Deno.serve(async (request) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "content-type, x-humaya-key, authorization, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const headers = { ...cors, "Content-Type": "application/json" };

  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), { status: 405, headers });
  }

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const esperado = await leerSecreto(db, "CLOUDBEDS_WEBHOOK_SECRET");
  const presentado = request.headers.get("x-humaya-key") ?? "";
  if (!esperado || !igual(presentado, esperado)) {
    return new Response(JSON.stringify({ error: "no_autorizado" }), { status: 401, headers });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "bad_json" }), { status: 400, headers });
  }

  const accion = String(body.action ?? "");
  const toque = String(body.toque ?? "") as Toque;

  // Direcciones de prueba: el correo se arma igual que de verdad pero se
  // entrega aca. Sirve para que Tony lo vea llegar a su bandeja antes de que
  // lo reciba un huesped. Un envio con `probar_a` NO cuenta para el candado de
  // "no dos veces", y queda registrado como prueba.
  const probarA = Array.isArray(body.probar_a)
    ? (body.probar_a as unknown[]).map(String).filter((d) => d.includes("@"))
    : [];
  const esPrueba = probarA.length > 0 || body.a_prueba === true;

  // ── Aviso a recepcion: quien lleno el formulario y que declaro ────────
  if (accion === "aviso_recepcion") {
    const checkinId = String(body.checkin_id ?? "");
    const aNombreDe = String(body.a_nombre_de ?? "");
    if (!checkinId && !aNombreDe) {
      return new Response(JSON.stringify({ error: "falta_checkin_id_o_a_nombre_de" }), {
        status: 400,
        headers,
      });
    }

    // Se busca por el nombre de la reserva y no por correo: de los cinco
    // check-ins reales, solo UNO traia un correo que coincidiera con su
    // reserva. Los demas reservaron por OTA y el formulario lo llenaron con su
    // correo de verdad, que es otro. Agrupar por correo perderia a los
    // acompanantes.
    let grupo = aNombreDe;
    if (!grupo) {
      const { data: uno } = await db
        .from("humaya_checkins")
        .select("reserva_a_nombre_de,nombre_completo")
        .eq("id", checkinId)
        .maybeSingle();
      if (!uno) {
        return new Response(JSON.stringify({ error: "checkin_no_existe" }), { status: 404, headers });
      }
      const u = uno as { reserva_a_nombre_de: string | null; nombre_completo: string | null };
      grupo = u.reserva_a_nombre_de || u.nombre_completo || "";
    }

    const { data: filas } = await db
      .from("humaya_checkins")
      .select(
        "id,reserva_a_nombre_de,nombre_completo,email,telefono,documento_tipo,documento_numero,nacionalidad,fecha_nacimiento,alergias,emergencia_nombre,emergencia_telefono,acepta_privacidad,creado_el",
      )
      .eq("reserva_a_nombre_de", grupo)
      .order("creado_el");

    const gente = (filas ?? []) as Huesped[];
    if (!gente.length) {
      return new Response(JSON.stringify({ error: "sin_checkins", grupo }), { status: 404, headers });
    }

    const reserva = await reservaDe(db, gente);
    const aviso = avisoRecepcion(gente, reserva);

    // A quien le avisa este formulario lo dice el CRM, no este archivo.
    // `RECEPCION` queda solo de ultimo recurso, por si la fila se borra: un
    // aviso con una alergia adentro no se puede quedar sin destinatario.
    let destinos = probarA;
    if (!destinos.length) {
      const { data: aQuien } = await db.rpc("cta_correos_de_aviso", { p_fuente: FUENTE_CHECKIN });
      const lista = (((aQuien as { para?: unknown[] } | null)?.para ?? []) as unknown[])
        .map(String)
        .filter((d) => d.includes("@"));
      destinos = lista.length ? lista : [RECEPCION];
    }

    if (String(body.modo ?? "") === "vista_previa") {
      return new Response(
        JSON.stringify({ ok: true, grupo, huespedes: gente.length, para: destinos, ...aviso }),
        { headers },
      );
    }

    const aRecepcion = await mandar(db, {
      para: destinos,
      asunto: aviso.asunto,
      html: aviso.html,
      texto: aviso.texto,
      deDonde: "humaya_aviso_recepcion",
      referencia: { grupo, huespedes: gente.length, con_alergias: aviso.con_alergias },
      esPrueba,
    });

    // La bienvenida al huesped. Solo cuando el trigger lo pide (`tambien_al_huesped`)
    // y solo si la reserva ligo sin ambiguedad: sin reserva no hay fecha de
    // llegada, y el correo cierra con «See you on ...». El aviso de arriba ya le
    // dijo a recepcion que quedo pendiente.
    let bienvenida: { mandada: boolean; por_que_no?: string; id?: string } = {
      mandada: false,
      por_que_no: "no se pidio",
    };

    if (body.tambien_al_huesped === true) {
      if (!reserva) {
        bienvenida = { mandada: false, por_que_no: "la reserva no ligo" };
      } else if (!reserva.email && !probarA.length) {
        bienvenida = { mandada: false, por_que_no: "la reserva no tiene correo" };
      } else {
        // El mismo candado de siempre: no dos veces a la misma reserva.
        const { data: repetido } = esPrueba
          ? { data: null }
          : await db
              .from("cta_correos_enviados")
              .select("id")
              .eq("de_donde", "humaya_check_in")
              .contains("referencia", { reserva_id: reserva.id })
              .maybeSingle();

        if (repetido) {
          bienvenida = { mandada: false, por_que_no: "ya se le habia mandado" };
        } else {
          const idioma: Idioma = idiomaDe(reserva.fuente);
          const armado = armar("check_in", reserva, idioma);
          const r = await mandar(db, {
            para: probarA.length ? probarA : [reserva.email as string],
            asunto: armado.asunto,
            html: html(armado, idioma),
            texto: textoPlano(armado),
            deDonde: "humaya_check_in",
            referencia: {
              reserva_id: reserva.id,
              cloudbeds_id: reserva.cloudbeds_reservation_id,
              idioma,
              fuente: reserva.fuente,
              desde: "trigger_checkin",
              probado_a: probarA.length ? probarA : undefined,
            },
            esPrueba,
          });
          bienvenida = r.ok
            ? { mandada: true, id: r.id }
            : { mandada: false, por_que_no: r.error };
        }
      }
    }

    if (!aRecepcion.ok) {
      return new Response(
        JSON.stringify({ error: "resend_fallo", detalle: aRecepcion.error, bienvenida }),
        { status: 502, headers },
      );
    }
    return new Response(
      JSON.stringify({
        ok: true,
        grupo,
        huespedes: gente.length,
        con_alergias: aviso.con_alergias,
        reserva_ligada: reserva ? reserva.id : null,
        enviado_a: destinos,
        a_prueba: esPrueba || undefined,
        id_resend: aRecepcion.id ?? null,
        bienvenida,
      }),
      { headers },
    );
  }

  // ── Quien esta esperando cada toque ───────────────────────────────────
  if (accion === "pendientes") {
    const hoy = new Date().toISOString().slice(0, 10);
    const { data } = await db
      .from("humaya_cloudbeds_reservas")
      .select("id,cloudbeds_reservation_id,guest_name,email,checkin,checkout,estado,fuente,confirmacion_ota")
      .is("eliminada_en", null)
      .neq("estado", "canceled")
      .gte("checkout", hoy)
      .order("checkin");

    const reservas = (data ?? []) as Reserva[];
    const { data: yaEnviados } = await db
      .from("cta_correos_enviados")
      .select("de_donde,referencia")
      .like("de_donde", "humaya_%");

    const mandado = new Set(
      ((yaEnviados ?? []) as { de_donde: string; referencia: { reserva_id?: string } | null }[])
        .map((fila) => `${fila.de_donde}|${fila.referencia?.reserva_id ?? ""}`),
    );

    const resumen = TOQUES.map((t) => {
      const esperan = reservas.filter((reserva) => {
        if (mandado.has(`humaya_${t}|${reserva.id}`)) return false;
        if (!reserva.email) return false;
        const faltan = diasHasta(reserva.checkin);
        if (t === "confirmar_correo") return faltan > 10;
        if (t === "entrevista") return faltan <= 10 && faltan >= 2;
        return faltan <= 2 && faltan >= 0;
      });
      return { toque: t, esperan: esperan.length, ids: esperan.slice(0, 50).map((r) => r.id) };
    });

    return new Response(
      JSON.stringify({
        ok: true,
        activas: reservas.length,
        sin_correo: reservas.filter((r) => !r.email).length,
        toques: resumen,
      }),
      { headers },
    );
  }

  // ── Armar uno, con o sin mandarlo ─────────────────────────────────────
  if (accion !== "vista_previa" && accion !== "enviar") {
    return new Response(JSON.stringify({ error: "accion_desconocida" }), { status: 400, headers });
  }
  if (!TOQUES.includes(toque)) {
    return new Response(JSON.stringify({ error: "toque_desconocido" }), { status: 400, headers });
  }

  const reservaId = String(body.reserva_id ?? "");
  if (!reservaId) {
    return new Response(JSON.stringify({ error: "falta_reserva_id" }), { status: 400, headers });
  }

  const { data: fila } = await db
    .from("humaya_cloudbeds_reservas")
    .select("id,cloudbeds_reservation_id,guest_name,email,checkin,checkout,estado,fuente,confirmacion_ota")
    .eq("id", reservaId)
    .maybeSingle();

  if (!fila) {
    return new Response(JSON.stringify({ error: "reserva_no_existe" }), { status: 404, headers });
  }

  const reserva = fila as Reserva;
  const aPrueba = esPrueba;
  const idioma: Idioma = (body.idioma as Idioma) ?? idiomaDe(reserva.fuente);
  const armado = armar(toque, reserva, idioma);
  const cuerpoHtml = html(armado, idioma);
  const cuerpoTexto = textoPlano(armado);

  // A donde va de verdad. En una prueba va a las direcciones que pidieron; si
  // no, al huesped. Ya NO lleva copia ciega a recepcion: eso se hacia antes y
  // estaba mal, porque la copia era el mismo correo del huesped y no traia
  // ninguno de los datos que recepcion necesita. Ahora recepcion tiene su
  // propio correo, `aviso_recepcion`, con la alergia y los telefonos.
  const destinos = probarA.length
    ? probarA
    : [aPrueba ? BUZON_CIEGO : (reserva.email as string)];

  if (accion === "vista_previa") {
    return new Response(
      JSON.stringify({
        ok: true,
        toque,
        idioma,
        para: destinos,
        de: REMITENTE,
        asunto: armado.asunto,
        texto: cuerpoTexto,
        html: cuerpoHtml,
        se_puede_enviar: true,
      }),
      { headers },
    );
  }

  // ── Enviar de a uno ───────────────────────────────────────────────────
  // En una prueba no hace falta que la reserva tenga correo: va a las
  // direcciones que pidieron, no al huesped.
  if (!reserva.email && !probarA.length) {
    return new Response(JSON.stringify({ error: "sin_correo" }), { status: 409, headers });
  }

  // No dos veces el mismo toque a la misma reserva. Las pruebas no cuentan:
  // se registran con otro `de_donde`, asi que no aparecen en esta consulta.
  const { data: repetido } = aPrueba
    ? { data: null }
    : await db
        .from("cta_correos_enviados")
        .select("id,enviado_el")
        .eq("de_donde", `humaya_${toque}`)
        .contains("referencia", { reserva_id: reserva.id })
        .maybeSingle();

  if (repetido && body.otra_vez !== true) {
    return new Response(
      JSON.stringify({ error: "ya_enviado", enviado_el: (repetido as { enviado_el: string }).enviado_el }),
      { status: 409, headers },
    );
  }

  const r = await mandar(db, {
    para: destinos,
    asunto: armado.asunto,
    html: cuerpoHtml,
    texto: cuerpoTexto,
    deDonde: `humaya_${toque}`,
    referencia: {
      reserva_id: reserva.id,
      cloudbeds_id: reserva.cloudbeds_reservation_id,
      idioma,
      fuente: reserva.fuente,
      probado_a: probarA.length ? probarA : undefined,
    },
    esPrueba: aPrueba,
  });

  if (!r.ok) {
    return new Response(JSON.stringify({ error: "resend_fallo", detalle: r.error }), {
      status: r.error === "sin_resend" ? 500 : 502,
      headers,
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      enviado_a: destinos,
      a_prueba: aPrueba || undefined,
      id_resend: r.id ?? null,
    }),
    { headers },
  );
});
