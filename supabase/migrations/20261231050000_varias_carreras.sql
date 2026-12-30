-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231050000_varias_carreras';
    if hay then
      raise exception 'La migración 20261231050000_varias_carreras es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Varias carreras por estudiante (pedido de Josie, 30/12/2026).
--
-- perfiles.carrera_id / plan_id / anio_ingreso siguen siendo la carrera que la persona tiene a la vista AHORA:
-- las pantallas y todo lo que ya mira perfiles.plan_id siguen funcionando igual, y nada de una
-- carrera se mezcla con otra. Los avisos y recordatorios de todas las carreras de la lista los resuelve
-- 20261231060000_avisos_de_todas_las_carreras. Esta tabla es la lista de las carreras que cargó; cambiar de carrera en la app es
-- copiar una fila de acá a perfiles. Las materias, notas y finales ya se guardan por materia (y cada materia es de
-- un plan), así que no se pierden ni se cruzan al cambiar.
-- Se puede ejecutar más de una vez.

create table if not exists public.carreras_estudiante (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid not null references auth.users(id) on delete cascade,
  carrera_id    uuid not null references public.carreras(id) on delete cascade,
  plan_id       uuid not null references public.planes(id) on delete cascade,
  anio_ingreso  smallint check (anio_ingreso is null or anio_ingreso between 1990 and 2100),
  created_at    timestamptz not null default now(),
  unique (usuario_id, plan_id)
);
create index if not exists carreras_estudiante_usuario_idx on public.carreras_estudiante (usuario_id);

-- El plan tiene que ser de la carrera.
create or replace function public.carreras_estudiante_validar()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.planes where id = new.plan_id and carrera_id = new.carrera_id) then
    raise exception 'El plan no es de esa carrera.';
  end if;
  -- Tope: nadie necesita más de 5 carreras en la lista. Se cuentan las OTRAS: repetir un upsert con 5 no falla.
  if (select count(*) from public.carreras_estudiante where usuario_id = new.usuario_id and plan_id <> new.plan_id and id <> new.id) >= 5 then
    raise exception 'Ya cargaste el máximo de carreras (5).';
  end if;
  return new;
end;
$$;
drop trigger if exists carreras_estudiante_validar on public.carreras_estudiante;
create trigger carreras_estudiante_validar before insert or update on public.carreras_estudiante
  for each row execute function public.carreras_estudiante_validar();

revoke all on public.carreras_estudiante from anon;
grant select, insert, update, delete on public.carreras_estudiante to authenticated;
alter table public.carreras_estudiante enable row level security;
drop policy if exists "ver mis carreras" on public.carreras_estudiante;
create policy "ver mis carreras" on public.carreras_estudiante for select to authenticated using (usuario_id = auth.uid());
drop policy if exists "cargar mis carreras" on public.carreras_estudiante;
create policy "cargar mis carreras" on public.carreras_estudiante for insert to authenticated with check (usuario_id = auth.uid());
drop policy if exists "editar mis carreras" on public.carreras_estudiante;
create policy "editar mis carreras" on public.carreras_estudiante for update to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
drop policy if exists "quitar mis carreras" on public.carreras_estudiante;
create policy "quitar mis carreras" on public.carreras_estudiante for delete to authenticated using (usuario_id = auth.uid());

-- Quien ya tenía carrera la conserva en la lista.
insert into public.carreras_estudiante (usuario_id, carrera_id, plan_id, anio_ingreso)
select p.id, p.carrera_id, p.plan_id, case when p.anio_ingreso between 1990 and 2100 then p.anio_ingreso end
from public.perfiles p
join public.planes pl on pl.id = p.plan_id and pl.carrera_id = p.carrera_id
where p.carrera_id is not null and p.plan_id is not null
on conflict (usuario_id, plan_id) do nothing;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231050000_varias_carreras';
  end if;
end $control$;
