-- HUMAYA · check-in en linea del huesped
-- 27 de diciembre de 2026
--
-- UNA FILA POR HUESPED, no una por reserva. El objetivo es tener el correo y
-- el WhatsApp DE CADA UNO: si una sola persona llena los datos de seis, la
-- mitad de los correos salen mal. Nadie se sabe de memoria el correo de su
-- cunado.
--
-- ── Por que NO se reusa bnb_checkins ────────────────────────────────────────
-- Porque cada hotel es una propiedad independiente y no se revuelve con otra
-- en nada. Misma forma, tabla propia, etiquetas propias (humaya:checkin).
--
-- ── El candado ──────────────────────────────────────────────────────────────
-- Esta tabla guarda NUMEROS DE DOCUMENTO DE IDENTIDAD. Deliberadamente NO se
-- copia el patron de public.cta_contactos, que hoy le da INSERT, SELECT,
-- UPDATE y DELETE a `anon`. Aca: RLS prendida SIN politicas, vista con
-- security_invoker, permisos solo a service_role. El navegador nunca toca
-- esta tabla: escribe la Edge Function `humaya-checkin` con la llave de
-- servicio.

create table if not exists crm_tony_alvarado.humaya_checkins (
  id                   uuid primary key default gen_random_uuid(),
  contacto_id          uuid references crm_tony_alvarado.cta_contactos(id) on delete set null,

  -- A nombre de quien esta la reserva. Es lo unico que comparte un grupo,
  -- y es como se juntan las seis filas de una familia.
  reserva_a_nombre_de  text not null,

  nombre_completo      text not null,
  email                text not null,
  telefono             text,

  documento_tipo       text not null
                       check (documento_tipo in ('cedula','pasaporte','dimex','otro')),
  documento_numero     text not null,
  nacionalidad         text,
  fecha_nacimiento     date,

  alergias             text,
  emergencia_nombre    text,
  emergencia_telefono  text,

  acepta_privacidad    boolean not null default false,
  acepta_privacidad_el timestamptz,

  idioma               text,
  origen               text not null default 'sitio:checkin',
  creado_el            timestamptz not null default now()
);

create index if not exists humaya_checkins_reserva_idx
  on crm_tony_alvarado.humaya_checkins (lower(reserva_a_nombre_de));
create index if not exists humaya_checkins_contacto_idx
  on crm_tony_alvarado.humaya_checkins (contacto_id);

-- EL CANDADO. RLS prendida y sin una sola politica: nadie pasa por PostgREST.
alter table crm_tony_alvarado.humaya_checkins enable row level security;

create or replace view public.humaya_checkins
  with (security_invoker = true)
  as select * from crm_tony_alvarado.humaya_checkins;

revoke all on public.humaya_checkins from anon, authenticated;
grant select, insert on public.humaya_checkins to service_role;


-- ───────────────────────────────────────────────────────────────────────────
-- El registro, en UNA transaccion.
--
-- Bike & Bed lo hace en tres llamadas desde el servidor de Next: contacto,
-- check-in, bitacora. Si la segunda falla queda un contacto sin su check-in,
-- y por eso tuvo que agregar un `hayTablaCheckins()` que pregunta antes de
-- escribir nada. Aca va en una funcion: o entran las tres o no entra ninguna,
-- y la pregunta previa sobra.
--
-- ⚠️ EL NUMERO DE DOCUMENTO NO VA A LA BITACORA. La bitacora es texto libre,
-- se lee en cualquier pantalla del CRM y se exporta. El numero vive solo en
-- humaya_checkins, que esta cerrada.
create or replace function crm_tony_alvarado.cta_registrar_checkin_humaya(p_datos jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  c             crm_tony_alvarado.cta_contactos;
  v_nuevo       boolean := false;
  v_reserva     text;
  v_nombre      text;
  v_pila        text;
  v_apellidos   text;
  v_correo      text;
  v_tel_crudo   text;
  v_tel_digitos text;
  v_tel         text;
  v_doc_tipo    text;
  v_doc_num     text;
  v_nacion      text;
  v_nacimiento  date;
  v_alergias    text;
  v_eme_nombre  text;
  v_eme_tel     text;
  v_idioma      text;
  v_privacidad  boolean;
  v_checkin     uuid;
begin
  v_reserva    := nullif(btrim(left(coalesce(p_datos ->> 'reserva', ''), 120)), '');
  v_nombre     := nullif(btrim(left(coalesce(p_datos ->> 'nombre', ''), 100)), '');
  v_correo     := lower(nullif(btrim(left(coalesce(p_datos ->> 'correo', ''), 254)), ''));
  v_tel_crudo  := nullif(btrim(left(coalesce(p_datos ->> 'telefono', ''), 30)), '');
  v_doc_tipo   := lower(btrim(coalesce(p_datos ->> 'documentoTipo', 'cedula')));
  v_doc_num    := nullif(btrim(left(coalesce(p_datos ->> 'documentoNumero', ''), 40)), '');
  v_nacion     := nullif(btrim(left(coalesce(p_datos ->> 'nacionalidad', ''), 60)), '');
  v_alergias   := nullif(btrim(left(coalesce(p_datos ->> 'alergias', ''), 500)), '');
  v_eme_nombre := nullif(btrim(left(coalesce(p_datos ->> 'emergenciaNombre', ''), 100)), '');
  v_eme_tel    := nullif(btrim(left(coalesce(p_datos ->> 'emergenciaTelefono', ''), 30)), '');
  v_privacidad := coalesce((p_datos ->> 'privacidad')::boolean, false);
  v_idioma     := lower(left(coalesce(p_datos ->> 'idioma', 'es'), 2));
  if v_idioma not in ('es','en','de','fr') then v_idioma := 'es'; end if;

  if v_reserva is null or length(v_reserva) < 2 then
    raise exception 'Humaya check-in: falta el nombre de la reserva.' using errcode = 'check_violation';
  end if;
  if v_nombre is null or length(v_nombre) < 2 then
    raise exception 'Humaya check-in: falta el nombre del huesped.' using errcode = 'check_violation';
  end if;
  if v_correo is null or v_correo !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'Humaya check-in: correo invalido.' using errcode = 'check_violation';
  end if;
  if v_doc_tipo not in ('cedula','pasaporte','dimex','otro') then
    raise exception 'Humaya check-in: tipo de documento invalido.' using errcode = 'check_violation';
  end if;
  if v_doc_num is null or length(v_doc_num) < 4 then
    raise exception 'Humaya check-in: falta el numero de documento.' using errcode = 'check_violation';
  end if;
  if not v_privacidad then
    raise exception 'Humaya check-in: falta aceptar el aviso de privacidad.' using errcode = 'check_violation';
  end if;

  -- El telefono es obligatorio: sin WhatsApp no hay como avisarle de nada.
  if v_tel_crudo is null then
    raise exception 'Humaya check-in: falta el telefono.' using errcode = 'check_violation';
  end if;
  if v_tel_crudo !~ '^\+?[0-9\s().-]+$' then
    raise exception 'Humaya check-in: telefono invalido.' using errcode = 'check_violation';
  end if;
  v_tel_digitos := regexp_replace(v_tel_crudo, '\D', '', 'g');
  if length(v_tel_digitos) = 8 then
    v_tel := crm_tony_alvarado.cta_e164(v_tel_digitos);
  elsif left(v_tel_crudo, 1) = '+' and length(v_tel_digitos) between 8 and 15 then
    v_tel := crm_tony_alvarado.cta_e164(v_tel_crudo);
  else
    raise exception 'Humaya check-in: telefono invalido.' using errcode = 'check_violation';
  end if;

  if nullif(p_datos ->> 'nacimiento', '') is not null then
    if p_datos ->> 'nacimiento' !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Humaya check-in: fecha de nacimiento invalida.' using errcode = 'check_violation';
    end if;
    v_nacimiento := (p_datos ->> 'nacimiento')::date;
    if v_nacimiento > current_date then
      raise exception 'Humaya check-in: la fecha de nacimiento no puede ser futura.'
        using errcode = 'check_violation';
    end if;
  end if;

  -- El CRM guarda nombre y apellidos por separado; el huesped escribe uno solo.
  v_pila      := split_part(v_nombre, ' ', 1);
  v_apellidos := nullif(btrim(substr(v_nombre, length(v_pila) + 1)), '');

  -- Engancharse al contacto que ya exista (seguro reservo el o ella misma),
  -- por correo o por telefono. Los dos indices, no uno.
  select * into c from crm_tony_alvarado.cta_contactos
   where email = v_correo or telefono_whatsapp = v_tel
   order by creado_el limit 1
   for update;

  if c.id is null then
    v_nuevo := true;
    insert into crm_tony_alvarado.cta_contactos
      (nombre, apellidos, email, telefono_whatsapp, idioma, fuente_lead, tags)
    values
      (v_pila, v_apellidos, v_correo, v_tel, v_idioma, 'checkin_stayhumaya',
       array['humaya:lead','humaya:checkin'])
    returning * into c;
  else
    -- Completar lo vacio, nunca pisar lo que ya tenia.
    update crm_tony_alvarado.cta_contactos set
      nombre            = coalesce(nombre, v_pila),
      apellidos         = coalesce(apellidos, v_apellidos),
      email             = coalesce(email, v_correo),
      telefono_whatsapp = coalesce(telefono_whatsapp, v_tel),
      idioma            = coalesce(idioma, v_idioma),
      fecha_nacimiento  = coalesce(fecha_nacimiento, v_nacimiento),
      tags              = (select array_agg(distinct t)
                             from unnest(coalesce(tags,'{}'::text[])
                                         || array['humaya:lead','humaya:checkin']) t)
     where id = c.id
     returning * into c;
  end if;

  insert into crm_tony_alvarado.humaya_checkins
    (contacto_id, reserva_a_nombre_de, nombre_completo, email, telefono,
     documento_tipo, documento_numero, nacionalidad, fecha_nacimiento,
     alergias, emergencia_nombre, emergencia_telefono,
     acepta_privacidad, acepta_privacidad_el, idioma)
  values
    (c.id, v_reserva, v_nombre, v_correo, v_tel,
     v_doc_tipo, v_doc_num, v_nacion, v_nacimiento,
     v_alergias, v_eme_nombre, v_eme_tel,
     true, now(), v_idioma)
  returning id into v_checkin;

  -- La bitacora. SIN el numero de documento.
  insert into crm_tony_alvarado.cta_actividades (contacto_id, tipo, resultado, cuerpo)
  values (c.id, 'nota', case when v_nuevo then 'creado' else 'enganchado' end,
    'Check-in en linea de Humaya.' ||
    E'\nReserva a nombre de: ' || v_reserva ||
    E'\nDocumento: ' || v_doc_tipo || ' (el numero queda en humaya_checkins, no aca).' ||
    coalesce(E'\nNacionalidad: ' || v_nacion, '') ||
    coalesce(E'\nAlergias o restricciones: ' || v_alergias, '') ||
    coalesce(E'\nContacto de emergencia: '
             || nullif(concat_ws(' · ', v_eme_nombre, v_eme_tel), ''), '') ||
    E'\nIdioma: ' || v_idioma);

  return jsonb_build_object(
    'ok', true,
    'checkin_id', v_checkin,
    'contacto_id', c.id,
    'ya_existia', not v_nuevo);
end $function$;

grant execute on function crm_tony_alvarado.cta_registrar_checkin_humaya(jsonb) to service_role;


-- ───────────────────────────────────────────────────────────────────────────
-- El envoltorio en public.
--
-- La Edge Function habla por PostgREST, y PostgREST solo ve el esquema public.
-- Asi que hace falta un envoltorio ahi. Pero SIN permiso para el navegador:
-- execute revocado de anon y authenticated, concedido solo a service_role.
create or replace function public.cta_registrar_checkin_humaya(p_datos jsonb)
returns jsonb
language sql
security definer
set search_path to ''
as $$ select crm_tony_alvarado.cta_registrar_checkin_humaya(p_datos) $$;

revoke all on function public.cta_registrar_checkin_humaya(jsonb) from public, anon, authenticated;
grant execute on function public.cta_registrar_checkin_humaya(jsonb) to service_role;


-- ───────────────────────────────────────────────────────────────────────────
-- fuente_lead tiene una regla, y 'checkin_stayhumaya' no estaba en ella.
--
-- Esto no se vio escribiendo el codigo: se vio en la PRIMERA prueba de punta
-- a punta, cuando el endpoint contesto «violates check constraint
-- cta_contactos_fuente_lead_check». En el CRM hay que poder distinguir quien
-- llego por el formulario de reserva y quien por el de check-in.
alter table crm_tony_alvarado.cta_contactos
  drop constraint cta_contactos_fuente_lead_check;

alter table crm_tony_alvarado.cta_contactos
  add constraint cta_contactos_fuente_lead_check
  check (fuente_lead = any (array[
    'comentario_instagram','masterclass','landing_bnbfounders2','referido',
    'grupo_whatsapp','email_entrante','recurso_gratis','boletin','calendly',
    'liderax10','reserva_stayhumaya','checkin_stayhumaya','landing','otro'
  ]));
