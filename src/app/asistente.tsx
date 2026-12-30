import { Ionicons } from '@expo/vector-icons';
import { BotonCabeceraCurie, HojaHistorialCurie } from '../components/HistorialCurie';
import { HojaReporteCurie } from '../components/HojaReporteCurie';
import { fechasDeCharla } from '../lib/historial-curie';
import { charlaCurie } from '../datos/historial-curie';
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Keyboard, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { BarraSuperior, Boton, Chip, Mensaje, Pantalla } from '../components/ui';
import { Aparecer, movimientoReducido } from '../components/movimiento';
import { EmblemaCurie, type EstadoCurie } from '../components/IconoCurie';
import { useSesion } from '../context/SesionProvider';
import { cargarAjustesAsistente, preguntarAlAsistente } from '../datos/asistente';
import { usarDatos } from '../datos/usarDatos';
import { esNoEncontrado, MAX_PREGUNTA, mensajeSinRespuesta, PREGUNTAS_EJEMPLO, validarPregunta, limpiarPregunta, type FuenteAsistente } from '../lib/asistente';
import { textoError } from '../lib/errores';
import { funcionActiva } from '../lib/ajustes-app';
import { conLimite } from '../lib/reintento';
import { aCurie, BIENVENIDA, destinoDe, NOMBRE_ASISTENTE, pideVer, preguntaConContexto, respuestaBasica, type Destino } from '../lib/curie';
import { entenderEnCharla, rondaLaCarrera } from '../lib/curie-entender';
import { prepararConsulta, sinRespuesta } from '../lib/curie-tecleo';
import { OFRECER_CARRERA } from '../lib/curie-respuestas';
import { nombresDeCarrera, responderConMisDatos } from '../datos/curie-datos';
import { historialParaIa, mensajesParaIa, perfilParaIa } from '../lib/curie-charla';
import { paraReportar, sePuedeReportar } from '../lib/reporte-curie';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { abrirPantalla, volverA } from '../components/Transformacion';
import { Nombre, Tocable } from '../components/toque';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/ceq');

type Burbuja =
  | { id: number; de: 'yo'; texto: string; en?: number }
  | { id: number; de: 'bot'; texto: string; aviso?: boolean; fuentes?: FuenteAsistente[]; automatica?: boolean; soloTextos?: boolean; reportada?: boolean; en?: number; ir?: Destino; conDatos?: boolean };

const LARGO_RESUMEN = 380;
/** Cuánto "piensa" Curie como mínimo antes de mostrar una respuesta: algo más si la respuesta es larga, con un poco de azar para que no parezca un mensaje fijo. */
const pausaPara = (texto: string) => Math.round(650 + Math.min(1100, texto.length * 6) + Math.random() * 350);

/** La conversación abierta en este momento, aunque esta pantalla ya no esté: una respuesta pedida en otra no se agrega acá. */
const generacion = { get current() { return charlaCurie.generacion(); } };

export default function Asistente() {
  useTema();
  const { datos: ajustes } = usarDatos(() => cargarAjustesAsistente().catch(() => null), []);
  const { sesion, perfil } = useSesion();
  // La conversación abierta vive fuera de la pantalla (lib/charla-curie): salir y volver a entrar acá no la pierde.
  const uid = sesion?.user.id ?? perfil?.id ?? null;
  useEffect(() => { charlaCurie.fijarCuenta(uid); }, [uid]);
  const estado = useSyncExternalStore(charlaCurie.escuchar, charlaCurie.ver, charlaCurie.ver);
  const { charla, pensando, texto } = estado;
  const setTexto = charlaCurie.escribir;
  // Si se cambió de cuenta sin cerrar sesión, lo de la otra no se ve ni un instante.
  const dichos = estado.uid === null || estado.uid === uid ? estado.mensajes : [];
  const mensajes: Burbuja[] = [{ id: 0, de: 'bot', texto: BIENVENIDA }, ...dichos];
  // Lo que ya estaba al entrar a la pantalla sale completo; lo que llega después se va escribiendo.
  const alEntrar = useRef({ generacion: charla.generacion, id: estado.mensajes[estado.mensajes.length - 1]?.id ?? 0 }).current;
  const restaurado = Math.max(estado.restauradoHasta, alEntrar.generacion === charla.generacion ? alEntrar.id : 0);
  const [fase, setFase] = useState<EstadoCurie>(pensando ? 'esperando' : 'reposo');
  const [error, setError] = useState<string | null>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [teclado, setTeclado] = useState(false);
  const posiciones = useRef<Record<number, number>>({});
  const ultimoId = useRef(0);
  const perfilIa = useRef<{ plan: string; texto: string | null } | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);
  // La respuesta que se está reportando. Al cerrar la hoja se conserva, para que baje con su contenido y no se pierda lo escrito.
  const [reporte, setReporte] = useState<{ id: number; pregunta: string | null; respuesta: string | null; charla: number } | null>(null);
  const [verReporte, setVerReporte] = useState(false);
  const hojaAbierta = useRef(false);
  hojaAbierta.current = verReporte || verHistorial;
  // Con el reporte a medio escribir, volver a la app no cambia de conversación.
  useEffect(() => { charlaCurie.retener(verReporte); return () => charlaCurie.retener(false); }, [verReporte]);
  // Cambió la conversación (una nueva, una del historial u otra cuenta): lo de la anterior no queda en pantalla.
  useEffect(() => {
    posiciones.current = {};
    if (!charlaCurie.ver().mensajes.length) lista.current?.scrollTo({ y: 0, animated: false }); // vacía: se ve desde el saludo
    setError(null);
    setReporte(null);
    setVerReporte(false);
  }, [charla]);
  // La respuesta pudo llegar con esta pantalla cerrada y vuelta a abrir: el emblema no se queda girando.
  useEffect(() => { if (!pensando) setFase((f) => (f === 'esperando' ? 'reposo' : f)); }, [pensando]);
  const empezarNuevo = () => {
    charlaCurie.empezar();
    AccessibilityInfo.announceForAccessibility('Empezaste un chat nuevo');
  };

  const reportar = (id: number) => {
    const r = paraReportar(mensajes, id);
    if (!r) return;
    Keyboard.dismiss();
    setReporte({ ...r, charla: generacion.current });
    setVerReporte(true);
  };
  // Si en el medio se borró la charla o cambió la cuenta, ese número ya es de otro mensaje.
  const marcarReportada = (id: number, charla: number) => charla === generacion.current && charlaCurie.ver().charla.setMensajes((x) => x.map((m) => (m.id === id && m.de === 'bot' ? { ...m, reportada: true } : m)));

  const apagado = ajustes != null && !ajustes.activo;

  // Al enviar se baja hasta el final; cuando llega la respuesta se muestra desde su principio (no solo la última fuente).
  const bajadoHasta = useRef('');
  const claveChat = `${charla.generacion}-${mensajes.length === 1}`;
  // El chat que se está viendo: al elegir otro, el nuevo se pone recién cuando el de antes se fue.
  const chatPuesto = useRef(claveChat);
  const porMostrar = useRef(false);
  const mostrarUltimo = (animado: boolean) => {
    const ultimo = mensajes[mensajes.length - 1];
    if (!ultimo) return;
    if (ultimo.de === 'bot' && !pensando && posiciones.current[ultimo.id] != null) lista.current?.scrollTo({ y: Math.max(0, posiciones.current[ultimo.id] + espacio.l - 8), animated: animado });
    else lista.current?.scrollToEnd({ animated: animado });
  };
  /** Se midió un mensaje. Si es el último del chat que se acaba de poner, se va derecho ahí, todavía sin verse. */
  const mensajeMedido = (id: number, y: number) => {
    posiciones.current[id] = y;
    if (porMostrar.current && id === ultimoId.current) { porMostrar.current = false; requestAnimationFrame(() => mostrarUltimo(false)); }
  };
  useEffect(() => {
    // Solo con un mensaje nuevo (o al empezar y terminar de pensar): marcar una respuesta como reportada no mueve la lista.
    const paso = `${charla.generacion}-${mensajes.length}-${mensajes[mensajes.length - 1]?.id}-${pensando}`;
    if (bajadoHasta.current === paso) return;
    bajadoHasta.current = paso;
    if (mensajes.length === 1) return; // solo la bienvenida: queda arriba, con el icono a la vista
    const ultimo = mensajes[mensajes.length - 1];
    const t = setTimeout(() => {
      if (!ultimo || chatPuesto.current !== claveChat) return; // todavía se ve el de antes: baja solo cuando se pone (mensajeMedido)
      mostrarUltimo(true);
    }, 80);
    return () => clearTimeout(t);
  }, [estado.mensajes, charla, pensando]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const mostrar = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      if (hojaAbierta.current) return; // el teclado es del comentario del reporte: el chat de atrás no se mueve
      setTeclado(true);
      setTimeout(() => lista.current?.scrollToEnd({ animated: true }), 120);
    });
    const ocultar = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTeclado(false));
    return () => { mostrar.remove(); ocultar.remove(); };
  }, []);

  const responder = (m: Omit<Extract<Burbuja, { de: 'bot' }>, 'id' | 'de'>) => {
    const texto = aCurie(m.texto);
    const { setMensajes, nuevoId } = charlaCurie.ver().charla;
    setMensajes((x) => [...x, { id: nuevoId(), de: 'bot', ...m, texto, en: Date.now() }]);
    setFase('respuesta'); // ciclo breve de iluminación, sin retrasar el texto
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${NOMBRE_ASISTENTE}: ${texto}`);
  };

  const enviar = async (crudo = texto) => {
    // Los de esta conversación: aunque se cierre la pantalla o la sesión mientras contesta, no toca otra.
    const { ocupado, ultimaPregunta, ultimaIntencion, setMensajes, setPensando, nuevoId } = charlaCurie.ver().charla;
    if (ocupado.current) return;
    const gen = generacion.current;
    // Una respuesta que sale al instante (un saludo, "tus clases de hoy") se ve brusca: Curie "piensa" al menos un momento antes de mostrarla.
    const ahora = () => Date.now();
    const t0 = ahora();
    const resp = async (m: Parameters<typeof responder>[0]) => {
      const falta = movimientoReducido() ? 0 : Math.max(0, pausaPara(m.texto) - (ahora() - t0));
      if (falta) await new Promise<void>((listo) => setTimeout(listo, falta));
      if (gen === generacion.current) responder(m);
    };
    const limpia = limpiarPregunta(crudo);
    if (!limpia) return;
    const basica = respuestaBasica(limpia);
    let personal = basica ? null : entenderEnCharla(ultimaIntencion.current, limpia);
    const destino = basica || (personal && pideVer(limpia)) ? null : destinoDe(limpia, funcionActiva);
    if (destino) personal = null;
    // Lo que nombra una materia puede terminar en los textos del CEQ (si no es de su plan): ahí vale el contexto de la charla.
    const contextual = basica || destino || (personal && personal.tipo !== 'materia') ? limpia : preguntaConContexto(ultimaPregunta.current, limpia);
    if (!basica && !destino && (!personal || personal.tipo === 'materia')) {
      const mal = validarPregunta(contextual);
      if (mal) return setError(mal);
    }
    setError(null);
    setTexto('');
    setMensajes((m) => [...m, { id: nuevoId(), de: 'yo', texto: limpia, en: Date.now() }]);
    ocupado.current = true;
    setPensando(true);
    setFase('esperando');
    try {
      if (basica) { await resp({ texto: basica }); return; }
      if (destino) { await resp({ texto: `Listo: tocá el botón para abrir "${destino.nombre}".`, ir: destino }); return; }
      if (personal) {
        // Se contesta con lo que ya está en el celular: no gasta consultas ni manda nada afuera. Null: nombró algo que no es una materia de su plan.
        const r = await responderConMisDatos(personal, perfil);
        if (r) {
          if (gen === generacion.current) ultimaIntencion.current = personal;
          await resp(r);
          return;
        }
      }
      ultimaIntencion.current = null;
      if (apagado) {
        await resp({ texto: ajustes?.aviso?.trim() || 'El asistente está apagado por ahora, pero todavía puedo decirte qué finales y materias te faltan, tus clases, tu próximo examen o llevarte a una pantalla. Para lo demás, mirá la guía de trámites o consultá en Secretaría Académica.', aviso: true });
        return;
      }
      // De la persona solo viaja su carrera y su plan (por nombre), con los últimos mensajes de la charla, para entender la pregunta. A la IA no le llegan ni sus materias ni sus notas. Si no se pueden leer, se pregunta igual.
      let perfilTxt: string | null = null;
      if (perfil?.plan_id) {
        if (perfilIa.current?.plan !== perfil.plan_id) {
          const d = await conLimite(nombresDeCarrera(perfil.plan_id, perfil.carrera_id), 5000).catch(() => null);
          perfilIa.current = { plan: perfil.plan_id, texto: d ? perfilParaIa(d.carrera, d.plan) : null };
        }
        perfilTxt = perfilIa.current?.texto ?? null;
      }
      if (gen !== generacion.current) return; // se borró la charla (o cambió la cuenta) mientras se preparaba la consulta
      // Al historial solo van las respuestas de la IA que NO usaron sus datos académicos y las preguntas que ella contestó así: lo que Curie arma en el celular (materias, clases, exámenes) y la pregunta que lo pidió no salen de él.
      const previos = mensajesParaIa(mensajes.slice(1));
      // Se manda con el tecleo corregido y las palabras del reglamento. En el chat queda lo que escribió.
      const { consulta, entendi } = prepararConsulta(limpia, contextual);
      const r = await preguntarAlAsistente(consulta, { perfil: perfilTxt, historial: historialParaIa(previos) });
      // El tema de fondo es la última pregunta completa: una repregunta no lo reemplaza.
      if (contextual === limpia && gen === generacion.current) ultimaPregunta.current = limpia;
      if (r.estado !== 'ok') {
        const m = mensajeSinRespuesta(r.estado, ajustes?.aviso);
        // Si parecía de su carrera, se le dice cómo preguntarlo en vez de dejarla con un "no encontré".
        const suya = r.estado === 'sin_resultados' && rondaLaCarrera(limpia);
        // Si el tema está cargado, no se dice que no hay nada.
        const nada = (general: string) => (r.estado === 'sin_resultados' ? entendi + sinRespuesta(contextual, general) : general);
        await resp({ texto: suya ? `${nada(`${m.titulo}.`)} ${OFRECER_CARRERA}` : nada(`${m.titulo}. ${m.texto}`), aviso: true, ...(suya ? { ir: { ruta: '/carrera', nombre: 'Mi carrera' } } : {}) });
      } else if (esNoEncontrado(r.respuesta) && rondaLaCarrera(limpia)) {
        await resp({ texto: `${entendi}${sinRespuesta(contextual, r.respuesta!)}\n\n${OFRECER_CARRERA}`, automatica: true, ir: { ruta: '/carrera', nombre: 'Mi carrera' } });
      } else if (r.respuesta) {
        const texto = entendi + (esNoEncontrado(r.respuesta) ? sinRespuesta(contextual, r.respuesta) : r.respuesta);
        await resp({ texto, fuentes: r.fuentes, automatica: true });
      } else {
        await resp({ texto: entendi + 'Por ahora no pude redactarte una explicación. Tocá un documento para ver qué dice y confirmalo con Secretaría Académica.', fuentes: r.fuentes, soloTextos: true });
      }
    } catch (err) {
      if (gen === generacion.current) setTexto((t) => t || limpia);
      await resp({ texto: textoError(err, 'No pude responder ahora. Probá de nuevo en un rato.'), aviso: true });
    } finally {
      ocupado.current = false;
      setPensando(false);
      setFase((f) => (f === 'esperando' ? 'reposo' : f));
    }
  };

  ultimoId.current = mensajes[mensajes.length - 1]?.id ?? 0;
  // El aviso de "respuesta automática" sale una vez por charla, en la primera: repetido en cada mensaje se vuelve ruido.
  const primeraAutomatica = mensajes.find((x) => x.de === 'bot' && x.automatica)?.id;
  const soloBienvenida = mensajes.length === 1;
  const fechas = fechasDeCharla(dichos);
  return (
    <Pantalla primeroFijo scroll={false} estilo={{ flex: 1, padding: 0, paddingBottom: 0 }}>
      <View style={{ paddingHorizontal: espacio.l, paddingTop: espacio.l }}><BarraSuperior titulo={NOMBRE_ASISTENTE} onVolver={volver} emblema={soloBienvenida || width / fontScale < 300 ? undefined : <EmblemaCurie tamano={26} estado={fase} onTermino={() => setFase('reposo')} />} derecha={
        // Mientras Curie busca no se cambia de conversación: la respuesta tiene que caer donde se preguntó.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.xs + 2 }}>
          {soloBienvenida ? null : <BotonCabeceraCurie icono="create-outline" texto="Nuevo" etiqueta="Empezar un chat nuevo" onPress={empezarNuevo} deshabilitado={pensando} />}
          {uid ? <BotonCabeceraCurie icono="time-outline" texto="Historial" etiqueta="Historial: ver tus conversaciones anteriores" onPress={() => { Keyboard.dismiss(); setVerHistorial(true); }} deshabilitado={pensando} /> : null}
        </View>
      } /></View>
      <ScrollView ref={lista} style={{ flex: 1 }} contentContainerStyle={{ padding: espacio.l, gap: espacio.m }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
        {/* Un chat nuevo, uno del historial o la primera pregunta: lo de antes se recoge y lo nuevo sube. */}
        <Cambia justo clave={claveChat} alPoner={() => { chatPuesto.current = claveChat; posiciones.current = {}; porMostrar.current = !soloBienvenida; }} estilo={{ gap: espacio.m }}>
        {apagado && <Mensaje tipo="info" titulo="Las respuestas sobre reglamentos están apagadas por ahora" texto={aCurie(ajustes?.aviso?.trim() || 'Mientras tanto, mirá la guía de trámites o consultá en Secretaría Académica. Curie igual te dice qué finales y materias te faltan, tus clases y tu próximo examen.')} />}
        {soloBienvenida && <Aparecer estilo={{alignItems:'center', gap:6, paddingVertical:12}} distancia={12}>
          <EmblemaCurie tamano={84} estado={fase} onTermino={() => setFase('reposo')} />
          <Text style={{fontFamily:fuentes.bold,fontSize:30,letterSpacing:-1,color:colores.texto,marginTop:6}} accessibilityRole="header">Hola, soy {NOMBRE_ASISTENTE}</Text>
          <Text style={{fontFamily:fuentes.regular,fontSize:16,color:colores.textoSuave,textAlign:'center',lineHeight:22}}>Tu asistente académico de la FCQ</Text>
        </Aparecer>}
        {mensajes.slice(1).map((m) => (
          <Fragment key={`${charla.generacion}-${m.id}`}>
          {fechas.has(m.id) ? <Text style={e.fecha}>{fechas.get(m.id)}</Text> : null}
          {m.de === 'yo' ? (
            <Aparecer estilo={[e.fila, { justifyContent: 'flex-end' }]} distancia={10} onLayout={(ev) => mensajeMedido(m.id, ev.nativeEvent.layout.y)}>
              <View style={[e.burbuja, e.mia]} accessible accessibilityLabel={`Vos: ${m.texto}`}><Text style={[e.texto, { color: colores.blanco }]} selectable>{m.texto}</Text></View>
            </Aparecer>
          ) : (
            <Aparecer estilo={{ alignItems: 'flex-start', gap: espacio.s }} distancia={10} onLayout={(ev) => mensajeMedido(m.id, ev.nativeEvent.layout.y)}>
              <RespuestaCurie m={m} nota={m.id === primeraAutomatica} nueva={m.id > restaurado} onReportar={() => reportar(m.id)} onListo={() => { if (m.id === ultimoId.current) setTimeout(() => lista.current?.scrollToEnd({ animated: true }), 380); }} />
            </Aparecer>
          )}
          </Fragment>
        ))}
        {pensando && (
          <Aparecer estilo={{ alignItems: 'flex-start' }} distancia={6}>
            <View accessibilityLiveRegion="polite" style={[e.burbuja, e.suya, { flexDirection: 'row', alignItems: 'center', gap: espacio.s }]}><EmblemaCurie tamano={22} estado="esperando" /><Text style={[e.texto, { color: colores.textoSuave }]}>{NOMBRE_ASISTENTE} está buscando</Text><PuntosQuePulsan /></View>
          </Aparecer>
        )}
        {soloBienvenida && <View style={{gap:8}}>
          {['¿Qué clases tengo hoy?', '¿Cuándo es mi próximo examen?'].map((p,i)=>
            <Aparecer key={p} retraso={60 + i * 40} distancia={10}><Pressable accessibilityRole="button" onPress={()=>enviar(p)} style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:12,borderRadius:18,padding:16,backgroundColor:pressed?fondos.cielo:fondos.superficieBlanca})}>
              <Ionicons name={i?'school-outline':'calendar-outline'} color={colores.marino} size={22}/>
              <Text style={{flex:1,fontFamily:fuentes.semibold,color:colores.texto,fontSize:15}}>{p}</Text>
              <Ionicons name="arrow-forward" color={colores.marino} size={17}/>
            </Pressable></Aparecer>)}
        </View>}
        {soloBienvenida && !apagado && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
            {PREGUNTAS_EJEMPLO.map((p, i) => <Aparecer key={p} retraso={140 + i * 30} distancia={8}><Chip texto={p} elegido={false} onPress={() => enviar(p)} /></Aparecer>)}
          </View>
        )}
        </Cambia>
      </ScrollView>
      {(
        <View style={[e.barra, { paddingBottom: teclado ? espacio.m : Math.max(insets.bottom, espacio.m) }]}>
          {error ? <Text style={e.error} accessibilityLiveRegion="polite">{error}</Text> : null}
          <View style={e.entrada}>
            <TextInput
              value={texto}
              onChangeText={(t) => { setTexto(t); setError(null); }}
              placeholder={`Preguntale a ${NOMBRE_ASISTENTE}…`}
              placeholderTextColor={colores.textoTenue}
              accessibilityLabel={`Mensaje para ${NOMBRE_ASISTENTE}`}
              multiline
              maxLength={MAX_PREGUNTA}
              style={e.campo}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={() => enviar()}
              onKeyPress={(ev) => {
                // En la web, Enter envía y Shift+Enter hace un salto de línea.
                const k = ev.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) { ev.preventDefault?.(); enviar(); }
              }}
            />
            <Pressable
              onPress={() => enviar()}
              disabled={pensando || !texto.trim()}
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              accessibilityState={{ disabled: pensando || !texto.trim() }}
              style={[e.enviar, (pensando || !texto.trim()) && { opacity: 0.4 }]}
            >
              <Ionicons name="send" size={20} color={colores.blanco} />
            </Pressable>
          </View>
        </View>
      )}
      {uid ? <HojaHistorialCurie key={uid} visible={verHistorial} uid={uid} onCerrar={() => setVerHistorial(false)} /> : null}
      {reporte && <HojaReporteCurie key={`${reporte.charla}-${reporte.id}`} visible={verReporte} pregunta={reporte.pregunta} respuesta={reporte.respuesta} onCerrar={() => setVerReporte(false)} onEnviado={() => marcarReportada(reporte.id, reporte.charla)} />}
    </Pantalla>
  );
}

/** Tres puntos que se encienden de a uno mientras Curie busca. Quietos si el celular pide reducir el movimiento. */
function PuntosQuePulsan() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (movimientoReducido()) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colores.textoSuave, opacity: v.interpolate({ inputRange: [i - 0.6, i, i + 0.6, 3], outputRange: [0.25, 1, 0.25, 0.25], extrapolate: 'clamp' }) }} />
      ))}
    </View>
  );
}

/** La respuesta de Curie. Si es nueva, el texto se va escribiendo y lo demás (botón, fuentes) aparece después, en escalera. */
function RespuestaCurie({ m, nueva, nota, onListo, onReportar }: { m: Extract<Burbuja, { de: 'bot' }>; nueva: boolean; nota: boolean; onListo: () => void; onReportar: () => void }) {
  // Se decide una sola vez, al armarse: un mensaje restaurado del historial o con reducir movimiento sale completo.
  const escribir = useRef(nueva && !movimientoReducido()).current;
  const [letras, setLetras] = useState(escribir ? 0 : m.texto.length);
  useEffect(() => {
    if (!escribir) return;
    const total = m.texto.length;
    // Entre 1,0 y 2,2 segundos según el largo, en pasos de 30 ms.
    const pasos = Math.max(12, Math.min(70, Math.round((Math.min(2200, Math.max(1000, total * 12))) / 30)));
    let n = 0;
    const t = setInterval(() => {
      n++;
      setLetras(n >= pasos ? total : Math.ceil((total * n) / pasos));
      if (n >= pasos) clearInterval(t);
    }, 30);
    return () => clearInterval(t);
  }, [escribir, m.texto]);
  const listo = letras >= m.texto.length;
  const avisado = useRef(false);
  useEffect(() => {
    // Cuando aparecen la nota, el botón y las fuentes, se baja la lista para que se vean.
    if (listo && escribir && !avisado.current) { avisado.current = true; onListo(); }
  }, [listo, escribir, onListo]);
  // Se corta en el límite de una palabra para que no salten palabras a medio escribir.
  const visible = listo ? m.texto : m.texto.slice(0, letras).replace(/\S+$/, (w) => (m.texto[letras] && /\S/.test(m.texto[letras]) ? '' : w));
  return (
    <>
      <View style={[e.burbuja, e.suya, m.aviso && e.aviso]} accessibilityLabel={`${NOMBRE_ASISTENTE}: ${m.texto}${m.automatica && nota ? '. Respuesta automática: puede tener errores.' : ''}`} accessible accessibilityLiveRegion={nueva && listo ? 'polite' : 'none'}>
        <Text style={e.texto} selectable>{visible}<Text style={{ color: 'transparent' }}>{m.texto.slice(visible.length)}</Text></Text>
        {m.automatica && nota && listo && <Aparecer distancia={4}><Text style={e.nota}>Respuesta automática: puede tener errores. Confirmá lo importante en el documento oficial.</Text></Aparecer>}
      </View>
      {listo && sePuedeReportar(m) && (
        <Aparecer distancia={4}>
          {m.reportada ? (
            <View style={e.reportar} accessible>
              <Ionicons name="checkmark" size={15} color={colores.textoSuave} />
              <Text style={e.reportarTexto}>Reportada al CEQ</Text>
            </View>
          ) : (
            <Pressable onPress={onReportar} accessibilityRole="button" accessibilityLabel="Reportar esta respuesta" hitSlop={{ top: 6, bottom: 8, left: 8, right: 12 }} style={({ pressed }) => [e.reportar, pressed && { opacity: 0.5 }]}>
              <Ionicons name="flag-outline" size={15} color={colores.textoSuave} />
              <Text style={e.reportarTexto}>Reportar</Text>
            </Pressable>
          )}
        </Aparecer>
      )}
      {listo && m.ir && (!m.ir.funcion || funcionActiva(m.ir.funcion as never)) && (
        <Aparecer distancia={6}>
          <Tocable onPress={() => abrirPantalla(m.ir!.ruta as never)} accessibilityRole="button" accessibilityLabel={`Abrir ${m.ir.nombre}`} style={e.ir}>
            <Ionicons name="arrow-forward-circle" size={18} color={colores.blanco} />
            <Nombre style={e.irTexto}>{`Abrir ${m.ir.nombre}`}</Nombre>
          </Tocable>
        </Aparecer>
      )}
      {listo && m.fuentes && m.fuentes.length > 0 && m.fuentes.map((f, i) => (
        <Aparecer key={`${m.id}-${i}`} retraso={120 + i * 90} distancia={8} estilo={{ alignSelf: 'stretch' }}>
          <FuenteCita fuente={f} numero={m.soloTextos ? null : f.n || i + 1} />
        </Aparecer>
      ))}
    </>
  );
}

/** Despliega su contenido animando el alto (LayoutAnimation no anda en Android con esta versión de React Native). */
function Desplegable({ abierto, children }: { abierto: boolean; children: ReactNode }) {
  const alto = useRef(new Animated.Value(0)).current;
  const medido = useRef(0);
  const abiertoRef = useRef(abierto);
  abiertoRef.current = abierto;
  const ir = (destino: number) => {
    if (movimientoReducido()) { alto.setValue(destino); return; }
    Animated.timing(alto, { toValue: destino, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };
  useEffect(() => { ir(abierto ? medido.current : 0); }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View accessibilityElementsHidden={!abierto} style={{ height: alto, overflow: 'hidden', opacity: alto.interpolate({ inputRange: [0, 40], outputRange: [0, 1], extrapolate: 'clamp' }) }} importantForAccessibility={abierto ? 'auto' : 'no-hide-descendants'}>
      <View
        style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
        onLayout={(ev) => {
          const h = ev.nativeEvent.layout.height;
          if (h === medido.current) return;
          medido.current = h;
          if (abiertoRef.current) ir(h);
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

/** Un documento citado: cerrado muestra solo el título; al tocarlo se despliega con una animación suave. Una fuente citada: título y, al tocarla, el texto oficial. */
function FuenteCita({ fuente, numero }: { fuente: FuenteAsistente; numero: number | null }) {
  useTema();
  const [abierta, setAbierta] = useState(false);
  const [completa, setCompleta] = useState(false);
  const largo = fuente.texto.length > LARGO_RESUMEN;
  return (
    <View style={e.fuente}>
      <Pressable
        onPress={() => setAbierta((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        accessibilityLabel={`${numero ? `[${numero}] ` : ''}${fuente.titulo}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: espacio.s, minHeight: 48, opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}
      >
        <Ionicons name="document-text-outline" size={20} color={colores.marino} />
        <Text style={[e.fuenteTitulo, { flex: 1 }]} numberOfLines={abierta ? undefined : 2}>{numero ? `[${numero}] ` : ''}{fuente.titulo}</Text>
        <Ionicons name={abierta ? 'chevron-up' : 'chevron-down'} size={18} color={colores.textoTenue} />
      </Pressable>
      <Desplegable abierto={abierta}>
        <View style={{ gap: espacio.m, paddingTop: espacio.m }}>
          <Text style={e.fuenteTexto} selectable>{completa || !largo ? fuente.texto : `${fuente.texto.slice(0, LARGO_RESUMEN).trimEnd()}…`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
            {largo && <Boton texto={completa ? 'Ver menos' : 'Ver completo'} compacto variante="suave" icono={completa ? 'chevron-up' : 'chevron-down'} onPress={() => setCompleta((v) => !v)} />}
            {fuente.url ? <Boton texto="Documento oficial" compacto variante="suave" icono="open-outline" onPress={() => { charlaCurie.abreDocumento(); void WebBrowser.openBrowserAsync(fuente.url!); }} /> : null}
          </View>
        </View>
      </Desplegable>
    </View>
  );
}

const e = crearEstilos(() => ({
  fila: { flexDirection: 'row' },
  burbuja: { maxWidth: '88%', borderRadius: radio.l, paddingHorizontal: espacio.m + 2, paddingVertical: espacio.m },
  mia: { backgroundColor: colores.marinoFijo, borderBottomRightRadius: 6 },
  suya: { backgroundColor: fondos.relleno, borderBottomLeftRadius: 6 },
  aviso: { backgroundColor: fondos.alertaFondo },
  fecha: { alignSelf: 'center', fontFamily: fuentes.medium, fontSize: 12.5, color: colores.textoSuave, paddingVertical: espacio.xs },
  texto: { fontFamily: fuentes.regular, fontSize: 15.5, lineHeight: 22, color: colores.texto },
  nota: { fontFamily: fuentes.regular, fontSize: 12.5, lineHeight: 17, color: colores.texto, marginTop: espacio.s },
  reportar: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs + 1, alignSelf: 'flex-start', minHeight: 34, paddingHorizontal: espacio.xs },
  reportarTexto: { fontFamily: fuentes.medium, fontSize: 13, color: colores.textoSuave },
  fuente: { width: '100%', backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, padding: espacio.l },
  fuenteTitulo: { fontFamily: fuentes.bold, fontSize: 15, color: colores.marino },
  fuenteTexto: { fontFamily: fuentes.regular, fontSize: 15, lineHeight: 22, color: colores.texto },
  ir: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, alignSelf: 'flex-start', backgroundColor: colores.marinoFijo, borderRadius: radio.pill, paddingHorizontal: espacio.m + 2, minHeight: 44, paddingVertical: 6, maxWidth: '100%' },
  irTexto: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.blanco, flexShrink: 1 },
  barra: { paddingHorizontal: espacio.l, paddingTop: espacio.s, backgroundColor: fondos.fondo, borderTopWidth: 1, borderTopColor: colores.lineaSuave },
  entrada: { flexDirection: 'row', alignItems: 'flex-end', gap: espacio.s },
  campo: {
    flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: 23,
    paddingHorizontal: espacio.l, paddingTop: 12, paddingBottom: 12, fontSize: 16, fontFamily: fuentes.regular, color: colores.texto,
  },
  enviar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colores.marinoFijo, alignItems: 'center', justifyContent: 'center' },
  error: { fontFamily: fuentes.medium, fontSize: 13, color: colores.rojo, marginBottom: espacio.xs },
}));
