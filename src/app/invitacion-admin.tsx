import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { BarraSuperior, Boton, Cargando, EstadoVacio, Mensaje, Pantalla, s, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { buscarMiInvitacionAdmin, responderInvitacionAdmin } from '../datos/admin';
import { usarDatos } from '../datos/usarDatos';
import { confirmarAccion } from '../lib/confirmar';
import { textoError } from '../lib/errores';
import { textoVencimiento } from '../lib/invitaciones-admin';
import { colores, espacio, fondos } from '../tema';
import { useCuenta } from '../components/useCuenta';
import { volverA } from '../components/Transformacion';

const volver = () => volverA('/');

async function cargar(yaAdmin: boolean) {
  return { inv: yaAdmin ? null : await buscarMiInvitacionAdmin(), ahora: Date.now() };
}

/**
 * Invitación para ser admin. Se llega desde el link del correo, la notificación
 * o el cartel de Inicio. La base solo deja aceptar a la cuenta con el mismo
 * correo (confirmado) al que se mandó la invitación.
 */
export default function InvitacionAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { sesion, perfil, recargarPerfil } = useSesion();
  const yaAdmin = perfil?.rol === 'admin';
  const { datos, cargando, error, recargar } = usarDatos(() => cargar(yaAdmin), [yaAdmin]);
  const [ocupado, setOcupado] = useState<'aceptar' | 'rechazar' | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [rechazada, setRechazada] = useState(false);
  const [aceptada, setAceptada] = useState(false);
  // Al panel recién cuando el perfil ya trae el rol nuevo: antes, la pantalla
  // del panel está cerrada para esta cuenta y volvería a Inicio.
  useEffect(() => {
    if (aceptada && yaAdmin) router.replace('/admin');
  }, [aceptada, yaAdmin]);
  const inv = datos?.inv ?? null;

  const responder = async (acepta: boolean) => {
    if (!inv) return;
    setOcupado(acepta ? 'aceptar' : 'rechazar');
    setErrorAccion(null);
    try {
      await responderInvitacionAdmin(miCuenta, inv.id, acepta);
      if (acepta) {
        setAceptada(true);
        await recargarPerfil();
      } else {
        setRechazada(true);
      }
    } catch (x) {
      setErrorAccion(textoError(x, 'No se pudo guardar tu respuesta.'));
      recargar();
    } finally {
      setOcupado(null);
    }
  };

  let cuerpo;
  if (yaAdmin) {
    cuerpo = (
      <Tarjeta>
        <EstadoVacio icono="shield-checkmark-outline" titulo="Ya sos admin" texto="Tu cuenta ya tiene acceso al panel del CEQ." accion={{ texto: 'Ir al panel', onPress: () => router.replace('/admin') }} />
      </Tarjeta>
    );
  } else if (aceptada) {
    // Se aceptó pero el perfil todavía no trae el rol (por ejemplo, sin red al recargarlo).
    cuerpo = (
      <Tarjeta>
        <EstadoVacio icono="shield-checkmark-outline" titulo="Listo, ya sos admin" texto="Falta actualizar tu cuenta en este celular para abrir el panel." accion={{ texto: 'Actualizar y abrir el panel', onPress: () => { recargarPerfil(); } }} />
      </Tarjeta>
    );
  } else if (rechazada) {
    cuerpo = (
      <Tarjeta>
        <EstadoVacio icono="checkmark-circle-outline" titulo="Rechazaste la invitación" texto="Tu cuenta sigue igual. Si cambiás de idea, pedile a un admin que te invite de nuevo." accion={{ texto: 'Volver al inicio', onPress: () => router.replace('/') }} />
      </Tarjeta>
    );
  } else if (cargando && !datos) {
    cuerpo = <Cargando />;
  } else if (error && !datos) {
    cuerpo = (
      <Tarjeta>
        <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos buscar tu invitación" texto={error} accion={{ texto: 'Reintentar', onPress: recargar }} />
      </Tarjeta>
    );
  } else if (!inv) {
    cuerpo = (
      <Tarjeta>
        <EstadoVacio
          icono="mail-open-outline"
          titulo="No hay una invitación para esta cuenta"
          texto={`Entraste con ${sesion?.user.email ?? 'otra cuenta'}. La invitación solo se ve con el mismo correo al que te llegó. Si venció o la revocaron, pedile a un admin que te mande otra.`}
        />
      </Tarjeta>
    );
  } else {
    cuerpo = (
      <>
        <Tarjeta>
          <View style={{ alignItems: 'center', marginBottom: espacio.m }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: fondos.marino, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="shield-checkmark" size={28} color={colores.blanco} />
            </View>
          </View>
          <Text style={[s.filaTitulo, { textAlign: 'center', marginBottom: espacio.s }]} accessibilityRole="header">Te invitaron a ser admin</Text>
          <Text style={[s.cuerpo, { textAlign: 'center', marginBottom: espacio.m }]}>
            {inv.invitada_por} te invitó a administrar el Portal FCQ.
          </Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
            Como admin vas a poder publicar avisos, mandar notificaciones, revisar solicitudes de carnet, consultar su vigencia y editar carreras, horarios y el reglamento. También vas a poder invitar a otros admins.
          </Text>
          <Text style={s.filaDetalle}>La invitación {textoVencimiento(inv.vence_en, datos?.ahora ?? 0)}.</Text>
        </Tarjeta>
        <Mensaje texto={errorAccion} />
        <Boton texto="Aceptar y ser admin" icono="checkmark" onPress={() => responder(true)} cargando={ocupado === 'aceptar'} deshabilitado={!!ocupado} />
        <Boton
          texto="Rechazar"
          variante="fantasma"
          onPress={() => confirmarAccion('¿Rechazar la invitación?', 'Tu cuenta sigue como está. Para ser admin después, alguien te tiene que invitar de nuevo.', 'Rechazar', () => responder(false))}
          cargando={ocupado === 'rechazar'}
          deshabilitado={!!ocupado}
        />
      </>
    );
  }

  return (
    <Pantalla>
      <BarraSuperior titulo="Invitación" onVolver={volver} />
      {cuerpo}
    </Pantalla>
  );
}
