import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useSesion } from '../context/SesionProvider';
import { cargarMiInvitacionAdmin } from '../datos/admin';
import type { MiInvitacionAdmin } from '../lib/tipos-db';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { colores, espacio } from '../tema';
import { s, Tarjeta } from './ui';
import { abrirPantalla } from './Transformacion';
import { Nombre } from './toque';

/**
 * Inicio: "Te invitaron a ser admin" cuando la cuenta tiene una invitación
 * vigente (por ejemplo, si se registró después de que la invitaran). Se vuelve
 * a mirar cada vez que se abre Inicio; si falla, no muestra nada.
 */
export function AvisoInvitacionAdmin() {
  const { sesion, perfil } = useSesion();
  const uid = sesion?.user.id;
  const esAdmin = perfil?.rol === 'admin';
  const [inv, setInv] = useState<MiInvitacionAdmin | null>(null);
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      // Se acepta desde la app: la versión web no tiene el panel.
      if (!uid || esAdmin || WEB_ESTUDIANTES) {
        setInv(null);
        return;
      }
      cargarMiInvitacionAdmin().then((x) => { if (vivo) setInv(x); });
      return () => { vivo = false; };
    }, [uid, esAdmin]),
  );
  if (!inv || esAdmin) return null;
  return (
    <Tarjeta variante="celeste" estilo={{ marginTop: espacio.m }} onPress={() => abrirPantalla('/invitacion-admin')} etiqueta="Ver la invitación para ser admin">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m }}>
        <Ionicons name="shield-checkmark-outline" size={24} color={colores.marino} />
        <View style={{ flex: 1 }}>
          <Nombre style={s.filaTitulo}>Te invitaron a ser admin</Nombre>
          <Text style={s.filaDetalle}>{inv.invitada_por} te invitó a administrar el Portal FCQ. Tocá para responder.</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colores.marino} />
      </View>
    </Tarjeta>
  );
}
