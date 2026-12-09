import { elNegocio } from './negocio';
import { cliente } from './sesion';

/**
 * La entrevista: lo que sabemos de un huésped que la OTA nunca nos presentó.
 *
 * ── POR QUÉ EXISTE ──────────────────────────────────────────────────────
 * Tony, 8 de diciembre de 2026: «hay huéspedes que se registran a través de
 * Airbnb y no tenemos el email (…) yo puedo cargar las preguntas (…) las
 * copio del chat de Airbnb y las pego ahí, para que cuando el cliente llegue
 * el concierge tenga toda la información a la mano».
 *
 * Medido ese día contra las reservas reales: de 118 reservas de Airbnb, 107
 * llegaron SIN una sola dirección de correo. Las de Expedia y Booking traen
 * un alias que reenvía pero que no es la persona y que caduca. Pedirle el
 * correo al huésped por el chat de la OTA no es un caso raro: es el camino
 * normal.
 *
 * ── LO QUE ESTO NO HACE ─────────────────────────────────────────────────
 * No manda nada. Guarda el correo y las respuestas; mandar correos es otra
 * decisión y necesita su propio permiso.
 *
 * ── UN HOTEL NO VE AL OTRO ──────────────────────────────────────────────
 * Cada consulta filtra por `elNegocio()` y además la tabla tiene RLS. Dos
 * cercas, no una: la de la pantalla puede olvidarse, la de la base no.
 */

export interface PreguntaEntrevista {
  id: string;
  es: string;
  en: string;
  activa: boolean;
  orden: number;
}

export interface Entrevista {
  reservaId: string;
  /** El correo que consiguió recepción a mano. Null mientras no haya. */
  email: string | null;
  /** Mapa {id de pregunta: respuesta}. Vacío si todavía nadie contestó. */
  respuestas: Record<string, string>;
  actualizadoEn: string | null;
}

interface FilaPregunta {
  id: string;
  pregunta_es: string;
  pregunta_en: string | null;
  activa: boolean;
  orden: number;
}

interface FilaEntrevista {
  reserva_id: string;
  email: string | null;
  respuestas: Record<string, string> | null;
  actualizado_en: string | null;
}

function aPregunta(fila: FilaPregunta): PreguntaEntrevista {
  return {
    id: fila.id,
    es: fila.pregunta_es,
    en: fila.pregunta_en ?? '',
    activa: fila.activa,
    orden: fila.orden,
  };
}

/** Las preguntas de ESTE hotel, en orden. Incluye las apagadas: Admin las edita. */
export async function getPreguntas(): Promise<PreguntaEntrevista[]> {
  const db = await cliente();
  const { data, error } = await db
    .from('humaya_entrevista_preguntas')
    .select('id,pregunta_es,pregunta_en,activa,orden')
    .eq('negocio_id', elNegocio())
    .order('orden', { ascending: true });

  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
  return ((data ?? []) as FilaPregunta[]).map(aPregunta);
}

/**
 * La entrevista de una reserva. `null` cuando todavía nadie la empezó, que no
 * es lo mismo que una entrevista vacía: la pantalla lo dice distinto.
 */
export async function getEntrevista(reservaId: string): Promise<Entrevista | null> {
  const db = await cliente();
  const { data, error } = await db
    .from('humaya_entrevista')
    .select('reserva_id,email,respuestas,actualizado_en')
    .eq('negocio_id', elNegocio())
    .eq('reserva_id', reservaId)
    .maybeSingle();

  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
  if (!data) return null;

  const fila = data as FilaEntrevista;
  return {
    reservaId: fila.reserva_id,
    email: fila.email,
    respuestas: fila.respuestas ?? {},
    actualizadoEn: fila.actualizado_en,
  };
}

/**
 * Guarda UNA respuesta. Va por función de base para fusionar en vez de pisar:
 * mandar el mapa entero haría que dos personas contestando a la vez se
 * borraran el trabajo.
 */
export async function guardarRespuesta(
  reservaId: string,
  preguntaId: string,
  texto: string,
): Promise<void> {
  const db = await cliente();
  const { error } = await db.rpc('humaya_entrevista_responder', {
    p_negocio: elNegocio(),
    p_reserva: reservaId,
    p_pregunta: preguntaId,
    p_texto: texto,
  });
  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
}

/**
 * Guarda el correo que recepción consiguió por el chat de la OTA.
 *
 * El `select()` no es decorativo: sin él, una fila que RLS no deja tocar
 * devuelve éxito con cero filas y la pantalla diría que guardó lo que no
 * guardó.
 */
export async function guardarCorreo(reservaId: string, email: string): Promise<void> {
  const limpio = email.trim();
  const db = await cliente();
  const { data, error } = await db
    .from('humaya_entrevista')
    .upsert(
      {
        negocio_id: elNegocio(),
        reserva_id: reservaId,
        email: limpio === '' ? null : limpio,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: 'negocio_id,reserva_id' },
    )
    .select('reserva_id');

  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
  if (!data || data.length === 0) throw new Error('entrevista_sin_permiso');
}

// ── Las preguntas las edita el administrador ────────────────────────────

export async function crearPregunta(es: string, en: string): Promise<PreguntaEntrevista> {
  const db = await cliente();

  const { data: ultimas } = await db
    .from('humaya_entrevista_preguntas')
    .select('orden')
    .eq('negocio_id', elNegocio())
    .order('orden', { ascending: false })
    .limit(1);
  const orden = ((ultimas?.[0] as { orden?: number } | undefined)?.orden ?? 0) + 10;

  const { data, error } = await db
    .from('humaya_entrevista_preguntas')
    .insert({ negocio_id: elNegocio(), pregunta_es: es, pregunta_en: en, orden })
    .select('id,pregunta_es,pregunta_en,activa,orden')
    .single();

  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
  return aPregunta(data as FilaPregunta);
}

export interface CambiosPregunta {
  es?: string;
  en?: string;
  activa?: boolean;
  orden?: number;
}

export async function editarPregunta(id: string, cambios: CambiosPregunta): Promise<void> {
  const fila: Record<string, unknown> = {};
  if (cambios.es !== undefined) fila.pregunta_es = cambios.es;
  if (cambios.en !== undefined) fila.pregunta_en = cambios.en;
  if (cambios.activa !== undefined) fila.activa = cambios.activa;
  if (cambios.orden !== undefined) fila.orden = cambios.orden;

  const db = await cliente();
  const { data, error } = await db
    .from('humaya_entrevista_preguntas')
    .update(fila)
    .eq('negocio_id', elNegocio())
    .eq('id', id)
    .select('id');

  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
  if (!data || data.length === 0) throw new Error('entrevista_sin_permiso');
}

export async function borrarPregunta(id: string): Promise<void> {
  const db = await cliente();
  const { data, error } = await db
    .from('humaya_entrevista_preguntas')
    .delete()
    .eq('negocio_id', elNegocio())
    .eq('id', id)
    .select('id');

  if (error) throw new Error(`entrevista_${error.code ?? 'error'}`);
  if (!data || data.length === 0) throw new Error('entrevista_sin_permiso');
}
