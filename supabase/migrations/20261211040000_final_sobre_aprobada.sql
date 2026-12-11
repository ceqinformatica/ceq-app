-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261211040000_final_sobre_aprobada';
    if hay then
      raise exception 'La migración 20261211040000_final_sobre_aprobada es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Resto de M8 (auditoría de código 2, 11/12): borrar el final de una materia que ya
-- estaba aprobada a mano (o pasarlo a "cursada anterior") la dejaba "firmada" y sin
-- nota. Pasa al importar el extracto del EALU sobre materias marcadas aprobadas en
-- bloque: el final importado se inserta igual, y al quitarlo se perdía la aprobación.
-- Ahora, si la materia estaba aprobada a mano, se anota 'aprobada' y su nota, y al
-- quedarse sin final aprobado vuelve a eso.
alter table public.materias_estudiante add column if not exists nota_antes_final numeric(4,2);
alter table public.materias_estudiante drop constraint if exists materias_estudiante_estado_antes_final_check;
alter table public.materias_estudiante
  add constraint materias_estudiante_estado_antes_final_check
  check (estado_antes_final in ('cursando', 'firmada', 'pendiente', 'sin_registro', 'aprobada'));

create or replace function public.recalcular_final(u uuid, m uuid)
returns void language plpgsql set search_path = public as $$
declare
  mejor smallint;
  ultima date;
  fila public.materias_estudiante;
  antes text;
  nota_antes numeric(4,2);
begin
  select max(nota), max(fecha) into mejor, ultima
  from public.examenes_finales
  where usuario_id = u and materia_id = m and tipo = 'final' and not cursada_anterior and nota >= 2;

  if mejor is not null then
    select * into fila from public.materias_estudiante where usuario_id = u and materia_id = m;
    if not found then
      antes := 'sin_registro';
    elsif fila.estado <> 'aprobada' then
      antes := fila.estado::text;
    elsif not fila.nota_desde_final then
      -- Aprobada a mano: se recuerda para volver a ella si después se quita el final.
      antes := 'aprobada';
      nota_antes := fila.nota_final;
    end if;  -- aprobada por un final: se conserva lo que ya estaba anotado

    insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final, fecha, nota_desde_final, estado_antes_final, nota_antes_final)
    values (u, m, 'aprobada', mejor, ultima, true, antes, nota_antes)
    on conflict (usuario_id, materia_id)
    do update set estado = 'aprobada', nota_final = excluded.nota_final, nota_desde_final = true,
                  fecha = coalesce(excluded.fecha, public.materias_estudiante.fecha),
                  estado_antes_final = case when public.materias_estudiante.nota_desde_final
                    then coalesce(public.materias_estudiante.estado_antes_final, excluded.estado_antes_final)
                    else excluded.estado_antes_final end,
                  nota_antes_final = case when public.materias_estudiante.nota_desde_final
                    then public.materias_estudiante.nota_antes_final
                    else excluded.nota_antes_final end;
  else
    -- Sin ningún final aprobado: vuelve al estado que tenía antes (sin registro = se quita la fila).
    delete from public.materias_estudiante
     where usuario_id = u and materia_id = m and nota_desde_final and estado_antes_final = 'sin_registro';
    update public.materias_estudiante
       set estado = case estado_antes_final
                      when 'cursando' then 'cursando'::public.estado_materia
                      when 'pendiente' then 'pendiente'::public.estado_materia
                      when 'aprobada' then 'aprobada'::public.estado_materia
                      else 'firmada'::public.estado_materia end,
           -- La nota a mano vuelve tal cual si es válida (entera de 2 a 5, Art. 58); una nota
           -- vieja con decimales se redondea desde 0,5 como dice ese artículo.
           nota_final = case when estado_antes_final = 'aprobada' and nota_antes_final >= 2
                          then least(5, floor(nota_antes_final + 0.5)) end,
           nota_desde_final = false, estado_antes_final = null, nota_antes_final = null
     where usuario_id = u and materia_id = m and nota_desde_final;
  end if;
end;
$$;

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261211040000_final_sobre_aprobada';
  end if;
end $control$;
