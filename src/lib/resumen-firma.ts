/**
 * Lo primero que se lee en "Parciales y firma": cuánto falta para la firma, dicho con los números que ya
 * calcula `evaluarFirma`. Sin React ni Supabase, para node --test.
 */
import type { ResultadoComponente, ResultadoFirma } from './firma.ts';
import { asistenciaBaja, asistenciaPerdida, practicasPerdidas } from './volver-a-cursar.ts';

/** `nombre` null: hay una sola nota que mirar y no hace falta decir de qué es. */
export interface BarraFirma { nombre: string | null; vas: number; necesitas: number }
export interface ResumenFirma { titulo: string; detalle: string | null; barras: BarraFirma[] }

const abajo = (n: number) => Math.floor(n * 10 + 1e-6) / 10;
const arriba = (n: number) => Math.ceil(n * 10 - 1e-6) / 10;
const por = (n: number) => `${String(n).replace('.', ',')}\u00a0%`;

interface DatosResumen {
  /** Con lo cargado ya se puede firmar (asistencia sin marcar incluida). */
  alcanza: boolean;
  /** Se usó el Recu: la teoría sola ya no tiene mínimo (Art. 46). */
  recuperado?: boolean;
  /** Todas las evaluaciones que cargó tienen nota: sin eso la firma todavía no se puede guardar. */
  completa: boolean;
  /** Parciales a los que faltó y siguen sin nota (con la Regu rendida ya no cuentan). */
  faltos?: number;
  /** Lo que hay que sacar en los parciales que quedan para poder ir al Recu (ver faltaParaElRecu); null si el Recu no la salva. */
  paraElRecu?: number | null;
  /** Ya rindió todo y, con lo que sacó, puede ir al Recu. */
  quedaElRecu?: boolean;
  /** Faltas a laboratorio contadas a mano (ver faltasContadas); null si no se sabe cuántas son. */
  faltasLab?: number | null;
}

export function resumenDeFirma(r: ResultadoFirma, p: DatosResumen): ResumenFirma {
  const x = resumenDeNotas(r, p);
  // Si la asistencia está baja se dice siempre: si no, el color rojo quedaría sin motivo.
  if (!asistenciaBaja(r.asistencia) && !asistenciaBaja(r.asistenciaLab)) return x;
  if (/faltas|ausencias|asistencia|ya no llegás/.test(x.titulo)) return x;
  return { ...x, detalle: [x.detalle, 'Además, la asistencia que pusiste está debajo del mínimo.'].filter(Boolean).join(' ') };
}

function resumenDeNotas(r: ResultadoFirma, p: DatosResumen): ResumenFirma {
  const partes = ([
    r.teoria.noAplica || p.recuperado ? null : { nombre: 'teoría', c: r.teoria },
    r.laboratorio ? { nombre: 'laboratorio', c: r.laboratorio } : null,
  ] as ({ nombre: string; c: ResultadoComponente } | null)[]).filter((x) => x != null);
  const dos = partes.length > 1;
  const conNota = partes.filter((x) => x.c.actual != null);
  // Redondeado para que nunca parezca que llegás cuando no: lo que llevás para abajo.
  const barras = conNota.map((x): BarraFirma => ({ nombre: dos ? (x.nombre === 'teoría' ? 'Teoría' : 'Laboratorio') : null, vas: abajo(x.c.actual!), necesitas: x.c.minimo }));
  const minimos = partes.length
    ? `Para la firma necesitás ${partes.map((x) => por(x.c.minimo) + (dos ? ` en ${x.nombre}` : '')).join(' y ')}.`
    : null;

  const faltos = p.faltos ?? 0;
  if (faltos > 1) return { titulo: 'Con dos ausencias no llegás a la firma', detalle: 'La Regu sirve para un solo parcial (Art. 40).', barras };
  // Con las faltas pasadas no hay nota que la salve: es lo primero que tiene que saber.
  const faltas = [asistenciaPerdida(r.asistencia) ? 'teoría' : null, practicasPerdidas(r.asistenciaLab, p.faltasLab) ? 'laboratorio' : null].filter(Boolean);
  if (faltas.length) return { titulo: 'Con tus faltas ya no llegás a la firma', detalle: `Superaste el límite de faltas a ${faltas.join(' y a ')}.`, barras };
  if (p.alcanza && p.completa) return { titulo: 'Ya llegás a la firma', detalle: null, barras };
  // El mínimo ya está asegurado, pero falta una nota: se dice cuál es el paso, porque el botón de guardar todavía no está.
  if (p.alcanza) return { titulo: 'Tus parciales ya alcanzan para la firma', detalle: faltos ? 'Para guardarla, cargá tu Regu por el parcial al que faltaste.' : 'Para guardarla, cargá lo que falta.', barras };
  if (r.teoria.actual == null && r.laboratorio?.actual == null) return { titulo: 'Todavía no cargaste parciales', detalle: minimos, barras: [] };

  const debajo = conNota.filter((x) => x.c.actual! < x.c.minimo);
  // Ni con 100 en lo que queda: no se dice "todavía".
  const sinSalida = debajo.find((x) => x.c.imposible && x.c.necesario != null);
  // Los parciales solos no alcanzan, pero con el Recu todavía puede firmar: no se dice "ya no llegás".
  if (sinSalida?.nombre === 'teoría' && !p.recuperado && p.paraElRecu != null) {
    return {
      titulo: 'Con los parciales solos no llegás a la firma',
      detalle: p.paraElRecu > 0 ? `Podés ir al Recu si sacás ${por(p.paraElRecu)} o más en lo que te queda de teoría.` : 'Cuando rindas lo que te queda de teoría, podés ir al Recu.',
      barras,
    };
  }
  if (sinSalida && !p.recuperado) {
    return { titulo: `Con ${sinSalida.nombre === 'teoría' ? 'tus parciales' : 'tu laboratorio'} ya no llegás a la firma`, detalle: `Ni con ${por(100)} en lo que te queda alcanzás el mínimo.`, barras };
  }
  if (p.recuperado ? p.completa : debajo.some((x) => x.c.imposible || x.c.necesario == null)) {
    return { titulo: 'Con estos parciales todavía no llegás a la firma', detalle: p.quedaElRecu ? 'Podés ir al Recu.' : null, barras };
  }
  if (debajo.length === 1) {
    const { nombre, c } = debajo[0];
    return {
      titulo: `Te falta ${por(arriba(c.minimo - barras[conNota.indexOf(debajo[0])].vas))}${dos ? ` en ${nombre}` : ''} para la firma`,
      detalle: c.necesario != null && c.necesario > 0 ? `Llegás si sacás ${por(arriba(c.necesario))} o más en lo que te queda${dos ? ` de ${nombre}` : ''}.` : null,
      barras,
    };
  }
  if (debajo.length > 1) return { titulo: 'Todavía no llegás a la firma', detalle: null, barras };
  // Las notas alcanzan: lo que falta es otra cosa.
  if (r.faltaNotaLab) return { titulo: 'Te falta cargar el laboratorio', detalle: r.laboratorio ? `Necesitás ${por(r.laboratorio.minimo)} o más para la firma.` : null, barras };
  if (!p.completa) return { titulo: 'Tus parciales van bien para la firma', detalle: 'Cargá lo que falta para poder guardarla.', barras };
  return { titulo: 'Te falta asistencia para la firma', detalle: 'Tus parciales alcanzan, pero la asistencia que pusiste no llega al mínimo.', barras };
}
