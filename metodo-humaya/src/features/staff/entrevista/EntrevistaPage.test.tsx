import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/renderWithProviders';
import { NEGOCIO_DE_PRUEBA, supabaseStub } from '@/test/supabaseStub';
import { EntrevistaPage } from './EntrevistaPage';

/**
 * La entrevista de recepción.
 *
 * ── LO QUE ESTAS PRUEBAS CUIDAN ─────────────────────────────────────────
 * 1. Que la pantalla DIGA por qué no hay correo, en vez de mostrar un campo
 *    vacío sin explicación. Tony, 8 de diciembre de 2026: «hay huéspedes que
 *    se registran a través de Airbnb y no tenemos el email».
 * 2. Que un alias de Booking o Expedia NO se presente como si fuera el correo
 *    de la persona. Reenvía hoy y caduca después; tratarlo como bueno es
 *    perder al huésped creyendo que lo tenés.
 * 3. Que no aparezca nada de otro hotel. Es el tercer sitio del repo donde
 *    hace falta fijarlo.
 * 4. Que copiar avise cuando falla. Una copia que falla callada es peor que
 *    no tener el botón: el que lo toca pega lo que tenía antes.
 */

const RESERVA = '294717227995328-1';
const OTRO = 'otro-hotel';

function reserva(extra: Record<string, unknown> = {}) {
  return {
    id: 'r-1',
    reserva_id: RESERVA,
    negocio_id: NEGOCIO_DE_PRUEBA,
    huesped: 'Jonathan Pena',
    email: null as string | null,
    checkin: '2026-12-20',
    checkout: '2026-12-23',
    estado: 'confirmed',
    fuente: 'Airbnb (API)',
    confirmacion_ota: 'HMABC123',
    villa: 'The Captain',
    personas: 2,
    ...extra,
  };
}

function pregunta(negocio: string, id: string, es: string, en: string, orden: number) {
  return {
    id,
    negocio_id: negocio,
    pregunta_es: es,
    pregunta_en: en,
    activa: true,
    orden,
  };
}

/**
 * Lo que el portapapeles recibió, o el fallo que se le pidió fingir.
 *
 * Ojo con el orden: `userEvent.setup()` instala SU propio portapapeles falso,
 * así que el doble se pone DESPUÉS de montar el usuario o se pierde.
 */
let copiado: string[] = [];

function elPortapapelesFunciona() {
  copiado = [];
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: (texto: string) => {
        copiado.push(texto);
        return Promise.resolve();
      },
    },
  });
}

function elPortapapelesFalla() {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: () => Promise.reject(new Error('sin permiso')) },
  });
}

function montar() {
  return renderWithProviders(
    <Routes>
      <Route path="/staff/entrevista/:reservaId" element={<EntrevistaPage />} />
    </Routes>,
    { route: `/staff/entrevista/${RESERVA}`, recepcion: 'es' },
  );
}

beforeEach(() => {
  elPortapapelesFunciona();
  supabaseStub.tablas.humaya_llegadas = [reserva()];
  supabaseStub.tablas.humaya_entrevista_preguntas = [
    pregunta(NEGOCIO_DE_PRUEBA, 'p-1', '¿Con quién venís?', 'Who are you coming with?', 10),
    pregunta(OTRO, 'p-otro', 'La pregunta del otro hotel', 'The other hotel question', 10),
  ];
  supabaseStub.tablas.humaya_entrevista = [];
  supabaseStub.rpcs.humaya_entrevista_responder = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('el correo', () => {
  it('dice que Airbnb no nos dio ninguno, en vez de dejar el campo mudo', async () => {
    montar();

    expect(
      await screen.findByText(/Airbnb \(API\) no nos dio ningún correo de esta persona\./),
    ).toBeInTheDocument();
  });

  it('avisa que el de Booking es un alias de la OTA y no la persona', async () => {
    supabaseStub.tablas.humaya_llegadas = [
      reserva({ email: 'abc@guest.booking.com', fuente: 'Booking.com' }),
    ];

    montar();

    expect(await screen.findByText(/alias de la OTA/)).toBeInTheDocument();
    expect(screen.getByText(/caduca|deja de servir/)).toBeInTheDocument();
  });

  it('trae el mensaje listo para pegarlo en el chat, con el nombre de pila', async () => {
    montar();

    expect(await screen.findByText(/Hola Jonathan, ¡gracias por reservar/)).toBeInTheDocument();
  });
});

describe('las preguntas', () => {
  it('no muestra las de otro hotel', async () => {
    montar();

    // Sale dos veces a propósito: en el bloque de «copiar todas» y en su
    // propia fila. Lo que importa es que la del otro hotel no salga ninguna.
    expect(await screen.findAllByText(/Who are you coming with\?/)).not.toHaveLength(0);
    expect(screen.queryByText(/otro hotel/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/The other hotel question/)).not.toBeInTheDocument();
  });

  it('copia la pregunta tal como se va a mandar', async () => {
    const usuario = userEvent.setup();
    elPortapapelesFunciona();
    montar();

    const copiar = await screen.findAllByRole('button', { name: 'Copiar' });
    await usuario.click(copiar[copiar.length - 1]);

    await waitFor(() => expect(copiado).toContain('Who are you coming with?'));
  });

  it('si el navegador no deja copiar, lo dice en vez de quedarse callado', async () => {
    const usuario = userEvent.setup();
    elPortapapelesFalla();
    montar();

    const copiar = await screen.findAllByRole('button', { name: 'Copiar' });
    await usuario.click(copiar[copiar.length - 1]);

    expect(await screen.findByText(/No se pudo copiar/)).toBeInTheDocument();
  });

  it('guarda la respuesta al salir del campo, con el hotel y la reserva pegados', async () => {
    const usuario = userEvent.setup();
    montar();

    const campo = await screen.findByPlaceholderText('Pegá acá lo que contestó…');
    await usuario.type(campo, 'En pareja, primera vez en Costa Rica');
    await usuario.tab();

    await waitFor(() =>
      expect(supabaseStub.llamadas).toContainEqual({
        nombre: 'humaya_entrevista_responder',
        args: {
          p_negocio: NEGOCIO_DE_PRUEBA,
          p_reserva: RESERVA,
          p_pregunta: 'p-1',
          p_texto: 'En pareja, primera vez en Costa Rica',
        },
      }),
    );
  });
});

describe('una reserva que no es de este hotel', () => {
  it('no se abre: lo dice con palabras y no revienta', async () => {
    supabaseStub.tablas.humaya_llegadas = [reserva({ negocio_id: OTRO })];

    montar();

    expect(
      await screen.findByText('No encontramos esa reserva en este hotel.'),
    ).toBeInTheDocument();
  });
});
