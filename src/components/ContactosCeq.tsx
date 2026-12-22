import { useState } from 'react';
import { Linking } from 'react-native';
import { Boton, Fila, Hoja, Mensaje, Seccion, Tarjeta } from './ui';
import { contactosDe, datosContactos, telefonoParaLlamar, TITULO_GRUPO, type Contacto, type GrupoContacto } from '../lib/contactos';
import { ajustesApp, textoApp } from '../lib/ajustes-app';
import { espacio } from '../tema';

/** Al final de la pestaña del CEQ: buzón de la facultad y contactos de los representantes y la comisión directiva. */
export function ContactosCeq() {
  const datos = datosContactos();
  const [elegido, setElegido] = useState<Contacto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abrir = (url: string) => {
    setError(null);
    Linking.openURL(url).catch(() => setError('No se pudo abrir en este celular.'));
  };
  const redes = ajustesApp().redes;
  const grupos = (['repres', 'ceq'] as GrupoContacto[]).filter((g) => contactosDe(datos, g).length > 0);

  return (
    <>
      <Seccion icono="call-outline">{textoApp('ceq.contacto')}</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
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
      {grupos.map((g) => {
        const lista = contactosDe(datos, g);
        return (
          <Tarjeta key={g} estilo={{ paddingVertical: espacio.xs, marginTop: espacio.m }}>
            {lista.map((c, i) => (
              <Fila
                key={`${c.nombre}-${i}`}
                icono={g === 'repres' ? 'people-outline' : 'person-circle-outline'}
                titulo={c.nombre}
                detalle={c.cargo || TITULO_GRUPO[g]}
                onPress={() => { setError(null); setElegido(c); }}
                ultima={i === lista.length - 1}
              />
            ))}
          </Tarjeta>
        );
      })}
      <Hoja visible={elegido != null} titulo={elegido?.nombre ?? ''} onCerrar={() => setElegido(null)}>
        {elegido && (
          <>
            {!!elegido.cargo && <Mensaje texto={`${elegido.cargo} · ${TITULO_GRUPO[elegido.grupo]}`} tipo="info" />}
            {!!elegido.correo && <Boton texto={`Escribir a ${elegido.correo}`} icono="mail-outline" onPress={() => abrir(`mailto:${elegido.correo}`)} />}
            {!!elegido.telefono && <Boton texto={`Llamar al ${elegido.telefono}`} icono="call-outline" variante="secundario" onPress={() => abrir(`tel:${telefonoParaLlamar(elegido.telefono)}`)} />}
            {!!elegido.enlace && <Boton texto="Abrir enlace" icono="open-outline" variante="secundario" onPress={() => abrir(elegido.enlace)} />}
            <Mensaje texto={error} />
          </>
        )}
      </Hoja>
    </>
  );
}
