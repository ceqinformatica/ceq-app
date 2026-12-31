import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { guardarAsistencia } from '../datos/academico';
import { crearColaDeGuardado } from '../lib/cola-guardado';
import { textoError } from '../lib/errores';
import { ASISTENCIA_VACIA, asistenciaContada, asistenciaSinCasilla, esAsistenciaContada, esAsistenciaCumplida, esAsistenciaSupuesta, marcarCumplida, origenDe, porcentajeEscrito } from '../lib/firma-carga';
import { evaluarAsistencia } from '../lib/firma';
import type { AsistenciaDb, ComponenteDb } from '../lib/tipos-db';
import { colores, coloresSemaforo, espacio, fondos, fuentes, radio } from '../tema';
import { pct } from './academico';
import { vibrar } from './movimiento';
import { Boton, Contador, Insignia, Mensaje, s } from './ui';
import { useCuenta } from './useCuenta';

/** Si hay algo sin guardar: 'guardando' mientras se guarda o está por guardarse, 'revisar' si falló. */
export type EstadoPendiente = 'guardando' | 'revisar' | null;

type Fila = Parameters<typeof guardarAsistencia>[3];

const aFila = (v: AsistenciaDb | null): Fila => (v ? { clases_dictadas: v.clases_dictadas, clases_asistidas: v.clases_asistidas, clases_totales: v.clases_totales, origen: origenDe(v) } : { ...ASISTENCIA_VACIA });
const claveFila = (f: Fila) => `${f.clases_dictadas}|${f.clases_asistidas}|${f.clases_totales ?? ''}|${f.origen ?? ''}`;
/** La asistencia guardada que no es un conteo (un porcentaje o la supuesta), con la casilla marcada o no: se conserva hasta contar. */
const previaDe = (v: AsistenciaDb | null): Fila | null => {
  const sin = asistenciaSinCasilla(v);
  return sin && !esAsistenciaContada(sin) ? sin : null;
};
/** Los contadores de lo guardado: las clases contadas, también las que quedaron debajo de la casilla. */
const contadoresDe = (v: AsistenciaDb | null) => {
  const sin = asistenciaSinCasilla(v);
  return sin && esAsistenciaContada(sin)
    ? { dictadas: sin.clases_dictadas, asistidas: sin.clases_asistidas, totales: sin.clases_totales ?? 0 }
    : { dictadas: 0, asistidas: 0, totales: 0 };
};

function FilaContador({ texto, ayuda, valor, onCambio, max, deshabilitado }: { texto: string; ayuda?: string; valor: number; onCambio: (n: number) => void; max?: number; deshabilitado?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espacio.s, gap: espacio.m, opacity: deshabilitado ? 0.5 : 1 }}>
      <View style={{ flex: 1 }}>
        <Text style={s.cuerpo}>{texto}</Text>
        {ayuda ? <Text style={s.filaDetalle}>{ayuda}</Text> : null}
      </View>
      <Contador valor={valor} onCambio={(n) => { if (n !== valor) onCambio(n); }} max={max} etiqueta={texto} deshabilitado={deshabilitado} />
    </View>
  );
}

/**
 * Asistencia de una materia como antes: se cuentan las clases (dictadas, fuiste a, total
 * del semestre) y se ve cuántas faltas quedan; o se marca la casilla "Cumplí la asistencia
 * mínima" si no querés contar. Se guarda sola, un momento después del último toque.
 */
export function AsistenciaConteo({ titulo, materiaId, componente, minimo, valor, antesDeCambiar, onGuardado, onPendiente, deshabilitado }: {
  titulo: string;
  materiaId: string;
  componente: ComponenteDb;
  minimo: number;
  valor: AsistenciaDb | null;
  antesDeCambiar?: () => Promise<void>;
  onGuardado: (a: AsistenciaDb) => void;
  onPendiente?: (estado: EstadoPendiente) => void;
  deshabilitado?: boolean;
}) {
  const miCuenta = useCuenta();
  const [alAbrir] = useState(() => contadoresDe(valor));
  // Lo guardado cuando se abrió (o cambió por otro lado): decide el aviso; no cambia con cada guardado propio.
  const [inicial, setInicial] = useState(() => asistenciaSinCasilla(valor));
  const [dictadas, setDictadas] = useState(alAbrir.dictadas);
  const [asistidas, setAsistidas] = useState(alAbrir.asistidas);
  const [totales, setTotales] = useState(alAbrir.totales);
  const [cumplida, setCumplida] = useState(esAsistenciaCumplida(valor));
  const [tocado, setTocado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const montado = useRef(true);
  const props = useRef({ valor, antesDeCambiar, onGuardado, materiaId, componente });
  useEffect(() => {
    props.current = { valor, antesDeCambiar, onGuardado, materiaId, componente };
  });
  // Lo que se ve en pantalla, siempre al día (el guardado lee esto al ejecutarse, no al pedirse).
  const act = useRef({ cumplida, dictadas, asistidas, totales });
  // Lo que hay en la base según esta pantalla ('?' = no se sabe: falló un guardado, pudo escribirse igual).
  const base = useRef<Fila | '?'>(aFila(valor));
  // Lo que había antes de tocar nada que no fuera un conteo (un porcentaje o la asistencia supuesta):
  // es lo que vuelve si se desmarca la casilla o se deja el conteo en cero.
  const previa = useRef<Fila | null>(previaDe(valor));

  // Un guardado a la vez. Cada uno calcula en ese momento qué debe haber en la base según la pantalla y
  // solo escribe si es distinto de lo que hay: nunca reenvía una fila vieja ni pisa algo más nuevo.
  const cola = useRef<ReturnType<typeof crearColaDeGuardado<null>> | null>(null);
  const usarCola = () => {
    cola.current ??= crearColaDeGuardado<null>(async () => {
      const { cumplida: cum, dictadas: d, asistidas: a, totales: tot } = act.current;
      const cargada: Fila = d > 0 ? asistenciaContada(d, a, tot || null) : previa.current ?? { ...ASISTENCIA_VACIA };
      // La casilla no pisa lo que ya estaba cargado: al desmarcarla vuelve, aunque se haya salido de la pantalla.
      const deseada: Fila = cum ? marcarCumplida(cargada) : cargada;
      if (base.current !== '?' && claveFila(base.current) === claveFila(deseada)) {
        if (montado.current) setError(null);
        return;
      }
      const { valor: v, antesDeCambiar: antes, onGuardado: alGuardar, materiaId: mid, componente: comp } = props.current;
      if (montado.current) setGuardando(true);
      try {
        await antes?.();
        await guardarAsistencia(miCuenta, mid, comp, deseada);
        base.current = deseada;
        if (montado.current) setError(null);
        alGuardar({ usuario_id: v?.usuario_id ?? '', materia_id: mid, componente: comp, ...deseada });
      } catch (e) {
        base.current = '?';
        if (montado.current) setError(textoError(e, 'No se pudo guardar la asistencia.'));
        throw e;
      } finally {
        if (montado.current) setGuardando(false);
      }
    });
    return cola.current;
  };
  const guardarYa = () => usarCola().pedir(null).catch(() => {});

  // Lo guardado cambió por otro lado (Deshacer, otra pantalla): se muestra eso, si no hay nada en curso.
  useEffect(() => {
    const nueva = aFila(valor);
    if (tocado || error || usarCola().ocupado() || (base.current !== '?' && claveFila(base.current) === claveFila(nueva))) return;
    base.current = nueva;
    previa.current = previaDe(valor);
    setInicial(asistenciaSinCasilla(valor));
    const n = { cumplida: esAsistenciaCumplida(valor), ...contadoresDe(valor) };
    act.current = n;
    setCumplida(n.cumplida); setDictadas(n.dictadas); setAsistidas(n.asistidas); setTotales(n.totales);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor?.clases_dictadas, valor?.clases_asistidas, valor?.clases_totales, valor?.origen]);

  // Contador: guarda solo, un rato después del último toque (así no se guarda "1 dictada, 0 asistidas" a medias).
  useEffect(() => {
    if (!tocado) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      setTocado(false);
      void guardarYa();
    }, 1200);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dictadas, asistidas, totales, tocado]);

  const estado: EstadoPendiente = error ? 'revisar' : guardando || tocado ? 'guardando' : null;
  useEffect(() => {
    onPendiente?.(estado);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
  // Al salir de la pantalla antes de tiempo, guarda lo que quedó sin guardar (o lo que falló).
  const sinGuardar = useRef(false);
  sinGuardar.current = tocado || !!error;
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      onPendiente?.(null);
      if (temporizador.current) clearTimeout(temporizador.current);
      if (sinGuardar.current) void guardarYa();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cambiar = (n: Partial<typeof act.current>) => {
    act.current = { ...act.current, ...n };
    if (n.dictadas != null) setDictadas(n.dictadas);
    if (n.asistidas != null) setAsistidas(n.asistidas);
    if (n.totales != null) setTotales(n.totales);
    setTocado(true);
  };
  const marcar = () => {
    vibrar();
    if (temporizador.current) clearTimeout(temporizador.current);
    setTocado(false);
    act.current = { ...act.current, cumplida: !act.current.cumplida };
    setCumplida(act.current.cumplida);
    void guardarYa();
  };

  const r = evaluarAsistencia(dictadas > 0 ? { clasesDictadas: dictadas, clasesAsistidas: asistidas, clasesTotales: totales || null } : null, minimo);
  const sem = coloresSemaforo[r.semaforo];
  const escrito = porcentajeEscrito(valor);
  const bloqueado = !!deshabilitado;
  // Aviso fijo según lo que había al abrir la pantalla y lo que se ve (no cambia con cada guardado).
  const nota = totales > 0 && dictadas === 0
    ? 'Cargá las clases dictadas para saber cuántas faltas te quedan.'
    : totales > 0 && totales < dictadas
      ? 'El total del semestre no puede ser menor que las clases dictadas.'
      : dictadas > 0
    ? 'Cargá el total del semestre para saber cuántas faltas te quedan.'
    : esAsistenciaSupuesta(inicial)
      ? 'No la cargaste: al guardar la firma dimos por cumplido el mínimo. Marcala o contá tus clases para dejarla registrada.'
      : porcentajeEscrito(inicial) != null
        ? `Tenías anotado ${pct(porcentajeEscrito(inicial)!)}. Si contás tus clases, se reemplaza.`
        : `Si no cargás nada, damos por cumplido el mínimo de ${minimo}\u00a0%.`;
  const semEscrito = escrito == null ? null : coloresSemaforo[escrito >= minimo ? 'verde' : 'rojo'];

  return (
    <View style={{ marginBottom: espacio.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espacio.s }}>
        <Text style={[s.cuerpo, { fontFamily: fuentes.semibold, flex: 1 }]}>{titulo}</Text>
        {cumplida ? (
          <Insignia texto={`Cumplida - mín. ${minimo} %`} color={coloresSemaforo.verde.texto} fondo={coloresSemaforo.verde.fondo} />
        ) : semEscrito ? (
          <Insignia texto={`${pct(escrito!)} - mín. ${minimo} %`} color={semEscrito.texto} fondo={semEscrito.fondo} />
        ) : r.porcentaje != null ? (
          <Insignia texto={`${pct(r.porcentaje)} - mín. ${minimo} %`} color={sem.texto} fondo={sem.fondo} />
        ) : (
          <Insignia texto={`Mínimo ${minimo} %`} color={colores.gris} fondo={fondos.grisFondo} />
        )}
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Cumplí la asistencia mínima de ${titulo.toLowerCase()}`}
        accessibilityState={{ checked: cumplida, disabled: bloqueado }}
        disabled={bloqueado}
        onPress={marcar}
        style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s, opacity: bloqueado ? 0.5 : 1 }}
      >
        <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: cumplida ? colores.marinoFijo : colores.linea, backgroundColor: cumplida ? colores.marinoFijo : fondos.superficieBlanca, alignItems: 'center', justifyContent: 'center' }}>
          {cumplida && <Ionicons name="checkmark" size={18} color={colores.blanco} />}
        </View>
        <Text style={[s.cuerpo, { flex: 1 }]}>Cumplí la asistencia mínima</Text>
      </Pressable>
      {cumplida ? (
        <Text style={s.filaDetalle}>
          {dictadas > 0
            ? `Quedó marcada: no hace falta contar las clases. Tu cuenta sigue guardada (fuiste a ${asistidas} de ${dictadas}): si la desmarcás, vuelve.`
            : 'Quedó marcada: no hace falta contar las clases. Desmarcala si querés contarlas.'}
        </Text>
      ) : (
        <>
          <FilaContador texto="Clases dictadas" valor={dictadas} deshabilitado={bloqueado} onCambio={(n) => cambiar({ dictadas: n, asistidas: Math.min(asistidas, n) })} />
          <FilaContador texto="Fuiste a" valor={asistidas} max={dictadas} deshabilitado={bloqueado} onCambio={(n) => cambiar({ asistidas: n })} />
          <FilaContador texto="Total del semestre" ayuda="Opcional, para saber cuántas faltas te quedan" valor={totales} deshabilitado={bloqueado} onCambio={(n) => cambiar({ totales: n })} />
          {/* Lugar reservado debajo de los contadores: lo que aparece o cambia acá (faltas que quedan, avisos)
              no mueve los botones mientras se cuenta. */}
          <View style={{ minHeight: 64, justifyContent: 'center' }}>
            {r.faltasDisponibles != null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: sem.fondo, borderRadius: radio.m, padding: espacio.m }}>
                <Ionicons name={r.faltasDisponibles < 0 ? 'alert-circle' : 'calendar-clear'} size={18} color={sem.texto} />
                <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: sem.texto, flex: 1 }}>
                  {r.faltasDisponibles < 0
                    ? `Te pasaste por ${-r.faltasDisponibles} ${-r.faltasDisponibles === 1 ? 'falta' : 'faltas'}`
                    : r.faltasDisponibles === 0
                      ? 'No podés faltar más'
                      : `Podés faltar ${r.faltasDisponibles} ${r.faltasDisponibles === 1 ? 'clase' : 'clases'} más`}
                </Text>
              </View>
            ) : (
              <Text style={s.filaDetalle}>{nota}</Text>
            )}
          </View>
        </>
      )}
      {error ? (
        <View style={{ marginTop: espacio.s, gap: espacio.s }}>
          <Mensaje tipo="error" texto={error} />
          <Boton texto="Reintentar" variante="secundario" compacto icono="refresh-outline" onPress={guardarYa} estilo={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
    </View>
  );
}
