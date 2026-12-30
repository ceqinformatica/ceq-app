/**
 * "Apuntes y enlaces" en la ficha de cada materia: enlaces (Drive, Classroom) y notas cortas, solo de la persona.
 * Tocar un enlace lo abre afuera de la app; el lápiz lo edita. Tocar una nota la abre para leerla o cambiarla.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { vibrar } from './movimiento';
import { Boton, BotonIcono, Campo, Hoja, IconoFila, Mensaje, s, Seccion, Segmentado, Tarjeta } from './ui';
import { nuevoId } from '../datos/academico';
import { borrarApunte, cargarApuntes, guardarApunte } from '../datos/apuntes';
import { usarDatos } from '../datos/usarDatos';
import { apuntesDe, armarApunte, leerEnlace, MAX_ENLACE, MAX_NOTA, MAX_TITULO_APUNTE, sitioDe } from '../lib/apuntes';
import { textoError } from '../lib/errores';
import { conLimite } from '../lib/reintento';
import type { ApunteDb, TipoApunte } from '../lib/tipos-db';
import { colores, espacio } from '../tema';

const ESPERA_MS = 20000;

export function ApuntesMateria({ materiaId }: { materiaId: string }) {
  const { datos, setDatos, cargando, error, refrescando, recargar } = usarDatos(cargarApuntes, [], { cache: 'apuntes' });
  const [abierto, setAbierto] = useState<ApunteDb | 'nuevo' | null>(null);
  const [errorAbrir, setErrorAbrir] = useState<string | null>(null);

  // La base todavía no los guarda, o es la primera carga: no se muestra nada.
  if (datos ? !datos.disponible : cargando) return null;
  const lista = apuntesDe(datos?.lista ?? [], materiaId);

  const abrirEnlace = (a: ApunteDb) => {
    setErrorAbrir(null);
    // Se revisa también al abrir: nunca sale de la app una dirección que no sea https.
    const r = leerEnlace(a.url ?? '');
    if ('error' in r) { setErrorAbrir(r.error); return; }
    Linking.openURL(r.url).catch(() => setErrorAbrir('No se pudo abrir en este celular.'));
  };

  return (
    <>
      <Seccion icono="bookmark-outline" accion={datos ? { texto: '+ Agregar', onPress: () => setAbierto('nuevo') } : undefined} estilo={{ marginTop: espacio.xl }}>Apuntes y enlaces</Seccion>
      {!datos ? (
        <Tarjeta>
          <Text style={s.filaDetalle}>{error ?? 'No pudimos cargar tus apuntes.'}</Text>
          <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" cargando={refrescando} onPress={recargar} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
        </Tarjeta>
      ) : (
        <>
          {lista.length ? (
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              {lista.map((a, i) => <FilaApunte key={a.id} apunte={a} ultima={i === lista.length - 1} onAbrir={() => (a.tipo === 'enlace' ? abrirEnlace(a) : setAbierto(a))} onEditar={() => setAbierto(a)} />)}
            </Tarjeta>
          ) : (
            <Tarjeta><Text style={s.filaDetalle}>Guardá acá la carpeta de Drive, el Classroom o una nota corta de esta materia. Solo los ves vos.</Text></Tarjeta>
          )}
          <Mensaje texto={errorAbrir} />
          <Boton texto="Agregar apunte o enlace" icono="add" variante="secundario" onPress={() => setAbierto('nuevo')} estilo={{ marginTop: 0, marginBottom: espacio.m }} />
        </>
      )}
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
    </>
  );
}

function FilaApunte({ apunte: a, ultima, onAbrir, onEditar }: { apunte: ApunteDb; ultima: boolean; onAbrir: () => void; onEditar: () => void }) {
  const enlace = a.tipo === 'enlace';
  // Con letra grande, el dibujito de "se abre afuera" le saca lugar al nombre: queda solo el lápiz.
  const letraGrande = useWindowDimensions().fontScale > 1.25;
  const detalle = enlace ? sitioDe(a.url ?? '') : a.texto ?? '';
  return (
    <View style={[s.fila, s.filaConIcono]}>
      <IconoFila icono={enlace ? 'link-outline' : 'create-outline'} />
      <View style={[s.filaCuerpo, !ultima && s.filaLinea, enlace && { paddingVertical: 0 }]}>
        <Pressable
          onPress={onAbrir}
          accessibilityRole={enlace ? 'link' : 'button'}
          accessibilityLabel={`${a.titulo}. ${detalle}`}
          accessibilityHint={enlace ? 'Se abre afuera de la app' : 'Abre la nota'}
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
    void hacer('guardar', async () => onGuardado(await conLimite(guardarApunte(id.current, materiaId, r.datos, !apunte), ESPERA_MS)), 'No se pudo guardar.');
  };
  const borrar = () => {
    if (!confirmando) { setConfirmando(true); return; }
    void hacer('borrar', async () => { await conLimite(borrarApunte(apunte!.id), ESPERA_MS); onBorrado(apunte!.id); }, 'No se pudo borrar: sigue guardado.');
  };
  // Mientras se guarda no se cierra: la espera tiene tope.
  const cerrar = () => { if (!ocupado.current) onCerrar(); };
  const errorDe = (campo: 'titulo' | 'contenido') => (problema?.campo === campo ? problema.error : null);

  return (
    <Hoja
      visible={visible}
      titulo={apunte ? (tipo === 'enlace' ? 'Editar enlace' : 'Tu nota') : 'Nuevo apunte o enlace'}
      onCerrar={cerrar}
      pie={(
        <>
          <Mensaje texto={error} />
          <Boton texto={apunte ? 'Guardar cambios' : tipo === 'enlace' ? 'Guardar enlace' : 'Guardar nota'} icono="checkmark" onPress={guardar} cargando={haciendo === 'guardar'} deshabilitado={haciendo != null} />
        </>
      )}
    >
      {!apunte && (
        <Segmentado
          opciones={[{ valor: 'enlace', texto: 'Enlace' }, { valor: 'nota', texto: 'Nota' }]}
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
          <Campo etiqueta="Nota" value={nota} onChangeText={(t) => { setNota(t); setProblema(null); }} placeholder="Ej. Llevar guardapolvo y lentes." multiline maxLength={MAX_NOTA} error={errorDe('contenido')} />
        </>
      )}
      {apunte && (
        <>
          {confirmando && <Text style={[s.filaDetalle, { marginBottom: espacio.s }]} accessibilityLiveRegion="polite">¿Seguro? Esto no se puede deshacer.</Text>}
          <Boton texto={confirmando ? 'Sí, borrar' : apunte.tipo === 'enlace' ? 'Borrar enlace' : 'Borrar nota'} variante="peligro" icono="trash-outline" cargando={haciendo === 'borrar'} deshabilitado={haciendo != null} onPress={borrar} />
          {confirmando && haciendo == null && <Boton texto="No, conservar" variante="fantasma" onPress={() => setConfirmando(false)} />}
        </>
      )}
    </Hoja>
  );
}
