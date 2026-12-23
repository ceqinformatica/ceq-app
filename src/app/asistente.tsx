import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { BarraSuperior, Chip, Fila, Mensaje, Pantalla, s } from '../components/ui';
import { cargarAjustesAsistente, preguntarAlAsistente } from '../datos/asistente';
import { usarDatos } from '../datos/usarDatos';
import { MAX_PREGUNTA, mensajeSinRespuesta, PREGUNTAS_EJEMPLO, validarPregunta, limpiarPregunta, type FuenteAsistente } from '../lib/asistente';
import { textoError } from '../lib/errores';
import { BIENVENIDA, NOMBRE_ASISTENTE, preguntaConContexto, respuestaBasica } from '../lib/pasteur';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/ceq'));

type Burbuja =
  | { id: number; de: 'yo'; texto: string }
  | { id: number; de: 'bot'; texto: string; aviso?: boolean; fuentes?: FuenteAsistente[]; automatica?: boolean };

const LARGO_RESUMEN = 380;

export default function Asistente() {
  useTema();
  const { datos: ajustes } = usarDatos(() => cargarAjustesAsistente().catch(() => null), []);
  const [mensajes, setMensajes] = useState<Burbuja[]>([{ id: 0, de: 'bot', texto: BIENVENIDA }]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const contador = useRef(1);
  const ocupado = useRef(false);
  const ultimaPregunta = useRef<string | null>(null);

  const apagado = ajustes != null && !ajustes.activo;
  const nuevoId = () => contador.current++;

  useEffect(() => {
    const t = setTimeout(() => lista.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [mensajes, pensando]);

  const enviar = async (crudo = texto) => {
    if (ocupado.current) return;
    const limpia = limpiarPregunta(crudo);
    if (!limpia) return;
    const basica = respuestaBasica(limpia);
    if (!basica) {
      const mal = validarPregunta(limpia);
      if (mal) return setError(mal);
    }
    setError(null);
    setTexto('');
    setMensajes((m) => [...m, { id: nuevoId(), de: 'yo', texto: limpia }]);
    if (basica) {
      setMensajes((m) => [...m, { id: nuevoId(), de: 'bot', texto: basica }]);
      return;
    }
    ocupado.current = true;
    setPensando(true);
    try {
      const r = await preguntarAlAsistente(preguntaConContexto(ultimaPregunta.current, limpia));
      ultimaPregunta.current = limpia;
      if (r.estado !== 'ok') {
        const m = mensajeSinRespuesta(r.estado, ajustes?.aviso);
        setMensajes((x) => [...x, { id: nuevoId(), de: 'bot', texto: `${m.titulo}. ${m.texto}`, aviso: true }]);
      } else if (r.respuesta) {
        setMensajes((x) => [...x, { id: nuevoId(), de: 'bot', texto: r.respuesta!, fuentes: r.fuentes, automatica: true }]);
      } else {
        setMensajes((x) => [...x, { id: nuevoId(), de: 'bot', texto: 'Esto es lo más parecido que encontré en los textos cargados. Leelo y confirmalo con Secretaría Académica:', fuentes: r.fuentes }]);
      }
    } catch (e) {
      setMensajes((x) => [...x, { id: nuevoId(), de: 'bot', texto: textoError(e, 'No pude responder ahora. Probá de nuevo en un rato.'), aviso: true }]);
    } finally {
      ocupado.current = false;
      setPensando(false);
    }
  };

  const soloBienvenida = mensajes.length === 1;
  return (
    <Pantalla scroll={false} estilo={{ flex: 1, padding: 0, paddingBottom: 0 }}>
      <BarraSuperior titulo={NOMBRE_ASISTENTE} onVolver={volver} />
      <ScrollView ref={lista} style={{ flex: 1 }} contentContainerStyle={{ padding: espacio.l, gap: espacio.m }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
        {apagado && <Mensaje tipo="info" titulo="El asistente está apagado por ahora" texto={ajustes?.aviso?.trim() || 'Mientras tanto, mirá la guía de trámites o consultá en Secretaría Académica.'} />}
        {mensajes.map((m) => (
          m.de === 'yo' ? (
            <View key={m.id} style={[e.fila, { justifyContent: 'flex-end' }]}>
              <View style={[e.burbuja, e.mia]}><Text style={[e.texto, { color: colores.blanco }]} selectable>{m.texto}</Text></View>
            </View>
          ) : (
            <View key={m.id} style={{ alignItems: 'flex-start', gap: espacio.s }}>
              <View style={[e.burbuja, e.suya, m.aviso && e.aviso]}>
                <Text style={e.texto} selectable>{m.texto}</Text>
                {m.automatica && <Text style={e.nota}>Respuesta automática: puede tener errores. Confirmá lo importante en el documento oficial.</Text>}
              </View>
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
          <View style={{ alignItems: 'flex-start' }}>
            <View style={[e.burbuja, e.suya]}><Text style={[e.texto, { color: colores.textoSuave }]}>{NOMBRE_ASISTENTE} está buscando…</Text></View>
          </View>
        )}
        {soloBienvenida && !apagado && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
            {PREGUNTAS_EJEMPLO.map((p) => <Chip key={p} texto={p} elegido={false} onPress={() => enviar(p)} />)}
          </View>
        )}
        <Text style={e.privacidad}>
          Busco en los textos que cargó el CEQ y no reemplazo a Secretaría Académica. Si el CEQ conecta una IA externa para redactar, tu pregunta (sin tu nombre) se le envía: no escribas datos personales.
        </Text>
      </ScrollView>
      {!apagado && (
        <View style={e.barra}>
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
              onSubmitEditing={() => enviar()}
              blurOnSubmit={false}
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
  mia: { backgroundColor: fondos.marino, borderBottomRightRadius: 6 },
  suya: { backgroundColor: fondos.relleno, borderBottomLeftRadius: 6 },
  aviso: { backgroundColor: fondos.alertaFondo },
  texto: { fontFamily: fuentes.regular, fontSize: 15.5, lineHeight: 22, color: colores.texto },
  nota: { fontFamily: fuentes.regular, fontSize: 12.5, lineHeight: 17, color: colores.textoSuave, marginTop: espacio.s },
  fuente: { width: '100%', backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: radio.m, padding: espacio.m, gap: espacio.s },
  fuenteTitulo: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  fuenteTexto: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.texto },
  enlace: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  privacidad: { fontFamily: fuentes.regular, fontSize: 12, lineHeight: 17, color: colores.textoTenue, marginTop: espacio.s },
  barra: { paddingHorizontal: espacio.l, paddingTop: espacio.s, paddingBottom: espacio.m, backgroundColor: fondos.fondo, borderTopWidth: 1, borderTopColor: colores.lineaSuave },
  entrada: { flexDirection: 'row', alignItems: 'flex-end', gap: espacio.s },
  campo: {
    flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: fondos.superficieBlanca, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: 23,
    paddingHorizontal: espacio.l, paddingTop: 12, paddingBottom: 12, fontSize: 16, fontFamily: fuentes.regular, color: colores.texto,
  },
  enviar: { width: 46, height: 46, borderRadius: 23, backgroundColor: fondos.marino, alignItems: 'center', justifyContent: 'center' },
  error: { fontFamily: fuentes.medium, fontSize: 13, color: colores.rojo, marginBottom: espacio.xs },
}));
