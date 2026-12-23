import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Keyboard, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { BarraSuperior, Chip, Fila, Mensaje, Pantalla } from '../components/ui';
import { EmblemaCurie, type EstadoCurie } from '../components/IconoCurie';
import { useSesion } from '../context/SesionProvider';
import { cargarAgenda, diaSemanaHoy, sinHora } from '../datos/agenda';
import { cargarAjustesAsistente, preguntarAlAsistente } from '../datos/asistente';
import { usarDatos } from '../datos/usarDatos';
import { MAX_PREGUNTA, mensajeSinRespuesta, PREGUNTAS_EJEMPLO, validarPregunta, limpiarPregunta, type FuenteAsistente } from '../lib/asistente';
import { textoError } from '../lib/errores';
import { funcionActiva } from '../lib/ajustes-app';
import { conLimite } from '../lib/reintento';
import { aCurie, BIENVENIDA, consultaPersonal, destinoDe, NOMBRE_ASISTENTE, preguntaConContexto, respuestaBasica, type Destino } from '../lib/curie';
import { textoClasesHoy, textoProximoExamen } from '../lib/curie-agenda';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/ceq'));

type Burbuja =
  | { id: number; de: 'yo'; texto: string }
  | { id: number; de: 'bot'; texto: string; aviso?: boolean; fuentes?: FuenteAsistente[]; automatica?: boolean; ir?: Destino };

const LARGO_RESUMEN = 380;

export default function Asistente() {
  useTema();
  const { datos: ajustes } = usarDatos(() => cargarAjustesAsistente().catch(() => null), []);
  const [mensajes, setMensajes] = useState<Burbuja[]>([{ id: 0, de: 'bot', texto: BIENVENIDA }]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [fase, setFase] = useState<EstadoCurie>('reposo');
  const [error, setError] = useState<string | null>(null);
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const { perfil } = useSesion();
  const insets = useSafeAreaInsets();
  const [teclado, setTeclado] = useState(false);
  const posiciones = useRef<Record<number, number>>({});
  const contador = useRef(1);
  const ocupado = useRef(false);
  const ultimaPregunta = useRef<string | null>(null);

  const apagado = ajustes != null && !ajustes.activo;
  const nuevoId = () => contador.current++;

  // Al enviar se baja hasta el final; cuando llega la respuesta se muestra desde su principio (no solo la última fuente).
  useEffect(() => {
    if (mensajes.length === 1) return; // solo la bienvenida: queda arriba, con el icono a la vista
    const ultimo = mensajes[mensajes.length - 1];
    const t = setTimeout(() => {
      if (!ultimo) return;
      if (ultimo.de === 'bot' && !pensando && posiciones.current[ultimo.id] != null) lista.current?.scrollTo({ y: Math.max(0, posiciones.current[ultimo.id] - 8), animated: true });
      else lista.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [mensajes, pensando]);

  useEffect(() => {
    const mostrar = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setTeclado(true);
      setTimeout(() => lista.current?.scrollToEnd({ animated: true }), 120);
    });
    const ocultar = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTeclado(false));
    return () => { mostrar.remove(); ocultar.remove(); };
  }, []);

  const responder = (m: Omit<Extract<Burbuja, { de: 'bot' }>, 'id' | 'de'>) => {
    const texto = aCurie(m.texto);
    setMensajes((x) => [...x, { id: nuevoId(), de: 'bot', ...m, texto }]);
    setFase('respuesta'); // ciclo breve de iluminación, sin retrasar el texto
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${NOMBRE_ASISTENTE}: ${texto}`);
  };

  const enviar = async (crudo = texto) => {
    if (ocupado.current) return;
    const limpia = limpiarPregunta(crudo);
    if (!limpia) return;
    const basica = respuestaBasica(limpia);
    const destino = basica ? null : destinoDe(limpia, funcionActiva);
    const personal = basica || destino ? null : consultaPersonal(limpia);
    const contextual = basica || destino || personal ? limpia : preguntaConContexto(ultimaPregunta.current, limpia);
    if (!basica && !destino && !personal) {
      const mal = validarPregunta(contextual);
      if (mal) return setError(mal);
    }
    setError(null);
    setTexto('');
    setMensajes((m) => [...m, { id: nuevoId(), de: 'yo', texto: limpia }]);
    if (basica) return responder({ texto: basica });
    if (destino) return responder({ texto: `Listo: tocá el botón para abrir "${destino.nombre}".`, ir: destino });
    ocupado.current = true;
    setPensando(true);
    setFase('esperando');
    try {
      if (personal) {
        const agenda = await conLimite(cargarAgenda(perfil?.plan_id, perfil?.fin_clases), 20000);
        if (personal === 'clases_hoy') {
          const hoy = diaSemanaHoy();
          const clases = agenda.horarioDelPlan.filter((h) => h.dia_semana === hoy).map((h) => ({ ...h, titulo: h.titulo || (h.materia_id && agenda.nombres.get(h.materia_id)) || 'Clase' }));
          responder({ texto: textoClasesHoy(clases), ir: { ruta: '/agenda', nombre: 'Agenda' } });
        } else {
          responder({ texto: textoProximoExamen(agenda.eventos.map((v) => ({ titulo: v.titulo, tipo: v.tipo, fecha: v.fecha, materia: v.materia_id ? agenda.nombres.get(v.materia_id) : null })), new Date(), sinHora), ir: { ruta: '/agenda', nombre: 'Agenda' } });
        }
        return;
      }
      if (apagado) {
        responder({ texto: ajustes?.aviso?.trim() || 'El asistente está apagado por ahora, pero todavía puedo decirte tus clases de hoy, tu próximo examen o llevarte a una pantalla. Para lo demás, mirá la guía de trámites o consultá en Secretaría Académica.', aviso: true });
        return;
      }
      const r = await preguntarAlAsistente(contextual);
      // El tema de fondo es la última pregunta completa: una repregunta no lo reemplaza.
      if (contextual === limpia) ultimaPregunta.current = limpia;
      if (r.estado !== 'ok') {
        const m = mensajeSinRespuesta(r.estado, ajustes?.aviso);
        responder({ texto: `${m.titulo}. ${m.texto}`, aviso: true });
      } else if (r.respuesta) {
        responder({ texto: r.respuesta, fuentes: r.fuentes, automatica: true });
      } else {
        responder({ texto: 'Esto es lo más parecido que encontré en los textos cargados. Leelo y confirmalo con Secretaría Académica:', fuentes: r.fuentes });
      }
    } catch (err) {
      setTexto((t) => t || limpia);
      responder({ texto: textoError(err, 'No pude responder ahora. Probá de nuevo en un rato.'), aviso: true });
    } finally {
      ocupado.current = false;
      setPensando(false);
      setFase((f) => (f === 'esperando' ? 'reposo' : f));
    }
  };

  const soloBienvenida = mensajes.length === 1;
  return (
    <Pantalla scroll={false} estilo={{ flex: 1, padding: 0, paddingBottom: 0 }}>
      <View style={{ paddingHorizontal: espacio.l, paddingTop: espacio.l }}><BarraSuperior titulo={NOMBRE_ASISTENTE} onVolver={volver} derecha={soloBienvenida ? undefined : <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><EmblemaCurie tamano={28} estado={fase} onTermino={() => setFase('reposo')} /></View>} /></View>
      <ScrollView ref={lista} style={{ flex: 1 }} contentContainerStyle={{ padding: espacio.l, gap: espacio.m }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
        {apagado && <Mensaje tipo="info" titulo="Las respuestas sobre reglamentos están apagadas por ahora" texto={aCurie(ajustes?.aviso?.trim() || 'Mientras tanto, mirá la guía de trámites o consultá en Secretaría Académica. Curie igual te dice tus clases de hoy y tu próximo examen.')} />}
        {soloBienvenida && <View style={{alignItems:'center', gap:6, paddingVertical:12}}>
          <EmblemaCurie tamano={84} estado={fase} onTermino={() => setFase('reposo')} />
          <Text style={{fontFamily:fuentes.bold,fontSize:30,letterSpacing:-1,color:colores.texto,marginTop:6}} accessibilityRole="header">Hola, soy {NOMBRE_ASISTENTE}</Text>
          <Text style={{fontFamily:fuentes.regular,fontSize:16,color:colores.textoSuave,textAlign:'center',lineHeight:22}}>Tu asistente académico de la FCQ</Text>
        </View>}
        {mensajes.slice(1).map((m) => (
          m.de === 'yo' ? (
            <View key={m.id} style={[e.fila, { justifyContent: 'flex-end' }]}>
              <View style={[e.burbuja, e.mia]} accessible accessibilityLabel={`Vos: ${m.texto}`}><Text style={[e.texto, { color: colores.blanco }]} selectable>{m.texto}</Text></View>
            </View>
          ) : (
            <View key={m.id} style={{ alignItems: 'flex-start', gap: espacio.s }} onLayout={(ev) => { posiciones.current[m.id] = ev.nativeEvent.layout.y; }}>
              <View style={[e.burbuja, e.suya, m.aviso && e.aviso]} accessibilityLabel={`${NOMBRE_ASISTENTE}: ${m.texto}${m.automatica ? '. Respuesta automática: puede tener errores.' : ''}`} accessible accessibilityLiveRegion="polite">
                <Text style={e.texto} selectable>{m.texto}</Text>
                {m.automatica && <Text style={e.nota}>Respuesta automática: puede tener errores. Confirmá lo importante en el documento oficial.</Text>}
              </View>
              {m.ir && (
                <Pressable onPress={() => router.push(m.ir!.ruta as never)} accessibilityRole="button" accessibilityLabel={`Abrir ${m.ir.nombre}`} style={e.ir}>
                  <Ionicons name="arrow-forward-circle" size={18} color={colores.blanco} />
                  <Text style={e.irTexto}>{`Abrir ${m.ir.nombre}`}</Text>
                </Pressable>
              )}
              {m.fuentes && m.fuentes.length > 0 && m.fuentes.map((f, i) => {
                const clave = `${m.id}-${i}`;
                const abierta = abiertas[clave];
                const largo = f.texto.length > LARGO_RESUMEN;
                return (
                  <View key={clave} style={e.fuente}>
                    <Text style={e.fuenteTitulo}>{`[${f.n || i + 1}] ${f.titulo}`}</Text>
                    <Text style={e.fuenteTexto} selectable>{abierta || !largo ? f.texto : `${f.texto.slice(0, LARGO_RESUMEN).trimEnd()}…`}</Text>
                    {largo && (
                      <Pressable onPress={() => setAbiertas((a) => ({ ...a, [clave]: !abierta }))} accessibilityRole="button" accessibilityLabel={abierta ? 'Ver menos' : 'Ver completo'} hitSlop={8}>
                        <Text style={e.enlace}>{abierta ? 'Ver menos' : 'Ver completo'}</Text>
                      </Pressable>
                    )}
                    {f.url ? <Fila icono="open-outline" titulo="Abrir el documento oficial" onPress={() => WebBrowser.openBrowserAsync(f.url!)} ultima /> : null}
                  </View>
                );
              })}
            </View>
          )
        ))}
        {pensando && (
          <View style={{ alignItems: 'flex-start' }} accessibilityLiveRegion="polite">
            <View style={[e.burbuja, e.suya, { flexDirection: 'row', alignItems: 'center', gap: espacio.s }]}><EmblemaCurie tamano={22} estado="esperando" /><Text style={[e.texto, { color: colores.textoSuave }]}>{NOMBRE_ASISTENTE} está buscando…</Text></View>
          </View>
        )}
        {soloBienvenida && <View style={{gap:8}}>
          {['¿Qué clases tengo hoy?', '¿Cuándo es mi próximo examen?'].map((p,i)=>
            <Pressable key={p} accessibilityRole="button" onPress={()=>enviar(p)} style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:12,borderRadius:18,padding:16,backgroundColor:pressed?fondos.cielo:fondos.superficieBlanca})}>
              <Ionicons name={i?'school-outline':'calendar-outline'} color={colores.marino} size={22}/>
              <Text style={{flex:1,fontFamily:fuentes.semibold,color:colores.texto,fontSize:15}}>{p}</Text>
              <Ionicons name="arrow-forward" color={colores.marino} size={17}/>
            </Pressable>)}
        </View>}
        {soloBienvenida && !apagado && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
            {PREGUNTAS_EJEMPLO.map((p) => <Chip key={p} texto={p} elegido={false} onPress={() => enviar(p)} />)}
          </View>
        )}
      </ScrollView>
      {(
        <View style={[e.barra, { paddingBottom: teclado ? espacio.m : Math.max(insets.bottom, espacio.m) }]}>
          <Text style={e.privacidad} numberOfLines={teclado ? 1 : undefined}>
            Para redactar la respuesta, tu pregunta (y la anterior, si repreguntás) se envía sin tu nombre a Cloudflare, el servicio de IA que usa el CEQ, que puede conservarla según sus términos. No escribas datos personales: ni cédula, ni notas, ni teléfono. Ante la duda, confirmalo en Secretaría Académica.
          </Text>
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
    </Pantalla>
  );
}

const e = crearEstilos(() => ({
  fila: { flexDirection: 'row' },
  burbuja: { maxWidth: '88%', borderRadius: radio.l, paddingHorizontal: espacio.m + 2, paddingVertical: espacio.m },
  mia: { backgroundColor: colores.marinoFijo, borderBottomRightRadius: 6 },
  suya: { backgroundColor: fondos.relleno, borderBottomLeftRadius: 6 },
  aviso: { backgroundColor: fondos.alertaFondo },
  texto: { fontFamily: fuentes.regular, fontSize: 15.5, lineHeight: 22, color: colores.texto },
  nota: { fontFamily: fuentes.regular, fontSize: 12.5, lineHeight: 17, color: colores.texto, marginTop: espacio.s },
  fuente: { width: '100%', backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: radio.m, padding: espacio.m, gap: espacio.s },
  fuenteTitulo: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  fuenteTexto: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.texto },
  enlace: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  privacidad: { fontFamily: fuentes.regular, fontSize: 12, lineHeight: 17, color: colores.textoSuave, marginBottom: espacio.s },
  ir: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, alignSelf: 'flex-start', backgroundColor: colores.marinoFijo, borderRadius: radio.pill, paddingHorizontal: espacio.m + 2, height: 44 },
  irTexto: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.blanco },
  barra: { paddingHorizontal: espacio.l, paddingTop: espacio.s, backgroundColor: fondos.fondo, borderTopWidth: 1, borderTopColor: colores.lineaSuave },
  entrada: { flexDirection: 'row', alignItems: 'flex-end', gap: espacio.s },
  campo: {
    flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: 23,
    paddingHorizontal: espacio.l, paddingTop: 12, paddingBottom: 12, fontSize: 16, fontFamily: fuentes.regular, color: colores.texto,
  },
  enviar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colores.marinoFijo, alignItems: 'center', justifyContent: 'center' },
  error: { fontFamily: fuentes.medium, fontSize: 13, color: colores.rojo, marginBottom: espacio.xs },
}));
