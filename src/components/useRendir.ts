import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { agregarFinalesAAgenda, anotarEnAgenda, estaEnAgenda, sacarDeLosDatos, sacarFinalDeAgenda, type FinalOficial, type MisFinales } from '../datos/finales-oficiales';
import { claveFinal, esElAgendado } from '../lib/elegir-finales';
import type { ManejoDeFinales } from './elegir-finales';

/**
 * Marcar los finales que vas a rendir. Cada toque se guarda solo en la agenda:
 * la marca cambia al instante y, si no se pudo guardar, vuelve a como estaba.
 * Los toques se guardan de a uno, en orden.
 */
export function useRendir({ datos, setDatos, recargar, alGuardar, alFallar }: {
  datos: MisFinales | null;
  setDatos: (cambio: (d: MisFinales | null) => MisFinales | null) => void;
  recargar: () => Promise<void>;
  /** Quedó uno en la agenda. */
  alGuardar: (guardado: { nuevos: number; cambiados: number }) => void;
  alFallar: (error: unknown) => void;
}): ManejoDeFinales {
  /** Lo que tocaste y todavía no volvió confirmado de la base: manda sobre `datos`. */
  const tocados = useRef(new Map<string, boolean>());
  const [version, setVersion] = useState(0);
  const cola = useRef<Promise<void>>(Promise.resolve());
  const enCola = useRef(0);
  const recargas = useRef(0);
  const ultimos = useRef(datos);
  const avisos = useRef({ recargar, alGuardar, alFallar });
  useEffect(() => { ultimos.current = datos; avisos.current = { recargar, alGuardar, alFallar }; });

  const estaMarcado = useCallback((f: FinalOficial) => tocados.current.get(claveFinal(f)) ?? Boolean(ultimos.current && estaEnAgenda(f, ultimos.current.enAgenda)), []);

  const alternar = useCallback((f: FinalOficial) => {
    const clave = claveFinal(f);
    const rendir = !estaMarcado(f);
    tocados.current.set(clave, rendir);
    setVersion((v) => v + 1);
    enCola.current++;
    cola.current = cola.current.then(async () => {
      try {
        // Puede haber cambiado mientras esperaba su turno (otra mesa ya usó la fecha vieja).
        const actual = ultimos.current?.fechas.find((x) => x.tuya && claveFinal(x) === clave) ?? f;
        if (rendir) {
          const guardado = await agregarFinalesAAgenda([actual], new Set());
          setDatos((d) => (d ? anotarEnAgenda(d, [actual]) : d));
          avisos.current.alGuardar(guardado);
        } else {
          await sacarFinalDeAgenda(actual);
          setDatos((d) => (d ? sacarDeLosDatos(d, actual) : d));
        }
      } catch (e) {
        tocados.current.delete(clave);
        setVersion((v) => v + 1);
        avisos.current.alFallar(e);
      }
      if (--enCola.current) return;
      // Sin nada más por guardar se recarga. La recarga descarta cualquier carga que haya empezado antes de guardar.
      const turno = ++recargas.current;
      void avisos.current.recargar().then(() => {
        if (enCola.current || turno !== recargas.current) return;
        tocados.current.clear();
        setVersion((v) => v + 1);
      });
    });
  }, [estaMarcado, setDatos]);

  return useMemo(() => {
    const rinde = (f: FinalOficial) => tocados.current.get(claveFinal(f)) ?? Boolean(datos && estaEnAgenda(f, datos.enAgenda));
    const enCurso = (f: FinalOficial) => tocados.current.has(claveFinal(f));
    return {
      rinde,
      // Sin llamados no se puede sumar, pero sí sacar. Lo que está por la otra carrera no se toca desde acá.
      sePuede: (f) => f.tuya && (rinde(f) ? enCurso(f) || (datos?.examenes ?? []).some((e) => esElAgendado(e, f)) : !f.sinLlamados),
      alternar,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, version, alternar]);
}
