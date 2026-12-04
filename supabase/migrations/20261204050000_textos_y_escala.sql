-- Más cosas editables desde el panel:
--  * Escala de notas (Art. 58) en reglamento_ajustes.
--  * textos_app: glosario y recorrido de bienvenida (la app usa los suyos si no hay nada guardado).
-- Se puede ejecutar más de una vez. Requiere 20261204030000_catalogo_editable.sql.

alter table public.reglamento_ajustes
  add column if not exists nota_2_desde numeric(5,2) not null default 60 check (nota_2_desde between 1 and 100),
  add column if not exists nota_3_desde numeric(5,2) not null default 71 check (nota_3_desde between 1 and 100),
  add column if not exists nota_4_desde numeric(5,2) not null default 81 check (nota_4_desde between 1 and 100),
  add column if not exists nota_5_desde numeric(5,2) not null default 91 check (nota_5_desde between 1 and 100);

alter table public.reglamento_ajustes drop constraint if exists reglamento_escala_entera;
alter table public.reglamento_ajustes add constraint reglamento_escala_entera
  check (nota_2_desde = round(nota_2_desde) and nota_3_desde = round(nota_3_desde) and nota_4_desde = round(nota_4_desde) and nota_5_desde = round(nota_5_desde));
alter table public.reglamento_ajustes drop constraint if exists reglamento_escala_creciente;
alter table public.reglamento_ajustes add constraint reglamento_escala_creciente
  check (nota_2_desde < nota_3_desde and nota_3_desde < nota_4_desde and nota_4_desde < nota_5_desde);

-- clave 'glosario': [{termino, texto}]; clave 'recorrido': {<id del paso>: {titulo, texto}}.
create table if not exists public.textos_app (
  clave          text primary key check (clave in ('glosario', 'recorrido')),
  valor          jsonb not null,
  actualizado_en timestamptz not null default now()
);
alter table public.textos_app enable row level security;
drop policy if exists "leer textos_app" on public.textos_app;
create policy "leer textos_app" on public.textos_app for select to authenticated using (true);
drop policy if exists "admin inserta textos_app" on public.textos_app;
drop policy if exists "admin modifica textos_app" on public.textos_app;
drop policy if exists "admin borra textos_app" on public.textos_app;
create policy "admin inserta textos_app" on public.textos_app for insert to authenticated with check ((select public.es_admin()));
create policy "admin modifica textos_app" on public.textos_app for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
drop trigger if exists textos_app_actualizado on public.textos_app;
create or replace function public.textos_app_actualizado() returns trigger language plpgsql set search_path = public as $$
begin new.actualizado_en = now(); return new; end; $$;
create trigger textos_app_actualizado before update on public.textos_app for each row execute function public.textos_app_actualizado();
create policy "admin borra textos_app" on public.textos_app for delete to authenticated using ((select public.es_admin()));
