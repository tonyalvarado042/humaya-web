import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Button,
  Card,
  Input,
  SegmentedControl,
  Textarea,
  type SegmentedOption,
} from '@/components/ui';
import {
  useEntrevista,
  useGuardarCorreo,
  useGuardarRespuesta,
  usePreguntasEntrevista,
  useReserva,
} from '@/hooks';
import { esAliasDeOta, type Reserva } from '@/services/reservas';
import type { PreguntaEntrevista } from '@/services/entrevista';
import { Screen, ScreenError, ScreenHeading, ScreenLoading } from '../layout/ScreenState';
import { useIdiomaRecepcion } from '../puerta/contexto';
import { entrevistaCopy, type EntrevistaTextos } from './copy';

/**
 * LA ENTREVISTA DE RECEPCIÓN
 *
 * ── DE DÓNDE SALE ───────────────────────────────────────────────────────
 * Tony, 8 de diciembre de 2026: «hay huéspedes que se registran a través de
 * Airbnb y no tenemos el email (…) si la persona decide no mandarme el email
 * y solo hablar conmigo a través del chat de Airbnb, yo puedo cargar las
 * preguntas (…) yo simplemente las copio del chat de Airbnb y las pego ahí».
 *
 * Así que esta pantalla no le habla al huésped: le habla a quien está en
 * recepción con el chat de Airbnb abierto en otra pestaña. Copiar y pegar es
 * el flujo, no un parche.
 *
 * ── POR QUÉ CADA RESPUESTA SE GUARDA SOLA ───────────────────────────────
 * Porque la conversación por el chat de una OTA no pasa de una sentada: el
 * huésped contesta una hoy y dos mañana. Un botón «guardar todo» al final
 * perdería lo de hoy cuando se cierre la pestaña.
 */

const UN_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EntrevistaPage() {
  const { reservaId = '' } = useParams<{ reservaId: string }>();
  const [idioma] = useIdiomaRecepcion();
  const copy = entrevistaCopy[idioma];

  const reserva = useReserva(reservaId);
  const preguntas = usePreguntasEntrevista();
  const entrevista = useEntrevista(reservaId);

  if (reserva.isPending || preguntas.isPending || entrevista.isPending) {
    return <ScreenLoading label={copy.cargando} />;
  }

  if (reserva.isError || preguntas.isError || entrevista.isError) {
    return (
      <ScreenError
        onRetry={() => {
          void reserva.refetch();
          void preguntas.refetch();
          void entrevista.refetch();
        }}
      />
    );
  }

  if (!reserva.data) {
    return (
      <Screen>
        <Link to="/staff/guests" className="text-sm text-muted hover:text-text">
          {copy.volver}
        </Link>
        <p className="m-0 max-w-prose text-[15px] text-muted">{copy.sinReserva}</p>
      </Screen>
    );
  }

  const activas = preguntas.data.filter((pregunta) => pregunta.activa);
  const respuestas = entrevista.data?.respuestas ?? {};
  const hechas = activas.filter((pregunta) => (respuestas[pregunta.id] ?? '').trim() !== '').length;

  return (
    <Screen>
      <Link to="/staff/guests" className="text-sm text-muted hover:text-text">
        {copy.volver}
      </Link>

      <ScreenHeading eyebrow={copy.eyebrow} title={reserva.data.huesped} />
      <Ficha reserva={reserva.data} />

      <Correo
        reserva={reserva.data}
        guardado={entrevista.data?.email ?? null}
        copy={copy}
        idioma={idioma}
      />

      <Preguntas
        reservaId={reservaId}
        preguntas={activas}
        respuestas={respuestas}
        hechas={hechas}
        copy={copy}
        idioma={idioma}
      />
    </Screen>
  );
}

/** La línea de datos duros: de dónde vino, dónde duerme, cuándo. */
function Ficha({ reserva }: { reserva: Reserva }) {
  const partes = [
    reserva.fuente,
    reserva.villa,
    `${reserva.checkin} → ${reserva.checkout}`,
    reserva.codigoOta,
  ].filter((parte): parte is string => Boolean(parte));

  return <p className="m-0 text-[13px] text-muted">{partes.join(' · ')}</p>;
}

function Correo({
  reserva,
  guardado,
  copy,
  idioma,
}: {
  reserva: Reserva;
  guardado: string | null;
  copy: EntrevistaTextos;
  idioma: 'es' | 'en';
}) {
  const [valor, setValor] = useState(guardado ?? '');
  const [error, setError] = useState<string | null>(null);
  const guardar = useGuardarCorreo(reserva.reservaId);

  // El valor guardado llega de la base DESPUÉS del primer pintado, así que
  // el campo tiene que recogerlo. Se ajusta durante el render y no en un
  // efecto: así no hay un parpadeo con el campo vacío en el medio.
  // https://react.dev/learn/you-might-not-need-an-effect
  const [visto, setVisto] = useState(guardado);
  if (visto !== guardado) {
    setVisto(guardado);
    setValor(guardado ?? '');
  }

  const deLaOta = reserva.email;
  const esAlias = esAliasDeOta(deLaOta);

  const situacion = guardado
    ? copy.correoTenemos(guardado)
    : !deLaOta
      ? copy.correoNoHay(reserva.fuente ?? 'La OTA')
      : esAlias
        ? copy.correoAlias(deLaOta)
        : copy.correoTenemos(deLaOta);

  function alGuardar() {
    const limpio = valor.trim();
    if (limpio !== '' && !UN_CORREO.test(limpio)) {
      setError(copy.correoInvalido);
      return;
    }
    setError(null);
    guardar.mutate(limpio);
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="m-0 text-[17px] font-semibold text-text">{copy.correoTitulo}</h2>
      <p className="m-0 max-w-prose text-[14px] leading-relaxed text-muted">{situacion}</p>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium text-text">{copy.pedirTitulo}</span>
        <p className="m-0 text-[13px] text-muted">{copy.pedirCuerpo}</p>
        <Copiable texto={copy.pedirMensaje(primerNombre(reserva.huesped))} copy={copy} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="grow">
          <Input
            label={copy.correoLabel}
            hint={copy.correoHint}
            type="email"
            inputMode="email"
            value={valor}
            error={error ?? undefined}
            onChange={(evento) => setValor(evento.target.value)}
          />
        </div>
        <Button onClick={alGuardar} disabled={guardar.isPending}>
          {copy.correoGuardar}
        </Button>
      </div>

      <Aviso
        ok={guardar.isSuccess ? copy.correoGuardado : null}
        mal={guardar.isError ? copy.noSeGuardo : null}
        idioma={idioma}
      />
    </Card>
  );
}

function Preguntas({
  reservaId,
  preguntas,
  respuestas,
  hechas,
  copy,
  idioma,
}: {
  reservaId: string;
  preguntas: PreguntaEntrevista[];
  respuestas: Record<string, string>;
  hechas: number;
  copy: EntrevistaTextos;
  idioma: 'es' | 'en';
}) {
  const [copiarEn, setCopiarEn] = useState<'es' | 'en'>('en');

  if (preguntas.length === 0) {
    return (
      <Card className="flex flex-col gap-2">
        <h2 className="m-0 text-[17px] font-semibold text-text">{copy.preguntasTitulo}</h2>
        <p className="m-0 max-w-prose text-[14px] text-muted">{copy.sinPreguntas}</p>
      </Card>
    );
  }

  const opciones: SegmentedOption<'es' | 'en'>[] = [
    { value: 'es', label: 'Español' },
    { value: 'en', label: 'English' },
  ];

  const todas = preguntas
    .map((pregunta, indice) => `${indice + 1}. ${textoDe(pregunta, copiarEn)}`)
    .join('\n');

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[17px] font-semibold text-text">{copy.preguntasTitulo}</h2>
        <p className="m-0 max-w-prose text-[14px] leading-relaxed text-muted">
          {copy.preguntasCuerpo}
        </p>
        <p className="m-0 text-[13px] text-muted-soft">
          {copy.contestadas(hechas, preguntas.length)}
        </p>
      </div>

      <SegmentedControl
        label={copy.idiomaLabel}
        options={opciones}
        value={copiarEn}
        onChange={setCopiarEn}
      />

      <Copiable texto={todas} copy={copy} etiqueta={copy.copiarTodas} />

      <ol className="m-0 flex list-none flex-col gap-6 p-0">
        {preguntas.map((pregunta, indice) => (
          <Pregunta
            key={pregunta.id}
            numero={indice + 1}
            pregunta={pregunta}
            copiarEn={copiarEn}
            guardada={respuestas[pregunta.id] ?? ''}
            reservaId={reservaId}
            copy={copy}
            idioma={idioma}
          />
        ))}
      </ol>
    </Card>
  );
}

function Pregunta({
  numero,
  pregunta,
  copiarEn,
  guardada,
  reservaId,
  copy,
  idioma,
}: {
  numero: number;
  pregunta: PreguntaEntrevista;
  copiarEn: 'es' | 'en';
  guardada: string;
  reservaId: string;
  copy: EntrevistaTextos;
  idioma: 'es' | 'en';
}) {
  const [texto, setTexto] = useState(guardada);
  const guardar = useGuardarRespuesta(reservaId);

  // Igual que en el correo: lo ya contestado llega tarde y el campo lo recoge
  // ajustando durante el render, no con un efecto.
  const [vista, setVista] = useState(guardada);
  if (vista !== guardada) {
    setVista(guardada);
    setTexto(guardada);
  }

  const cambio = texto.trim() !== guardada.trim();

  return (
    <li className="flex flex-col gap-2 border-t border-line pt-5 first:border-0 first:pt-0">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[15px] font-medium text-text">
          {numero}. {textoDe(pregunta, copiarEn)}
        </span>
        <Copiable texto={textoDe(pregunta, copiarEn)} copy={copy} compacto />
      </div>

      <Textarea
        label={copy.respuestaLabel(numero)}
        hideLabel
        rows={2}
        placeholder={copy.respuestaPlaceholder}
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        onBlur={() => {
          if (cambio) guardar.mutate({ preguntaId: pregunta.id, texto: texto.trim() });
        }}
      />

      <Aviso
        ok={guardar.isSuccess && !cambio ? copy.guardado : null}
        mal={guardar.isError ? copy.noSeGuardo : null}
        idioma={idioma}
      />
    </li>
  );
}

/**
 * Un texto con su botón de copiar.
 *
 * Si el navegador no deja copiar —pasa sin https, o sin permiso— lo dice. Una
 * copia que falla callada es peor que no tener el botón: el que lo toca cree
 * que ya tiene el texto y pega lo que tenía antes.
 */
function Copiable({
  texto,
  copy,
  etiqueta,
  compacto,
}: {
  texto: string;
  copy: EntrevistaTextos;
  etiqueta?: string;
  compacto?: boolean;
}) {
  const [estado, setEstado] = useState<'quieto' | 'copiado' | 'fallo'>('quieto');

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado('copiado');
    } catch {
      setEstado('fallo');
    }
  }

  return (
    <div className={compacto ? 'shrink-0' : 'flex flex-col gap-2'}>
      {compacto ? null : (
        <p className="m-0 whitespace-pre-line rounded-card border border-line bg-surface-sunken p-3 text-[14px] leading-relaxed text-text">
          {texto}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button variant="ghost" onClick={() => void copiar()}>
          {etiqueta ?? copy.copiar}
        </Button>
        {estado === 'copiado' ? (
          <span className="text-[13px] text-muted">{copy.copiado}</span>
        ) : null}
        {estado === 'fallo' ? (
          <span className="text-[13px] text-on-alert">{copy.noSeCopio}</span>
        ) : null}
      </div>
    </div>
  );
}

function Aviso({
  ok,
  mal,
  idioma,
}: {
  ok: string | null;
  mal: string | null;
  idioma: 'es' | 'en';
}) {
  if (!ok && !mal) return null;
  return (
    <p
      lang={idioma}
      role="status"
      className={`m-0 text-[13px] ${mal ? 'text-on-alert' : 'text-muted'}`}
    >
      {mal ?? ok}
    </p>
  );
}

function textoDe(pregunta: PreguntaEntrevista, idioma: 'es' | 'en'): string {
  if (idioma === 'en') return pregunta.en.trim() === '' ? pregunta.es : pregunta.en;
  return pregunta.es;
}

/** Para saludar por el nombre y no por el nombre completo con apellidos. */
function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}
