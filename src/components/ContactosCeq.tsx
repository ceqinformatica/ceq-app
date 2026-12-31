import { useState } from 'react';
import { Linking } from 'react-native';
import { Fila, Mensaje, Seccion, Tarjeta } from './ui';
import { contactosDe, cuantosContactos, datosContactos, gruposConContactos, TITULO_GRUPO, type GrupoContacto } from '../lib/contactos';
import { ajustesApp, textoApp } from '../lib/ajustes-app';
import { espacio } from '../tema';
import { abrirPantalla } from './Transformacion';

export const ICONO_GRUPO = { repres: 'people-outline', ceq: 'person-circle-outline' } as const satisfies Record<GrupoContacto, string>;

/** Al final de la pestaña "Más": una fila por grupo (las personas están en la pantalla Contactos), el buzón y las redes. */
export function ContactosCeq() {
  const datos = datosContactos();
  const [error, setError] = useState<string | null>(null);

  const abrir = (url: string) => {
    setError(null);
    Linking.openURL(url).catch(() => setError('No se pudo abrir en este celular.'));
  };
  const redes = ajustesApp().redes;

  return (
    <>
      <Seccion icono="call-outline">{textoApp('ceq.contacto')}</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {gruposConContactos(datos).map((g) => (
          <Fila
            key={g}
            icono={ICONO_GRUPO[g]}
            titulo={TITULO_GRUPO[g]}
            detalle={`${cuantosContactos(contactosDe(datos, g).length)}, por área`}
            onPress={() => abrirPantalla({ pathname: '/contactos', params: { grupo: g } })}
          />
        ))}
        <Fila
          icono="mail-open-outline"
          titulo="Buzón de sugerencias de la facultad"
          detalle="Para mandarle tu sugerencia o queja a la FCQ"
          onPress={() => abrir(datos.buzon)}
          ultima={redes.length === 0}
        />
        {redes.map((r, i) => (
          <Fila key={`${r.etiqueta}-${i}`} icono="globe-outline" titulo={r.etiqueta} detalle="Abrir en el navegador" onPress={() => abrir(r.enlace)} ultima={i === redes.length - 1} />
        ))}
      </Tarjeta>
      <Mensaje texto={error} />
    </>
  );
}
