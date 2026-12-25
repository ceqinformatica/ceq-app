/**
 * Hoja para reportar una respuesta de Curie: el motivo, un comentario opcional y, a la vista, el texto exacto
 * que se manda. Le llega al CEQ con las sugerencias. Si falla, queda lo escrito y se puede volver a enviar.
 */
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Boton, Campo, Chip, Hoja, Mensaje, s } from './ui';
import { nuevoId } from '../datos/academico';
import { enviarSugerencia } from '../datos/ceq';
import { textoError } from '../lib/errores';
import { conLimite } from '../lib/reintento';
import { CATEGORIA_REPORTE, MAX_COMENTARIO_REPORTE, MOTIVOS_REPORTE, partesReporte, textoReporte, type MotivoReporte } from '../lib/reporte-curie';
import { crearEstilos, espacio, fondos, radio } from '../tema';

export function HojaReporteCurie({ visible, pregunta, respuesta, onCerrar, onEnviado }: {
  visible: boolean; pregunta: string | null;
  /** null: usó los datos académicos de la persona y no se manda. */
  respuesta: string | null;
  onCerrar: () => void; onEnviado: () => void;
}) {
  const [motivo, setMotivo] = useState<MotivoReporte | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const ocupado = useRef(false);
  /** Si se cortó la espera pero el reporte había llegado, reintentar el mismo texto no lo guarda dos veces. */
  const intento = useRef<{ texto: string; id: string } | null>(null);
  const aLaVista = partesReporte({ motivo: motivo ?? MOTIVOS_REPORTE[0], comentario, pregunta, respuesta }).filter((p) => p.clave === 'pregunta' || p.clave === 'respuesta');

  const enviar = async () => {
    if (!motivo || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setError(null);
    try {
      const texto = textoReporte({ motivo, comentario, pregunta, respuesta });
      if (intento.current?.texto !== texto) intento.current = { texto, id: nuevoId() };
      await conLimite(enviarSugerencia(CATEGORIA_REPORTE, texto, intento.current.id), 20000);
      setEnviado(true);
      onEnviado();
    } catch (e) {
      setError(textoError(e, 'No se pudo enviar. Probá de nuevo.'));
    } finally {
      ocupado.current = false;
      setEnviando(false);
    }
  };

  return (
    <Hoja
      visible={visible}
      titulo="Reportar respuesta"
      onCerrar={onCerrar}
      pie={enviado ? <Boton texto="Listo" onPress={onCerrar} /> : (
        <>
          <Mensaje texto={error} />
          <Text style={[s.filaDetalle, { textAlign: 'center', marginBottom: espacio.xs }]}>Lo lee el CEQ, que puede ver quién lo mandó.</Text>
          <Boton texto="Enviar reporte" icono="send" onPress={enviar} cargando={enviando} deshabilitado={!motivo} />
        </>
      )}
    >
      {enviado ? (
        <Mensaje tipo="exito" titulo="Gracias, el CEQ recibió tu reporte" texto={'Si te responde, lo vas a ver en la pestaña "Más", en "Mis sugerencias".'} />
      ) : (
        <>
          <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>¿Qué pasó con esta respuesta?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.l }}>
            {MOTIVOS_REPORTE.map((m) => <Chip key={m} texto={m} elegido={m === motivo} onPress={() => { setMotivo(m); setError(null); }} />)}
          </View>
          <Campo
            etiqueta="Comentario (opcional)" value={comentario} onChangeText={setComentario} multiline maxLength={MAX_COMENTARIO_REPORTE}
            placeholder="Contanos qué está mal" editable={!enviando}
            ayuda={respuesta == null ? 'Esta respuesta usó tus materias o tus notas, así que no se manda. Contanos acá qué decía.' : undefined}
          />
          {aLaVista.length > 0 && (
            <>
              <Text style={s.etiqueta}>También se envía</Text>
              <View style={e.vista}>
                {aLaVista.map((p) => (
                  <View key={p.clave} accessible>
                    <Text style={s.etiqueta}>{p.clave === 'pregunta' ? 'Tu pregunta' : p.titulo}</Text>
                    <Text style={s.cuerpo}>{p.texto}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </Hoja>
  );
}

const e = crearEstilos(() => ({
  vista: { backgroundColor: fondos.relleno, borderRadius: radio.l, padding: espacio.l, gap: espacio.m },
}));
