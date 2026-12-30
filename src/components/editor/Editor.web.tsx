import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { cargarAdminsOriginales } from '../../datos/admin';
import { cargarTextosAdmin, guardarTextoApp } from '../../datos/reglamento';
import { useTema } from '../../context/TemaProvider';
import { ajustesApp, type AjustesApp } from '../../lib/ajustes-app';
import { erroresDelBorrador, filasDeBorrador, partesCambiadas, PASOS_ORIGINALES, valoresAGuardar, type Borrador } from '../../lib/editor-borrador';
import { elementoDeTexto, indiceEditable, indiceVisible, valoresDeTextos } from '../../lib/editor-previa';
import { textoError } from '../../lib/errores';
import { aEditable, aPasoRecorrido } from '../../lib/recorrido-editable';
import { fijarTextos, pasosRecorrido, recorridoPropioGuardado, versionRecorrido } from '../../lib/textos-app';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../../tema';
import { supabase } from '../../lib/supabase';
import { Boton, Mensaje } from '../ui';
import { Marco, TAMANOS, type Dispositivo } from './Marco.web';
import { PanelFunciones, PanelRecorrido, PanelRedes, PanelTextos } from './Paneles';
import { useCuenta } from '../useCuenta';

type Seccion = 'textos' | 'funciones' | 'redes' | 'recorrido';
const SECCIONES: { id: Seccion; titulo: string; icono: 'text-outline' | 'toggle-outline' | 'link-outline' | 'footsteps-outline'; ayuda: string }[] = [
  { id: 'textos', titulo: 'Textos y títulos', icono: 'text-outline', ayuda: 'Títulos de las pantallas y nombres de las pestañas' },
  { id: 'funciones', titulo: 'Qué se muestra', icono: 'toggle-outline', ayuda: 'Prender, apagar y ordenar accesos' },
  { id: 'redes', titulo: 'Redes del CEQ', icono: 'link-outline', ayuda: 'Instagram, web y otros enlaces' },
  { id: 'recorrido', titulo: 'Recorrido de bienvenida', icono: 'footsteps-outline', ayuda: 'Las ventanitas de ayuda al entrar' },
];
const PANTALLAS_RAPIDAS = [{ ruta: '/', nombre: 'Inicio' }, { ruta: '/carrera', nombre: 'Mi carrera' }, { ruta: '/firma', nombre: 'Firma' }, { ruta: '/agenda', nombre: 'Agenda' }, { ruta: '/ceq', nombre: 'Más' }, { ruta: '/perfil', nombre: 'Perfil' }];
/** Ancho mínimo para armar el editor en tres columnas. */
const ANCHO_MINIMO = 980;

const desdeApp = (): Borrador => {
  const a = ajustesApp();
  return {
    ajustes: { apagadas: [...a.apagadas], textos: { ...a.textos }, redes: a.redes.map((r) => ({ ...r })), orden: [...a.orden] },
    pasos: pasosRecorrido().map(aEditable),
    versionPublicada: versionRecorrido(),
    verDeNuevo: false,
  };
};

/**
 * Editor web del administrador original: la app de ejemplo a un lado (teléfono
 * y tablet, claro y oscuro), lo que se edita al otro, y recién al apretar
 * Publicar lo ven los estudiantes.
 */
export default function Editor() {
  const miCuenta = useCuenta();
  useTema();
  const { width, height } = useWindowDimensions();
  const [estado, setEstado] = useState<'cargando' | 'no_original' | 'error' | 'listo'>('cargando');
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [publicado, setPublicado] = useState<Borrador | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [seccion, setSeccion] = useState<Seccion>('textos');
  const [dispositivos, setDispositivos] = useState<Dispositivo[]>(['telefono']);
  const [oscuro, setOscuro] = useState(false);
  const [editar, setEditar] = useState(true);
  const [enfoque, setEnfoque] = useState<{ id: string; n: number } | null>(null);
  const [pasoElegido, setPasoElegido] = useState(0);
  const [pasoVisto, setPasoVisto] = useState<number | null>(null);
  const [ruta, setRuta] = useState('/');
  const [ir, setIr] = useState<{ ruta: string; n: number } | null>(null);
  const [accion, setAccion] = useState<'publicar' | 'descartar' | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);
  const [zona, setZona] = useState({ ancho: 600, alto: 700 });
  const nIr = useRef(0);
  const cerrarSesion = () => { supabase.auth.signOut({ scope: 'local' }).catch(() => {}); };

  const cargar = useCallback(async () => {
    setEstado('cargando');
    setErrorCarga(null);
    try {
      const { soyOriginal } = await cargarAdminsOriginales();
      if (!soyOriginal) return setEstado('no_original');
      fijarTextos(await cargarTextosAdmin());
      const b = desdeApp();
      setPublicado(b);
      setBorrador(b);
      setEstado('listo');
    } catch (e) {
      setErrorCarga(textoError(e, 'No se pudo cargar.'));
      setEstado('error');
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const cambios = useMemo(() => (borrador && publicado ? partesCambiadas(borrador, publicado) : []), [borrador, publicado]);
  const errores = useMemo(() => (borrador ? erroresDelBorrador(borrador) : []), [borrador]);
  const filas = useMemo(() => (borrador ? filasDeBorrador(borrador) : []), [borrador]);

  // Antes de cerrar la pestaña con cambios sin publicar, el navegador pregunta.
  useEffect(() => {
    if (!cambios.length) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [cambios.length]);

  const asistenteActivo = !borrador?.ajustes.apagadas.includes('asistente');
  const pasoPrevia = seccion === 'recorrido' && borrador ? indiceVisible(borrador.pasos.map(aPasoRecorrido), pasoElegido, asistenteActivo) : null;

  const irA = (r: string) => setIr({ ruta: r, n: ++nIr.current });
  const elegirSeccion = (s: Seccion) => {
    setSeccion(s);
    if (s === 'recorrido' && borrador) {
      const p = borrador.pasos[pasoElegido];
      if (p?.pantalla != null) irA(['/', '/carrera', '/firma', '/agenda', '/ceq'][p.pantalla]);
    }
  };

  const alToque = (texto: string, rutaToque: string) => {
    if (!borrador) return;
    const e = elementoDeTexto(texto, rutaToque, valoresDeTextos(borrador.ajustes), borrador.pasos, pasoVisto);
    if (!e) return setMensaje({ tipo: 'error', texto: 'Ese texto no se puede editar desde acá todavía (viene de los datos de la app, como una materia o un aviso).' });
    setMensaje(null);
    if (e.tipo === 'paso') {
      setSeccion('recorrido');
      setPasoElegido(e.indice);
    } else {
      setSeccion('textos');
      setEnfoque({ id: e.id, n: (enfoque?.n ?? 0) + 1 });
    }
  };

  const alPasoDePrevia = (k: number | null) => {
    if (!borrador) return;
    setPasoVisto(k == null ? null : indiceEditable(borrador.pasos.map(aPasoRecorrido), k, asistenteActivo));
    if (k != null && seccion === 'recorrido') {
      const i = indiceEditable(borrador.pasos.map(aPasoRecorrido), k, asistenteActivo);
      if (i != null) setPasoElegido(i);
    }
  };

  const publicar = async () => {
    if (!borrador || guardando || errores.length) return;
    setGuardando(true);
    setMensaje(null);
    try {
      const v = valoresAGuardar(borrador);
      const cambioAjustes = cambios.some((c) => c !== 'Recorrido');
      if (cambioAjustes) await guardarTextoApp(miCuenta, 'ajustes', v.ajustes);
      if (cambios.includes('Recorrido')) {
        await guardarTextoApp(miCuenta, 'recorrido_pasos', v.recorrido);
        // Volver al original también deja sin efecto los textos sueltos de antes.
        if (!v.recorrido) await guardarTextoApp(miCuenta, 'recorrido', null);
      }
      // Lo que quedó guardado es la nueva base.
      fijarTextos(await cargarTextosAdmin());
      const nuevo = desdeApp();
      setPublicado(nuevo);
      setBorrador(nuevo);
      setMensaje({ tipo: 'exito', texto: 'Publicado. Los celulares lo ven al abrir la app.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e, 'No se pudo publicar.') });
    } finally {
      setGuardando(false);
      setAccion(null);
    }
  };

  if (estado === 'cargando') return <View style={est.centro}><ActivityIndicator color={colores.marino} /></View>;
  if (estado === 'no_original') {
    return (
      <View style={est.centro}>
        <Text style={est.titulo}>Esta herramienta es solo para el administrador original</Text>
        <Text style={est.sub}>Si necesitás cambiar algo, usá “Personalizar la app” en el panel del celular o pedíselo a quien administra.</Text>
        <Boton texto="Cerrar sesión" icono="log-out-outline" variante="secundario" onPress={cerrarSesion} />
      </View>
    );
  }
  if (estado === 'error' || !borrador || !publicado) {
    return (
      <View style={est.centro}>
        <Mensaje texto={errorCarga ?? 'No se pudo cargar.'} />
        <Boton texto="Reintentar" icono="refresh" onPress={cargar} />
        <Boton texto="Cerrar sesión" icono="log-out-outline" variante="secundario" onPress={cerrarSesion} />
      </View>
    );
  }
  if (width < ANCHO_MINIMO) {
    return (
      <View style={est.centro}>
        <Text style={est.titulo}>Abrilo en una pantalla más grande</Text>
        <Text style={est.sub}>El editor necesita lugar para la vista previa, el formulario y el menú. Probá desde una compu o con el navegador a pantalla completa.</Text>
        <Boton texto="Cerrar sesión" icono="log-out-outline" variante="secundario" onPress={cerrarSesion} />
      </View>
    );
  }

  const poner = (cambiosParciales: Partial<Borrador>) => setBorrador({ ...borrador, ...cambiosParciales });
  const alternarDispositivo = (d: Dispositivo) => setDispositivos((actual) => (actual.includes(d) ? (actual.length > 1 ? actual.filter((x) => x !== d) : actual) : [...actual, d]));
  const hayPropio = recorridoPropioGuardado() != null || JSON.stringify(borrador.pasos) !== JSON.stringify(PASOS_ORIGINALES);
  const hayCambios = cambios.length > 0;

  return (
    <View style={est.pagina}>
      {/* Barra de arriba */}
      <View style={est.barra}>
        <Text style={est.barraTitulo}>Editor del Portal FCQ</Text>
        <View style={est.grupoBarra}>
          {(Object.keys(TAMANOS) as Dispositivo[]).map((d) => (
            <Pressable key={d} onPress={() => alternarDispositivo(d)} accessibilityRole="button" accessibilityState={{ selected: dispositivos.includes(d) }} style={[est.opcionBarra, dispositivos.includes(d) && est.opcionBarraElegida]}>
              <Ionicons name={d === 'telefono' ? 'phone-portrait-outline' : 'tablet-landscape-outline'} size={15} color={dispositivos.includes(d) ? colores.blanco : colores.marino} />
              <Text style={[est.opcionBarraTexto, dispositivos.includes(d) && { color: colores.blanco }]}>{TAMANOS[d].nombre}</Text>
            </Pressable>
          ))}
        </View>
        <View style={est.grupoBarra}>
          {[false, true].map((o) => (
            <Pressable key={String(o)} onPress={() => setOscuro(o)} accessibilityRole="button" accessibilityState={{ selected: oscuro === o }} style={[est.opcionBarra, oscuro === o && est.opcionBarraElegida]}>
              <Ionicons name={o ? 'moon-outline' : 'sunny-outline'} size={15} color={oscuro === o ? colores.blanco : colores.marino} />
              <Text style={[est.opcionBarraTexto, oscuro === o && { color: colores.blanco }]}>{o ? 'Oscuro' : 'Claro'}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => setEditar(!editar)} accessibilityRole="switch" accessibilityState={{ checked: editar }} style={[est.opcionBarra, editar && est.opcionBarraElegida]}>
          <Ionicons name="hand-left-outline" size={15} color={editar ? colores.blanco : colores.marino} />
          <Text style={[est.opcionBarraTexto, editar && { color: colores.blanco }]}>Tocar para editar</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Text style={[est.estado, hayCambios && { color: colores.rojo }]} accessibilityLiveRegion="polite">
          {hayCambios ? `Sin publicar: ${cambios.join(', ')}` : 'Todo publicado'}
        </Text>
        {accion ? (
          <View style={est.grupoBarra}>
            <Text style={est.confirmar}>{accion === 'publicar' ? 'Lo van a ver todos los estudiantes.' : 'Se pierden los cambios sin publicar.'}</Text>
            <Boton texto={accion === 'publicar' ? 'Sí, publicar' : 'Sí, descartar'} compacto cargando={guardando} onPress={() => (accion === 'publicar' ? publicar() : (setBorrador(publicado), setAccion(null), setMensaje(null)))} />
            <Boton texto="Cancelar" variante="suave" compacto onPress={() => setAccion(null)} />
          </View>
        ) : (
          <View style={est.grupoBarra}>
            <Boton texto="Descartar" variante="suave" compacto deshabilitado={!hayCambios} onPress={() => setAccion('descartar')} />
            <Boton texto="Publicar" icono="cloud-upload-outline" compacto deshabilitado={!hayCambios || errores.length > 0} onPress={() => setAccion('publicar')} />
            <Boton texto="Cerrar sesión" icono="log-out-outline" variante="fantasma" compacto onPress={cerrarSesion} />
          </View>
        )}
      </View>
      {mensaje ? <View style={{ paddingHorizontal: espacio.l }}><Mensaje texto={mensaje.texto} tipo={mensaje.tipo} forma="linea" /></View> : null}
      {errores.length > 0 && hayCambios ? <View style={{ paddingHorizontal: espacio.l }}><Mensaje texto={`Para publicar, arreglá: ${errores.slice(0, 3).join('; ')}${errores.length > 3 ? ` (y ${errores.length - 3} más)` : ''}`} tipo="info" forma="linea" /></View> : null}

      <View style={est.cuerpo}>
        {/* Menú */}
        <View style={est.menu}>
          {SECCIONES.map((s) => (
            <Pressable key={s.id} onPress={() => elegirSeccion(s.id)} accessibilityRole="button" accessibilityState={{ selected: seccion === s.id }} style={[est.menuItem, seccion === s.id && est.menuItemElegido]}>
              <Ionicons name={s.icono} size={18} color={colores.marino} />
              <View style={{ flex: 1 }}>
                <Text style={est.menuTitulo}>{s.titulo}</Text>
                <Text style={est.menuAyuda}>{s.ayuda}</Text>
              </View>
            </Pressable>
          ))}
          <Text style={est.nota}>No se cambian desde acá: los colores, las reglas de la firma ni los datos de materias (eso tiene sus propias pantallas en el panel).</Text>
        </View>

        {/* Vista previa */}
        <View style={est.previa} onLayout={(e) => setZona({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}>
          <View style={est.pantallas}>
            {PANTALLAS_RAPIDAS.map((p) => (
              <Pressable key={p.ruta} onPress={() => irA(p.ruta)} accessibilityRole="button" accessibilityState={{ selected: ruta === p.ruta }} style={[est.chip, ruta === p.ruta && est.opcionBarraElegida]}>
                <Text style={[est.opcionBarraTexto, ruta === p.ruta && { color: colores.blanco }]}>{p.nombre}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={est.notaPrevia}>{editar ? 'Tocá un texto para editarlo. Para usar la app de ejemplo como un estudiante, apagá “Tocar para editar”.' : 'Estás usando la app de ejemplo como un estudiante. Los datos son inventados.'}</Text>
          <View style={est.marcos}>
            {dispositivos.map((d) => (
              <Marco
                key={d}
                dispositivo={d}
                ancho={dispositivos.length === 1 ? zona.ancho : (zona.ancho - espacio.l) * (d === 'telefono' ? 0.38 : 0.62)}
                alto={Math.min(zona.alto - 64, height - 160)}
                oscuro={oscuro}
                filas={filas}
                ir={ir}
                editar={editar}
                paso={pasoPrevia}
                alRuta={setRuta}
                alPaso={alPasoDePrevia}
                alToque={alToque}
              />
            ))}
          </View>
        </View>

        {/* Formulario */}
        <View style={est.formulario}>
          <Text style={est.formTitulo}>{SECCIONES.find((s) => s.id === seccion)?.titulo}</Text>
          {seccion === 'textos' ? <PanelTextos ajustes={borrador.ajustes} onCambio={(a: AjustesApp) => poner({ ajustes: a })} enfoque={enfoque} /> : null}
          {seccion === 'funciones' ? <PanelFunciones ajustes={borrador.ajustes} onCambio={(a: AjustesApp) => poner({ ajustes: a })} /> : null}
          {seccion === 'redes' ? <PanelRedes ajustes={borrador.ajustes} onCambio={(a: AjustesApp) => poner({ ajustes: a })} /> : null}
          {seccion === 'recorrido' ? (
            <PanelRecorrido
              pasos={borrador.pasos}
              elegido={Math.min(pasoElegido, borrador.pasos.length - 1)}
              onElegir={(i, lista) => {
                setPasoElegido(i);
                const p = (lista ?? borrador.pasos)[i];
                if (p?.pantalla != null) irA(['/', '/carrera', '/firma', '/agenda', '/ceq'][p.pantalla]);
              }}
              onCambio={(pasos) => poner({ pasos })}
              verDeNuevo={borrador.verDeNuevo}
              onVerDeNuevo={(v) => poner({ verDeNuevo: v })}
              hayPropio={hayPropio}
              onOriginal={() => {
                poner({ pasos: [...PASOS_ORIGINALES], verDeNuevo: false });
                setPasoElegido(0);
              }}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const est = crearEstilos(() => ({
  pagina: { flex: 1, backgroundColor: fondos.fondo },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.xl, gap: espacio.m, backgroundColor: fondos.fondo },
  titulo: { fontFamily: fuentes.bold, fontSize: 20, color: colores.marino, textAlign: 'center' },
  sub: { fontFamily: fuentes.regular, fontSize: 15, color: colores.textoSuave, textAlign: 'center', maxWidth: 460 },
  barra: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, padding: espacio.m, paddingHorizontal: espacio.l, flexWrap: 'wrap', borderBottomWidth: 1, borderBottomColor: colores.linea, backgroundColor: fondos.tarjeta },
  barraTitulo: { fontFamily: fuentes.bold, fontSize: 17, color: colores.marino },
  botonRedondo: { width: 36, height: 36, borderRadius: 18, backgroundColor: fondos.cielo, alignItems: 'center', justifyContent: 'center' },
  grupoBarra: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  opcionBarra: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: radio.pill, backgroundColor: fondos.cielo },
  opcionBarraElegida: { backgroundColor: fondos.marino },
  opcionBarraTexto: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.marino },
  estado: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.textoSuave, maxWidth: 360 },
  confirmar: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.texto },
  cuerpo: { flex: 1, flexDirection: 'row' },
  menu: { width: 250, padding: espacio.m, gap: 6, borderRightWidth: 1, borderRightColor: colores.linea },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, padding: espacio.m, borderRadius: radio.m, borderWidth: 2, borderColor: 'transparent' },
  menuItemElegido: { backgroundColor: fondos.cielo, borderColor: colores.celesteVivo },
  menuTitulo: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  menuAyuda: { fontFamily: fuentes.regular, fontSize: 12, color: colores.textoSuave },
  nota: { fontFamily: fuentes.regular, fontSize: 12, lineHeight: 17, color: colores.textoSuave, marginTop: espacio.l, padding: espacio.s },
  previa: { flex: 1, padding: espacio.l, gap: espacio.m, alignItems: 'center', backgroundColor: fondos.franja },
  pantallas: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: radio.pill, backgroundColor: fondos.cielo },
  notaPrevia: { fontFamily: fuentes.regular, fontSize: 12.5, color: colores.textoSuave, textAlign: 'center' },
  marcos: { flexDirection: 'row', gap: espacio.l, alignItems: 'flex-start', justifyContent: 'center' },
  formulario: { width: 400, borderLeftWidth: 1, borderLeftColor: colores.linea },
  formTitulo: { fontFamily: fuentes.bold, fontSize: 16, color: colores.marino, padding: espacio.l, paddingBottom: espacio.s, backgroundColor: fondos.fondo, borderBottomWidth: 1, borderBottomColor: colores.linea },
}));
