-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261222090000_asistente_reglamentos';
    if hay then
      raise exception 'La migración 20261222090000_asistente_reglamentos es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- App CEQ: asistente que responde preguntas sobre reglamentos
--  * asistente_documentos: los textos (reglamentos, disposiciones, resoluciones)
--    que el admin carga y edita desde el panel; el asistente responde SOLO con ellos
--  * asistente_fragmentos: los textos partidos en pasajes buscables (se rearman solos)
--  * asistente_ajustes: encendido, topes de consultas por día y aviso
--  * asistente_consultas: solo cuenta consultas por usuario y día (no guarda la pregunta)
-- La función de Supabase "preguntar-reglamento" es la única que busca y cuenta
-- (con la clave de servicio); la app nunca ve la clave de la IA.
-- Se puede volver a ejecutar sin pisar lo que se editó en el panel.
-- =============================================================

-- 1. Texto sin tildes ni mayúsculas, con los signos cambiados por espacios ("Art.72", "73º") y con -ciones/-siones en singular, para que
--    "matricula" encuentre "matrícula" y "obligacion" encuentre "obligaciones".
create or replace function public.asistente_normalizar(p_texto text) returns text
language sql immutable parallel safe
as $$ select regexp_replace(regexp_replace(regexp_replace(translate(lower(normalize(p_texto, NFC)), 'áéíóúüàèìòùâêîôûñ', 'aeiouuaeiouaeioun'), '[^a-z0-9]+', ' ', 'g'), '([cs]i)ones\y', '\1on', 'g'), 'acion\y', 'ar', 'g') $$;

-- 2. Documentos (editables por el admin).
create table if not exists public.asistente_documentos (
  id uuid primary key default gen_random_uuid(),
  clave text unique,
  titulo text not null check (char_length(btrim(titulo)) between 3 and 200),
  categoria text not null default 'Reglamento' check (char_length(btrim(categoria)) between 1 and 60),
  fuente_url text check (fuente_url is null or fuente_url ~* '^https://[^[:space:]]+$'),
  texto text not null check (char_length(btrim(texto)) between 20 and 300000),
  publicado boolean not null default true,
  orden integer not null default 0,
  updated_at timestamptz not null default now()
);

drop trigger if exists asistente_documentos_actualizado on public.asistente_documentos;
create trigger asistente_documentos_actualizado before update on public.asistente_documentos
  for each row execute function public.set_updated_at();

-- 3. Pasajes buscables.
create table if not exists public.asistente_fragmentos (
  id bigint generated always as identity primary key,
  documento_id uuid not null references public.asistente_documentos(id) on delete cascade,
  orden integer not null,
  texto text not null,
  tsv tsvector generated always as (to_tsvector('spanish', public.asistente_normalizar(texto))) stored
);
create index if not exists asistente_fragmentos_tsv on public.asistente_fragmentos using gin (tsv);
create index if not exists asistente_fragmentos_doc on public.asistente_fragmentos (documento_id, orden);

-- Parte el texto de un documento en pasajes de hasta ~1200 caracteres, por párrafos.
create or replace function public.asistente_rearmar(p_documento uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_texto text;
  v_parrafo text;
  v_acum text := '';
  v_n integer := 0;
  v_pos integer;
  v_corte integer;
  v_art text;
  v_vigente text;
  v_k integer;
begin
  select texto into v_texto from public.asistente_documentos where id = p_documento;
  delete from public.asistente_fragmentos where documento_id = p_documento;
  if v_texto is null then return; end if;

  -- Cada artículo empieza un pasaje nuevo, aunque el texto venga sin líneas en blanco
  -- (salvo que la línea anterior termine en minúscula o coma: una referencia "…en el\nArt. 12" no corta;
  -- un título de capítulo o un número de página sí).
  v_texto := regexp_replace(replace(v_texto, E'\r', ''), E'([^a-záéíóúüñ,\\s])[ \t]*\n[ \t]*((Art\\.|ART\\.|Artículo|ARTÍCULO|Articulo)[ \t]*[0-9])', E'\\1\n\n\\2', 'g');

  foreach v_parrafo in array regexp_split_to_array(v_texto, E'\n[ \t]*\n') loop
    v_parrafo := btrim(v_parrafo);
    continue when v_parrafo = '';
    v_art := (regexp_match(v_parrafo, '^(Art(\.|ículo|iculo)\s*[0-9]+[º°.]?)', 'i'))[1];
    if v_art is null and v_parrafo ~* '^(cap[ií]tulo|t[ií]tulo|secci[oó]n|anexo|disposici[oó]n|disposiciones)' then
      v_vigente := null;  -- un título de capítulo o un anexo no pertenece al artículo anterior
    end if;
    if v_art is not null then
      v_vigente := v_art;
    else
      v_art := v_vigente;
      -- Un párrafo (por ejemplo un inciso) que abre un pasaje nuevo dice de qué artículo es.
      if v_vigente is not null and (v_acum = '' or char_length(v_parrafo) > 1500 or char_length(v_acum) + char_length(v_parrafo) + 2 > 1200) then
        v_parrafo := '(' || v_vigente || ', continuación) ' || v_parrafo;
      end if;
    end if;
    -- Un párrafo larguísimo se corta en un salto de línea, un punto o un espacio cerca de los
    -- 1500 caracteres, y el pasaje siguiente repite las últimas ~150 letras para no perder el hilo.
    while char_length(v_parrafo) > 1500 loop
      v_corte := 1500;
      v_pos := strpos(reverse(left(v_parrafo, 1500)), E'\n');
      if v_pos > 0 and 1500 - v_pos + 1 >= 600 then
        v_corte := 1500 - v_pos + 1;
      else
        v_pos := strpos(reverse(left(v_parrafo, 1500)), ' .');
        if v_pos > 0 and 1500 - v_pos >= 600 then
          v_corte := 1500 - v_pos;
        else
          v_pos := strpos(reverse(left(v_parrafo, 1500)), ' ');
          if v_pos > 0 and 1500 - v_pos + 1 >= 600 then v_corte := 1500 - v_pos + 1; end if;
        end if;
      end if;
      if v_acum <> '' then
        v_n := v_n + 1;
        insert into public.asistente_fragmentos (documento_id, orden, texto) values (p_documento, v_n, v_acum);
        v_acum := '';
      end if;
      v_n := v_n + 1;
      insert into public.asistente_fragmentos (documento_id, orden, texto) values (p_documento, v_n, btrim(left(v_parrafo, v_corte)));
      -- El solape empieza en el primer espacio: nunca en medio de una cifra o una palabra.
      v_k := v_corte - 150 + 1;
      v_pos := strpos(substr(v_parrafo, v_k, 150), ' ');
      if v_pos > 0 then v_k := v_k + v_pos; end if;
      v_parrafo := btrim(substr(v_parrafo, v_k));
      -- Los pasajes que siguen dicen de qué artículo son.
      if v_art is not null then v_parrafo := '(' || v_art || ', continuación) ' || v_parrafo; end if;
    end loop;
    continue when v_parrafo = '';
    if v_acum <> '' and char_length(v_acum) + char_length(v_parrafo) + 2 > 1200 then
      v_n := v_n + 1;
      insert into public.asistente_fragmentos (documento_id, orden, texto) values (p_documento, v_n, v_acum);
      v_acum := v_parrafo;
    else
      v_acum := case when v_acum = '' then v_parrafo else v_acum || E'\n\n' || v_parrafo end;
    end if;
  end loop;
  if v_acum <> '' then
    v_n := v_n + 1;
    insert into public.asistente_fragmentos (documento_id, orden, texto) values (p_documento, v_n, v_acum);
  end if;
end;
$$;
revoke all on function public.asistente_rearmar(uuid) from public, anon, authenticated;

create or replace function public.asistente_documento_rearmar() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' or new.texto is distinct from old.texto then
    perform public.asistente_rearmar(new.id);
  end if;
  return null;
end;
$$;
revoke all on function public.asistente_documento_rearmar() from public, anon, authenticated;

drop trigger if exists asistente_documentos_rearmar on public.asistente_documentos;
create trigger asistente_documentos_rearmar after insert or update of texto on public.asistente_documentos
  for each row execute function public.asistente_documento_rearmar();

-- 4. Ajustes (una sola fila).
create table if not exists public.asistente_ajustes (
  id boolean primary key default true check (id),
  activo boolean not null default true,
  limite_usuario integer not null default 15 check (limite_usuario between 1 and 200),
  limite_total integer not null default 500 check (limite_total between 1 and 50000),
  aviso text check (aviso is null or char_length(aviso) <= 500),
  actualizado_en timestamptz not null default now()
);
insert into public.asistente_ajustes (id) values (true) on conflict do nothing;

drop trigger if exists asistente_ajustes_actualizado on public.asistente_ajustes;
create or replace function public.asistente_ajustes_fecha() returns trigger
language plpgsql as $$ begin new.actualizado_en := now(); return new; end; $$;
create trigger asistente_ajustes_actualizado before update on public.asistente_ajustes
  for each row execute function public.asistente_ajustes_fecha();

-- 5. Cuenta de consultas (sin el texto de la pregunta).
create table if not exists public.asistente_consultas (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  creada_en timestamptz not null default now()
);
create index if not exists asistente_consultas_usuario on public.asistente_consultas (usuario_id, creada_en desc);
create index if not exists asistente_consultas_fecha on public.asistente_consultas (creada_en desc);

-- 6. Seguridad por fila.
alter table public.asistente_documentos enable row level security;
alter table public.asistente_fragmentos enable row level security;
alter table public.asistente_ajustes enable row level security;
alter table public.asistente_consultas enable row level security;

revoke all on public.asistente_documentos, public.asistente_fragmentos, public.asistente_ajustes, public.asistente_consultas from anon, authenticated;
grant select, insert, update, delete on public.asistente_documentos to authenticated;
grant select, update on public.asistente_ajustes to authenticated;

drop policy if exists "leer documentos del asistente" on public.asistente_documentos;
create policy "leer documentos del asistente" on public.asistente_documentos for select to authenticated
  using (publicado or (select public.es_admin()));
drop policy if exists "admin crea documentos del asistente" on public.asistente_documentos;
create policy "admin crea documentos del asistente" on public.asistente_documentos for insert to authenticated
  with check ((select public.es_admin()));
drop policy if exists "admin edita documentos del asistente" on public.asistente_documentos;
create policy "admin edita documentos del asistente" on public.asistente_documentos for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
drop policy if exists "admin borra documentos del asistente" on public.asistente_documentos;
create policy "admin borra documentos del asistente" on public.asistente_documentos for delete to authenticated
  using ((select public.es_admin()));

drop policy if exists "leer ajustes del asistente" on public.asistente_ajustes;
create policy "leer ajustes del asistente" on public.asistente_ajustes for select to authenticated using (true);
drop policy if exists "admin edita ajustes del asistente" on public.asistente_ajustes;
create policy "admin edita ajustes del asistente" on public.asistente_ajustes for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
-- Fragmentos y consultas: sin políticas, solo los toca la función de Supabase.

-- 7. Funciones que usa solo la función de Supabase (clave de servicio).
-- Da el turno: revisa que esté encendido y los topes del día (hora de Asunción), y cuenta la consulta.
create or replace function public.asistente_turno(p_usuario uuid) returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  a public.asistente_ajustes;
  desde timestamptz := date_trunc('day', now() at time zone 'America/Asuncion') at time zone 'America/Asuncion';
begin
  select * into a from public.asistente_ajustes where id;
  if not coalesce(a.activo, false) then return 'desactivado'; end if;
  -- Un bloqueo global: si no, varias personas a la vez pasarían el tope total.
  perform pg_advisory_xact_lock(hashtext('asistente:total'));
  -- Solo se guarda cuánto se consultó: los registros de más de 90 días se borran.
  delete from public.asistente_consultas where creada_en < now() - interval '90 days';
  if (select count(*) from public.asistente_consultas where usuario_id = p_usuario and creada_en >= desde) >= a.limite_usuario then
    return 'limite_usuario';
  end if;
  if (select count(*) from public.asistente_consultas where creada_en >= desde) >= a.limite_total then
    return 'limite_total';
  end if;
  insert into public.asistente_consultas (usuario_id) values (p_usuario);
  return 'ok';
end;
$$;
revoke all on function public.asistente_turno(uuid) from public, anon, authenticated;
grant execute on function public.asistente_turno(uuid) to service_role;

-- Busca los pasajes que más se parecen a la pregunta. Fuentes: los documentos publicados del panel y,
-- armados al vuelo desde las tablas de la app (así lo que se edita en el panel se refleja solo):
-- guía de trámites, homologaciones, contactos y buzón, y plan de estudios (materias y correlativas).
-- Cuenta cuántas palabras DISTINTAS de la pregunta aparecen en cada pasaje (también en el título
-- del documento) y ordena por eso; las palabras de relleno ("puedo", "veces"…) no cuentan.
create or replace function public.asistente_buscar(p_pregunta text, p_limite integer default 6)
returns table (doc_titulo text, doc_url text, doc_texto text)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_terminos text[];
  v_q tsquery;
  v_qs tsquery[];
  v_arts text[];
  v_nq text;
  v_hom boolean;
  v_planes boolean;
  v_cont boolean;
  v_anios text[];
  v_relleno constant text[] := array['cuantas','cuantos','cuanto','cuanta','veces','puedo','puede','pueden','podes','podria','necesito','necesita',
    'quiero','quiere','debo','debe','hacer','hago','cual','cuales','donde','cuando','tengo','tiene','tener','sobre','dice','segun','hay','esta','esto',
    'estoy','como','para','por','con','los','las','una','uno','del','que','mas','muy','ser','son','fue','art','articulo','dime','decime','favor',
    'pasame','dame','dar','podrias','quisiera','saber','materia','materias','plan','nivel'];
begin
  v_nq := public.asistente_normalizar(left(coalesce(p_pregunta, ''), 500));
  -- Hasta 25 palabras distintas (los números romanos de las materias, "I", "II"…, cuentan).
  select (array_agg(z.w order by z.o))[1:25] into v_terminos
  from (select t.w, min(t.o) as o from regexp_split_to_table(v_nq, '[^a-z0-9]+') with ordinality as t(w, o)
        where (char_length(t.w) >= 3 or t.w ~ '^[0-9]+$' or t.w ~ '^(i|ii|iii|iv|v|vi)$') and not (t.w = any (v_relleno))
        group by t.w) z;
  if v_terminos is null then return; end if;
  -- Intención de la pregunta: los pasajes armados desde las tablas de la app solo entran si la pregunta los pide,
  -- para que no desplacen al reglamento ni a la guía de trámites.
  v_hom := v_nq ~ '(homolog|convalid|equival|reconoc|\mcambi[a-z]* (de|del|al|a) (plan|2008|2018|2026)|\m(pas|sirv|val|pierd|mud|migr|transici|conviene|oblig|afect)[a-z]*.*(\mplan (nuevo|2008|2018|2026)\M|\mnuevo plan\M|\mal (2018|2026)\M)|\m2018\M.*\m2026\M)';
  v_planes := v_nq ~ '(correlativ|prerrequisit|requisito|nivel|semestre|habilit|cursar|malla|plan de estudio|antes de|aprobad|aprobar|desbloque|previa)';
  v_cont := v_nq ~ '(contact|telefon|numero de (telefono|contacto|celular|whatsapp)|celular|(correo|mail) (de|del) |comunic|hablar|representante|secretaria|whatsapp|llamar|buzon|sugerencia|queja|reclamo|presidente|ceq)';
  select coalesce(array_agg(distinct m[1]), '{}') into v_anios from regexp_matches(v_nq, '\m(2008|2018|2026)\M', 'g') as m;
  -- Si la pregunta nombra un artículo ("art. 43"), los pasajes de ese artículo van primero.
  select array_agg(m[1]) into v_arts
  from regexp_matches(public.asistente_normalizar(left(coalesce(p_pregunta, ''), 500)), '\m(?:art|articulo) ([0-9]{1,3})\M', 'g') as m;
  v_q := to_tsquery('spanish', array_to_string(v_terminos, ' | '));
  if v_q is null or numnode(v_q) = 0 then return; end if;
  -- Una consulta por palabra, armada una sola vez (no una por fila).
  select array_agg(to_tsquery('spanish', w)) into v_qs from unnest(v_terminos) w;

  return query
  with v as (
    -- Guía de trámites
    select 'Guía de trámites: ' || t2.nombre as t, t2.fuente_url as u,
      left(concat_ws(E'\n', t2.nombre, t2.descripcion,
        nullif('Pasos: ' || array_to_string(t2.pasos, ' '), 'Pasos: '),
        nullif('Requisitos: ' || array_to_string(t2.requisitos, '; '), 'Requisitos: '),
        'Costo: ' || t2.costo, 'Dónde: ' || t2.donde, 'Plazo: ' || t2.plazo, 'Contacto: ' || t2.contacto), 1800) as c,
      null::uuid as mid, 'tr' as k, 0 as pri
    from public.tramites t2 where t2.publicado
    union all
    -- Homologaciones (las que carga el panel)
    select 'Homologación de materias, carrera ' || coalesce(ca.nombre, h.carrera) || ': plan ' || h.plan_origen || ' a plan ' || h.plan_destino, null,
      format('Homologación, convalidación y equivalencia de materias (cambio de plan), carrera %s: la materia "%s" del plan %s%s se reconoce en el plan %s como "%s"%s.%s Fuente: %s.',
        coalesce(ca.nombre, h.carrera), h.materia_origen, h.plan_origen,
        case when h.nivel_origen is not null then ' (nivel ' || h.nivel_origen || ')' else '' end,
        h.plan_destino, h.materia_destino,
        case when h.nivel_destino is not null then ' (nivel ' || h.nivel_destino || ')' else '' end,
        case when h.nota is not null then ' ' || h.nota else '' end, h.fuente),
      null::uuid, 'hom', 0
    from public.homologaciones h left join public.carreras ca on upper(ca.sigla) = upper(h.carrera)
    where h.publicado and v_hom
      and (cardinality(v_anios) = 0
        or (cardinality(v_anios) = 1 and (regexp_replace(h.plan_origen, '\D', '', 'g') = any (v_anios) or regexp_replace(h.plan_destino, '\D', '', 'g') = any (v_anios)))
        or (cardinality(v_anios) >= 2 and regexp_replace(h.plan_origen, '\D', '', 'g') = any (v_anios) and regexp_replace(h.plan_destino, '\D', '', 'g') = any (v_anios)))
    union all
    -- Mientras la FCQ no publique el 2018 a 2026 de una carrera, se dice claramente (carrera por carrera, como la app)
    select 'Homologación del plan 2018 al plan 2026', null,
      'Homologación, convalidación y equivalencia de materias al cambiarse del plan 2018 al plan 2026 (cambio de plan, qué materias se reconocen, qué se pierde, qué te habilitan): la FCQ todavía no publicó la tabla oficial de equivalencias entre el plan 2018 y el plan 2026' ||
        coalesce(' para estas carreras: ' || sc.lista, '') || ', así que no se puede saber qué materias se reconocen hasta que la publique. Las equivalencias que sí hay son del plan 2008 al 2018. Consultalo en Secretaría Académica. El CEQ la carga en la app cuando salga.',
      null::uuid, 'avi', case when v_hom and ('2026' = any (v_anios) or (cardinality(v_anios) = 0 and v_nq ~ '\mplan(es)?\M')) then 1 else 0 end
    from (select (select string_agg(ca.nombre, ', ' order by ca.nombre) from public.carreras ca
                  where ca.activa and not exists (select 1 from public.homologaciones h where h.publicado and upper(h.carrera) = upper(ca.sigla)
                    and regexp_replace(h.plan_origen, '\D', '', 'g') = '2018' and regexp_replace(h.plan_destino, '\D', '', 'g') = '2026')) as lista,
                 exists (select 1 from public.homologaciones h where h.publicado
                    and regexp_replace(h.plan_origen, '\D', '', 'g') = '2018' and regexp_replace(h.plan_destino, '\D', '', 'g') = '2026') as hay) sc
    where v_hom and (cardinality(v_anios) = 0 or '2026' = any (v_anios)) and (sc.lista is not null or not sc.hay)
    union all
    -- Contactos de los representantes y del CEQ (los carga el panel)
    select 'Contacto: ' || coalesce(nullif(e->>'nombre', ''), 'sin nombre'),
      case when e->>'enlace' ~* '^https://[^[:space:]]+$' then e->>'enlace' end,
      concat_ws(E'\n', 'Contacto, número de teléfono, correo y cómo comunicarse con ' || coalesce(nullif(e->>'nombre', ''), 'esta persona') ||
        case e->>'grupo' when 'repres' then ' (representante estudiantil)' when 'ceq' then ' (comisión directiva del CEQ)' else '' end || '.',
        nullif('Cargo: ' || coalesce(e->>'cargo', ''), 'Cargo: '), nullif('Correo: ' || coalesce(e->>'correo', ''), 'Correo: '),
        nullif('Teléfono: ' || coalesce(e->>'telefono', ''), 'Teléfono: '), nullif('Enlace: ' || case when e->>'enlace' ~* '^https://[^[:space:]]+$' then e->>'enlace' else '' end, 'Enlace: ')),
      null::uuid, 'con', 0
    from public.textos_app ta, jsonb_array_elements(case when jsonb_typeof(ta.valor->'contactos') = 'array' then ta.valor->'contactos' else '[]'::jsonb end) e
    where ta.clave = 'contactos' and v_cont and jsonb_typeof(e) = 'object' and coalesce(e->>'nombre', '') <> ''
      and (coalesce(e->>'correo', '') <> '' or coalesce(e->>'telefono', '') <> '' or coalesce(e->>'enlace', '') ~* '^https://[^[:space:]]+$')
    union all
    select 'Buzón de sugerencias de la facultad',
      coalesce((select nullif(ta.valor->>'buzon', '') from public.textos_app ta where ta.clave = 'contactos' and ta.valor->>'buzon' ~* '^https://[^[:space:]]+$'), 'https://www.qui.una.py/buzon-de-sugerencias/'),
      'Buzón de sugerencias, quejas y reclamos de la facultad (FCQ). Se envían ahí. Para hablar con un representante estudiantil o con el CEQ, mirá los contactos.',
      null::uuid, 'buz', 0
    where v_cont
    union all
    -- Plan de estudios: materias, nivel y correlativas
    select 'Plan de estudios: ' || ca.nombre || ', ' || p.nombre, null,
      format('Materia "%s" de la carrera %s, %s: nivel o semestre %s%s.',
        m.nombre, ca.nombre, p.nombre, m.semestre, case when m.grupo_optativa_id is not null then ', es optativa' else '' end),
      m.id, 'plan', 0
    from public.materias m join public.planes p on p.id = m.plan_id join public.carreras ca on ca.id = p.carrera_id where ca.activa and v_planes
  ), vt as materialized (
    -- De las materias solo se busca por nombre, carrera y plan (las correlativas se agregan al final).
    select v.t, v.u, v.c, v.mid, v.k, v.pri,
      to_tsvector('spanish', public.asistente_normalizar(v.c || case when v.mid is not null then ' correlativas plan de estudios' else '' end)) as tv
    from v
  )
  select y.t, y.u,
    case when y.mid is null then y.c else
      y.c || coalesce((select ' Correlativas (para cursarla): ' || string_agg(rm.nombre || ' (' || pr.tipo::text || ')', ', ' order by rm.nombre)
                       from public.prerrequisitos pr join public.materias rm on rm.id = pr.requiere_id where pr.materia_id = y.mid), ' No tiene correlativas cargadas')
      || coalesce('. Es correlativa de (la piden para cursar): ' || (select string_agg(dm.nombre || ' (' || pr.tipo::text || ')', ', ' order by dm.nombre)
           from public.prerrequisitos pr join public.materias dm on dm.id = pr.materia_id where pr.requiere_id = y.mid) || '.', '. No es correlativa de ninguna materia cargada.') end
  from (
    select x.*, row_number() over (partition by x.k order by x.pri desc, x.na desc, x.n desc, x.nt desc, x.r desc) as rn
    from (
      select d.titulo as t, d.fuente_url as u, f.texto as c, null::uuid as mid, 'doc' as k, 0 as pri,
        (select count(*) from unnest(v_qs) q where f.tsv @@ q) as n,
        (select count(*) from unnest(v_qs) q where to_tsvector('spanish', public.asistente_normalizar(d.titulo)) @@ q) as nt,
        case when v_arts is not null and exists (select 1 from unnest(v_arts) a where public.asistente_normalizar(f.texto) ~ ('\m(art|articulo) ' || a || '\M')) then 1 else 0 end as na,
        ts_rank_cd(f.tsv, v_q, 1) as r
      from public.asistente_fragmentos f
      join public.asistente_documentos d on d.id = f.documento_id
      where d.publicado and (f.tsv @@ v_q or to_tsvector('spanish', public.asistente_normalizar(d.titulo)) @@ v_q)
      union all
      select vt.t, vt.u, vt.c, vt.mid, vt.k, vt.pri,
        (select count(*) from unnest(v_qs) q where vt.tv @@ q),
        0::bigint, 0,
        ts_rank_cd(vt.tv, v_q, 1)
      from vt where vt.tv @@ v_q or vt.pri = 1
    ) x
  ) y
  where y.rn <= case y.k when 'doc' then 10 when 'avi' then 1 else 3 end
  order by y.pri desc, y.na desc, y.n desc, y.nt desc, y.r desc
  limit least(greatest(coalesce(p_limite, 6), 1), 10);
end;
$$;
revoke all on function public.asistente_buscar(text, integer) from public, anon, authenticated;
grant execute on function public.asistente_buscar(text, integer) to service_role;

-- Para el panel: consultas de hoy y de los últimos 7 días (solo admin).
create or replace function public.asistente_resumen() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  hoy timestamptz := date_trunc('day', now() at time zone 'America/Asuncion') at time zone 'America/Asuncion';
begin
  if not public.es_admin() then raise exception 'Solo la administración'; end if;
  return jsonb_build_object(
    'hoy', (select count(*) from public.asistente_consultas where creada_en >= hoy),
    'semana', (select count(*) from public.asistente_consultas where creada_en >= hoy - interval '6 days'),
    'documentos', (select count(*) from public.asistente_documentos where publicado),
    'fragmentos', (select count(*) from public.asistente_fragmentos f join public.asistente_documentos d on d.id = f.documento_id where d.publicado)
  );
end;
$$;
revoke all on function public.asistente_resumen() from public, anon;
grant execute on function public.asistente_resumen() to authenticated;

-- Borra todos los días (00:20 de Paraguay) las consultas de más de 90 días, solo donde existe pg_cron.
create or replace function public.asistente_limpiar() returns void
language sql security definer set search_path = public, pg_temp
as $$ delete from public.asistente_consultas where creada_en < now() - interval '90 days' $$;
revoke all on function public.asistente_limpiar() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ceq-asistente-limpieza', '20 3 * * *', 'select public.asistente_limpiar()');
  end if;
end $$;

-- 8. Documento inicial: resumen de los artículos del régimen académico que ya usa la app.
insert into public.asistente_documentos (clave, titulo, categoria, fuente_url, texto, orden) values
  ('regimen-academico-resumen', 'Resumen del CEQ del Régimen Académico FCQ: firma, parciales, finales y notas (Res. CSU 0108-00-2024)', 'Reglamento',
   'https://www.qui.una.py/v3/wp-content/uploads/2024/06/Resol-108_00_2024-ACTUALIZA_Reglamento-regimen-academico-2.pdf',
   $texto$Resumen del CEQ de artículos del Reglamento del Régimen Académico. NO es el texto completo: ante la duda, confirmá en Secretaría Académica.

Fuente: Resolución CSU N.º 0108-00-2024, "Reglamento del Régimen Académico de las Carreras de Grado de la FCQ (sede central y filial)", vigente desde el 14/02/2024.
PDF: https://www.qui.una.py/v3/wp-content/uploads/2024/06/Resol-108_00_2024-ACTUALIZA_Reglamento-regimen-academico-2.pdf

Habilitación a examen final ("firma") — Art. 43
Para tener derecho a examen final el estudiante debe:
- a) Promedio ≥ 60 % en las Evaluaciones Parciales Prácticas (si las hay).
- b) Promedio ≥ 50 % en las Evaluaciones Parciales Teóricas, o ≥ 60 % en el Examen de Recuperación.
- c) Cumplir los requisitos propios de la cátedra (programa de estudios).
- d) Asistir como mínimo al 60 % de las clases teóricas y haber cumplido y aprobado el 100 % de las clases prácticas.
- e) Estar al día con obligaciones administrativas y financieras.

Promedio General (PG) — Art. 44
PG = (promedio parciales teóricos + promedio parciales prácticos) / 2, salvo excepciones por asignatura aprobadas por el Consejo Directivo.

Examen de recuperación — Art. 46
- Solo en el 1.er periodo de exámenes finales.
- Puede optar quien tenga promedio teórico < 50 % pero ≥ 30 %, y haya cumplido asistencia y todas las pruebas prácticas y parciales.
- Si saca ≥ 60 % en la recuperación, reemplaza la nota parcial teórica más baja.
- Después de la recuperación necesita PG ≥ 50 % para habilitar el final.

Parciales — Art. 35, 40, 41
- Mínimo 2 parciales teóricos por semestre.
- Puede faltar a 1 parcial teórico sin justificar → rinde "regularización" (sobre todo el programa) en el 1.er o 2.º periodo de finales. Con 2 ausencias ya no puede regularizar.
- Art. 31: se concede regularizar una sola práctica de laboratorio por periodo, con justificativo.

Calificación final — Art. 57 y 58
- CF = 0,40 × PG + 0,60 × EF; el Examen Final (EF) debe ser ≥ 60 % para ponderarse.
- Aprobación: rendimiento ponderado ≥ 60 %.
- Escala:
  - 0–59 %: nota 1 (Insuficiente (reprobado))
  - 60–70 %: nota 2 (Aceptable)
  - 71–80 %: nota 3 (Bueno)
  - 81–90 %: nota 4 (Distinguido)
  - 91–100 %: nota 5 (Sobresaliente)
- Redondeo: fracción ≥ 0,5 sube al entero superior.

Otros datos útiles
- Art. 3: 2 semestres de 15 semanas efectivas; 3 convocatorias de finales por semestre (2 semanas cada una).
- Art. 32: tolerancia 15 min; 30 min en prácticas los días de lluvia.
- Art. 38: resultados de parciales en máximo 15 días calendario.

Recursar — Art. 45
- Art. 45: quien no logró la firma (parciales, regularización o recuperación) debe recursar, conservando el promedio de prácticas (laboratorio), no así la asistencia a clases teóricas.
$texto$, 10)
on conflict (clave) do nothing;

-- control-migracion: registro
-- La normalización cambió: se recalculan los pasajes ya guardados (columna generada).
update public.asistente_fragmentos set texto = texto
  where tsv is distinct from to_tsvector('spanish', public.asistente_normalizar(texto));

do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261222090000_asistente_reglamentos';
  end if;
end $control$;
