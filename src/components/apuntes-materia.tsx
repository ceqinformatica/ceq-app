/**
 * Los apuntes de cada materia, arriba de todo en su ficha: enlaces (Drive, Classroom) y apuntes cortos, solo de la persona.
 * Tocar un enlace lo abre afuera de la app; el lápiz lo edita. Tocar un apunte lo abre para leerlo o cambiarlo.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useDisposicion } from './disposicion';
import { vibrar } from './movimiento';
import { Boton, BotonIcono, Campo, Cargando, Fila, Hoja, IconoFila, Mensaje, s, Seccion, Segmentado, Tarjeta } from './ui';
import { nuevoId } from '../datos/academico';
import { borrarApunte, cargarApuntes, guardarApunte } from '../datos/apuntes';
import { usarDatos } from '../datos/usarDatos';
import { anchoDeslizable, apuntesDe, armarApunte, leerEnlace, MAX_ENLACE, MAX_NOTA, MAX_TITULO_APUNTE, sitioDe } from '../lib/apuntes';
import { textoError } from '../lib/errores';
import { conLimite } from '../lib/reintento';
import type { ApunteDb, TipoApunte } from '../lib/tipos-db';
import { colores, espacio, fondos, radio } from '../tema';
import { useCuenta } from './useCuenta';
import { abrirPantalla } from './Transformacion';

const ESPERA_MS = 20000;

/** Las que se ven a la vez en la ficha: con más, la fila se desliza y aparece "Ver todos". */
const A_LA_VISTA = 3;

/** Los apuntes de una materia y lo que se hace con ellos: igual en la ficha que en la lista completa. */
function useApuntesDe(materiaId: string) {
  const { datos, setDatos, cargando, error, refrescando, recargar } = usarDatos(cargarApuntes, [], { cache: 'apuntes' });
  const [abierto, setAbierto] = useState<ApunteDb | 'nuevo' | null>(null);
  const [errorAbrir, setErrorAbrir] = useState<string | null>(null);

  const abrirEnlace = (a: ApunteDb) => {
    setErrorAbrir(null);
    // Se revisa también al abrir: nunca sale de la app una dirección que no sea https.
    const r = leerEnlace(a.url ?? '');
    if ('error' in r) { setErrorAbrir(r.error); return; }
    Linking.openURL(r.url).catch(() => setErrorAbrir('No se pudo abrir en este celular.'));
  };

  return {
    // La base todavía no los guarda: no se muestra nada.
    estado: datos ? (datos.disponible ? 'listo' : 'sin-tabla') : cargando ? 'cargando' : 'error',
    lista: apuntesDe(datos?.lista ?? [], materiaId),
    agregar: () => setAbierto('nuevo'),
    editar: (a: ApunteDb) => setAbierto(a),
    abrir: (a: ApunteDb) => (a.tipo === 'enlace' ? abrirEnlace(a) : setAbierto(a)),
    errorAbrir: <Mensaje texto={errorAbrir} />,
    errorCarga: (
      <Tarjeta>
        <Text style={s.filaDetalle}>{error ?? 'No pudimos cargar tus apuntes.'}</Text>
        <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" cargando={refrescando} onPress={recargar} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Tarjeta>
    ),
    formulario: (
      <FormApunte
        materiaId={materiaId}
        visible={abierto != null}
        apunte={abierto === 'nuevo' ? null : abierto}
        onCerrar={() => setAbierto(null)}
        onGuardado={(a) => {
          setDatos((d) => ({ disponible: true, lista: [...(d?.lista ?? []).filter((x) => x.id !== a.id), a] }));
          setAbierto(null);
        }}
        onBorrado={(id) => {
          setDatos((d) => (d ? { ...d, lista: d.lista.filter((x) => x.id !== id) } : d));
          setAbierto(null);
        }}
      />
    ),
  } as const;
}

/** Arriba de todo en la ficha: una fila de tarjetas chicas que se desliza si no entran, o una sola fila para agregar si no hay ninguno. */
export function ApuntesMateria({ materiaId }: { materiaId: string }) {
  const a = useApuntesDe(materiaId);
  // Con letra grande no entran tres al lado: van una debajo de la otra.
  const { width, fontScale } = useWindowDimensions();
  const { anchoMaximo } = useDisposicion();
  const enColumna = fontScale > 1.25;
  if (a.estado === 'sin-tabla' || a.estado === 'cargando') return null;
  // Una debajo de la otra no se deslizan: se ven tres y el resto está en "Ver todos".
  const vista = enColumna ? a.lista.slice(0, A_LA_VISTA) : a.lista;
  const ancho = enColumna ? null : anchoDeslizable(Math.min(width, anchoMaximo ?? width) - espacio.l * 2, espacio.l, espacio.s, vista.length);
  const tarjeta = (x: ApunteDb, i: number) => (
    <TarjetaApunte key={x.id} apunte={x} ancha={enColumna} ancho={ancho} lugar={ancho ? `${i + 1} de ${vista.length}` : null} onAbrir={() => a.abrir(x)} onEditar={() => a.editar(x)} />
  );
  return (
    <View style={{ marginBottom: espacio.m }}>
      {a.estado === 'error' ? a.errorCarga : a.lista.length === 0 ? (
        <Tarjeta estilo={{ paddingVertical: espacio.xs, marginBottom: 0 }}>
          <Fila icono="document-text-outline" titulo={enColumna ? 'Agregar apunte' : 'Agregar apunte o enlace'} detalle={enColumna ? 'o un enlace' : 'Drive, Classroom, temas'} etiqueta="Agregar apunte o enlace" derecha={<Ionicons name="add" size={22} color={colores.marino} />} onPress={a.agregar} ultima />
        </Tarjeta>
      ) : (
        <>
          <Seccion accion={enColumna ? undefined : { texto: '+ Agregar', onPress: a.agregar }} estilo={{ marginTop: 0 }}>Apuntes</Seccion>
          {ancho ? (
            // Llega hasta los bordes de la pantalla. Al soltar frena al principio de una tarjeta, así siempre asoma la que sigue.
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              snapToInterval={ancho + espacio.s}
              decelerationRate="fast"
              style={{ flexGrow: 0, marginHorizontal: -espacio.l }}
              contentContainerStyle={{ paddingHorizontal: espacio.l, gap: espacio.s }}
            >
              {vista.map(tarjeta)}
            </ScrollView>
          ) : (
            <View style={{ flexDirection: enColumna ? 'column' : 'row', gap: espacio.s }}>
              {vista.map(tarjeta)}
              {/* Con uno o dos, cada tarjeta conserva su ancho. */}
              {enColumna ? null : Array.from({ length: Math.max(0, A_LA_VISTA - vista.length) }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
            </View>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espacio.s, marginTop: enColumna ? espacio.s : espacio.xs }}>
            {enColumna && <Boton texto="Agregar" icono="add" variante="suave" compacto onPress={a.agregar} />}
            {a.lista.length > A_LA_VISTA && <Boton texto="Ver todos" etiquetaLector={`Ver todos los apuntes: ${a.lista.length}`} variante="fantasma" compacto onPress={() => abrirPantalla(`/apuntes/${materiaId}`)} />}
          </View>
          {a.errorAbrir}
        </>
      )}
      {a.formulario}
    </View>
  );
}

/** La lista completa de una materia: se agrega, se abre, se edita y se borra. */
export function TodosLosApuntes({ materiaId }: { materiaId: string }) {
  const a = useApuntesDe(materiaId);
  if (a.estado === 'cargando') return <Cargando />;
  if (a.estado === 'error') return a.errorCarga;
  if (a.estado === 'sin-tabla') return null;
  return (
    <>
      <Boton texto="Agregar apunte o enlace" icono="add" onPress={a.agregar} estilo={{ marginBottom: espacio.m }} />
      {a.lista.length ? (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {a.lista.map((x, i) => <FilaApunte key={x.id} apunte={x} ultima={i === a.lista.length - 1} onAbrir={() => a.abrir(x)} onEditar={() => a.editar(x)} />)}
        </Tarjeta>
      ) : (
        <Tarjeta><Text style={s.filaDetalle}>Guardá acá la carpeta de Drive, el Classroom o un apunte corto de esta materia. Solo los ves vos.</Text></Tarjeta>
      )}
      {a.errorAbrir}
      {a.formulario}
    </>
  );
}

/** Tocarla abre el enlace o el apunte. El lápiz es para los enlaces: el apunte se cambia al abrirlo. */
function TarjetaApunte({ apunte: a, ancha, ancho, lugar, onAbrir, onEditar }: {
  apunte: ApunteDb; ancha: boolean;
  /** Fijo cuando la fila se desliza; si no, se reparten el lugar. */
  ancho: number | null;
  /** "2 de 6", para el lector de pantalla: en la fila que se desliza no se ven todas. */
  lugar: string | null;
  onAbrir: () => void; onEditar: () => void;
}) {
  const enlace = a.tipo === 'enlace';
  const icono = <IconoFila icono={enlace ? 'link-outline' : 'document-text-outline'} />;
  return (
    <View style={{ flex: ancha || ancho ? undefined : 1, width: ancho ?? undefined, borderRadius: radio.l, backgroundColor: fondos.superficieBlanca }}>
      <Pressable
        onPress={onAbrir}
        accessibilityRole={enlace ? 'link' : 'button'}
        accessibilityLabel={`${a.titulo}. ${enlace ? `Enlace, ${sitioDe(a.url ?? '')}` : 'Apunte'}${lugar ? `. ${lugar}` : ''}`}
        accessibilityHint={enlace ? 'Se abre afuera de la app' : 'Abre el apunte'}
        style={({ pressed }) => [{ flexGrow: 1, padding: espacio.m, gap: espacio.s }, ancha && { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingRight: enlace ? 52 : espacio.m }, pressed && { opacity: 0.55 }]}
      >
        {icono}
        <View style={ancha ? { flex: 1 } : null}>
          <Text style={[s.filaTitulo, !ancha && { fontSize: 14, lineHeight: 18 }]} numberOfLines={2}>{a.titulo}</Text>
          <Text style={[s.filaDetalle, !ancha && { fontSize: 13 }]} numberOfLines={1}>{enlace ? 'Enlace' : 'Apunte'}</Text>
        </View>
      </Pressable>
      {enlace ? (
        <View style={[{ position: 'absolute', right: 4 }, ancha ? { top: 0, bottom: 0, justifyContent: 'center' } : { top: 8 }]}>
          <BotonIcono icono="pencil-outline" etiqueta={`Editar ${a.titulo}`} plano tamano={17} onPress={onEditar} />
        </View>
      ) : null}
    </View>
  );
}

function FilaApunte({ apunte: a, ultima, onAbrir, onEditar }: { apunte: ApunteDb; ultima: boolean; onAbrir: () => void; onEditar: () => void }) {
  const enlace = a.tipo === 'enlace';
  // Con letra grande, el dibujito de "se abre afuera" le saca lugar al nombre: queda solo el lápiz.
  const letraGrande = useWindowDimensions().fontScale > 1.25;
  const detalle = enlace ? sitioDe(a.url ?? '') : a.texto ?? '';
  return (
    <View style={[s.fila, s.filaConIcono]}>
      <IconoFila icono={enlace ? 'link-outline' : 'document-text-outline'} />
      <View style={[s.filaCuerpo, !ultima && s.filaLinea, enlace && { paddingVertical: 0 }]}>
        <Pressable
          onPress={onAbrir}
          accessibilityRole={enlace ? 'link' : 'button'}
          accessibilityLabel={`${a.titulo}. ${detalle}`}
          accessibilityHint={enlace ? 'Se abre afuera de la app' : 'Abre el apunte'}
          style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: espacio.s }, enlace && { paddingVertical: espacio.m - 1 }, pressed && { opacity: 0.55 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={s.filaTitulo} numberOfLines={2}>{a.titulo}</Text>
            <Text style={s.filaDetalle} numberOfLines={2}>{detalle}</Text>
          </View>
          {enlace && letraGrande ? null : <Ionicons name={enlace ? 'open-outline' : 'chevron-forward'} size={enlace ? 18 : 16} color={enlace ? colores.marino : colores.textoTenue} />}
        </Pressable>
        {enlace ? <BotonIcono icono="pencil-outline" etiqueta={`Editar ${a.titulo}`} plano tamano={18} onPress={onEditar} /> : null}
      </View>
    </View>
  );
}

function FormApunte({ materiaId, visible, apunte, onCerrar, onGuardado, onBorrado }: {
  materiaId: string; visible: boolean;
  /** null: uno nuevo. */
  apunte: ApunteDb | null;
  onCerrar: () => void; onGuardado: (a: ApunteDb) => void; onBorrado: (id: string) => void;
}) {
  const miCuenta = useCuenta();
  const [tipo, setTipo] = useState<TipoApunte>('enlace');
  const [titulo, setTitulo] = useState('');
  const [enlace, setEnlace] = useState('');
  const [nota, setNota] = useState('');
  const [problema, setProblema] = useState<{ campo: 'titulo' | 'contenido'; error: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, setHaciendo] = useState<'guardar' | 'borrar' | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const ocupado = useRef(false);
  /** El id del apunte nuevo: si se corta la espera y se reintenta, no se guarda dos veces. */
  const id = useRef('');

  useEffect(() => {
    if (!visible) return;
    id.current = apunte?.id ?? nuevoId();
    setTipo(apunte?.tipo ?? 'enlace');
    setTitulo(apunte?.titulo ?? '');
    setEnlace(apunte?.url ?? '');
    setNota(apunte?.texto ?? '');
    setProblema(null); setError(null); setConfirmando(false);
  }, [visible, apunte]);

  const hacer = async (que: 'guardar' | 'borrar', accion: () => Promise<void>, siFalla: string) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setHaciendo(que);
    setError(null);
    try {
      await accion();
      vibrar('exito');
    } catch (e) {
      setError(textoError(e, siFalla));
    } finally {
      ocupado.current = false;
      setHaciendo(null);
    }
  };
  const guardar = () => {
    const r = armarApunte({ tipo, titulo, enlace, nota });
    if ('error' in r) { setProblema(r); return; }
    setProblema(null);
    void hacer('guardar', async () => onGuardado(await conLimite(guardarApunte(miCuenta, id.current, materiaId, r.datos, !apunte), ESPERA_MS)), 'No se pudo guardar.');
  };
  const borrar = () => {
    if (!confirmando) { setConfirmando(true); return; }
    void hacer('borrar', async () => { await conLimite(borrarApunte(miCuenta, apunte!.id), ESPERA_MS); onBorrado(apunte!.id); }, 'No se pudo borrar: sigue guardado.');
  };
  // Mientras se guarda no se cierra: la espera tiene tope.
  const cerrar = () => { if (!ocupado.current) onCerrar(); };
  const errorDe = (campo: 'titulo' | 'contenido') => (problema?.campo === campo ? problema.error : null);

  return (
    <Hoja
      visible={visible}
      titulo={apunte ? (tipo === 'enlace' ? 'Editar enlace' : 'Tu apunte') : 'Nuevo apunte o enlace'}
      onCerrar={cerrar}
      pie={(
        <>
          <Mensaje texto={error} />
          <Boton texto={apunte ? 'Guardar cambios' : tipo === 'enlace' ? 'Guardar enlace' : 'Guardar apunte'} icono="checkmark" onPress={guardar} cargando={haciendo === 'guardar'} deshabilitado={haciendo != null} />
        </>
      )}
    >
      {!apunte && (
        <Segmentado
          opciones={[{ valor: 'enlace', texto: 'Enlace' }, { valor: 'nota', texto: 'Apunte' }]}
          valor={tipo}
          onCambio={(t) => { if (ocupado.current) return; setTipo(t); setProblema(null); setError(null); id.current = nuevoId(); }}
          estilo={{ marginBottom: espacio.m }}
        />
      )}
      {tipo === 'enlace' ? (
        <>
          <Campo etiqueta="Enlace" value={enlace} onChangeText={(t) => { setEnlace(t); setProblema(null); }} placeholder="https://drive.google.com/..." autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={MAX_ENLACE} error={errorDe('contenido')} />
          <Campo etiqueta="Nombre (opcional)" value={titulo} onChangeText={setTitulo} placeholder="Ej. Carpeta de Drive" maxLength={MAX_TITULO_APUNTE} />
        </>
      ) : (
        <>
          <Campo etiqueta="Título" value={titulo} onChangeText={(t) => { setTitulo(t); setProblema(null); }} placeholder="Ej. Para el laboratorio" maxLength={MAX_TITULO_APUNTE} error={errorDe('titulo')} />
          <Campo etiqueta="Apunte" value={nota} onChangeText={(t) => { setNota(t); setProblema(null); }} placeholder="Ej. Llevar guardapolvo y lentes." multiline maxLength={MAX_NOTA} error={errorDe('contenido')} />
        </>
      )}
      {apunte && (
        <>
          {confirmando && <Text style={[s.filaDetalle, { marginBottom: espacio.s }]} accessibilityLiveRegion="polite">¿Seguro? Esto no se puede deshacer.</Text>}
          <Boton texto={confirmando ? 'Sí, borrar' : apunte.tipo === 'enlace' ? 'Borrar enlace' : 'Borrar apunte'} variante="peligro" icono="trash-outline" cargando={haciendo === 'borrar'} deshabilitado={haciendo != null} onPress={borrar} />
          {confirmando && haciendo == null && <Boton texto="No, conservar" variante="fantasma" onPress={() => setConfirmando(false)} />}
        </>
      )}
    </Hoja>
  );
}
