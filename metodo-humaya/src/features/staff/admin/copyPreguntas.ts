export interface PreguntasTextos {
  titulo: string;
  cuerpo: string;
  vacio: string;
  encendida: string;
  apagada: string;
  encender: string;
  apagar: string;
  editar: string;
  borrar: string;
  cancelar: string;
  guardar: string;
  guardando: string;
  fallo: string;
  labelEs: string;
  labelEn: string;
  hintEn: string;
  agregarTitulo: string;
  agregarCuerpo: string;
  agregar: string;
  falta: string;
  sinIngles: string;
}

export const preguntasCopy: Record<'es' | 'en', PreguntasTextos> = {
  es: {
    titulo: 'Las preguntas de la entrevista',
    cuerpo:
      'Lo que recepción le pregunta a un huésped que solo habla por el chat de la OTA. Se ven en la entrevista de cada reserva, en el orden de esta lista.',
    vacio: 'Todavía no hay preguntas. Agregá la primera abajo.',
    encendida: 'Se pregunta',
    apagada: 'Apagada',
    encender: 'Encender',
    apagar: 'Apagar',
    editar: 'Editar',
    borrar: 'Borrar',
    cancelar: 'Cancelar',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    fallo: 'No se pudo guardar. Probá de nuevo.',
    labelEs: 'La pregunta, en español',
    labelEn: 'La pregunta, en inglés',
    hintEn: 'La mayoría de los huéspedes de Airbnb y Booking leen en inglés.',
    agregarTitulo: 'Agregar una pregunta',
    agregarCuerpo: 'Nace encendida y al final de la lista.',
    agregar: 'Agregar',
    falta: 'Falta la pregunta en español.',
    sinIngles: 'Sin inglés: se copia la de español.',
  },
  en: {
    titulo: 'Interview questions',
    cuerpo:
      'What the front desk asks a guest who only talks through the OTA chat. They show up in each booking’s interview, in this order.',
    vacio: 'No questions yet. Add the first one below.',
    encendida: 'Asked',
    apagada: 'Off',
    encender: 'Turn on',
    apagar: 'Turn off',
    editar: 'Edit',
    borrar: 'Delete',
    cancelar: 'Cancel',
    guardar: 'Save',
    guardando: 'Saving…',
    fallo: 'Could not save. Try again.',
    labelEs: 'The question, in Spanish',
    labelEn: 'The question, in English',
    hintEn: 'Most Airbnb and Booking guests read in English.',
    agregarTitulo: 'Add a question',
    agregarCuerpo: 'It starts on, at the end of the list.',
    agregar: 'Add',
    falta: 'The Spanish question is missing.',
    sinIngles: 'No English: the Spanish one is copied.',
  },
};
