import { useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Linking, View } from 'react-native';
import { ICONO_GRUPO } from '../components/ContactosCeq';
import { BarraSuperior, Boton, Campo, EstadoVacio, Fila, Hoja, Mensaje, Pantalla, Seccion, Segmentado, Tarjeta } from '../components/ui';
import {
  areaDe, areasDe, buscarContactos, contactosDe, cuantosContactos, datosContactos, enlacesDe, gruposConContactos, NOMBRE_CORTO_GRUPO, telefonoParaLlamar,
  TITULO_GRUPO, type Contacto, type GrupoContacto,
} from '../lib/contactos';
import { espacio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { volverA } from '../components/Transformacion';
import { Cambia, Despliega } from '../components/cambio';

const volver = () => volverA('/ceq');

/** Contactos de los representantes y del CEQ: se elige el área y ahí aparecen las personas, o se busca. */
export default function Contactos() {
  useTema();
  const { grupo: pedido } = useLocalSearchParams<{ grupo?: string }>();
  const datos = datosContactos();
  const grupos = gruposConContactos(datos);
  const [elegidoGrupo, setElegidoGrupo] = useState<GrupoContacto | null>(null);
  const grupo = grupos.find((g) => g === (elegidoGrupo ?? pedido)) ?? grupos[0];
  const [busqueda, setBusqueda] = useState('');
  // Pueden quedar varias abiertas: si al abrir una se cerrara otra de más arriba, la lista saltaría bajo el dedo.
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const [persona, setPersona] = useState<Contacto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ver = (c: Contacto) => { setError(null); setPersona(c); };
  const abrir = (url: string) => {
    setError(null);
    Linking.openURL(url).catch(() => setError('No se pudo abrir en este celular.'));
  };

  const { whatsapp, otro } = persona ? enlacesDe(persona) : { whatsapp: null, otro: null };
  const buscando = busqueda.trim().length > 0;
  const encontrados = buscando ? buscarContactos(datos, busqueda) : [];
  const areas = grupo ? areasDe(datos, grupo) : [];

  return (
    <Pantalla>
      <BarraSuperior titulo="Contactos" onVolver={volver} />
      {!grupo ? (
        <EstadoVacio icono="call-outline" titulo="Todavía no hay contactos cargados" />
      ) : (
        <>
          <Campo
            etiqueta="Buscar"
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Nombre, cargo o área"
            returnKeyType="search"
            autoCorrect={false}
            limpiable
          />
          {buscando ? (
            encontrados.length ? (
              grupos.map((g) => {
                const suyos = contactosDe({ ...datos, contactos: encontrados }, g);
                return suyos.length ? (
                  <Fragment key={g}>
                    <Seccion>{TITULO_GRUPO[g]}</Seccion>
                    <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                      {suyos.map((c, i) => (
                        <Fila key={`${c.nombre}-${areaDe(c)}-${i}`} icono="person-outline" titulo={c.nombre} detalle={[c.cargo, areaDe(c)].filter(Boolean).join(' - ')} onPress={() => ver(c)} ultima={i === suyos.length - 1} />
                      ))}
                    </Tarjeta>
                  </Fragment>
                ) : null;
              })
            ) : (
              <EstadoVacio icono="search-outline" titulo="No encontramos a nadie" texto="Probá con otra palabra, o borrá la búsqueda para ver todas las áreas." />
            )
          ) : (
            <>
              {grupos.length > 1 ? (
                <Segmentado opciones={grupos.map((g) => ({ valor: g, texto: NOMBRE_CORTO_GRUPO[g] }))} valor={grupo} onCambio={setElegidoGrupo} />
              ) : (
                <Seccion>{TITULO_GRUPO[grupo]}</Seccion>
              )}
              <Cambia clave={grupo}>
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                {areas.map((area, n) => {
                  const clave = `${grupo}|${area.titulo}`;
                  // Con una sola área no hay nada que elegir: va abierta.
                  const abierta = abiertas[clave] ?? areas.length === 1;
                  const ultimaArea = n === areas.length - 1;
                  return (
                    <Fragment key={clave}>
                      <Fila
                        icono={ICONO_GRUPO[grupo]}
                        titulo={area.titulo}
                        detalle={cuantosContactos(area.contactos.length)}
                        abierta={abierta}
                        onPress={() => setAbiertas((a) => ({ ...a, [clave]: !abierta }))}
                        ultima={ultimaArea && !abierta}
                      />
                      <Despliega abierto={abierta}>{abierta && (
                        <View style={{ paddingLeft: espacio.l }}>
                          {area.contactos.map((c, i) => (
                            <Fila key={`${c.nombre}-${i}`} icono="person-outline" titulo={c.nombre} detalle={c.cargo || undefined} onPress={() => ver(c)} ultima={ultimaArea && i === area.contactos.length - 1} />
                          ))}
                        </View>
                      )}</Despliega>
                    </Fragment>
                  );
                })}
              </Tarjeta>
              </Cambia>
            </>
          )}
        </>
      )}
      <View style={{ height: espacio.xl }} />

      <Hoja visible={persona != null} titulo={persona?.nombre ?? ''} onCerrar={() => setPersona(null)}>
        {persona && (
          <>
            <Mensaje texto={[persona.cargo, areaDe(persona)].filter(Boolean).join(' - ')} tipo="info" />
            {!!persona.correo && <Boton texto={`Escribir a ${persona.correo}`} icono="mail-outline" onPress={() => abrir(`mailto:${persona.correo}`)} />}
            {!!persona.telefono && <Boton texto={`Llamar al ${persona.telefono}`} icono="call-outline" variante="secundario" onPress={() => abrir(`tel:${telefonoParaLlamar(persona.telefono)}`)} />}
            {whatsapp && <Boton texto="Escribir por WhatsApp" icono="logo-whatsapp" variante="secundario" onPress={() => abrir(whatsapp)} />}
            {otro && <Boton texto="Abrir enlace" icono="open-outline" variante="secundario" onPress={() => abrir(otro)} />}
            <Mensaje texto={error} />
          </>
        )}
      </Hoja>
    </Pantalla>
  );
}
