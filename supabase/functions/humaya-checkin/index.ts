// HUMAYA · check-in en linea del huesped
//
// Endpoint publico: POST { reserva, nombre, correo, telefono, documentoTipo,
// documentoNumero, nacionalidad?, nacimiento?, alergias?, emergenciaNombre?,
// emergenciaTelefono?, privacidad, idioma?, website? }
//
// ── Por que existe esta funcion y no un fetch directo desde la pagina ───────
// Porque aca entran NUMEROS DE DOCUMENTO DE IDENTIDAD. `humaya_checkins` esta
// cerrada con llave: RLS sin politicas, vista con security_invoker y permisos
// solo para service_role. El navegador NUNCA la toca — ni la tabla ni la
// funcion de registro, que tambien tiene el execute revocado. Escribe esto,
// desde el servidor, con la llave de servicio.
//
// Todo el registro (contacto + check-in + bitacora) ocurre dentro de
// `cta_registrar_checkin_humaya`, en UNA transaccion. Si algo falla no queda
// un contacto a medias sin su check-in.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_EXACT = new Set([
  "https://stayhumaya.com",
  "https://www.stayhumaya.com",
  "http://localhost:4321",
  "http://127.0.0.1:4321",
  "http://localhost:4323",
  "http://127.0.0.1:4323",
]);
const ALLOWED_RE = /^https:\/\/[a-z0-9-]+\.humaya-web\.pages\.dev$/;
const DEFAULT_ORIGIN = "https://stayhumaya.com";

// 8 KB. Un check-in son unos cuantos campos cortos; lo que pase de ahi no es
// un huesped llenando un formulario.
const TOPE_BYTES = 8 * 1024;

function allowed(origin: string | null) {
  return !!origin &&
    (ALLOWED_EXACT.has(origin) || ALLOWED_RE.test(origin) ||
      origin === "https://humaya-web.pages.dev");
}

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": allowed(origin) ? origin! : DEFAULT_ORIGIN,
    Vary: "Origin",
    "Access-Control-Allow-Headers":
      "content-type, apikey, authorization, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
  };
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  const headers = { ...cors(origin), "Content-Type": "application/json" };

  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: cors(origin) });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers,
    });
  }

  const crudo = await request.text();
  if (crudo.length > TOPE_BYTES) {
    return new Response(JSON.stringify({ error: "demasiado_grande" }), {
      status: 413,
      headers,
    });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(crudo);
  } catch {
    return new Response(JSON.stringify({ error: "bad_json" }), {
      status: 400,
      headers,
    });
  }

  // El honeypot. Un campo que ninguna persona ve ni puede tabular; si viene
  // lleno es un robot. Se le contesta que si, en silencio: un robot al que le
  // dicen que no, vuelve a intentar con otra forma.
  if (String(body.website ?? "").trim()) {
    return new Response(JSON.stringify({ ok: true }), { headers });
  }

  const llave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!llave) {
    console.error("humaya-checkin sin SUPABASE_SERVICE_ROLE_KEY");
    return new Response(JSON.stringify({ error: "sin_configurar" }), {
      status: 503,
      headers,
    });
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, llave, {
    auth: { persistSession: false },
  });

  // Se manda tal cual lo que escribio la persona: la validacion y el recorte
  // viven en la funcion de la base, no aca. Un solo lugar donde se valida.
  const { data, error } = await db.rpc("cta_registrar_checkin_humaya", {
    p_datos: {
      reserva: body.reserva ?? "",
      nombre: body.nombre ?? "",
      correo: body.correo ?? "",
      telefono: body.telefono ?? "",
      documentoTipo: body.documentoTipo ?? "cedula",
      documentoNumero: body.documentoNumero ?? "",
      nacionalidad: body.nacionalidad ?? null,
      nacimiento: body.nacimiento ?? null,
      alergias: body.alergias ?? null,
      emergenciaNombre: body.emergenciaNombre ?? null,
      emergenciaTelefono: body.emergenciaTelefono ?? null,
      privacidad: body.privacidad === true,
      idioma: body.idioma ?? "es",
    },
  });

  if (error) {
    // Solo se le muestra a la persona lo que ESTA FUNCION escribio para ella.
    //
    // Primero mire el codigo (23514 / check_violation) y salio mal: una regla
    // de la tabla da el MISMO codigo, y al huesped le aparecio en pantalla
    // «violates check constraint cta_contactos_fuente_lead_check». Eso no es
    // un error suyo, es un bug nuestro, y encima ensena por dentro la base.
    //
    // El prefijo si distingue: lo pone a mano cta_registrar_checkin_humaya en
    // cada mensaje pensado para que alguien lo lea y corrija.
    const MIO = "Humaya check-in: ";
    const suyo = typeof error.message === "string" &&
      error.message.startsWith(MIO);
    console.error("humaya_checkin_fallo", error.code, error.message);
    return new Response(
      JSON.stringify({
        error: suyo ? error.message.slice(MIO.length) : "no_se_pudo_guardar",
      }),
      { status: suyo ? 400 : 500, headers },
    );
  }

  // Nunca se devuelve el numero de documento, ni siquiera al que lo escribio.
  return new Response(
    JSON.stringify({ ok: true, id: data?.checkin_id ?? null }),
    { headers },
  );
});
