-- control-migracion: no volver a correr una migración vieja
do $control$
declare hay boolean := false;
begin
  if to_regclass('public.migraciones_aplicadas') is not null and coalesce(current_setting('ceq.permitir_migracion_vieja', true), '') <> 'si' then
    execute 'select exists (select 1 from public.migraciones_aplicadas where nombre > $1)' into hay using '20261211020000_notas_y_final_borrado';
    if hay then
      raise exception 'La migración 20261211020000_notas_y_final_borrado es vieja: ya se aplicaron otras más nuevas y volver a correrla pisaría sus cambios. Hacé una migración nueva.';
    end if;
  end if;
end $control$;

-- Auditoría 11/12: M8 (borrar un final aprobado dejaba la materia "firmada" aunque
-- antes estuviera cursando o sin registro) y M9 (la nota final es un entero de 2 a 5, Art. 58).

-- M8: se guarda en qué estado estaba la materia antes de que un final la aprobara.
alter table public.materias_estudiante
  add column if not exists estado_antes_final text;
alter table public.materias_estudiante drop constraint if exists materias_estudiante_estado_antes_final_check;
alter table public.materias_estudiante
  add constraint materias_estudiante_estado_antes_final_check
  check (estado_antes_final in ('cursando', 'firmada', 'pendiente', 'sin_registro'));

create or replace function public.recalcular_final(u uuid, m uuid)
returns void language plpgsql set search_path = public as $$
declare
  mejor smallint;
  ultima date;
  previo public.estado_materia;
  antes text;
begin
  select max(nota), max(fecha) into mejor, ultima
  from public.examenes_finales
  where usuario_id = u and materia_id = m and tipo = 'final' and not cursada_anterior and nota >= 2;

  if mejor is not null then
    select estado into previo from public.materias_estudiante where usuario_id = u and materia_id = m;
    if not found then
      antes := 'sin_registro';
    elsif previo <> 'aprobada' then
      antes := previo::text;
    end if;  -- si ya estaba aprobada, se conserva el estado anterior que ya tenía anotado

    insert into public.materias_estudiante (usuario_id, materia_id, estado, nota_final, fecha, nota_desde_final, estado_antes_final)
    values (u, m, 'aprobada', mejor, ultima, true, antes)
    on conflict (usuario_id, materia_id)
    do update set estado = 'aprobada', nota_final = excluded.nota_final, nota_desde_final = true,
                  fecha = coalesce(excluded.fecha, public.materias_estudiante.fecha),
                  -- Solo se conserva el estado anotado si la aprobación ya venía de un final; si se aprobó a mano, vale lo nuevo.
                  estado_antes_final = case when public.materias_estudiante.nota_desde_final
                    then coalesce(public.materias_estudiante.estado_antes_final, excluded.estado_antes_final)
                    else excluded.estado_antes_final end;
  else
    -- Sin ningún final aprobado: vuelve al estado que tenía antes (sin registro = se quita la fila).
    delete from public.materias_estudiante
     where usuario_id = u and materia_id = m and nota_desde_final and estado_antes_final = 'sin_registro';
    update public.materias_estudiante
       set estado = case estado_antes_final when 'cursando' then 'cursando'::public.estado_materia when 'pendiente' then 'pendiente'::public.estado_materia else 'firmada'::public.estado_materia end,
           nota_final = null, nota_desde_final = false, estado_antes_final = null
     where usuario_id = u and materia_id = m and nota_desde_final;
  end if;
end;
$$;

-- M9: nota final entera de 2 a 5 (Art. 58). Se controla con un trigger: una restricción CHECK (aun NOT VALID)
-- frenaría cualquier UPDATE de las filas viejas con decimales. Un INSERT .. ON CONFLICT que reenvíe
-- la misma nota decimal vieja sí se rechaza (la app no lo hace).
create or replace function public.validar_nota_final()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.nota_final is not null
     and (tg_op = 'INSERT' or new.nota_final is distinct from old.nota_final)
     and (new.nota_final < 2 or new.nota_final > 5 or new.nota_final <> trunc(new.nota_final)) then
    raise exception 'La nota final es un número entero de 2 a 5.' using errcode = '23514';
  end if;
  return new;
end;
$$;
alter table public.materias_estudiante drop constraint if exists nota_final_entera_2_a_5;
drop trigger if exists materias_estudiante_nota_entera on public.materias_estudiante;
create trigger materias_estudiante_nota_entera before insert or update on public.materias_estudiante
  for each row execute function public.validar_nota_final();

-- control-migracion: registro
do $control$ begin
  if to_regclass('public.migraciones_aplicadas') is not null then
    execute 'insert into public.migraciones_aplicadas (nombre) values ($1) on conflict do nothing' using '20261211020000_notas_y_final_borrado';
  end if;
end $control$;
