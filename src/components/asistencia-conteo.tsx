import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { guardarAsistencia } from '../datos/academico';
import { crearColaDeGuardado } from '../lib/cola-guardado';
import { textoError } from '../lib/errores';
import { ASISTENCIA_CUMPLIDA, ASISTENCIA_VACIA, asistenciaContada, esAsistenciaContada, esAsistenciaCumplida, esAsistenciaSupuesta, porcentajeEscrito } from '../lib/firma-carga';
import { evaluarAsistencia } from '../lib/firma';
import type { AsistenciaDb, ComponenteDb } from '../lib/tipos-db';
import { colores, coloresSemaforo, espacio, fondos, fuentes, radio } from '../tema';
import { pct } from './academico';
import { vibrar } from './movimiento';
import { Boton, Contador, Insignia, Mensaje, s } from './ui';

/** Si hay algo sin guardar: 'guardando' mientras se guarda o está por guardarse, 'revisar' si falló. */
export type EstadoPendiente = 'guardando' | 'revisar' | null;

type Fila = Parameters<typeof guardarAsistencia>[2];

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
  const contada = esAsistenciaContada(valor);
  const [dictadas, setDictadas] = useState(contada ? valor!.clases_dictadas : 0);
  const [asistidas, setAsistidas] = useState(contada ? valor!.clases_asistidas : 0);
  const [totales, setTotales] = useState(contada ? valor!.clases_totales ?? 0 : 0);
  const [tocado, setTocado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Casilla marcada o desmarcada y todavía no confirmada por la base (null = lo guardado).
  const [casillaPedida, setCasillaPedida] = useState<boolean | null>(null);
  const cumplida = casillaPedida ?? esAsistenciaCumplida(valor);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // El conteo escrito que todavía no salió hacia la base, y lo último que falló (para reintentar).
  const pendiente = useRef<Fila | null>(null);
  const fallido = useRef<Fila | null>(null);
  const montado = useRef(true);
  const props = useRef({ valor, antesDeCambiar, onGuardado, materiaId, componente });
  useEffect(() => {
    props.current = { valor, antesDeCambiar, onGuardado, materiaId, componente };
  });

  const cola = useRef<ReturnType<typeof crearColaDeGuardado<Fila>> | null>(null);
  const usarCola = () => {
    cola.current ??= crearColaDeGuardado<Fila>(async (a) => {
      const { valor: v, antesDeCambiar: antes, onGuardado: alGuardar, materiaId: mid, componente: comp } = props.current;
      if (montado.current) setGuardando(true);
      try {
        await antes?.();
        await guardarAsistencia(mid, comp, a);
        if (fallido.current) fallido.current = null;
        if (montado.current) setError(null);
        alGuardar({ usuario_id: v?.usuario_id ?? '', materia_id: mid, componente: comp, ...a });
      } catch (e) {
        fallido.current = a;
        if (montado.current) setError(textoError(e, 'No se pudo guardar la asistencia.'));
        throw e;
      } finally {
        if (montado.current) {
          setGuardando(false);
          setCasillaPedida(null);
        }
      }
    });
    return cola.current;
  };
  const guardarFila = (a: Fila) => usarCola().pedir(a).catch(() => {});

  // Lo guardado cambió por otro lado (Deshacer, otra pantalla): se muestra eso, si no hay nada en curso.
  // Una asistencia marcada como cumplida no borra el conteo de la pantalla (al desmarcar se recupera).
  useEffect(() => {
    if (tocado || pendiente.current || esAsistenciaCumplida(valor)) return;
    const c = esAsistenciaContada(valor);
    setDictadas(c ? valor!.clases_dictadas : 0);
    setAsistidas(c ? valor!.clases_asistidas : 0);
    setTotales(c ? valor!.clases_totales ?? 0 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor?.clases_dictadas, valor?.clases_asistidas, valor?.clases_totales, valor?.origen]);

  // Contador: guarda solo, un rato después del último toque (así no se guarda "1 dictada, 0 asistidas" a medias).
  // Sin clases dictadas no hay conteo: solo se borra lo guardado si era un conteo; una asistencia
  // marcada con la casilla o escrita como porcentaje no se pisa por tocar un botón.
  const filaDelConteo = (): Fila | null => {
    if (dictadas > 0) return asistenciaContada(dictadas, asistidas, totales || null);
    return esAsistenciaContada(props.current.valor) ? { ...ASISTENCIA_VACIA } : null;
  };
  useEffect(() => {
    if (!tocado) return;
    const a = filaDelConteo();
    pendiente.current = a;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      setTocado(false);
      pendiente.current = null;
      if (a) void guardarFila(a);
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
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      onPendiente?.(null);
      if (temporizador.current) clearTimeout(temporizador.current);
      const a = pendiente.current ?? fallido.current;
      pendiente.current = null;
      if (a) void guardarFila(a);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const marcar = () => {
    vibrar();
    if (temporizador.current) clearTimeout(temporizador.current);
    pendiente.current = null;
    setTocado(false);
    const marcando = !cumplida;
    setCasillaPedida(marcando);
    // Al desmarcar vuelve el conteo que había en pantalla (si lo había).
    void guardarFila(marcando ? { ...ASISTENCIA_CUMPLIDA } : dictadas > 0 ? asistenciaContada(dictadas, asistidas, totales || null) : { ...ASISTENCIA_VACIA });
  };
  const reintentar = () => {
    const a = fallido.current;
    if (a) void guardarFila(a);
  };
  const cambiar = (f: () => void) => {
    setTocado(true);
    f();
  };

  const r = evaluarAsistencia(dictadas > 0 ? { clasesDictadas: dictadas, clasesAsistidas: asistidas, clasesTotales: totales || null } : null, minimo);
  const sem = coloresSemaforo[r.semaforo];
  const escrito = porcentajeEscrito(valor);
  const bloqueado = !!deshabilitado;
  const semEscrito = escrito == null ? null : coloresSemaforo[escrito >= minimo ? 'verde' : 'rojo'];

  return (
    <View style={{ marginBottom: espacio.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espacio.s }}>
        <Text style={[s.cuerpo, { fontFamily: fuentes.semibold, flex: 1 }]}>{titulo}</Text>
        {cumplida ? (
          <Insignia texto={`Cumplida - mín. ${minimo} %`} color={coloresSemaforo.verde.texto} fondo={coloresSemaforo.verde.fondo} />
        ) : semEscrito && !contada ? (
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
        accessibilityState={{ checked: cumplida, disabled: bloqueado || guardando }}
        disabled={bloqueado || guardando}
        onPress={marcar}
        style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s, opacity: bloqueado || guardando ? 0.5 : 1 }}
      >
        <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: cumplida ? colores.marinoFijo : colores.linea, backgroundColor: cumplida ? colores.marinoFijo : fondos.superficieBlanca, alignItems: 'center', justifyContent: 'center' }}>
          {cumplida && <Ionicons name="checkmark" size={18} color={colores.blanco} />}
        </View>
        <Text style={[s.cuerpo, { flex: 1 }]}>Cumplí la asistencia mínima</Text>
      </Pressable>
      {cumplida ? (
        <Text style={s.filaDetalle}>Quedó marcada: no hace falta contar las clases. Desmarcala si querés contarlas.</Text>
      ) : (
        <>
          {esAsistenciaSupuesta(valor) && (
            <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>No la cargaste: al guardar la firma dimos por cumplido el mínimo. Marcala o contá tus clases para dejarla registrada.</Text>
          )}
          {valor == null || (!contada && escrito == null && !esAsistenciaSupuesta(valor)) ? (
            <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>{`Si no cargás nada, damos por cumplido el mínimo de ${minimo}\u00a0%.`}</Text>
          ) : null}
          {escrito != null && !contada && (
            <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Tenías anotado {pct(escrito)}. Si contás tus clases, se reemplaza.</Text>
          )}
          <FilaContador texto="Clases dictadas" valor={dictadas} deshabilitado={bloqueado} onCambio={(n) => cambiar(() => { setDictadas(n); if (asistidas > n) setAsistidas(n); })} />
          <FilaContador texto="Fuiste a" valor={asistidas} max={dictadas} deshabilitado={bloqueado} onCambio={(n) => cambiar(() => setAsistidas(n))} />
          <FilaContador texto="Total del semestre" ayuda="Opcional, para saber cuántas faltas te quedan" valor={totales} deshabilitado={bloqueado} onCambio={(n) => cambiar(() => setTotales(n))} />
          {r.faltasDisponibles != null && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: sem.fondo, borderRadius: radio.m, padding: espacio.m, marginTop: espacio.s }}>
              <Ionicons name={r.faltasDisponibles < 0 ? 'alert-circle' : 'calendar-clear'} size={18} color={sem.texto} />
              <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: sem.texto, flex: 1 }}>
                {r.faltasDisponibles < 0
                  ? `Te pasaste por ${-r.faltasDisponibles} ${-r.faltasDisponibles === 1 ? 'falta' : 'faltas'}`
                  : r.faltasDisponibles === 0
                    ? 'No podés faltar más'
                    : `Podés faltar ${r.faltasDisponibles} ${r.faltasDisponibles === 1 ? 'clase' : 'clases'} más`}
              </Text>
            </View>
          )}
        </>
      )}
      {error ? (
        <View style={{ marginTop: espacio.s, gap: espacio.s }}>
          <Mensaje tipo="error" texto={error} />
          <Boton texto="Reintentar" variante="secundario" compacto icono="refresh-outline" onPress={reintentar} estilo={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
    </View>
  );
}
