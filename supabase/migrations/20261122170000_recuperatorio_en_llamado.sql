-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261122170000_recuperatorio_en_llamado';
    if hay then
      raise exception 'La migración 20261122170000_recuperatorio_en_llamado es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- El examen de recuperación (Art. 46) también usa un llamado de final, y
-- solo se rinde en el 1.er llamado. La regularización (Art. 40–41) se rinde
-- en el 1.º o el 2.º llamado. Ninguno de los dos lleva nota de final.
alter table public.examenes_finales
  drop constraint if exists examenes_finales_tipo_check;
alter table public.examenes_finales
  add constraint examenes_finales_tipo_check check (tipo in ('final', 'regularizacion', 'recuperatorio'));
alter table public.examenes_finales
  drop constraint if exists examenes_finales_nota_segun_tipo;
alter table public.examenes_finales
  add constraint examenes_finales_nota_segun_tipo
  check ((tipo = 'final' and nota is not null) or (tipo <> 'final' and nota is null and porcentaje is null));
-- La versión anterior dejaba marcar la regularización en el 3.er llamado:
-- esas filas (sin nota) quedan sin llamado en vez de romper la regla.
update public.examenes_finales set llamado = null
 where tipo = 'regularizacion' and llamado = 3;
alter table public.examenes_finales
  drop constraint if exists examenes_finales_llamado_segun_tipo;
alter table public.examenes_finales
  add constraint examenes_finales_llamado_segun_tipo
  check (tipo = 'final' or llamado is null
         or (tipo = 'recuperatorio' and llamado = 1)
         or (tipo = 'regularizacion' and llamado in (1, 2)));

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261122170000_recuperatorio_en_llamado';
  end if;
end $control$;
