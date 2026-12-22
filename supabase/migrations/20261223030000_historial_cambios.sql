-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261223030000_historial_cambios';
    if hay then
      raise exception 'La migración 20261223030000_historial_cambios es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Historial de cambios del panel: quién cambió qué y cuándo, con el valor de
-- antes para poder deshacer. Se llena solo (trigger) cuando un admin cambia los
-- textos de la app o el reglamento; lo lee solo un admin y nadie lo edita a mano.
-- Se puede ejecutar más de una vez.
create table if not exists public.cambios_admin (
  id             bigint generated always as identity primary key,
  tabla          text not null check (tabla in ('textos_app', 'reglamento_ajustes')),
  clave          text not null,
  antes          jsonb,
  despues        jsonb,
  -- Si el admin borra su cuenta, el cambio queda sin autor (no se guarda su nombre).
  usuario_id     uuid references public.perfiles (id) on delete set null,
  creado_en      timestamptz not null default now()
);
create index if not exists cambios_admin_recientes on public.cambios_admin (creado_en desc);
alter table public.cambios_admin enable row level security;
drop policy if exists "admin lee cambios_admin" on public.cambios_admin;
create policy "admin lee cambios_admin" on public.cambios_admin for select to authenticated using ((select public.es_admin()));
revoke all on public.cambios_admin from anon, authenticated;
grant select on public.cambios_admin to authenticated;

create or replace function public.registrar_cambio_admin() returns trigger language plpgsql security definer set search_path = public as $f$
declare v_antes jsonb; v_despues jsonb; v_clave text; v_autor uuid;
begin
  if tg_table_name = 'textos_app' then
    v_clave := coalesce(new.clave, old.clave);
    v_antes := case when tg_op = 'INSERT' then null else old.valor end;
    v_despues := case when tg_op = 'DELETE' then null else new.valor end;
  else
    v_clave := 'reglamento';
    v_antes := case when tg_op = 'INSERT' then null else to_jsonb(old) - 'id' - 'actualizado_en' end;
    v_despues := case when tg_op = 'DELETE' then null else to_jsonb(new) - 'id' - 'actualizado_en' end;
  end if;
  if v_antes is not distinct from v_despues then return coalesce(new, old); end if;
  select id into v_autor from public.perfiles where id = auth.uid();
  insert into public.cambios_admin (tabla, clave, antes, despues, usuario_id)
  values (tg_table_name, v_clave, v_antes, v_despues, v_autor);
  -- Se guarda un año de historial.
  delete from public.cambios_admin where creado_en < now() - interval '1 year';
  return coalesce(new, old);
end $f$;
revoke all on function public.registrar_cambio_admin() from public, anon, authenticated;

drop trigger if exists textos_app_historial on public.textos_app;
create trigger textos_app_historial after insert or update or delete on public.textos_app for each row execute function public.registrar_cambio_admin();
drop trigger if exists reglamento_ajustes_historial on public.reglamento_ajustes;
create trigger reglamento_ajustes_historial after insert or update or delete on public.reglamento_ajustes for each row execute function public.registrar_cambio_admin();

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261223030000_historial_cambios';
  end if;
end $control$;
