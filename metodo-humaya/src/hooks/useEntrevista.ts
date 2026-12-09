import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  borrarPregunta,
  crearPregunta,
  editarPregunta,
  getEntrevista,
  getPreguntas,
  guardarCorreo,
  guardarRespuesta,
  type CambiosPregunta,
} from '@/services/entrevista';

/**
 * La entrevista de recepción.
 *
 * Ojo con el vecino: `useInterview` es la entrevista que contesta el huésped
 * dentro de la app del huésped, y todavía corre con datos de ejemplo. Esta es
 * la que llena recepción cuando el huésped solo habla por el chat de la OTA.
 */

const PREGUNTAS = ['entrevista-preguntas'];
const unaEntrevista = (reservaId: string) => ['entrevista', reservaId];

export function usePreguntasEntrevista() {
  return useQuery({ queryKey: PREGUNTAS, queryFn: getPreguntas });
}

export function useEntrevista(reservaId: string) {
  return useQuery({
    queryKey: unaEntrevista(reservaId),
    queryFn: () => getEntrevista(reservaId),
    enabled: reservaId !== '',
  });
}

export function useGuardarRespuesta(reservaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ preguntaId, texto }: { preguntaId: string; texto: string }) =>
      guardarRespuesta(reservaId, preguntaId, texto),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: unaEntrevista(reservaId) });
    },
  });
}

export function useGuardarCorreo(reservaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => guardarCorreo(reservaId, email),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: unaEntrevista(reservaId) });
    },
  });
}

export function useCrearPregunta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ es, en }: { es: string; en: string }) => crearPregunta(es, en),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PREGUNTAS });
    },
  });
}

export function useEditarPregunta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, cambios }: { id: string; cambios: CambiosPregunta }) =>
      editarPregunta(id, cambios),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PREGUNTAS });
    },
  });
}

export function useBorrarPregunta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => borrarPregunta(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PREGUNTAS });
    },
  });
}
