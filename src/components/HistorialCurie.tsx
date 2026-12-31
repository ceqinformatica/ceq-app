/**
 * El historial de Curie: los dos botones de la cabecera del chat ("Nuevo" e "Historial") y la hoja con las conversaciones
 * guardadas en este celular, para abrirlas, seguirlas o borrarlas.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, View } from 'react-native';
import { Confirmacion } from './Confirmacion';
import { Boton, BotonIcono, Cargando, EstadoVacio, Hoja, IconoFila, Mensaje, s, Tarjeta, type NombreIcono } from './ui';
import { borrarCharlaCurie, borrarCharlasDe, cargarCharlasCurie, charlaCurie } from '../datos/historial-curie';
import { cuandoCharla, type CharlaGuardada } from '../lib/historial-curie';
import { useTema } from '../context/TemaProvider';
import { colores, crearEstilos, espacio, fuentes } from '../tema';
import { Filas } from './cambio';

/** Botón de la cabecera del chat: el ícono y, abajo, qué hace. */
export function BotonCabeceraCurie({ icono, texto, etiqueta, onPress, deshabilitado }: { icono: NombreIcono; texto: string; etiqueta: string; onPress: () => void; deshabilitado?: boolean }) {
  useTema();
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: !!deshabilitado }}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={({ pressed }) => [e.boton, deshabilitado && { opacity: 0.4 }, pressed && { opacity: 0.5 }]}
    >
      <Ionicons name={icono} size={23} color={colores.marino} allowFontScaling={false} />
      <Text style={e.botonTexto} numberOfLines={1} maxFontSizeMultiplier={1.3}>{texto}</Text>
    </Pressable>
  );
}

/** Hoja con las conversaciones. `uid` es la cuenta abierta: solo se ven las suyas. */
export function HojaHistorialCurie({ visible, uid, onCerrar }: { visible: boolean; uid: string; onCerrar: () => void }) {
  useTema();
  /** undefined: leyendo. null: no se pudo leer. */
  const [charlas, setCharlas] = useState<CharlaGuardada[] | null | undefined>(undefined);
  const [aBorrar, setABorrar] = useState<CharlaGuardada | 'todas' | null>(null);
  // Mientras la pregunta se va, sigue diciendo lo mismo.
  const ultima = useRef<CharlaGuardada | 'todas'>('todas');
  if (aBorrar) ultima.current = aBorrar;
  const [error, setError] = useState<string | null>(null);
  /** La hora en que se leyó la lista, para decir "Hoy" o "Ayer". */
  const [ahora, setAhora] = useState(0);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    setError(null);
    setCharlas(undefined); // la lista de la vez anterior puede estar vieja: abrir una de ahí pisaría lo que se escribió después
    cargarCharlasCurie(uid).then((c) => { if (vivo) { setAhora(Date.now()); setCharlas(c); } });
    return () => { vivo = false; };
  }, [visible, uid, intento]);
  const abierta = charlaCurie.idAbierta();

  const abrir = (c: CharlaGuardada) => {
    charlaCurie.abrir(c);
    onCerrar();
    AccessibilityInfo.announceForAccessibility(`Abriste la conversación ${c.titulo}`);
  };

  const borrar = async () => {
    const cual = aBorrar;
    setABorrar(null);
    if (!cual) return;
    setError(null);
    try {
      // Si está abierta, se cierra antes: si no, se volvería a guardar con el próximo mensaje.
      if (cual === 'todas' || cual.id === charlaCurie.idAbierta()) charlaCurie.empezar();
      if (cual === 'todas') await borrarCharlasDe(uid);
      else await borrarCharlaCurie(uid, cual.id);
      setCharlas((x) => (x && cual !== 'todas' ? x.filter((c) => c.id !== cual.id) : []));
      AccessibilityInfo.announceForAccessibility(cual === 'todas' ? 'Conversaciones borradas' : 'Conversación borrada');
    } catch {
      setError(cual === 'todas' ? 'No pudimos borrar las conversaciones. Probá de nuevo.' : 'No pudimos borrar la conversación. Probá de nuevo.');
    }
  };

  const una = ultima.current === 'todas' ? null : ultima.current;
  const conReporte = (una ? [una] : charlas ?? []).some((c) => c.mensajes.some((m) => m.de === 'bot' && m.reportada));
  return (
    <Hoja visible={visible} titulo="Tus conversaciones" onCerrar={onCerrar}>
      <Mensaje texto={error} />
      {charlas === undefined ? <Cargando /> : charlas === null ? (
        <EstadoVacio icono="alert-circle-outline" titulo="No pudimos leer tus conversaciones" texto="Siguen en tu celular. Probá de nuevo." accion={{ texto: 'Reintentar', onPress: () => setIntento((n) => n + 1) }} />
      ) : charlas.length === 0 ? (
        <EstadoVacio icono="chatbubbles-outline" titulo="Todavía no hay conversaciones" texto="Cuando le preguntes algo a Curie, la conversación queda acá para volver a leerla o seguirla." />
      ) : (
        <>
          <Tarjeta estilo={{ paddingVertical: espacio.xs, paddingRight: espacio.xs }}>
            <Filas>{charlas.map((c, i) => {
              const esta = c.id === abierta;
              const cuando = esta ? 'Abierta ahora' : cuandoCharla(c.ultimo, ahora);
              return (
                <View key={c.id} style={e.fila}>
                  <Pressable onPress={() => abrir(c)} accessibilityRole="button" accessibilityLabel={`${c.titulo}. ${cuando}`} accessibilityHint="Abre la conversación" style={({ pressed }) => [e.abrir, pressed && { opacity: 0.55 }]}>
                    <IconoFila icono="chatbubble-outline" />
                    <View style={{ flex: 1 }}>
                      <Text style={s.filaTitulo} numberOfLines={3}>{c.titulo}</Text>
                      <Text style={s.filaDetalle}>{cuando}</Text>
                    </View>
                  </Pressable>
                  <BotonIcono icono="trash-outline" etiqueta={`Borrar la conversación ${c.titulo}`} plano tamano={20} onPress={() => setABorrar(c)} />
                  {i < charlas.length - 1 ? <View style={e.linea} /> : null}
                </View>
              );
            })}</Filas>
          </Tarjeta>
          <Boton texto="Borrar todas" icono="trash-outline" variante="suave" compacto estilo={{ alignSelf: 'center' }} onPress={() => setABorrar('todas')} />
        </>
      )}
      <Text style={[s.filaDetalle, { textAlign: 'center', marginTop: espacio.s, marginBottom: espacio.s }]}>Quedan solo en este celular y se borran al cerrar sesión.</Text>
      <Confirmacion
        visible={aBorrar != null}
        icono="trash-outline"
        titulo={una ? '¿Borrar esta conversación?' : '¿Borrar todas las conversaciones?'}
        detalle={`${una ? `"${una.titulo}" se borra` : 'Se borran'} de este celular y no se ${una ? 'puede' : 'pueden'} recuperar.${conReporte ? ' Lo que reportaste ya le llegó al CEQ y no se borra.' : ''}`}
        textoBoton={una ? 'Borrar' : 'Borrar todas'}
        tono="peligro"
        onCancelar={() => setABorrar(null)}
        onConfirmar={borrar}
      />
    </Hoja>
  );
}

const e = crearEstilos(() => ({
  boton: { minWidth: 52, height: 44, alignItems: 'center', justifyContent: 'center' },
  botonTexto: { fontFamily: fuentes.semibold, fontSize: 11, letterSpacing: 0, color: colores.marino, marginTop: 1 },
  fila: { flexDirection: 'row', alignItems: 'center' },
  abrir: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 60, paddingVertical: espacio.m - 1 },
  linea: { position: 'absolute', left: 48, right: 0, bottom: 0, height: 1, backgroundColor: colores.lineaSuave },
}));
