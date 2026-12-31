-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261231110000_tramites_contacto_sin_punto';
    if hay then
      raise exception 'La migración 20261231110000_tramites_contacto_sin_punto es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- =============================================================
-- Guía de trámites: el contacto sin el punto centrado ("correo · teléfono").
-- Pedido de Josie (30/12): el punto centrado no se usa para separar en ningún lado.
--  * Cambia solo los contactos que siguen exactamente como los cargó la guía inicial.
--    Uno que el CEQ editó en el panel no se toca (la app lo muestra con coma igual).
--  * No crea ni borra trámites, y no cambia ninguna otra columna cargada a mano.
-- ORDEN: después de las 20261231 anteriores. No depende de ninguna.
-- La app instalada (0.1.296) muestra el contacto tal cual: anda antes y después.
-- Se puede volver a ejecutar: la segunda vez no encuentra nada.
-- =============================================================

update public.tramites t
   set contacto = c.despues
  from (values
    ('secgen@qui.una.py · (021) 729 0030', 'secgen@qui.una.py, (021) 729 0030'),
    ('documentos.acad@qui.una.py (solicitudes) · acade@qui.una.py', 'documentos.acad@qui.una.py (solicitudes), acade@qui.una.py'),
    ('constancia@qui.una.py · documentos.acad@qui.una.py', 'constancia@qui.una.py, documentos.acad@qui.una.py'),
    ('admision@qui.una.py · (021) 729 0030 int. 141', 'admision@qui.una.py, (021) 729 0030 int. 141')
  ) as c (antes, despues)
 where t.clave is not null
   and t.contacto = c.antes;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261231110000_tramites_contacto_sin_punto';
  end if;
end $control$;
