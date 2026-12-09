import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, Input } from '@/components/ui';
import {
  useBorrarPregunta,
  useCrearPregunta,
  useEditarPregunta,
  usePreguntasEntrevista,
} from '@/hooks';
import type { PreguntaEntrevista } from '@/services/entrevista';
import { useIdiomaRecepcion } from '../puerta/contexto';
import { preguntasCopy, type PreguntasTextos } from './copyPreguntas';

/**
 * Las preguntas de la entrevista, editables.
 *
 * ── POR QUÉ VIVEN EN LA BASE Y NO EN EL CÓDIGO ──────────────────────────
 * Porque cada hotel pregunta lo suyo: a Bike & Bed le importa la bicicleta y
 * a HUMAYA la alergia. Las cinco con las que nace la lista son las del
 * prototipo del Método Humaya; las dieciocho «profundas» que había en los
 * datos de ejemplo eran texto de relleno escrito como marcador de posición y
 * NO se sembraron: poner palabras que Tony nunca dijo en boca del hotel es
 * exactamente lo que no se hace.
 *
 * ── POR QUÉ NACEN ENCENDIDAS ────────────────────────────────────────────
 * Al revés que un tema de la base del bot. Un tema lo afirma el bot solo, así
 * que se lee antes de encenderlo. Una pregunta no afirma nada: la copia y la
 * manda una persona que la está leyendo en ese momento.
 */
export function PreguntasEntrevista() {
  const [idioma] = useIdiomaRecepcion();
  const copy = preguntasCopy[idioma];
  const preguntas = usePreguntasEntrevista();
  const crear = useCrearPregunta();

  const [es, setEs] = useState('');
  const [en, setEn] = useState('');
  const [falta, setFalta] = useState(false);

  function agregar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!es.trim()) {
      setFalta(true);
      return;
    }
    setFalta(false);
    crear.mutate(
      { es: es.trim(), en: en.trim() },
      {
        onSuccess: () => {
          setEs('');
          setEn('');
        },
      },
    );
  }

  return (
    <>
      <div>
        <h3 className="m-0 font-display text-lg font-medium">{copy.titulo}</h3>
        <p className="m-0 text-sm text-muted">{copy.cuerpo}</p>
      </div>

      {preguntas.isPending ? null : preguntas.data && preguntas.data.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {preguntas.data.map((pregunta) => (
            <li key={pregunta.id}>
              <Fila pregunta={pregunta} copy={copy} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm text-muted-soft">{copy.vacio}</p>
      )}

      <Card>
        <form onSubmit={agregar} className="flex flex-col gap-3">
          <div>
            <h4 className="m-0 text-[15px] font-medium text-text">{copy.agregarTitulo}</h4>
            <p className="m-0 text-sm text-muted">{copy.agregarCuerpo}</p>
          </div>
          <Input
            label={copy.labelEs}
            value={es}
            onChange={(evento) => setEs(evento.target.value)}
            error={falta ? copy.falta : undefined}
          />
          <Input
            label={copy.labelEn}
            hint={copy.hintEn}
            value={en}
            onChange={(evento) => setEn(evento.target.value)}
          />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={crear.isPending}>
              {crear.isPending ? copy.guardando : copy.agregar}
            </Button>
            {crear.isError ? <span className="text-sm text-on-alert">{copy.fallo}</span> : null}
          </div>
        </form>
      </Card>
    </>
  );
}

function Fila({ pregunta, copy }: { pregunta: PreguntaEntrevista; copy: PreguntasTextos }) {
  const [editando, setEditando] = useState(false);
  const editar = useEditarPregunta();
  const borrar = useBorrarPregunta();

  const [es, setEs] = useState(pregunta.es);
  const [en, setEn] = useState(pregunta.en);

  function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!es.trim()) return;
    editar.mutate(
      { id: pregunta.id, cambios: { es: es.trim(), en: en.trim() } },
      { onSuccess: () => setEditando(false) },
    );
  }

  if (editando) {
    return (
      <Card>
        <form onSubmit={guardar} className="flex flex-col gap-3">
          <Input label={copy.labelEs} value={es} onChange={(e) => setEs(e.target.value)} />
          <Input
            label={copy.labelEn}
            hint={copy.hintEn}
            value={en}
            onChange={(e) => setEn(e.target.value)}
          />
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={editar.isPending}>
              {editar.isPending ? copy.guardando : copy.guardar}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditando(false)}>
              {copy.cancelar}
            </Button>
            {editar.isError ? <span className="text-sm text-on-alert">{copy.fallo}</span> : null}
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[15px] text-text">{pregunta.es}</span>
          <span className="text-[13px] text-muted">
            {pregunta.en.trim() === '' ? copy.sinIngles : pregunta.en}
          </span>
        </div>
        <Badge tone={pregunta.activa ? 'success' : 'neutral'}>
          {pregunta.activa ? copy.encendida : copy.apagada}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={() => setEditando(true)}>
          {copy.editar}
        </Button>
        <Button
          variant="ghost"
          disabled={editar.isPending}
          onClick={() => editar.mutate({ id: pregunta.id, cambios: { activa: !pregunta.activa } })}
        >
          {pregunta.activa ? copy.apagar : copy.encender}
        </Button>
        <Button
          variant="ghost"
          disabled={borrar.isPending}
          onClick={() => borrar.mutate(pregunta.id)}
        >
          {copy.borrar}
        </Button>
        {editar.isError || borrar.isError ? (
          <span className="text-sm text-on-alert">{copy.fallo}</span>
        ) : null}
      </div>
    </Card>
  );
}
