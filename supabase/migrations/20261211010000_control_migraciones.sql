-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261211010000_control_migraciones';
    if hay then
      raise exception 'La migración 20261211010000_control_migraciones es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Control de migraciones (auditoría 11/12, hallazgo A3).
-- Problema: re-correr a mano una migración vieja volvía a crear sus funciones con
-- la versión antigua y deshacía reglas nuevas sin avisar (ej. cursar_semestre_opuesto).
-- Solución: esta tabla anota qué migraciones ya se aplicaron; las migraciones que
-- redefinen funciones llevan una guarda que se niega a correr si ya hay otras más
-- nuevas. Las migraciones anteriores a esta se anotan acá porque ya están aplicadas.
create table if not exists public.migraciones_aplicadas (
  nombre text primary key,
  aplicada_en timestamptz not null default now()
);
alter table public.migraciones_aplicadas enable row level security;
-- Sin políticas: nadie la lee ni la escribe desde la app (solo el editor SQL del panel).
revoke all on public.migraciones_aplicadas from anon, authenticated;

insert into public.migraciones_aplicadas (nombre) values
  ('20261122000000_esquema_inicial'),
  ('20261122010000_ajustes_seguridad'),
  ('20261122100000_reglamento_fcq'),
  ('20261122120000_admins_por_correo'),
  ('20261122130000_examenes_finales'),
  ('20261122140000_promedio_firma'),
  ('20261122150000_finales_porcentaje'),
  ('20261122160000_regularizacion_recursada'),
  ('20261122170000_recuperatorio_en_llamado'),
  ('20261122180000_notificaciones'),
  ('20261122190000_guia_tramites'),
  ('20261122200000_horario_recordatorios'),
  ('20261122230000_carnet_socios'),
  ('20261123000000_eliminar_cuenta'),
  ('20261123010000_recursar_deshacer'),
  ('20261123030000_solicitudes_carnet'),
  ('20261123050000_recu_o_regu'),
  ('20261123090000_firma_entera'),
  ('20261123100000_periodo_firmadas'),
  ('20261123120000_calendario_academico'),
  ('20261123160000_panel_admin'),
  ('20261124010000_vencimiento_carnet'),
  ('20261124040000_tipo_clase'),
  ('20261124050000_fin_semestre'),
  ('20261124060000_semestre_opuesto'),
  ('20261124070000_horarios_clases'),
  ('20261125010000_aviso_separado'),
  ('20261125020000_estudiantes_y_encuestas'),
  ('20261125030000_finales_pendiente_ausente'),
  ('20261125040000_finales_por_id'),
  ('20261126010000_parcial_semestre_opuesto'),
  ('20261126020000_fechas_finales_plan'),
  ('20261204010000_parcial_falto'),
  ('20261204020000_final_sin_ubicar'),
  ('20261204030000_catalogo_editable'),
  ('20261204030000_opuesto_conserva_firma'),
  ('20261204040000_catalogo_horas_y_laboratorios'),
  ('20261204050000_textos_y_escala'),
  ('20261205010000_recursar_tras_opuesto'),
  ('20261205020000_recordatorio_sin_hora'),
  ('20261205020000_roles_y_textos_carnet')
on conflict do nothing;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261211010000_control_migraciones';
  end if;
end $control$;
