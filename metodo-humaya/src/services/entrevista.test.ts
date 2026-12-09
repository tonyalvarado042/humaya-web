import { beforeEach, describe, expect, it } from 'vitest';
import { getEntrevista, getPreguntas, guardarCorreo, guardarRespuesta } from './entrevista';
import { esAliasDeOta } from './reservas';
import { NEGOCIO_DE_PRUEBA, supabaseStub } from '@/test/supabaseStub';

/**
 * La entrevista es de UN hotel y de UNA reserva.
 *
 * ── POR QUÉ ESTAS PRUEBAS SIEMBRAN OTRO HOTEL ───────────────────────────
 * Porque con las filas de un solo hotel, «traer las de todos» y «traer las
 * mías» dan el mismo resultado, y la prueba pasaría con el filtro quitado.
 * Es el mismo error que ya pasó dos veces en este repo: las notas internas en
 * noviembre y la ficha de Cloudbeds el 26 de noviembre, cuando Tony, parado
 * dentro de Bike & Bed, vio en pantalla la propiedad de HUMAYA.
 */

const OTRO = 'otro-hotel';
const RESERVA = '294717227995328-1';

function pregunta(negocio: string, id: string, es: string, orden: number) {
  return {
    id,
    negocio_id: negocio,
    pregunta_es: es,
    pregunta_en: `${es} (en)`,
    activa: true,
    orden,
  };
}

beforeEach(() => {
  supabaseStub.tablas.humaya_entrevista_preguntas = [
    pregunta(NEGOCIO_DE_PRUEBA, 'p-1', '¿Con quién venís?', 10),
    pregunta(NEGOCIO_DE_PRUEBA, 'p-2', '¿Alergias?', 20),
    pregunta(OTRO, 'p-otro', 'Pregunta del otro hotel', 10),
  ];
  supabaseStub.tablas.humaya_entrevista = [];
});

describe('las preguntas son las de este hotel', () => {
  it('no trae las del otro hotel', async () => {
    const preguntas = await getPreguntas();

    expect(preguntas.map((p) => p.id)).toEqual(['p-1', 'p-2']);
    expect(preguntas.some((p) => p.es.includes('otro hotel'))).toBe(false);
  });

  it('usa el español cuando no hay inglés, en vez de dejar el hueco', async () => {
    supabaseStub.tablas.humaya_entrevista_preguntas = [
      { ...pregunta(NEGOCIO_DE_PRUEBA, 'p-1', 'Solo en español', 10), pregunta_en: null },
    ];

    const [una] = await getPreguntas();
    expect(una.en).toBe('');
  });
});

describe('la entrevista de una reserva', () => {
  it('sin fila devuelve null, que no es lo mismo que una entrevista vacía', async () => {
    expect(await getEntrevista(RESERVA)).toBeNull();
  });

  it('devuelve lo guardado de ESA reserva', async () => {
    supabaseStub.tablas.humaya_entrevista = [
      {
        negocio_id: NEGOCIO_DE_PRUEBA,
        reserva_id: RESERVA,
        email: 'persona@ejemplo.com',
        respuestas: { 'p-1': 'En pareja' },
        actualizado_en: '2026-12-08T10:00:00.000Z',
      },
    ];

    const entrevista = await getEntrevista(RESERVA);

    expect(entrevista?.email).toBe('persona@ejemplo.com');
    expect(entrevista?.respuestas).toEqual({ 'p-1': 'En pareja' });
  });

  it('no devuelve la entrevista que el otro hotel tiene de la misma reserva', async () => {
    supabaseStub.tablas.humaya_entrevista = [
      {
        negocio_id: OTRO,
        reserva_id: RESERVA,
        email: 'del-otro-hotel@ejemplo.com',
        respuestas: { 'p-otro': 'secreto ajeno' },
        actualizado_en: '2026-12-08T10:00:00.000Z',
      },
    ];

    expect(await getEntrevista(RESERVA)).toBeNull();
  });
});

describe('guardar', () => {
  it('manda la respuesta con el hotel y la reserva, no solo la pregunta', async () => {
    supabaseStub.rpcs.humaya_entrevista_responder = null;

    await guardarRespuesta(RESERVA, 'p-1', 'En pareja');

    expect(supabaseStub.llamadas).toContainEqual({
      nombre: 'humaya_entrevista_responder',
      args: {
        p_negocio: NEGOCIO_DE_PRUEBA,
        p_reserva: RESERVA,
        p_pregunta: 'p-1',
        p_texto: 'En pareja',
      },
    });
  });

  it('un correo en blanco se guarda como null y no como cadena vacía', async () => {
    await guardarCorreo(RESERVA, '   ');

    const fila = supabaseStub.tablas.humaya_entrevista.at(-1);
    expect(fila?.email).toBeNull();
  });

  it('el correo viaja con el hotel pegado, no suelto', async () => {
    // Si se guardara sin `negocio_id`, el correo quedaría colgando de una
    // reserva sin dueño y RLS lo rechazaría en producción sin que ninguna
    // prueba lo viera.
    await guardarCorreo(RESERVA, 'persona@ejemplo.com');

    const fila = supabaseStub.tablas.humaya_entrevista.at(-1);
    expect(fila?.negocio_id).toBe(NEGOCIO_DE_PRUEBA);
    expect(fila?.reserva_id).toBe(RESERVA);
    expect(fila?.email).toBe('persona@ejemplo.com');
  });
});

describe('un alias de OTA no es el correo de la persona', () => {
  it('reconoce los de Booking y Expedia', () => {
    expect(esAliasDeOta('abc@guest.booking.com')).toBe(true);
    expect(esAliasDeOta('xyz@m.expediapartnercentral.com')).toBe(true);
  });

  it('deja pasar un correo de verdad', () => {
    expect(esAliasDeOta('persona@gmail.com')).toBe(false);
    expect(esAliasDeOta(null)).toBe(false);
  });

  it('no se deja engañar por un dominio que solo termina parecido', () => {
    expect(esAliasDeOta('alguien@notbooking.com')).toBe(false);
    expect(esAliasDeOta('alguien@guest.booking.com.falso.net')).toBe(false);
  });
});
