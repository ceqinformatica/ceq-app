import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Carnet } from '../../components/Carnet';
import { ContactosCeq } from '../../components/ContactosCeq';
import { avisoCarnet } from '../../lib/textos-app';
import type { ComponentProps } from 'react';
import { funcionActiva, funcionesOrdenadas, textoApp, type IdFuncion } from '../../lib/ajustes-app';
import { BarraProgreso } from '../../components/graficos';
import { Boton, BotonIcono, CabeceraMarca, Campo, Chip, EstadoVacio, Esqueleto, Fila, Hoja, IconoFila, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { useSesion } from '../../context/SesionProvider';
import { cargarAvisos, cargarEncuestas, cargarMisSugerencias, haceCuanto, cargarSocio, enviarSugerencia, votar, type EncuestaConResultados } from '../../datos/ceq';
import { detalleSugerencias, respondidas, respuestaVisible, TEXTO_ESTADO_SUGERENCIA } from '../../lib/sugerencias';
import type { SugerenciaDb } from '../../lib/tipos-db';
import { leerCache } from '../../datos/cache';
import { cargarTramites } from '../../datos/tramites';
import { usarDatos } from '../../datos/usarDatos';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, sombras } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';
import { useCuenta } from '../../components/useCuenta';
import { abrirPantalla } from '../../components/Transformacion';
import { Nombre, Tocable } from '../../components/toque';
import { WEB_ESTUDIANTES } from '../../lib/version-web';

/** Los más consultados: se muestran primero en la pestaña "Más". */
const TRAMITES_DESTACADOS = ['inscripcion-finales', 'certificado-estudios', 'constancia-general', 'matriculacion'];

/** Filas de servicios de la pestaña; el CEQ puede ocultar cada una desde el panel (Personalizar la app). */
const SERVICIOS = [
  { id: 'asistente', icono: 'sparkles-outline', titulo: 'Preguntale a Curie', detalle: 'El asistente: reglamentos, trámites, homologaciones y tu agenda, con la fuente', ruta: '/asistente' },
  { id: 'finales_fechas', icono: 'school-outline', titulo: 'Fechas de finales', detalle: 'Cuándo rendís cada materia, según el horario oficial', ruta: '/finales-fechas' },
  { id: 'homologaciones', icono: 'swap-horizontal-outline', titulo: 'Materias homologables', detalle: 'Homologación entre planes y convalidación de otra facultad', ruta: '/homologaciones' },
  { id: 'calendario', icono: 'calendar-outline', titulo: 'Calendario académico', detalle: 'Inscripciones, finales, aranceles y feriados de la FCQ', ruta: '/calendario' },
] as const satisfies readonly { id: IdFuncion; icono: ComponentProps<typeof Fila>['icono']; titulo: string; detalle: string; ruta: string }[];

async function cargar(uid: string) {
  const [avisos, todos, encuestas] = await Promise.all([cargarAvisos(3), cargarTramites(), cargarEncuestas(uid)]);
  const destacados = TRAMITES_DESTACADOS.map((c) => todos.find((t) => t.clave === c)).filter((t) => t != null);
  const tramites = (destacados.length ? destacados : todos).slice(0, 4);
  return { avisos, tramites, totalTramites: todos.length, encuestas };
}

/**
 * El carnet va aparte: si fallan los avisos o las encuestas no tiene que
 * decir "Todavía no tenés carnet". Envuelto en un objeto para distinguir
 * "no tiene carnet" (socio null) de "todavía no se pudo consultar".
 */
const cargarCarnet = (uid: string) => cargarSocio(uid).then((socio) => ({ socio }));

export default function Ceq() {
  useTema();
  const { sesion, perfil } = useSesion();
  const uid = sesion?.user.id ?? '';
  const { datos, cargando, error, refrescando, recargar: recargarResto, setDatos, sinConexion } = usarDatos(() => cargar(uid), [uid], { cache: 'ceq' });
  const carnet = usarDatos(() => cargarCarnet(uid), [uid], {
    cache: 'ceq-carnet',
    // La primera vez acá sin señal: el que guardó la pantalla del carnet.
    respaldo: async () => {
      const g = await leerCache<Awaited<ReturnType<typeof cargarSocio>>>('carnet');
      return g && { valor: { socio: g.valor }, guardado: g.guardado };
    },
  });
  const misSugerencias = usarDatos(() => cargarMisSugerencias(uid), [uid], { cache: 'ceq-mis-sugerencias' });
  const recargar = () => {
    carnet.recargar();
    misSugerencias.recargar();
    recargarResto();
  };
  const servicios = funcionesOrdenadas().flatMap((id) => SERVICIOS.filter((f) => f.id === id && funcionActiva(f.id)));
  const [sugerir, setSugerir] = useState(false);
  const [verMias, setVerMias] = useState(false);
  const mias = misSugerencias.datos ?? [];
  // Desde Trámites se llega con el formulario de sugerencias ya abierto.
  const { sugerir: pedirSugerir } = useLocalSearchParams<{ sugerir?: string }>();
  useEffect(() => {
    if (pedirSugerir) {
      if (funcionActiva('sugerencias')) setSugerir(true);
      router.setParams({ sugerir: undefined });
    }
  }, [pedirSugerir]);

  return (
    <Pantalla
      cabecera={<CabeceraMarca titulo={textoApp('ceq.titulo')} sub={textoApp('ceq.subtitulo')} derecha={<BotonIcono icono="megaphone-outline" etiqueta="Ver avisos" plano onPress={() => abrirPantalla('/avisos')} />} sinConexion={sinConexion && datos ? error : null} />}
      refrescando={refrescando}
      onRefrescar={recargar}
    >
      <View style={{ marginTop: -espacio.xl }}>
        {carnet.cargando && !carnet.datos ? (
          <Tarjeta><Esqueleto alto={200} /></Tarjeta>
        ) : carnet.datos?.socio ? (
          <Tocable onPress={() => abrirPantalla('/carnet')} accessibilityRole="button" accessibilityHint="Abre el carnet con el código QR">
            <Carnet socio={carnet.datos.socio} />
          </Tocable>
        ) : !carnet.datos ? (
          <Tarjeta>
            <Text style={s.filaTitulo}>No pudimos consultar tu carnet</Text>
            {carnet.error ? <Text style={s.filaDetalle}>{carnet.error}</Text> : null}
            <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" onPress={() => carnet.recargar()} estilo={{ marginTop: espacio.s }} />
          </Tarjeta>
        ) : (
          <Tarjeta onPress={() => abrirPantalla('/carnet')} etiqueta="Cómo obtener el carnet de socio">
            <View style={{ flexDirection: 'row', gap: espacio.m, alignItems: 'center' }}>
              <IconoFila icono="card-outline" />
              <View style={{ flex: 1 }}>
                <Nombre style={s.filaTitulo}>Todavía no tenés carnet</Nombre>
                <Text style={s.filaDetalle}>{avisoCarnet()}</Text>
              </View>
            </View>
          </Tarjeta>
        )}
      </View>

      {/* También mientras carga o si no se pudo consultar: el carnet puede estar guardado en el celular. */}
      {(!carnet.datos || carnet.datos.socio) && <Boton variante="suave" texto="Mostrar mi código QR" icono="qr-code-outline" onPress={()=>abrirPantalla('/carnet')} />}
      {error && !datos && <Mensaje texto={error} />}

      {perfil?.rol === 'admin' && !WEB_ESTUDIANTES && (
        <Tarjeta variante="marino" onPress={() => abrirPantalla('/admin')} etiqueta="Abrir el panel del CEQ" estilo={{ marginTop: espacio.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m }}>
            <Ionicons name="construct" size={22} color={colores.blanco} />
            <View style={{ flex: 1 }}>
              <Nombre style={[s.filaTitulo, { color: colores.blanco }]}>Panel del CEQ</Nombre>
              <Text style={[s.filaDetalle, { color: colores.blanco }]}>Publicar avisos y enviar notificaciones</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colores.blanco} />
          </View>
        </Tarjeta>
      )}

      <Seccion>{textoApp('ceq.servicios')}</Seccion>
      <View style={est.accesos}>
        <Acceso icono="megaphone" texto="Avisos" onPress={() => abrirPantalla('/avisos')} />
        {funcionActiva('tramites') && <Acceso icono="document-text" texto="Trámites" onPress={() => abrirPantalla('/tramites')} />}
        {funcionActiva('sugerencias') && <Acceso icono="chatbubble-ellipses" texto="Sugerencias" onPress={() => setSugerir(true)} />}
        {/* El carnet ya está grande arriba: acá no se repite. */}
        {funcionActiva('tutorias') && <Acceso icono="school" texto="Tutorías" onPress={() => abrirPantalla('/tutorias')} />}
      </View>
      {servicios.length > 0 && (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {servicios.map((f, i) => (
            <Fila key={f.id} icono={f.icono} titulo={f.titulo} detalle={f.detalle} onPress={() => abrirPantalla(f.ruta)} ultima={i === servicios.length - 1} />
          ))}
        </Tarjeta>
      )}

      <Seccion icono="newspaper-outline" accion={{ texto: 'Ver todos', onPress: () => abrirPantalla('/avisos') }}>{textoApp('ceq.avisos')}</Seccion>
      {cargando && !datos ? (
        <Tarjeta><Esqueleto alto={14} ancho="70%" /><Esqueleto alto={12} estilo={{ marginTop: 10 }} /></Tarjeta>
      ) : datos?.avisos.length ? (
        datos.avisos.map((a) => (
          <Tarjeta key={a.id} onPress={() => abrirPantalla(`/aviso/${a.id}`)} etiqueta={a.titulo}>
            <Text style={est.avisoFecha}>{haceCuanto(a.publicar_en ?? a.created_at)}</Text>
            <Nombre style={[s.filaTitulo, { fontSize: 16, color: colores.marino }]}>{a.titulo}</Nombre>
            <Text style={[s.filaDetalle, { marginTop: 4 }]} numberOfLines={2}>{a.cuerpo}</Text>
          </Tarjeta>
        ))
      ) : (
        <Tarjeta><EstadoVacio icono="megaphone-outline" titulo="Sin avisos por ahora" /></Tarjeta>
      )}

      {datos?.encuestas.map((e) => (
        <Encuesta key={e.id} encuesta={e} onVotado={(nueva) => setDatos({ ...datos, encuestas: datos.encuestas.map((x) => (x.id === nueva.id ? nueva : x)) })} />
      ))}

      {funcionActiva('tramites') && !!datos?.tramites.length && (
        <>
          <Seccion icono="document-text-outline" accion={{ texto: `Ver los ${datos.totalTramites}`, onPress: () => abrirPantalla('/tramites') }}>{textoApp('ceq.tramites')}</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {datos.tramites.map((t, i) => (
              <Fila key={t.id} icono="document-text-outline" titulo={t.nombre} detalle={t.descripcion ?? undefined} onPress={() => abrirPantalla(`/tramite/${t.id}`)} ultima={i === datos.tramites.length - 1} />
            ))}
          </Tarjeta>
        </>
      )}

      {funcionActiva('sugerencias') && (
      <Tarjeta variante="celeste" onPress={() => setSugerir(true)} etiqueta="Enviar una sugerencia" estilo={{ marginTop: espacio.m }}>
        <View style={{ flexDirection: 'row', gap: espacio.m, alignItems: 'center' }}>
          <IconoFila icono="chatbubble-ellipses-outline" fondo={fondos.superficieBlanca} />
          <View style={{ flex: 1 }}>
            <Text style={[s.filaTitulo, { color: colores.marino }]}>¿Qué podemos mejorar?</Text>
            <Text style={s.filaDetalle}>{detalleSugerencias(mias)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colores.marino} />
        </View>
      </Tarjeta>
      )}
      {mias.length > 0 && (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          <Fila
            icono="chatbubbles-outline"
            titulo="Mis sugerencias"
            detalle={respondidas(mias) ? `${respondidas(mias)} con respuesta del CEQ` : `${mias.length} enviada${mias.length === 1 ? '' : 's'}`}
            onPress={() => setVerMias(true)}
            ultima
          />
        </Tarjeta>
      )}

      <ContactosCeq />

      <FormSugerencia visible={sugerir} onCerrar={() => setSugerir(false)} onEnviada={misSugerencias.recargar} />
      <HojaMisSugerencias visible={verMias} lista={mias} onCerrar={() => setVerMias(false)} />
    </Pantalla>
  );
}

function Acceso({ icono, texto, onPress, deshabilitado }: { icono: 'megaphone' | 'document-text' | 'chatbubble-ellipses' | 'school'; texto: string; onPress: () => void; deshabilitado?: boolean }) {
  return (
    <Tocable onPress={onPress} disabled={deshabilitado} accessibilityRole="button" accessibilityLabel={texto} style={({ pressed }) => [est.acceso, pressed && { opacity: 0.8 }, deshabilitado && { opacity: 0.45 }]}>
      <View style={est.accesoIcono}><Ionicons name={icono} size={22} color={colores.marino} /></View>
      <Nombre style={est.accesoTexto} numberOfLines={1} adjustsFontSizeToFit>{texto}</Nombre>
    </Tocable>
  );
}

function Encuesta({ encuesta, onVotado }: { encuesta: EncuestaConResultados; onVotado: (e: EncuestaConResultados) => void }) {
  const miCuenta = useCuenta();
  const [elegida, setElegida] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Encuesta privada: después de votar no se muestran porcentajes, solo la
  // confirmación (la base tampoco manda los votos).
  const privada = encuesta.resultados_publicos === false;
  const mostrarResultados = encuesta.yaVote && !privada;

  const enviar = async () => {
    if (!elegida) return;
    setEnviando(true);
    setError(null);
    try {
      await votar(miCuenta, encuesta.id, elegida);
      onVotado({ ...encuesta, yaVote: true, total: encuesta.total + 1, opciones: encuesta.opciones.map((o) => (o.id === elegida ? { ...o, votos: o.votos + 1 } : o)) });
    } catch (e) {
      setError(textoError(e, 'No se pudo votar.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Seccion>{textoApp('ceq.encuesta')}</Seccion>
      <Tarjeta>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: espacio.s }}>
          <Ionicons name="shield-checkmark" size={14} color={colores.verde} />
          <Text style={[s.filaDetalle, { color: colores.verde, fontFamily: fuentes.medium }]}>Anónima: nadie sabe qué votaste</Text>
        </View>
        <Text style={[s.filaTitulo, { fontSize: 16, color: colores.marino, marginBottom: espacio.m }]}>{encuesta.pregunta}</Text>
        {encuesta.yaVote && privada ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.s }}>
            <Ionicons name="checkmark-circle" size={20} color={colores.verde} />
            <Text style={[s.cuerpo, { flex: 1 }]}>Gracias por votar. Los resultados de esta encuesta son privados: solo los ve el CEQ.</Text>
          </View>
        ) : null}
        {encuesta.yaVote && privada ? null : encuesta.opciones.map((o) => {
          const porc = encuesta.total ? Math.round((o.votos / encuesta.total) * 100) : 0;
          if (mostrarResultados) {
            return (
              <View key={o.id} style={{ marginBottom: espacio.m }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text style={s.cuerpo}>{o.texto}</Text>
                  <Text style={[s.cuerpo, { fontFamily: fuentes.semibold, color: colores.marino }]}>{porc} %</Text>
                </View>
                <BarraProgreso valor={porc} fondo={fondos.lineaSuave} />
              </View>
            );
          }
          const activo = elegida === o.id;
          return (
            <Pressable key={o.id} onPress={() => setElegida(o.id)} accessibilityRole="radio" accessibilityState={{ checked: activo }} style={[est.opcion, activo && { borderColor: colores.marino, backgroundColor: fondos.tarjeta }]}>
              <View style={[s.radio, activo && { borderColor: colores.marino }]}>{activo && <View style={s.radioPunto} />}</View>
              <Text style={[s.cuerpo, { flex: 1 }]}>{o.texto}</Text>
            </Pressable>
          );
        })}
        {mostrarResultados ? (
          <Text style={s.filaDetalle}>{encuesta.total} {encuesta.total === 1 ? 'voto' : 'votos'}. Ya votaste</Text>
        ) : encuesta.yaVote ? null : (
          <>
            {privada && <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Los resultados son privados: solo los ve el CEQ.</Text>}
            <Boton texto="Votar" onPress={enviar} cargando={enviando} deshabilitado={!elegida} />
          </>
        )}
        <Mensaje texto={error} />
      </Tarjeta>
    </>
  );
}

const CATEGORIAS = ['Académico', 'Infraestructura', 'Eventos', 'La app', 'Otro'];

/** Las sugerencias que mandó, con su estado y, si la hay, la respuesta del CEQ. */
function HojaMisSugerencias({ visible, lista, onCerrar }: { visible: boolean; lista: SugerenciaDb[]; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} titulo="Mis sugerencias" onCerrar={onCerrar}>
      {lista.map((x) => (
        <Tarjeta key={x.id} estilo={{ marginBottom: espacio.s }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.xs }}>
            <Text style={[est.avisoFecha, { flex: 1, marginBottom: 0 }]}>{[x.categoria, haceCuanto(x.created_at)].filter(Boolean).join(' - ')}</Text>
            <Insignia texto={TEXTO_ESTADO_SUGERENCIA[x.estado]} color={x.estado === 'respondida' ? colores.verde : colores.marino} fondo={x.estado === 'respondida' ? fondos.verdeFondo : fondos.tarjeta} />
          </View>
          <Text style={s.cuerpo}>{x.texto}</Text>
          {respuestaVisible(x) ? (
            <View style={{ marginTop: espacio.s, paddingTop: espacio.s, borderTopWidth: 1, borderTopColor: colores.lineaSuave }}>
              <Text style={[s.etiqueta, { marginBottom: 2 }]}>Respuesta del CEQ</Text>
              <Text style={s.cuerpo} selectable>{respuestaVisible(x)}</Text>
            </View>
          ) : null}
        </Tarjeta>
      ))}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

function FormSugerencia({ visible, onCerrar, onEnviada }: { visible: boolean; onCerrar: () => void; onEnviada?: () => void }) {
  const miCuenta = useCuenta();
  const [categoria, setCategoria] = useState(CATEGORIAS[0]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [estado, setEstado] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);

  const enviar = async () => {
    setEnviando(true);
    setEstado(null);
    try {
      await enviarSugerencia(miCuenta, categoria, texto.trim());
      setTexto('');
      setEstado({ tipo: 'exito', texto: '¡Gracias! El CEQ recibió tu sugerencia. La respuesta te va a aparecer en "Mis sugerencias".' });
      onEnviada?.();
    } catch (e) {
      setEstado({ tipo: 'error', texto: textoError(e, 'No se pudo enviar.') });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Hoja visible={visible} titulo="Sugerencia al CEQ" onCerrar={() => { setEstado(null); onCerrar(); }}>
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Tema</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {CATEGORIAS.map((c) => <Chip key={c} texto={c} elegido={c === categoria} onPress={() => setCategoria(c)} />)}
      </View>
      <Campo etiqueta="Contanos" value={texto} onChangeText={setTexto} multiline maxLength={2000} placeholder="Escribí tu idea, reclamo, propuesta o consulta" />
      <Mensaje texto={estado?.texto ?? null} tipo={estado?.tipo} />
      <Boton texto="Enviar" icono="send" onPress={enviar} cargando={enviando} deshabilitado={texto.trim().length < 3} />
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

const est = crearEstilos(() => ({
  accesos: { flexDirection: 'row', flexWrap:'wrap', gap: 10, marginBottom: espacio.l },
  acceso: { flexGrow:1,flexBasis:'46%',flexDirection:'row',alignItems:'center',gap:8,backgroundColor:fondos.superficieBlanca,borderRadius:18,padding:12,...sombras.suave },
  accesoIcono: {width:36,height:36,borderRadius:12,backgroundColor:fondos.tarjeta,alignItems:'center',justifyContent:'center'},
  accesoTexto: {flexShrink:1, fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto },
  avisoFecha: { fontFamily: fuentes.semibold, fontSize: 11, color: colores.azul, letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase' },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, borderWidth: 1, borderColor: colores.lineaSuave, borderRadius: radio.m, padding: espacio.m, marginBottom: espacio.s },
}));
