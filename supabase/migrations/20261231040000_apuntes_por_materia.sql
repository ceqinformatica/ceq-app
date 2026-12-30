-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231040000_apuntes_por_materia';
    if hay then
      raise exception 'La migración 20261231040000_apuntes_por_materia es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Apuntes y enlaces por materia.
--  * Cada fila es de una persona y de una materia: un enlace (Drive, Classroom) o una nota corta.
--  * Privados: solo los ve, cambia y borra su dueño. El panel no los muestra y ningún admin los lee.
--  * Solo enlaces https, sin usuario ni contraseña en la dirección ("https://google.com@otro.com").
--  * "Eliminar mi cuenta" los borra (por auth.users). Borrar una materia no los pierde: la base no deja
--    borrar una materia con apuntes, igual que con las notas, y el panel lo explica (materia_en_uso).
--  * Topes: 300 por cuenta y 25 por materia (lo eligió Josie, 30/12).
--  * La app instalada (0.1.296) no usa esta tabla. La app nueva, mientras no exista, no muestra la sección.
-- ORDEN: después de 20261231030000.
-- Se puede volver a ejecutar.
-- =============================================================

create table if not exists public.apuntes_materia (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  materia_id  uuid not null references public.materias(id) on delete restrict,
  tipo        text not null,
  titulo      text not null,
  url         text,
  texto       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint apuntes_materia_tipo check (tipo in ('enlace', 'nota')),
  constraint apuntes_materia_titulo check (char_length(btrim(titulo)) between 1 and 120 and char_length(titulo) <= 120),
  constraint apuntes_materia_contenido check (
    (tipo = 'enlace' and texto is null and url is not null and char_length(url) <= 2000
      and url ~ '^https://[^[:space:]/?#@\\]+[.][^[:space:]/?#@\\]+([/?#][^[:space:]]*)?$')
    or (tipo = 'nota' and url is null and texto is not null and char_length(texto) <= 1000 and char_length(btrim(texto)) >= 1)
  )
);
comment on table public.apuntes_materia is 'Enlaces y notas cortas de cada estudiante en cada materia. Privados: solo los ve su dueño';
create index if not exists apuntes_materia_usuario on public.apuntes_materia (usuario_id, materia_id);
create index if not exists apuntes_materia_materia on public.apuntes_materia (materia_id);

alter table public.apuntes_materia enable row level security;
revoke all on public.apuntes_materia from public, anon, authenticated;
grant select, delete on public.apuntes_materia to authenticated;
grant insert (id, materia_id, tipo, titulo, url, texto) on public.apuntes_materia to authenticated;
grant update (titulo, url, texto) on public.apuntes_materia to authenticated;

drop policy if exists "ver mis apuntes" on public.apuntes_materia;
create policy "ver mis apuntes" on public.apuntes_materia for select to authenticated
  using (usuario_id = (select auth.uid()));
drop policy if exists "crear mis apuntes" on public.apuntes_materia;
create policy "crear mis apuntes" on public.apuntes_materia for insert to authenticated
  with check (usuario_id = (select auth.uid()));
drop policy if exists "editar mis apuntes" on public.apuntes_materia;
create policy "editar mis apuntes" on public.apuntes_materia for update to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));
drop policy if exists "borrar mis apuntes" on public.apuntes_materia;
create policy "borrar mis apuntes" on public.apuntes_materia for delete to authenticated
  using (usuario_id = (select auth.uid()));

create or replace function public.preparar_apunte()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    return new;
  end if;
  if current_user in ('authenticated', 'anon') then
    -- De a uno por cuenta: dos celulares a la vez no se pasan del tope.
    perform pg_advisory_xact_lock(hashtextextended('apuntes:' || new.usuario_id::text, 0));
    -- Un reintento del que ya entró en esta materia no suma: sigue y da "repetido", que la app toma como guardado.
    if exists (select 1 from public.apuntes_materia where id = new.id and materia_id = new.materia_id) then
      return new;
    end if;
    if (select count(*) from public.apuntes_materia where usuario_id = new.usuario_id) >= 300 then
      raise exception 'Llegaste al máximo de 300 apuntes. Borrá alguno para agregar otro.';
    elsif (select count(*) from public.apuntes_materia where usuario_id = new.usuario_id and materia_id = new.materia_id) >= 25 then
      raise exception 'Llegaste al máximo de 25 apuntes en esta materia. Borrá alguno para agregar otro.';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.preparar_apunte() from public, anon, authenticated;

drop trigger if exists apuntes_preparar on public.apuntes_materia;
create trigger apuntes_preparar before insert or update on public.apuntes_materia
  for each row execute function public.preparar_apunte();

-- El panel cuenta también a quien solo tiene apuntes (la misma función de 20261204030000 con una línea más).
create or replace function public.materia_en_uso(p_materia uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo una cuenta de administración puede consultar esto';
  end if;
  return (
    select count(distinct u) from (
      select usuario_id as u from public.materias_estudiante where materia_id = p_materia
      union select usuario_id from public.evaluaciones where materia_id = p_materia
      union select usuario_id from public.horario where materia_id = p_materia
      union select usuario_id from public.asistencias where materia_id = p_materia
      union select usuario_id from public.examenes_finales where materia_id = p_materia
      union select usuario_id from public.apuntes_materia where materia_id = p_materia
    ) x
  );
end;
$$;
revoke all on function public.materia_en_uso(uuid) from public, anon;
grant execute on function public.materia_en_uso(uuid) to authenticated;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231040000_apuntes_por_materia';
  end if;
end $control$;
