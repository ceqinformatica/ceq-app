import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, EstadoVacio, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cambiarRol, cargarAdminsOriginales, cargarEstudiantes, cargarInvitacionesAdmin, invitarAdmin, reenviarInvitacionAdmin, revocarInvitacionAdmin } from '../../datos/admin';
import { usarDatos } from '../../datos/usarDatos';
import { useSesion } from '../../context/SesionProvider';
import { confirmarAccion } from '../../lib/confirmar';
import { textoError } from '../../lib/errores';
import { estadoVisible, motivoSinReenvio, problemaCorreo, TEXTO_CORREO, TEXTO_ESTADO, textoParaCompartir, textoVencimiento } from '../../lib/invitaciones-admin';
import type { EstudianteRegistrado, InvitacionAdmin } from '../../lib/tipos-db';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
const nombreDe = (e: EstudianteRegistrado) => e.nombre?.trim() || e.correo || 'Sin nombre';

async function cargar() {
  const [invitaciones, cuentas, originales] = await Promise.all([cargarInvitacionesAdmin(), cargarEstudiantes(), cargarAdminsOriginales()]);
  // Primero las que esperan respuesta.
  const orden = (i: InvitacionAdmin) => (i.estado === 'pendiente' ? 0 : 1);
  return {
    ahora: Date.now(),
    invitaciones: [...invitaciones].sort((a, b) => orden(a) - orden(b)),
    admins: cuentas.filter((c) => c.rol === 'admin'),
    soyOriginal: originales.soyOriginal,
    originales: originales.originales,
  };
}

/** Quién administra la app e invitaciones por correo para sumar admins. */
export default function AdminsAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { sesion } = useSesion();
  const { datos, cargando, error, refrescando, recargar } = usarDatos(cargar, []);
  const [correo, setCorreo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);
  const [invitacion, setInvitacion] = useState<InvitacionAdmin | null>(null);
  const [admin, setAdmin] = useState<EstudianteRegistrado | null>(null);

  const invitar = async () => {
    const problema = problemaCorreo(correo);
    if (problema) {
      setAviso({ tipo: 'error', texto: problema });
      return;
    }
    setEnviando(true);
    setAviso(null);
    try {
      await invitarAdmin(miCuenta, correo);
      setAviso({ tipo: 'exito', texto: `Listo: invitamos a ${correo.trim().toLowerCase()}. Le llega un correo con el link para aceptar; si no le llega, tocá la invitación en la lista y compartila.` });
      setCorreo('');
      recargar();
    } catch (x) {
      setAviso({ tipo: 'error', texto: textoError(x, 'No se pudo mandar la invitación.') });
    } finally {
      setEnviando(false);
    }
  };

  const pendientes = datos?.invitaciones.filter((i) => estadoVisible(i, datos.ahora) === 'pendiente').length ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <Pantalla refrescando={refrescando} onRefrescar={recargar}>
        <BarraSuperior titulo="Admins" onVolver={volver} />
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
          Invitá a alguien por correo: le llega un link para ser admin. Solo puede aceptar si entra a la app con ese mismo correo.
        </Text>

        <Tarjeta>
          <Campo
            etiqueta="Correo de la persona"
            value={correo}
            onChangeText={(t) => { setCorreo(t); setAviso(null); }}
            placeholder="nombre@ejemplo.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            onSubmitEditing={invitar}
            returnKeyType="send"
          />
          {aviso && <Mensaje tipo={aviso.tipo} texto={aviso.texto} />}
          <Boton texto="Mandar invitación" icono="mail" onPress={invitar} cargando={enviando} />
        </Tarjeta>

        <Mensaje texto={datos ? error : null} />
        {cargando && !datos ? (
          <Cargando />
        ) : !datos ? (
          <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar los admins" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
        ) : (
          <>
            <Seccion icono="mail-outline">{pendientes ? `Invitaciones (${pendientes} sin responder)` : 'Invitaciones'}</Seccion>
            {datos.invitaciones.length === 0 ? (
              <Tarjeta><EstadoVacio icono="mail-open-outline" titulo="Todavía no invitaste a nadie" texto="Las invitaciones que mandes aparecen acá, con su respuesta." /></Tarjeta>
            ) : (
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                {datos.invitaciones.map((i, n, arr) => (
                  <Fila
                    key={i.id}
                    icono={i.estado === 'aceptada' ? 'shield-checkmark-outline' : estadoVisible(i, datos.ahora) === 'pendiente' ? 'mail-unread-outline' : 'mail-outline'}
                    titulo={i.email}
                    detalle={i.estado === 'pendiente' ? `${TEXTO_ESTADO[estadoVisible(i, datos.ahora)]} - ${textoVencimiento(i.vence_en, datos.ahora)}` : TEXTO_ESTADO[i.estado]}
                    derecha={estadoVisible(i, datos.ahora) === 'pendiente' && (i.correo_estado === 'error' || i.correo_estado === 'sin_configurar')
                      ? <Insignia texto="Sin correo" color={colores.rojo} fondo={fondos.rojoFondo} />
                      : undefined}
                    onPress={() => setInvitacion(i)}
                    ultima={n === arr.length - 1}
                  />
                ))}
              </Tarjeta>
            )}

            <Seccion icono="shield-checkmark-outline">Quién administra</Seccion>
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              {datos.admins.map((a, n, arr) => (
                <Fila
                  key={a.id}
                  icono="shield-checkmark-outline"
                  titulo={a.id === sesion?.user.id ? `${nombreDe(a)} (vos)` : nombreDe(a)}
                  detalle={a.correo ?? undefined}
                  derecha={datos.originales.has(a.id) ? <Insignia texto="Original" /> : undefined}
                  onPress={() => setAdmin(a)}
                  ultima={n === arr.length - 1}
                />
              ))}
            </Tarjeta>
          </>
        )}
        <View style={{ height: espacio.xl }} />
      </Pantalla>
      <DetalleInvitacion inv={invitacion} ahora={datos?.ahora ?? 0} onCerrar={() => setInvitacion(null)} onCambio={() => { setInvitacion(null); recargar(); }} />
      <DetalleAdmin a={admin} esYo={!!admin && admin.id === sesion?.user.id} puedeQuitar={!!datos?.soyOriginal} onCerrar={() => setAdmin(null)} onCambio={() => { setAdmin(null); recargar(); }} />
    </View>
  );
}

function DetalleInvitacion({ inv, ahora, onCerrar, onCambio }: { inv: InvitacionAdmin | null; ahora: number; onCerrar: () => void; onCambio: () => void }) {
  const miCuenta = useCuenta();
  const [ocupado, setOcupado] = useState<'reenviar' | 'revocar' | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Texto a la vista cuando el navegador no deja compartir (web). */
  const [paraCopiar, setParaCopiar] = useState<string | null>(null);
  const [visto, setVisto] = useState<string | undefined>(undefined);
  if (inv?.id !== visto) {
    setVisto(inv?.id);
    setError(null);
    setParaCopiar(null);
  }
  if (!inv) return <Hoja visible={false} titulo="" onCerrar={onCerrar}>{null}</Hoja>;
  const sinReenvio = motivoSinReenvio(inv, ahora);
  const hacer = async (que: 'reenviar' | 'revocar') => {
    setOcupado(que);
    setError(null);
    try {
      if (que === 'reenviar') await reenviarInvitacionAdmin(miCuenta, inv.id);
      else await revocarInvitacionAdmin(miCuenta, inv.id);
      onCambio();
    } catch (x) {
      setError(textoError(x, que === 'reenviar' ? 'No se pudo reenviar.' : 'No se pudo revocar.'));
    } finally {
      setOcupado(null);
    }
  };
  const visible = estadoVisible(inv, ahora);
  const compartir = async () => {
    const texto = textoParaCompartir(inv.email);
    try {
      await Share.share({ message: texto });
    } catch {
      // En la web, si el navegador no deja compartir, se muestra para copiar.
      setParaCopiar(texto);
    }
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !('share' in navigator)) setParaCopiar(texto);
  };
  const filas: [string, string][] = [
    ['Estado', TEXTO_ESTADO[visible]],
    ['Invitó', inv.invitada_por ?? 'Una cuenta borrada'],
    ['Envíos', String(inv.envios)],
    ...(inv.estado === 'pendiente' ? [['Plazo', textoVencimiento(inv.vence_en, ahora)] as [string, string]] : []),
  ];
  return (
    <Hoja visible titulo={inv.email} onCerrar={onCerrar}>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {filas.map(([k, v], i) => (
          <View key={k} style={{ flexDirection: 'row', gap: espacio.m, paddingVertical: espacio.s + 2, borderBottomWidth: i === filas.length - 1 ? 0 : 1, borderBottomColor: colores.linea }}>
            <Text style={[s.filaDetalle, { flex: 1 }]}>{k}</Text>
            <Text style={[s.cuerpo, { flex: 1.6, textAlign: 'right', color: colores.marino }]} selectable>{v}</Text>
          </View>
        ))}
      </Tarjeta>
      {visible === 'pendiente' && (
        <Mensaje
          tipo={inv.correo_estado === 'error' || inv.correo_estado === 'sin_configurar' ? 'error' : 'info'}
          texto={TEXTO_CORREO[inv.correo_estado]}
        />
      )}
      {inv.estado === 'pendiente' && (
        <>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
            {sinReenvio ?? 'Reenviarla vuelve a mandar el correo, le da 7 días más para aceptar y queda a tu nombre.'}
          </Text>
          <Mensaje texto={error} />
          <Boton texto="Compartir invitación" icono="share-social-outline" onPress={compartir} deshabilitado={visible !== 'pendiente' || !!ocupado} />
          {paraCopiar && <Text style={[s.cuerpo, { marginBottom: espacio.m }]} selectable>{paraCopiar}</Text>}
          <Boton texto="Reenviar invitación" icono="refresh" variante="secundario" onPress={() => hacer('reenviar')} cargando={ocupado === 'reenviar'} deshabilitado={!!sinReenvio || !!ocupado} />
          <Boton
            texto="Revocar invitación"
            icono="close-circle-outline"
            variante="peligro"
            onPress={() => confirmarAccion('¿Revocar la invitación?', `${inv.email} ya no va a poder aceptarla. Si hace falta, después podés invitarla de nuevo.`, 'Revocar', () => hacer('revocar'))}
            cargando={ocupado === 'revocar'}
            deshabilitado={!!ocupado}
          />
        </>
      )}
      <Boton texto="Cerrar" variante="fantasma" onPress={onCerrar} />
    </Hoja>
  );
}

function DetalleAdmin({ a, esYo, puedeQuitar, onCerrar, onCambio }: { a: EstudianteRegistrado | null; esYo: boolean; puedeQuitar: boolean; onCerrar: () => void; onCambio: () => void }) {
  const miCuenta = useCuenta();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visto, setVisto] = useState<string | undefined>(undefined);
  if (a?.id !== visto) {
    setVisto(a?.id);
    setError(null);
  }
  const quitar = async () => {
    if (!a) return;
    setGuardando(true);
    setError(null);
    try {
      await cambiarRol(miCuenta, a.id, 'estudiante');
      onCambio();
    } catch (x) {
      setError(textoError(x, 'No se pudo quitar el rol.'));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Hoja visible={!!a} titulo={a ? nombreDe(a) : ''} onCerrar={onCerrar}>
      {a?.correo ? <Text style={[s.cuerpo, { marginBottom: espacio.m }]} selectable>{a.correo}</Text> : null}
      {esYo ? (
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Es tu cuenta: tu propio rol no se puede cambiar, para que el panel nunca se quede sin administración.</Text>
      ) : !puedeQuitar ? (
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Solo un admin original puede quitarle el rol a otro admin.</Text>
      ) : (
        <>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Si le quitás el rol, sigue usando la app como estudiante y deja de ver el panel.</Text>
          <Mensaje texto={error} />
          <Boton
            texto="Quitar admin"
            icono="remove-circle-outline"
            variante="peligro"
            onPress={() => a && confirmarAccion('¿Quitarle el rol de admin?', `${nombreDe(a)} deja de ver el panel del CEQ.`, 'Quitar', quitar)}
            cargando={guardando}
          />
        </>
      )}
      <Boton texto="Cerrar" variante="fantasma" onPress={onCerrar} />
    </Hoja>
  );
}
