import { funcionActiva } from '../lib/ajustes-app';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { conSelectorPropio } from '../lib/selector-propio';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Carnet } from '../components/Carnet';
import { BarraSuperior, Boton, Cargando, EstadoVacio, Fila, Hoja, Mensaje, Pantalla, s, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { cargarSocio } from '../datos/ceq';
import { db, MODO_DEMO } from '../datos/demo';
import { cargarMiSolicitud, renovarCodigo, subirFoto, urlFoto } from '../datos/socios';
import { usarDatos } from '../datos/usarDatos';
import { guardarCache, leerCache, sellar } from '../datos/cache';
import { contenidoQr, estadoCarnet, fechaCorta, porVencer, valeHasta } from '../lib/carnet';
import { avisoCarnet } from '../lib/textos-app';
import { supabase } from '../lib/supabase';
import { colores, espacio, fondos, radio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { textoError } from '../lib/errores';
import { useCuenta } from '../components/useCuenta';
import { abrirPantalla, volverA } from '../components/Transformacion';

const volver = () => volverA('/ceq');

/** Hora que corre en vivo: referencia visual (la validez la da el QR). */
function useHora() {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return ahora.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

/** Carnet a pantalla completa con el QR, para mostrar en la puerta o en comercios. */
export default function PantallaCarnet() {
  const miCuenta = useCuenta();
  useTema();
  const { sesion, perfil } = useSesion();
  const { datos: socio, cargando, refrescando, error, recargar, setDatos } = usarDatos(() => cargarSocio(sesion?.user.id ?? ''), [sesion?.user.id], { cache: 'carnet' });
  const [carrera, setCarrera] = useState<string | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'foto' | 'qr' | null>(null);
  const [mensaje, setMensaje] = useState<{ texto: string; tipo: 'error' | 'exito' } | null>(null);
  const [confirmarQr, setConfirmarQr] = useState(false);
  const [qrGrande, setQrGrande] = useState(false);
  const hora = useHora();

  useEffect(() => {
    if (!perfil?.carrera_id) return;
    if (MODO_DEMO) setCarrera(db.carreras.find((c) => c.id === perfil.carrera_id)?.nombre ?? null);
    else {
      // Supabase no rechaza la promesa cuando falla: devuelve `error`. Sin
      // conexión se usa el nombre guardado la última vez, así el frente no
      // sale sin carrera (N-C7). Se vuelve a pedir cuando se recarga el carnet.
      const clave = `carrera-nombre:${perfil.carrera_id}`;
      const sello = sellar();
      supabase.from('carreras').select('nombre').eq('id', perfil.carrera_id).maybeSingle().then(async ({ data, error: e }) => {
        if (!e && data?.nombre) {
          setCarrera(data.nombre);
          void guardarCache(clave, data.nombre, sello);
        } else {
          setCarrera((await leerCache<string>(clave))?.valor ?? null);
        }
      }, async () => setCarrera((await leerCache<string>(clave))?.valor ?? null));
    }
  }, [perfil?.carrera_id, socio?.id, refrescando]);

  useEffect(() => {
    let vivo = true;
    urlFoto(socio?.foto_path).then((u) => vivo && setFoto(u));
    return () => {
      vivo = false;
    };
  }, [socio?.foto_path]);

  async function elegirFoto() {
    if (!socio) return;
    setMensaje(null);
    const r = await conSelectorPropio(() => DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png'], copyToCacheDirectory: true, multiple: false }));
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 5 * 1024 * 1024) {
      setMensaje({ texto: 'La foto pesa más de 5 MB. Elegí una más liviana.', tipo: 'error' });
      return;
    }
    setOcupado('foto');
    try {
      const path = await subirFoto(miCuenta, socio, a.uri, a.mimeType);
      setDatos({ ...socio, foto_path: path });
      setMensaje({ texto: 'Listo, tu foto ya está en el carnet.', tipo: 'exito' });
    } catch (e) {
      setMensaje({ texto: textoError(e, 'No pudimos subir la foto.'), tipo: 'error' });
    } finally {
      setOcupado(null);
    }
  }

  async function nuevoQr() {
    if (!socio) return;
    setConfirmarQr(false);
    setOcupado('qr');
    try {
      const codigo = await renovarCodigo(miCuenta, socio.id);
      setDatos({ ...socio, codigo_qr: codigo });
      setMensaje({ texto: 'Tu QR es nuevo. El anterior y cualquier captura ya no sirven.', tipo: 'exito' });
    } catch (e) {
      setMensaje({ texto: textoError(e, 'No pudimos cambiar el código.'), tipo: 'error' });
    } finally {
      setOcupado(null);
    }
  }

  const estado = socio ? estadoCarnet(socio) : null;

  return (
    <Pantalla>
      <BarraSuperior titulo="Carnet de socio" onVolver={volver} />
      {cargando && !socio ? (
        <Cargando />
      ) : socio ? (
        <>
          <Carnet socio={socio} carrera={carrera} foto={foto} cara="frente" />
          <View style={{ height: espacio.m }} />
          <Carnet socio={socio} carrera={carrera} cara="dorso" onQr={() => setQrGrande(true)} />
          {estado === 'vigente' && <Text style={[s.filaDetalle, { textAlign: 'center', marginTop: espacio.s }]}>Tocá el código QR para verlo más grande.</Text>}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: espacio.m }} accessibilityLabel={`Hora actual ${hora}`}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: estado === 'vigente' ? fondos.celesteMarca : fondos.rojo }} />
            <Text style={[s.filaDetalle, { fontVariant: ['tabular-nums'] }]}>En vivo: {hora}</Text>
          </View>

          {estado === 'vencido' && <Renovacion uid={sesion?.user.id ?? ''} />}
          {estado === 'vigente' && porVencer(socio) && <Renovacion uid={sesion?.user.id ?? ''} hasta={valeHasta(socio)!} />}
          {estado === 'inactivo' && <Mensaje texto="El CEQ dio de baja este carnet. Consultá en la sede." />}
          <Mensaje texto={mensaje?.texto ?? null} tipo={mensaje?.tipo} />

          <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.l, paddingHorizontal: espacio.s }}>
            <Ionicons name="sunny-outline" size={18} color={colores.textoSuave} />
            <Text style={[s.filaDetalle, { flex: 1 }]}>Subí el brillo para que lean mejor el código. La hora en vivo es una referencia a la vista; la validez se comprueba leyendo el QR, que consulta el estado del carnet en el CEQ.</Text>
          </View>

          <Tarjeta estilo={{ paddingVertical: espacio.xs, marginTop: espacio.l }}>
            <Fila
              icono="camera-outline"
              titulo={socio.foto_path ? 'Cambiar la foto' : 'Agregar tu foto'}
              detalle={ocupado === 'foto' ? 'Subiendo…' : 'Una foto de frente, como la de la cédula'}
              onPress={ocupado ? undefined : elegirFoto}
            />
            <Fila
              icono="refresh-outline"
              titulo="Cambiar el código QR"
              detalle={ocupado === 'qr' ? 'Cambiando…' : 'Si alguien sacó una foto de tu QR'}
              onPress={ocupado ? undefined : () => setConfirmarQr(true)}
              ultima
            />
          </Tarjeta>

          <Hoja visible={qrGrande} titulo="Código QR" onCerrar={() => setQrGrande(false)}>
            <View style={{ alignItems: 'center', paddingVertical: espacio.m }}>
              <View style={{ backgroundColor: '#FFFFFF', padding: espacio.l, borderRadius: radio.l, opacity: estado === 'vigente' ? 1 : 0.35 }}>
                <QRCode value={contenidoQr(socio.codigo_qr)} size={240} color="#093F73" backgroundColor="#FFFFFF" />
              </View>
            </View>
            <Text style={[s.filaDetalle, { textAlign: 'center' }]}>Subí el brillo para que lean mejor el código.</Text>
          </Hoja>

          <Hoja visible={confirmarQr} titulo="¿Cambiar el código QR?" onCerrar={() => setConfirmarQr(false)}>
            <Text style={[s.filaDetalle, { marginBottom: espacio.l }]}>
              Se genera un código nuevo. El anterior deja de servir, también en las capturas que se hayan hecho.
            </Text>
            <Boton texto="Sí, cambiar el código" icono="refresh" onPress={nuevoQr} />
            <Boton texto="Cancelar" variante="fantasma" onPress={() => setConfirmarQr(false)} />
          </Hoja>
        </>
      ) : error ? (
        <EstadoVacio icono="card-outline" titulo="No pudimos cargar tu carnet" texto={error} accion={{ texto: 'Reintentar', onPress: recargar, cargando: refrescando }} />
      ) : (
        <SinCarnet uid={sesion?.user.id ?? ''} />
      )}
    </Pantalla>
  );
}

/** Carnet vencido, o que vale solo hasta que empiecen las clases (`hasta`): validar el renovado, o ver que ya está en revisión. */
function Renovacion({ uid, hasta }: { uid: string; hasta?: string }) {
  const situacion = hasta ? `Tu carnet vale hasta el ${fechaCorta(hasta)}` : 'Tu carnet venció';
  const { datos: sol, cargando, refrescando, error, recargar } = usarDatos(() => cargarMiSolicitud(uid), [uid]);
  // Sin saber si ya mandó la foto, no se ofrece mandarla de nuevo (reenviar reemplaza la pendiente).
  if (cargando && !sol) return <Cargando />;
  if (error && !sol) return <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos ver tu solicitud" texto={error} accion={{ texto: 'Reintentar', onPress: recargar, cargando: refrescando }} />;
  if (sol?.estado === 'pendiente') {
    return <Mensaje tipo="info" texto={`${situacion} y el CEQ está revisando la foto del renovado. Cuando lo aprueben, se actualiza solo.`} />;
  }
  return (
    <>
      <Mensaje tipo={hasta ? 'info' : undefined} texto={sol?.estado === 'rechazada' ? `${situacion} y el CEQ no pudo validar el renovado${sol.motivo ? `: ${sol.motivo}` : '.'}` : `${situacion}. Si ya lo renovaste en la sede, validá el carnet nuevo con una foto.`} />
      <Boton texto="Validar mi carnet renovado" icono="camera" variante="secundario" onPress={() => abrirPantalla('/carnet-validar')} />
    </>
  );
}

/**
 * Para quien todavía no tiene carnet digital: explica que tiene costo y
 * deja validar el carnet físico con una foto (o muestra cómo va).
 */
export function SinCarnet({ uid }: { uid: string }) {
  const { datos: sol, cargando, refrescando, error, recargar } = usarDatos(() => cargarMiSolicitud(uid), [uid]);
  // Sin saber si ya mandó la foto, no se dice "Todavía no tenés carnet" ni se ofrece mandarla otra vez.
  if (cargando && !sol) return <Cargando />;
  if (error && !sol) return <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos ver tu solicitud" texto={error} accion={{ texto: 'Reintentar', onPress: recargar, cargando: refrescando }} />;

  if (sol?.estado === 'pendiente') {
    return (
      <>
        <EstadoVacio icono="hourglass-outline" titulo="Tu carnet está en revisión" texto="El CEQ está revisando la foto de tu carnet. Cuando lo aprueben, el carnet digital aparece acá solo." />
        <Boton texto="Volver a enviar la foto" variante="fantasma" icono="camera-outline" onPress={() => abrirPantalla('/carnet-validar')} />
      </>
    );
  }

  return (
    <>
      <EstadoVacio icono="card-outline" titulo="Todavía no tenés carnet digital" texto={avisoCarnet()} />
      {sol?.estado === 'rechazada' && (
        <Mensaje texto={`El CEQ no pudo validar tu carnet${sol.motivo ? `: ${sol.motivo}` : '.'} Podés enviarlo de nuevo.`} />
      )}
      <Boton texto="Ya tengo el carnet físico: validarlo" icono="camera" onPress={() => abrirPantalla('/carnet-validar')} />
      <Tarjeta estilo={{ marginTop: espacio.l }}>
        <Text style={s.filaTitulo}>¿Todavía no lo tenés?</Text>
        {[
          'Pasá por la sede del CEQ en el horario de atención. Si no sabés dónde queda o cuándo atienden, preguntale al CEQ con el botón de abajo.',
          'Pagá la cuota de socio (consultá el monto vigente en la sede) y llevá tu cédula.',
        ].map((t, i) => (
          <View key={t} style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.s }}>
            <Text style={[s.filaDetalle, { color: colores.marino, fontWeight: '700' }]}>{i + 1}.</Text>
            <Text style={[s.filaDetalle, { flex: 1 }]}>{t}</Text>
          </View>
        ))}
        {funcionActiva('sugerencias') && <Boton texto="Preguntar al CEQ" variante="fantasma" compacto icono="chatbubbles-outline" onPress={() => router.navigate({ pathname: '/ceq', params: { sugerir: '1' } })} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />}
      </Tarjeta>
    </>
  );
}
