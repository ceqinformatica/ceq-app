/**
 * La conversación abierta con Curie. Vive fuera de la pantalla: al ir a otra parte de la app y volver sigue ahí, con lo escrito
 * sin enviar, y una respuesta que llega con la pantalla cerrada no se pierde.
 * Cada entrada a la app empieza con una vacía (ver `volver`). Puro: guardar en el celular lo hace quien la crea.
 */
import type { Intencion } from './curie-entender.ts';
import { generacionHistorial, nuevoIdCharla, tituloCharla, type CharlaGuardada, type MensajeGuardado } from './historial-curie.ts';

/** Afuera de la app más de esto cuenta como volver a entrar. Es lo mismo que espera la app para pedir el PIN. */
export const ENTRADA_NUEVA_TRAS_MS = 60 * 1000;
/** Un documento oficial abierto desde el chat se lee en el navegador: ese rato no cuenta como salir. */
export const LEYENDO_DOCUMENTO_MS = 15 * 60 * 1000;
/** Entre tocar "Documento oficial" y que la app quede atrás pasa menos que esto. */
const APERTURA_DOCUMENTO_MS = 5000;

type Ref<T> = { current: T };
type Cambio<T> = T | ((antes: T) => T);
const aplicar = <T,>(c: Cambio<T>, antes: T): T => (typeof c === 'function' ? (c as (a: T) => T)(antes) : c);

/**
 * Lo propio de una conversación. Quien está esperando una respuesta se queda con SU conversación: si mientras tanto se abrió otra
 * (o se cerró la sesión), lo que llegue tarde no cae en la nueva.
 */
export type CharlaAbierta = {
  /** Sube con cada conversación que se abre. */
  readonly generacion: number;
  /** El número del próximo mensaje. */
  nuevoId: () => number;
  readonly ocupado: Ref<boolean>;
  readonly ultimaPregunta: Ref<string | null>;
  /** Lo último que contestó con tus datos, para entender "¿y para cursar?". Una pregunta de reglamento lo borra. */
  readonly ultimaIntencion: Ref<Intencion | null>;
  setMensajes: (c: Cambio<MensajeGuardado[]>) => void;
  setPensando: (v: boolean) => void;
};

export type EstadoCharla = {
  uid: string | null;
  charla: CharlaAbierta;
  /** Sin la bienvenida: solo lo que se dijo. */
  mensajes: MensajeGuardado[];
  pensando: boolean;
  /** Lo escrito sin enviar. */
  texto: string;
  /** Hasta este mensaje, ya estaban al abrirla: salen completos, sin escribirse de a poco. */
  restauradoHasta: number;
};

export type AlmacenCharla = ReturnType<typeof crearCharlaCurie>;

export function crearCharlaCurie({ guardar, ahora = Date.now }: {
  /** Se llama con cada cambio de los mensajes. `generacion` es la del almacén cuando se abrió (ver historial-curie). */
  guardar: (uid: string, c: CharlaGuardada, generacion: number) => void;
  ahora?: () => number;
}) {
  const oyentes = new Set<() => void>();
  let generacion = 0;
  /** De la conversación abierta, cuando ya está en el historial. null: vacía, todavía no se guarda nada. */
  let guardada: { id: string; titulo?: string; inicio: number } | null = null;
  let almacen = generacionHistorial();
  let salio: { en: number; mensajes: number; leyendo: boolean } | null = null;
  let documentoEn = 0;
  /** La hoja para reportar está abierta: mientras tanto no se cambia de conversación, para no perder lo escrito ahí. */
  let retenida = false;

  let estado: EstadoCharla = { uid: null, charla: nueva(1), mensajes: [], pensando: false, texto: '', restauradoHasta: 0 };

  function poner(cambio: Partial<EstadoCharla>) {
    estado = { ...estado, ...cambio };
    oyentes.forEach((f) => f());
  }

  function nueva(primerId: number): CharlaAbierta {
    let id = primerId;
    const yo: CharlaAbierta = {
      generacion: ++generacion,
      nuevoId: () => id++,
      ocupado: { current: false },
      ultimaPregunta: { current: null },
      ultimaIntencion: { current: null },
      setMensajes: (c) => {
        if (estado.charla !== yo) return;
        const mensajes = aplicar(c, estado.mensajes);
        if (mensajes === estado.mensajes) return;
        poner({ mensajes });
        anotar();
      },
      setPensando: (v) => { if (estado.charla === yo && estado.pensando !== v) poner({ pensando: v }); },
    };
    return yo;
  }

  /** Pasa al historial la conversación abierta. Una vacía no se guarda. */
  function anotar() {
    const { uid, mensajes } = estado;
    if (!uid || !mensajes.length) return;
    const t = ahora();
    guardada ??= { id: nuevoIdCharla(t), inicio: mensajes[0].en ?? t };
    guardada.titulo = tituloCharla(mensajes, guardada.titulo);
    guardar(uid, { id: guardada.id, titulo: guardada.titulo, inicio: guardada.inicio, ultimo: mensajes[mensajes.length - 1].en ?? t, mensajes }, almacen);
  }

  /** Una conversación vacía. Lo escrito sin enviar se queda en el campo. */
  function empezar() {
    guardada = null;
    almacen = generacionHistorial();
    poner({ charla: nueva(1), mensajes: [], pensando: false, restauradoHasta: 0 });
  }

  return {
    ver: () => estado,
    /** Para React: avisa cada cambio. */
    escuchar(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; },
    generacion: () => generacion,
    idAbierta: () => guardada?.id ?? null,
    empezar,
    escribir: (c: Cambio<string>) => { const texto = aplicar(c, estado.texto); if (texto !== estado.texto) poner({ texto }); },

    /** Sigue una del historial. */
    abrir(c: CharlaGuardada) {
      if (guardada?.id === c.id) return;
      const mayor = Math.max(0, ...c.mensajes.map((m) => m.id));
      guardada = { id: c.id, titulo: c.titulo, inicio: c.inicio };
      almacen = generacionHistorial();
      poner({ charla: nueva(mayor + 1), mensajes: c.mensajes, pensando: false, restauradoHasta: mayor });
    },

    /** La cuenta que está usando el chat. Con otra se parte de cero: ni mensajes ni lo escrito pasan de una cuenta a otra. */
    fijarCuenta(uid: string | null) {
      if (!uid || uid === estado.uid) return;
      if (estado.uid === null) { poner({ uid }); anotar(); return; }
      poner({ uid, texto: '' });
      empezar();
    },

    /** Cerrar sesión o eliminar la cuenta: no queda nada en la memoria. */
    olvidar() {
      salio = null;
      retenida = false;
      poner({ uid: null, texto: '' });
      empezar();
    },

    retener(v: boolean) { retenida = v; },
    abreDocumento() { documentoEn = ahora(); },

    /** La app quedó atrás. */
    salir() { salio = { en: ahora(), mensajes: estado.mensajes.length, leyendo: ahora() - documentoEn < APERTURA_DOCUMENTO_MS }; },
    /**
     * La app volvió adelante. Si pasó más de un minuto es una entrada nueva y se empieza con el chat vacío, salvo que haya algo que
     * la persona todavía no vio: una respuesta en camino o una que llegó mientras estaba afuera.
     */
    volver(): boolean {
      const s = salio;
      salio = null;
      if (!s || ahora() - s.en <= (s.leyendo ? LEYENDO_DOCUMENTO_MS : ENTRADA_NUEVA_TRAS_MS)) return false;
      if (!estado.mensajes.length || estado.pensando || retenida || estado.mensajes.length !== s.mensajes) return false;
      empezar();
      return true;
    },
  };
}
