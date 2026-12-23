import { Fragment, useState } from 'react';
import { Linking, Text } from 'react-native';
import { Boton, Fila, Hoja, Mensaje, Seccion, Tarjeta } from './ui';
import { datosContactos, seccionesDe, telefonoParaLlamar, TITULO_GRUPO, type Contacto, type GrupoContacto } from '../lib/contactos';
import { ajustesApp, textoApp } from '../lib/ajustes-app';
import { colores, crearEstilos, espacio, fuentes } from '../tema';

const est = crearEstilos(() => ({
  tituloSeccion: { fontFamily: fuentes.bold, fontSize: 15, color: colores.texto, marginTop: espacio.m, marginBottom: espacio.s, marginHorizontal: espacio.xs },
}));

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
  const grupos = (['repres', 'ceq'] as GrupoContacto[]).filter((g) => seccionesDe(datos, g).length > 0);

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
      {grupos.map((g) => (
        <Fragment key={g}>
          <Seccion icono={g === 'repres' ? 'people-outline' : 'person-circle-outline'}>{TITULO_GRUPO[g]}</Seccion>
          {seccionesDe(datos, g).map((sec, n) => (
            <Fragment key={`${sec.titulo}-${n}`}>
              {!!sec.titulo && <Text style={est.tituloSeccion} accessibilityRole="header">{sec.titulo}</Text>}
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                {sec.contactos.map((c, i) => (
                  <Fila
                    key={`${c.nombre}-${i}`}
                    icono={g === 'repres' ? 'people-outline' : 'person-circle-outline'}
                    titulo={c.nombre}
                    detalle={c.cargo || sec.titulo || TITULO_GRUPO[g]}
                    onPress={() => { setError(null); setElegido(c); }}
                    ultima={i === sec.contactos.length - 1}
                  />
                ))}
              </Tarjeta>
            </Fragment>
          ))}
        </Fragment>
      ))}
      <Hoja visible={elegido != null} titulo={elegido?.nombre ?? ''} onCerrar={() => setElegido(null)}>
        {elegido && (
          <>
            {!!(elegido.cargo || elegido.seccion) && <Mensaje texto={`${[elegido.cargo, elegido.seccion].filter(Boolean).join(' · ') || TITULO_GRUPO[elegido.grupo]}`} tipo="info" />}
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
