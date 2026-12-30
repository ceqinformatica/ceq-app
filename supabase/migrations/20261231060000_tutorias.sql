-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231060000_tutorias';
    if hay then
      raise exception 'La migración 20261231060000_tutorias es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Tutorías (30/12/2026): estudiantes que ofrecen clases particulares y estudiantes que las buscan.
--  * Cada persona tiene UNA publicación (nombre, materias que enseña, modalidad, WhatsApp y una descripción corta).
--    La puede editar, pausar o borrar; se borra sola al eliminar la cuenta (on delete cascade).
--  * Otros estudiantes ven la publicación por la vista tutorias_publicas (con el WhatsApp, que la persona
--    acepta mostrar al publicar). La tabla en sí solo la leen su dueña o dueño y el CEQ.
--  * ¿El CEQ aprueba cada publicación antes de que salga? Se cambia en UN solo lugar: la función
--    tutorias_aprobacion_previa() de abajo (false = sale enseguida; true = queda "pendiente" hasta que el CEQ la apruebe).
--  * Reportes: llegan al panel del CEQ. Con 3 reportes distintos sin resolver, la publicación se esconde
--    sola hasta que el CEQ la revise.
--  * Bloqueos: quien bloquea a un tutor no vuelve a ver su publicación (y el tutor tampoco la de quien bloqueó).
-- Se puede ejecutar más de una vez.

-- Un solo lugar para decidir si el CEQ aprueba antes de publicar.
create or replace function public.tutorias_aprobacion_previa() returns boolean
language sql immutable set search_path = '' as $$ select false $$;

create table if not exists public.tutorias (
  id                 uuid primary key default gen_random_uuid(),
  usuario_id         uuid not null unique references auth.users(id) on delete cascade default auth.uid(),
  nombre             text not null check (char_length(btrim(nombre)) between 2 and 60),
  materias           text[] not null check (cardinality(materias) between 1 and 8 and array_position(materias, null) is null),
  modalidad          text not null check (modalidad in ('virtual', 'presencial', 'ambas')),
  whatsapp           text not null check (whatsapp ~ '^5959[0-9]{8}$'),
  descripcion        text not null default '' check (char_length(descripcion) <= 300),
  consentimiento_en  timestamptz not null default now(),
  pausada            boolean not null default false,
  moderacion         text not null default 'aprobada' check (moderacion in ('pendiente', 'aprobada', 'quitada')),
  motivo_quitada     text check (motivo_quitada is null or char_length(motivo_quitada) <= 300),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists tutorias_visibles_idx on public.tutorias (created_at desc) where moderacion = 'aprobada' and not pausada;

create table if not exists public.tutorias_reportes (
  id          uuid primary key default gen_random_uuid(),
  -- Se guarda también a quién se reportó: si la persona borra la publicación y la vuelve a subir,
  -- los reportes abiertos la siguen (se vuelven a unir a la nueva); se borran con su cuenta.
  tutoria_id  uuid references public.tutorias(id) on delete set null,
  tutor_id    uuid not null references auth.users(id) on delete cascade,
  usuario_id  uuid references auth.users(id) on delete set null,
  motivo      text not null check (motivo in ('datos_falsos', 'ofensivo', 'spam', 'otro')),
  detalle     text check (detalle is null or char_length(detalle) <= 300),
  resuelto    boolean not null default false,
  created_at  timestamptz not null default now()
);
-- Una sola persona puede tener un reporte abierto por publicación; si el CEQ ya lo resolvió, puede volver a reportar.
create unique index if not exists tutorias_reportes_unico_abierto on public.tutorias_reportes (tutor_id, usuario_id) where not resuelto;
create index if not exists tutorias_reportes_abiertos_idx on public.tutorias_reportes (tutor_id) where not resuelto;

create table if not exists public.tutorias_bloqueos (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  tutor_id    uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (usuario_id, tutor_id),
  check (usuario_id <> tutor_id)
);

alter table public.tutorias enable row level security;
alter table public.tutorias_reportes enable row level security;
alter table public.tutorias_bloqueos enable row level security;
revoke all on public.tutorias, public.tutorias_reportes, public.tutorias_bloqueos from anon;

-- Cada uno maneja la suya; el CEQ las ve y las puede moderar.
drop policy if exists "ver mi tutoria" on public.tutorias;
create policy "ver mi tutoria" on public.tutorias for select to authenticated
  using (usuario_id = (select auth.uid()) or (select public.es_admin()));
drop policy if exists "crear mi tutoria" on public.tutorias;
create policy "crear mi tutoria" on public.tutorias for insert to authenticated
  with check (usuario_id = (select auth.uid()));
drop policy if exists "editar mi tutoria" on public.tutorias;
create policy "editar mi tutoria" on public.tutorias for update to authenticated
  using (usuario_id = (select auth.uid()) or (select public.es_admin()))
  with check (usuario_id = (select auth.uid()) or (select public.es_admin()));
drop policy if exists "borrar mi tutoria" on public.tutorias;
-- Una publicación que el CEQ sacó no se puede borrar y volver a publicar para saltearlo: la borra el CEQ
-- (o se borra sola al eliminar la cuenta). Las demás las borra su dueña o dueño; si había reportes
-- abiertos, vuelven a unirse a la nueva (ver tutorias_despues).
create policy "borrar mi tutoria" on public.tutorias for delete to authenticated
  using ((usuario_id = (select auth.uid()) and moderacion <> 'quitada') or (select public.es_admin()));

-- Reportes: solo el CEQ los lee; se crean con reportar_tutoria().
revoke insert, update, delete on public.tutorias_reportes from authenticated;
drop policy if exists "admin ve reportes de tutorias" on public.tutorias_reportes;
create policy "admin ve reportes de tutorias" on public.tutorias_reportes for select to authenticated
  using ((select public.es_admin()));

-- Bloqueos: cada uno ve y quita los suyos; se crean con bloquear_tutor().
revoke all on public.tutorias_bloqueos from authenticated;
grant select (id, usuario_id, created_at), delete on public.tutorias_bloqueos to authenticated;
drop policy if exists "ver mis bloqueos de tutorias" on public.tutorias_bloqueos;
create policy "ver mis bloqueos de tutorias" on public.tutorias_bloqueos for select to authenticated
  using (usuario_id = (select auth.uid()));
drop policy if exists "quitar mis bloqueos de tutorias" on public.tutorias_bloqueos;
create policy "quitar mis bloqueos de tutorias" on public.tutorias_bloqueos for delete to authenticated
  using (usuario_id = (select auth.uid()));

-- Limpieza y reglas de cada publicación (nadie puede saltearse la moderación desde la app).
create or replace function public.tutorias_antes() returns trigger language plpgsql security definer set search_path = public as $$
declare m text; limpias text[] := '{}'; admin boolean := coalesce(public.es_admin(), false);
begin
  new.nombre := btrim(new.nombre);
  new.descripcion := btrim(coalesce(new.descripcion, ''));
  foreach m in array new.materias loop
    m := btrim(regexp_replace(coalesce(m, ''), '\s+', ' ', 'g'));
    if m is null or char_length(m) not between 2 and 60 then
      raise exception 'Cada materia tiene que tener entre 2 y 60 letras.';
    end if;
    if not exists (select 1 from unnest(limpias) x where lower(x) = lower(m)) then limpias := limpias || m; end if;
  end loop;
  new.materias := limpias;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if not admin then
      new.created_at := now();
      new.usuario_id := auth.uid();
      new.pausada := false;
      new.motivo_quitada := null;
      new.moderacion := case
        when public.tutorias_aprobacion_previa() then 'pendiente'
        when (select count(*) from public.tutorias_reportes r where r.tutor_id = new.usuario_id and not r.resuelto and r.usuario_id is not null) >= 3 then 'pendiente'
        else 'aprobada' end;
      new.consentimiento_en := now();
    end if;
  elsif not admin and coalesce(current_setting('ceq.moderacion_sistema', true), '') <> 'si' then
    new.usuario_id := old.usuario_id;
    new.created_at := old.created_at;
    new.motivo_quitada := old.motivo_quitada;
    new.moderacion := old.moderacion;
    new.consentimiento_en := old.consentimiento_en;
    if (new.nombre, new.materias, new.modalidad, new.whatsapp, new.descripcion) is distinct from (old.nombre, old.materias, old.modalidad, old.whatsapp, old.descripcion) then
      if old.moderacion = 'quitada' then
        raise exception 'El CEQ sacó esta publicación. Escribinos si querés que la revisemos de nuevo.';
      end if;
      if public.tutorias_aprobacion_previa() then new.moderacion := 'pendiente'; end if;
      if new.whatsapp is distinct from old.whatsapp then new.consentimiento_en := now(); end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists tutorias_antes on public.tutorias;
create trigger tutorias_antes before insert or update on public.tutorias for each row execute function public.tutorias_antes();

-- Los reportes abiertos de una publicación borrada pasan a la nueva.
create or replace function public.tutorias_despues() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.tutorias_reportes set tutoria_id = new.id where tutor_id = new.usuario_id and tutoria_id is null and not resuelto;
  return null;
end $$;
drop trigger if exists tutorias_despues on public.tutorias;
create trigger tutorias_despues after insert on public.tutorias for each row execute function public.tutorias_despues();

-- Lo que ven los demás: sin el id de la persona (no se puede cruzar con nada más) y sin lo bloqueado.
-- Corre con los permisos de la base (no del que consulta) y filtra por quien consulta: es a propósito.
create or replace view public.tutorias_publicas with (security_barrier = true) as
select t.id, t.nombre, t.materias, t.modalidad, t.whatsapp, t.descripcion, t.created_at, (t.usuario_id = auth.uid()) as es_mia
from public.tutorias t
where t.moderacion = 'aprobada' and not t.pausada
  and not exists (select 1 from public.tutorias_bloqueos b
                  where (b.usuario_id = auth.uid() and b.tutor_id = t.usuario_id)
                     or (b.tutor_id = auth.uid() and b.usuario_id = t.usuario_id));
revoke all on public.tutorias_publicas from anon, public, authenticated;
grant select on public.tutorias_publicas to authenticated;

-- Reportar una publicación (un reporte abierto por persona reportada, hasta 10 por día).
create or replace function public.reportar_tutoria(p_tutoria uuid, p_motivo text, p_detalle text default null)
returns void language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); n int; tutor uuid;
begin
  if yo is null then raise exception 'Tenés que iniciar sesión.'; end if;
  if not exists (select 1 from public.tutorias_publicas where id = p_tutoria and not es_mia) then
    raise exception 'Esa publicación ya no está disponible.';
  end if;
  if (select count(*) from public.tutorias_reportes where usuario_id = yo and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Ya mandaste muchos reportes hoy. Probá de nuevo mañana.';
  end if;
  select usuario_id into tutor from public.tutorias where id = p_tutoria for update;
  if tutor is null then raise exception 'Esa publicación ya no está disponible.'; end if;
  insert into public.tutorias_reportes (tutoria_id, tutor_id, usuario_id, motivo, detalle)
  values (p_tutoria, tutor, yo, p_motivo, nullif(btrim(coalesce(p_detalle, '')), ''))
  on conflict (tutor_id, usuario_id) where not resuelto do nothing;
  select count(*) into n from public.tutorias_reportes where tutor_id = tutor and not resuelto and usuario_id is not null;
  if n >= 3 then
    -- Lo hace la base y no la persona que reportó: se avisa al disparador para que no lo deshaga.
    perform set_config('ceq.moderacion_sistema', 'si', true);
    update public.tutorias set moderacion = 'pendiente' where id = p_tutoria and moderacion = 'aprobada';
    perform set_config('ceq.moderacion_sistema', '', true);
  end if;
end $$;
revoke all on function public.reportar_tutoria(uuid, text, text) from public, anon;
grant execute on function public.reportar_tutoria(uuid, text, text) to authenticated;

-- Bloquear a quien publicó esa tutoría (hasta 100 bloqueos).
create or replace function public.bloquear_tutor(p_tutoria uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid(); tutor uuid;
begin
  if yo is null then raise exception 'Tenés que iniciar sesión.'; end if;
  select usuario_id into tutor from public.tutorias where id = p_tutoria;
  if tutor is null or tutor = yo then raise exception 'No se puede bloquear esa publicación.'; end if;
  if (select count(*) from public.tutorias_bloqueos where usuario_id = yo) >= 100 then
    raise exception 'Llegaste al máximo de personas bloqueadas.';
  end if;
  insert into public.tutorias_bloqueos (usuario_id, tutor_id) values (yo, tutor) on conflict do nothing;
end $$;
revoke all on function public.bloquear_tutor(uuid) from public, anon;
grant execute on function public.bloquear_tutor(uuid) to authenticated;

-- A quién bloqueé (solo el nombre de su publicación, para poder desbloquearlo).
create or replace function public.tutores_bloqueados()
returns table (id uuid, nombre text) language sql stable security definer set search_path = public as $$
  select b.id, coalesce(t.nombre, 'Persona que ya no publica')
  from public.tutorias_bloqueos b left join public.tutorias t on t.usuario_id = b.tutor_id
  where b.usuario_id = auth.uid()
  order by b.created_at desc;
$$;
revoke all on function public.tutores_bloqueados() from public, anon;
grant execute on function public.tutores_bloqueados() to authenticated;

-- Panel del CEQ: lo que hay que revisar ('revisar'), lo publicado ('publicadas') o lo quitado ('quitadas').
create or replace function public.tutorias_para_moderar(p_filtro text default 'revisar')
returns table (id uuid, nombre text, materias text[], modalidad text, whatsapp text, descripcion text, moderacion text, pausada boolean, created_at timestamptz, reportes int, motivos text[], detalles text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede ver esto.'; end if;
  return query
  select t.id, t.nombre, t.materias, t.modalidad, t.whatsapp, t.descripcion, t.moderacion, t.pausada, t.created_at,
         (select count(*)::int from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto),
         coalesce((select array_agg(distinct r.motivo) from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto), '{}'),
         coalesce((select array_agg(r.detalle) from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto and r.detalle is not null), '{}')
  from public.tutorias t
  where case p_filtro
          when 'publicadas' then t.moderacion = 'aprobada'
          when 'quitadas' then t.moderacion = 'quitada'
          else t.moderacion = 'pendiente' or exists (select 1 from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto)
        end
  order by t.created_at desc
  limit 200;
end $$;
revoke all on function public.tutorias_para_moderar(text) from public, anon;
grant execute on function public.tutorias_para_moderar(text) to authenticated;

-- Decisión del CEQ: aprobar (o volver a publicar) o quitar. Cierra los reportes abiertos.
create or replace function public.moderar_tutoria(p_tutoria uuid, p_decision text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.es_admin(), false) then raise exception 'Solo el CEQ puede moderar.'; end if;
  if p_decision = 'aprobar' then
    update public.tutorias set moderacion = 'aprobada', motivo_quitada = null where id = p_tutoria;
  elsif p_decision = 'quitar' then
    update public.tutorias set moderacion = 'quitada', motivo_quitada = left(nullif(btrim(coalesce(p_motivo, '')), ''), 300) where id = p_tutoria;
  else
    raise exception 'Decisión desconocida.';
  end if;
  if not found then raise exception 'Esa publicación ya no existe. Actualizá la lista.'; end if;
  update public.tutorias_reportes set resuelto = true where not resuelto and (tutoria_id = p_tutoria or tutor_id = (select usuario_id from public.tutorias where id = p_tutoria));
end $$;
revoke all on function public.moderar_tutoria(uuid, text, text) from public, anon;
grant execute on function public.moderar_tutoria(uuid, text, text) to authenticated;

-- Cuántas publicaciones tiene el CEQ por revisar (para el aviso del panel).
create or replace function public.tutorias_por_revisar() returns int
language sql stable security definer set search_path = public as $$
  select case when coalesce(public.es_admin(), false) then
    (select count(*)::int from public.tutorias t where t.moderacion = 'pendiente' or exists (select 1 from public.tutorias_reportes r where r.tutoria_id = t.id and not r.resuelto))
    else 0 end;
$$;
revoke all on function public.tutorias_por_revisar() from public, anon;
grant execute on function public.tutorias_por_revisar() to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231060000_tutorias';
  end if;
end $control$;
