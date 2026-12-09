-- La entrevista: cuando la OTA no nos da el correo
--
-- ── DE DÓNDE SALE ──────────────────────────────────────────────────────
-- Tony, 8 de diciembre de 2026:
-- «hay huéspedes que se registran a través de Airbnb o alguna otra, y no
-- tenemos el email (…) yo puedo cargar las preguntas que le hacés al huésped
-- dentro de la aplicación y así poder tener esta mini entrevista (…) yo
-- simplemente las copio del chat de Airbnb y las pego ahí: para que, cuando
-- el cliente llegue, el concierge tenga toda la información a la mano».
--
-- ── EL TAMAÑO DEL PROBLEMA, MEDIDO ─────────────────────────────────────
-- Contado contra `humaya_cloudbeds_reservas` el 8 de diciembre de 2026:
--
--   Airbnb (API)  Bike & Bed   91 reservas →  91 SIN correo  (100 %)
--   Airbnb (API)  HUMAYA       27 reservas →  16 SIN correo
--   Expedia       las dos      31 reservas →  28 con alias @m.expediapartnercentral.com
--   Booking.com   las dos      24 reservas →  23 con alias @guest.booking.com
--
-- O sea: 107 reservas sin ninguna dirección, y 51 más con un alias de la OTA
-- que reenvía pero que no es la persona. No es un caso raro: es la mayoría.
--
-- ── POR QUÉ UNA TABLA Y NO UNA COLUMNA EN LA RESERVA ───────────────────
-- Porque `humaya_cloudbeds_reservas` la reescribe la sincronización con
-- Cloudbeds. Lo que escriba recepción a mano ahí se pierde en el próximo
-- barrido. Esto vive aparte y sobrevive.
--
-- ── UN HOTEL NO VE AL OTRO ─────────────────────────────────────────────
-- Mismo patrón que `humaya_concierge_base`: rol del CRM + humaya_puedo_ver().

-- ── Las preguntas: las edita el administrador, una lista por hotel ─────
create table if not exists public.humaya_entrevista_preguntas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null
    references crm_tony_alvarado.cta_negocios(id) on delete cascade,
  orden integer not null default 0,
  pregunta_es text not null,
  pregunta_en text not null default '',
  activa boolean not null default true,
  creado_en timestamptz not null default now()
);

create index if not exists humaya_entrevista_preguntas_hotel
  on public.humaya_entrevista_preguntas (negocio_id, orden);

-- ── Las respuestas: una fila por reserva ───────────────────────────────
-- `respuestas` es un mapa {id_de_pregunta: texto}. Así, borrar o reordenar
-- una pregunta no borra lo que el huésped ya contestó.
create table if not exists public.humaya_entrevista (
  negocio_id uuid not null
    references crm_tony_alvarado.cta_negocios(id) on delete cascade,
  reserva_id text not null,
  email text,
  respuestas jsonb not null default '{}'::jsonb,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid,
  primary key (negocio_id, reserva_id)
);

alter table public.humaya_entrevista_preguntas enable row level security;
alter table public.humaya_entrevista enable row level security;

-- Las preguntas las cambia el administrador; el resto del equipo las lee.
drop policy if exists humaya_entrevista_preguntas_admin
  on public.humaya_entrevista_preguntas;
create policy humaya_entrevista_preguntas_admin
  on public.humaya_entrevista_preguntas for all
  using (
    crm_tony_alvarado.cta_es(variadic array['administrador'])
    and public.humaya_puedo_ver(negocio_id)
  )
  with check (
    crm_tony_alvarado.cta_es(variadic array['administrador'])
    and public.humaya_puedo_ver(negocio_id)
  );

drop policy if exists humaya_entrevista_preguntas_equipo
  on public.humaya_entrevista_preguntas;
create policy humaya_entrevista_preguntas_equipo
  on public.humaya_entrevista_preguntas for select
  using (
    crm_tony_alvarado.cta_es(
      variadic array['administrador','operaciones','vendedor','lectura'])
    and public.humaya_puedo_ver(negocio_id)
  );

-- Las respuestas las llena recepción: mismo permiso que las notas internas.
drop policy if exists humaya_entrevista_equipo on public.humaya_entrevista;
create policy humaya_entrevista_equipo
  on public.humaya_entrevista for all
  using (
    crm_tony_alvarado.cta_es(
      variadic array['administrador','operaciones','vendedor','lectura'])
    and public.humaya_puedo_ver(negocio_id)
  )
  with check (
    crm_tony_alvarado.cta_es(
      variadic array['administrador','operaciones','vendedor','lectura'])
    and public.humaya_puedo_ver(negocio_id)
  );

grant select, insert, update, delete
  on public.humaya_entrevista, public.humaya_entrevista_preguntas
  to authenticated;
