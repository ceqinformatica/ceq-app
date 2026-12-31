/**
 * Marcar y desmarcar finales con un toque: la cola que guarda de a uno y lo
 * que se le pide a la base. Sin React, para probarlo con node --test.
 */
import { lanzar } from './errores.ts';
import type { supabase } from './supabase';

type Cliente = Pick<typeof supabase, 'from'>;

/** Lo que identifica a un examen en la agenda. */
export interface ExamenEnAgenda { titulo: string; fecha: string; materia_id: string | null }
export interface FilaDeExamen extends ExamenEnAgenda { tipo: 'examen'; aviso_minutos: number }

/** Un día antes. */
export const AVISO_DEL_FINAL = 1440;

const esElMismo = (a: ExamenEnAgenda, b: ExamenEnAgenda) => a.titulo === b.titulo && a.materia_id === b.materia_id && Date.parse(a.fecha) === Date.parse(b.fecha);

/**
 * Agrega los exámenes que todavía no están. Se mira antes de agregar: si una vez
 * anterior se guardó y se perdió la respuesta, no queda repetido.
 */
export async function agregarExamenes(cliente: Cliente, filas: FilaDeExamen[]): Promise<void> {
  if (!filas.length) return;
  const { data, error } = await cliente.from('eventos').select('titulo, fecha, materia_id')
    .not('usuario_id', 'is', null).eq('tipo', 'examen').in('titulo', [...new Set(filas.map((f) => f.titulo))]);
  lanzar(error);
  const faltan = filas.filter((f) => !(data ?? []).some((e) => esElMismo(e, f)));
  if (!faltan.length) return;
  lanzar((await cliente.from('eventos').insert(faltan)).error);
}

/**
 * Saca un examen de la agenda y devuelve el recordatorio que tenía (null si ya
 * no estaba). Solo el suyo: ni el de la otra carrera, ni otra fecha, ni uno del CEQ.
 */
export async function sacarExamen(cliente: Cliente, e: ExamenEnAgenda & { materia_id: string }): Promise<number | null> {
  const { data, error } = await cliente.from('eventos').delete()
    .not('usuario_id', 'is', null).eq('tipo', 'examen').eq('materia_id', e.materia_id).eq('titulo', e.titulo).eq('fecha', e.fecha)
    .select('aviso_minutos');
  lanzar(error);
  return data?.[0]?.aviso_minutos ?? null;
}

export interface Guardado { nuevos: number; cambiados: number }

/** Lo que la cola necesita saber de los finales (F) y de lo que hay en pantalla (D). */
export interface OperacionesDeRendir<D, F> {
  clave: (f: F) => string;
  estaEnAgenda: (f: F, d: D) => boolean;
  /** Ese final como está ahora: puede haber cambiado mientras esperaba su turno. */
  alDia: (f: F, d: D) => F;
  /** `aviso`: el recordatorio que tenía antes de sacarlo, si lo sacó en esta visita. */
  agregar: (f: F, aviso: number | undefined) => Promise<Guardado>;
  sacar: (f: F) => Promise<number | null>;
  anotar: (d: D, f: F) => D;
  quitar: (d: D, f: F) => D;
}

/** Lo que cambia con cada dibujo de la pantalla. */
export interface PantallaDeRendir<D> {
  datos: D | null;
  setDatos: (cambio: (d: D | null) => D | null) => void;
  recargar: () => Promise<void>;
  alGuardar: (guardado: Guardado) => void;
  alFallar: (error: unknown) => void;
  /** Cambió alguna marca: hay que volver a dibujar. */
  alCambiar: () => void;
}

/**
 * La cola de toques. La marca cambia al instante y se guarda de a una, en
 * orden; si no se pudo guardar, vuelve a como estaba.
 */
export function crearRendir<D, F>(op: OperacionesDeRendir<D, F>, inicial: PantallaDeRendir<D>) {
  let pantalla = inicial;
  /** Lo que tocaste y todavía no volvió confirmado de la base: manda sobre los datos. */
  const tocados = new Map<string, boolean>();
  /** El recordatorio que tenía cada final que sacaste: si lo volvés a marcar, queda como estaba. */
  const recordatorios = new Map<string, number>();
  let cola: Promise<void> = Promise.resolve();
  let enCola = 0;
  let recargas = 0;

  const rinde = (f: F) => tocados.get(op.clave(f)) ?? Boolean(pantalla.datos && op.estaEnAgenda(f, pantalla.datos));
  /** También acá, sin esperar el próximo dibujo: el toque que sigue en la cola tiene que verlo. */
  const cambiar = (como: (d: D) => D) => {
    const aplicar = (d: D | null) => (d ? como(d) : d);
    pantalla = { ...pantalla, datos: aplicar(pantalla.datos) };
    pantalla.setDatos(aplicar);
  };

  const guardar = async (f: F, rendir: boolean) => {
    const clave = op.clave(f);
    try {
      const actual = pantalla.datos ? op.alDia(f, pantalla.datos) : f;
      if (rendir) {
        const recordatorio = recordatorios.get(clave);
        const guardado = await op.agregar(actual, recordatorio);
        cambiar((d) => op.anotar(d, actual));
        // Con el recordatorio de antes no es "te avisamos un día antes".
        pantalla.alGuardar(recordatorio == null ? guardado : { nuevos: 0, cambiados: 1 });
      } else {
        const recordatorio = await op.sacar(actual);
        if (recordatorio != null) recordatorios.set(clave, recordatorio);
        cambiar((d) => op.quitar(d, actual));
      }
    } catch (e) {
      tocados.delete(clave);
      pantalla.alCambiar();
      pantalla.alFallar(e);
    }
    if (--enCola) return;
    // Sin nada más por guardar se recarga. La recarga descarta cualquier carga que haya empezado antes de guardar.
    const turno = ++recargas;
    void pantalla.recargar().then(() => {
      if (enCola || turno !== recargas) return;
      tocados.clear();
      pantalla.alCambiar();
    });
  };

  return {
    /** En cada dibujo: los datos y los avisos de ahora. */
    actualizar: (nueva: PantallaDeRendir<D>) => { pantalla = nueva; },
    rinde,
    enCurso: (f: F) => tocados.has(op.clave(f)),
    alternar: (f: F) => {
      const rendir = !rinde(f);
      tocados.set(op.clave(f), rendir);
      pantalla.alCambiar();
      enCola++;
      cola = cola.then(() => guardar(f, rendir));
      return cola;
    },
  };
}
