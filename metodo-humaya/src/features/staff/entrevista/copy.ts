export interface EntrevistaTextos {
  volver: string;
  eyebrow: string;
  cargando: string;
  noSePudo: string;
  sinReserva: string;

  correoTitulo: string;
  correoNoHay: (canal: string) => string;
  correoAlias: (correo: string) => string;
  correoTenemos: (correo: string) => string;
  correoLabel: string;
  correoHint: string;
  correoGuardar: string;
  correoGuardado: string;
  correoInvalido: string;

  pedirTitulo: string;
  pedirCuerpo: string;
  pedirMensaje: (nombre: string) => string;

  preguntasTitulo: string;
  preguntasCuerpo: string;
  sinPreguntas: string;
  idiomaLabel: string;
  copiar: string;
  copiarTodas: string;
  copiado: string;
  noSeCopio: string;
  respuestaLabel: (numero: number) => string;
  respuestaPlaceholder: string;
  guardando: string;
  guardado: string;
  noSeGuardo: string;
  contestadas: (hechas: number, total: number) => string;
}

export const entrevistaCopy: Record<'es' | 'en', EntrevistaTextos> = {
  es: {
    volver: '← Huéspedes',
    eyebrow: 'Entrevista',
    cargando: 'Cargando…',
    noSePudo: 'No se pudo leer la entrevista. Probá de nuevo.',
    sinReserva: 'No encontramos esa reserva en este hotel.',

    correoTitulo: 'El correo',
    correoNoHay: (canal) => `${canal} no nos dio ningún correo de esta persona.`,
    correoAlias: (correo) =>
      `Lo único que tenemos es el alias de la OTA (${correo}). Reenvía, pero no es la dirección de la persona y deja de servir después de la estadía.`,
    correoTenemos: (correo) => `Ya tenemos su correo: ${correo}`,
    correoLabel: 'Correo de la persona',
    correoHint: 'El que te pase por el chat. Se guarda acá, no en Cloudbeds.',
    correoGuardar: 'Guardar correo',
    correoGuardado: 'Correo guardado.',
    correoInvalido: 'Eso no parece un correo.',

    pedirTitulo: 'Pedírselo por el chat',
    pedirCuerpo: 'Copiá esto y pegalo en el chat de la OTA.',
    pedirMensaje: (nombre) =>
      `Hola ${nombre}, ¡gracias por reservar con nosotros! Para mandarte los detalles de tu llegada, ¿me compartís tu correo electrónico?`,

    preguntasTitulo: 'La entrevista',
    preguntasCuerpo:
      'Copiá cada pregunta, pegala en el chat y traé la respuesta acá. Se guarda sola, una por una.',
    sinPreguntas:
      'Este hotel todavía no tiene preguntas. Se agregan en Admin → Concierge → Entrevista.',
    idiomaLabel: 'Copiar las preguntas en',
    copiar: 'Copiar',
    copiarTodas: 'Copiar todas',
    copiado: 'Copiado.',
    noSeCopio: 'No se pudo copiar. Seleccioná el texto y copialo a mano.',
    respuestaLabel: (numero) => `Respuesta ${numero}`,
    respuestaPlaceholder: 'Pegá acá lo que contestó…',
    guardando: 'Guardando…',
    guardado: 'Guardado.',
    noSeGuardo: 'No se pudo guardar. Probá de nuevo.',
    contestadas: (hechas, total) => `${hechas} de ${total} contestadas`,
  },
  en: {
    volver: '← Guests',
    eyebrow: 'Interview',
    cargando: 'Loading…',
    noSePudo: 'Could not load the interview. Try again.',
    sinReserva: 'We could not find that booking in this hotel.',

    correoTitulo: 'Email',
    correoNoHay: (canal) => `${canal} did not give us an email for this guest.`,
    correoAlias: (correo) =>
      `All we have is the OTA alias (${correo}). It forwards, but it is not the person's address and it stops working after the stay.`,
    correoTenemos: (correo) => `We already have their email: ${correo}`,
    correoLabel: "Guest's email",
    correoHint: 'The one they send you in chat. Saved here, not in Cloudbeds.',
    correoGuardar: 'Save email',
    correoGuardado: 'Email saved.',
    correoInvalido: 'That does not look like an email.',

    pedirTitulo: 'Ask for it in chat',
    pedirCuerpo: 'Copy this and paste it into the OTA chat.',
    pedirMensaje: (nombre) =>
      `Hi ${nombre}, thanks for booking with us! So we can send you your arrival details, could you share your email address?`,

    preguntasTitulo: 'The interview',
    preguntasCuerpo:
      'Copy each question, paste it into the chat and bring the answer back here. It saves itself, one by one.',
    sinPreguntas: 'This hotel has no questions yet. Add them in Admin → Concierge → Interview.',
    idiomaLabel: 'Copy the questions in',
    copiar: 'Copy',
    copiarTodas: 'Copy all',
    copiado: 'Copied.',
    noSeCopio: 'Could not copy. Select the text and copy it by hand.',
    respuestaLabel: (numero) => `Answer ${numero}`,
    respuestaPlaceholder: 'Paste their answer here…',
    guardando: 'Saving…',
    guardado: 'Saved.',
    noSeGuardo: 'Could not save. Try again.',
    contestadas: (hechas, total) => `${hechas} of ${total} answered`,
  },
};
