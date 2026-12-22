import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Boton, BarraSuperior, Campo, Chip, Fila, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../components/ui';
import { cargarAjustesAsistente, preguntarAlAsistente } from '../datos/asistente';
import { usarDatos } from '../datos/usarDatos';
import { MAX_PREGUNTA, mensajeSinRespuesta, PREGUNTAS_EJEMPLO, validarPregunta, limpiarPregunta, type RespuestaAsistente } from '../lib/asistente';
import { textoError } from '../lib/errores';
import { colores, espacio } from '../tema';
import { useTema } from '../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/ceq'));

export default function Asistente() {
  useTema();
  const { datos: ajustes } = usarDatos(() => cargarAjustesAsistente().catch(() => null), []);
  const [pregunta, setPregunta] = useState('');
  const [enviada, setEnviada] = useState('');
  const [respuesta, setRespuesta] = useState<RespuestaAsistente | null>(null);
  const [preguntando, setPreguntando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preguntar = async (texto = pregunta) => {
    const limpia = limpiarPregunta(texto);
    const mal = validarPregunta(limpia);
    if (mal) return setError(mal);
    setError(null);
    setPreguntando(true);
    setRespuesta(null);
    setEnviada(limpia);
    try {
      setRespuesta(await preguntarAlAsistente(limpia));
    } catch (e) {
      setError(textoError(e, 'No pudimos responder ahora. Probá de nuevo en un rato.'));
    } finally {
      setPreguntando(false);
    }
  };

  const apagado = ajustes != null && !ajustes.activo;
  const sinRespuesta = respuesta && respuesta.estado !== 'ok' ? mensajeSinRespuesta(respuesta.estado, ajustes?.aviso) : null;

  return (
    <Pantalla>
      <BarraSuperior titulo="Preguntale al reglamento" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Respondo con los reglamentos y la guía de trámites que cargó el CEQ, y te muestro de dónde sale cada dato. No reemplazo a Secretaría Académica: ante la duda, confirmalo ahí.
      </Text>
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Para redactar la respuesta, tu pregunta (sin tu nombre) se envía a un servicio externo de inteligencia artificial, que puede conservarla. Por eso no escribas datos personales.
      </Text>

      {apagado ? (
        <Mensaje tipo="info" titulo="El asistente está apagado por ahora" texto={ajustes?.aviso?.trim() || 'Mientras tanto, mirá la guía de trámites o consultá en Secretaría Académica.'} />
      ) : (
        <>
          <Campo
            etiqueta="Tu pregunta"
            value={pregunta}
            onChangeText={(t) => { setPregunta(t); setError(null); }}
            placeholder="Ej.: ¿Cuántas veces puedo faltar a un parcial?"
            multiline
            maxLength={MAX_PREGUNTA}
            editable={!preguntando}
            ayuda="Sin datos personales: ni cédula, ni notas, ni teléfono."
          />
          <Boton texto="Preguntar" icono="send-outline" onPress={() => preguntar()} cargando={preguntando} deshabilitado={!pregunta.trim()} />
          <Mensaje texto={error} />
          {!respuesta && !preguntando && (
            <>
              <Seccion>Algunas preguntas para empezar</Seccion>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
                {PREGUNTAS_EJEMPLO.map((p) => <Chip key={p} texto={p} elegido={false} onPress={() => { setPregunta(p); preguntar(p); }} />)}
              </View>
            </>
          )}
        </>
      )}

      {sinRespuesta && <View style={{ marginTop: espacio.m }}><Mensaje tipo="info" titulo={sinRespuesta.titulo} texto={sinRespuesta.texto} /></View>}

      {respuesta?.estado === 'ok' && (
        <>
          <Seccion>Respuesta</Seccion>
          {respuesta.respuesta ? (
            <Tarjeta>
              <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>{enviada}</Text>
              <Text style={[s.filaTitulo, { color: colores.marino, lineHeight: 22 }]} selectable>{respuesta.respuesta}</Text>
              <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>
                Respuesta automática: puede tener errores. Los números entre corchetes remiten a las fuentes de abajo; confirmá lo importante en el documento oficial.
              </Text>
            </Tarjeta>
          ) : (
            <Mensaje tipo="info" titulo="Por ahora no puedo redactar una respuesta" texto="Estos pasajes de los reglamentos son lo más parecido a tu pregunta. Leelos y confirmalo con Secretaría Académica." />
          )}
          <Seccion>{respuesta.fuentes.length === 1 ? 'Fuente' : 'Fuentes'}</Seccion>
          {respuesta.fuentes.map((f, i) => (
            <Tarjeta key={`${f.n}-${i}`} estilo={{ marginBottom: espacio.m }}>
              <Text style={[s.filaTitulo, { color: colores.marino }]}>{`[${f.n || i + 1}] ${f.titulo}`}</Text>
              <Text style={[s.filaDetalle, { marginTop: espacio.s, lineHeight: 20 }]} selectable>{f.texto}</Text>
              {f.url ? (
                <View style={{ marginTop: espacio.s }}>
                  <Fila icono="open-outline" titulo="Abrir el documento oficial" onPress={() => WebBrowser.openBrowserAsync(f.url!)} ultima />
                </View>
              ) : null}
            </Tarjeta>
          ))}
        </>
      )}
      <View style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
