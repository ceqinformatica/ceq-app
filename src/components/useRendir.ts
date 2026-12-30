import { useEffect, useMemo, useState } from 'react';
import { agregarFinalesAAgenda, anotarEnAgenda, estaEnAgenda, sacarDeLosDatos, sacarFinalDeAgenda, type FinalOficial, type MisFinales } from '../datos/finales-oficiales';
import type { Cuenta } from '../lib/cuenta-abierta';
import { claveFinal, esElAgendado } from '../lib/elegir-finales';
import { crearRendir, type OperacionesDeRendir, type PantallaDeRendir } from '../lib/rendir';
import { useCuenta } from './useCuenta';
import type { ManejoDeFinales } from './elegir-finales';

const operaciones = (miCuenta: Cuenta): OperacionesDeRendir<MisFinales, FinalOficial> => ({
  clave: claveFinal,
  estaEnAgenda: (f, d) => estaEnAgenda(f, d.enAgenda),
  // Otra mesa ya pudo haber usado la fecha vieja.
  alDia: (f, d) => d.fechas.find((x) => x.tuya && claveFinal(x) === claveFinal(f)) ?? f,
  agregar: (f, aviso) => agregarFinalesAAgenda(miCuenta, [f], new Set(), aviso),
  sacar: (f) => sacarFinalDeAgenda(miCuenta, f),
  anotar: (d, f) => anotarEnAgenda(d, [f]),
  quitar: sacarDeLosDatos,
});

/** Marcar los finales que vas a rendir: cada toque se guarda solo en la agenda (`crearRendir`). */
export function useRendir(pantalla: Omit<PantallaDeRendir<MisFinales>, 'alCambiar'>): ManejoDeFinales {
  const miCuenta = useCuenta();
  const { datos } = pantalla;
  const [version, setVersion] = useState(0);
  const actual = { ...pantalla, alCambiar: () => setVersion((v) => v + 1) };
  const [rendir] = useState(() => crearRendir(operaciones(miCuenta), actual));
  useEffect(() => rendir.actualizar(actual));

  return useMemo(() => ({
    rinde: (f) => (rendir.enCurso(f) ? rendir.rinde(f) : Boolean(datos && estaEnAgenda(f, datos.enAgenda))),
    // Sin llamados no se puede sumar, pero sí sacar. Lo que está por la otra carrera no se toca desde acá.
    sePuede: (f) => f.tuya && (rendir.enCurso(f) || (datos && estaEnAgenda(f, datos.enAgenda) ? (datos.examenes ?? []).some((e) => esElAgendado(e, f)) : !f.sinLlamados)),
    alternar: (f) => { void rendir.alternar(f); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [datos, version, rendir]);
}
