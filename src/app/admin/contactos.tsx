import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Text } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Hoja, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarTextosAdmin, guardarTextoApp } from '../../datos/reglamento';
import { usarDatos } from '../../datos/usarDatos';
import { BUZON_FACULTAD, datosContactos, nombresDeSeccion, seccionesDe, fijarContactos, hayContactosPropios, MAX_CONTACTOS, TITULO_GRUPO, validarBuzon, validarContacto, valorGuardable, type Contacto, type DatosContactos, type GrupoContacto } from '../../lib/contactos';
import { textoError } from '../../lib/errores';
import { espacio, fuentes } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
const VACIO: Contacto = { grupo: 'repres', seccion: '', nombre: '', cargo: '', correo: '', telefono: '', enlace: '' };

type Edicion = { tipo: 'buzon'; url: string } | { tipo: 'contacto'; indice: number | null; c: Contacto };

export default function ContactosAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { datos, cargando, error: errorCarga, recargar } = usarDatos(async () => {
    const filas = await cargarTextosAdmin();
    fijarContactos(filas.find((f) => f.clave === 'contactos')?.valor);
    return filas;
  }, []);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardarTodo = async (nuevo: DatosContactos) => {
    setGuardando(true);
    setError(null);
    try {
      await guardarTextoApp(miCuenta, 'contactos', valorGuardable(nuevo));
      fijarContactos(valorGuardable(nuevo)); // aunque falle la relectura, la lista en pantalla es la guardada
      setEdicion(null);
      setConfirmarQuitar(false);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const abrir = (e: Edicion) => { setError(null); setConfirmarVolver(false); setConfirmarQuitar(false); setEdicion(e); };

  const guardar = () => {
    if (!edicion) return;
    const actual = datosContactos();
    if (edicion.tipo === 'buzon') {
      const r = validarBuzon(edicion.url);
      if ('error' in r) return setError(r.error);
      return void guardarTodo({ ...actual, buzon: r.buzon });
    }
    const r = validarContacto(edicion.c);
    if ('error' in r) return setError(r.error);
    const lista = [...actual.contactos];
    if (edicion.indice == null) {
      if (lista.length >= MAX_CONTACTOS) return setError(`Hay un máximo de ${MAX_CONTACTOS} contactos.`);
      lista.push(r.contacto);
    } else lista[edicion.indice] = r.contacto;
    void guardarTodo({ ...actual, contactos: lista });
  };

  const quitar = () => {
    if (edicion?.tipo !== 'contacto' || edicion.indice == null) return;
    if (!confirmarQuitar) return setConfirmarQuitar(true);
    const actual = datosContactos();
    void guardarTodo({ ...actual, contactos: actual.contactos.filter((_, i) => i !== edicion.indice) });
  };

  const [confirmarVolver, setConfirmarVolver] = useState(false);
  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Contactos y buzón" onVolver={volver} /><Cargando /></Pantalla>;
  // Sin la lista cargada no se edita: guardar pisaría los contactos que ya hay.
  if (!datos) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Contactos y buzón" onVolver={volver} />
        <Mensaje texto={errorCarga ?? 'No se pudo cargar la lista.'} />
        <Boton texto="Reintentar" icono="refresh" onPress={recargar} />
      </Pantalla>
    );
  }
  const actual = datosContactos();
  const lista = actual.contactos;

  return (
    <Pantalla>
      <BarraSuperior titulo="Contactos y buzón" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Lo que ven los estudiantes en Contactos, al final de la pestaña "Más": primero las áreas (la sección de cada contacto) y, al tocar una, las personas. Los cambios se ven al abrir la app, sin versión nueva. Cargá solo los datos que cada persona quiera hacer públicos.
      </Text>
      <Mensaje texto={errorCarga} />

      <Seccion>Buzón de sugerencias de la facultad</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila icono="mail-open-outline" titulo="Enlace del buzón" detalle={actual.buzon} onPress={() => abrir({ tipo: 'buzon', url: actual.buzon })} ultima />
      </Tarjeta>

      {(['repres', 'ceq'] as GrupoContacto[]).map((g) => {
        const secciones = seccionesDe(actual, g);
        return (
          <Fragment key={g}>
            <Seccion accion={{ texto: '+ Agregar', onPress: () => abrir({ tipo: 'contacto', indice: null, c: { ...VACIO, grupo: g } }) }}>{TITULO_GRUPO[g]}</Seccion>
            {secciones.length ? secciones.map((sec, n) => (
              <Fragment key={`${sec.titulo}-${n}`}>
                {!!sec.titulo && <Text style={[s.filaDetalle, { fontFamily: fuentes.bold, marginBottom: espacio.xs }]} accessibilityRole="header">{sec.titulo}</Text>}
                <Tarjeta estilo={{ paddingVertical: espacio.xs, marginBottom: espacio.s }}>
                  {sec.contactos.map((c, k) => (
                    <Fila key={`${c.nombre}-${k}`} icono={g === 'repres' ? 'people-outline' : 'person-circle-outline'} titulo={c.nombre} detalle={[c.cargo, c.correo, c.telefono, c.enlace].filter(Boolean).join(', ')} onPress={() => abrir({ tipo: 'contacto', indice: lista.indexOf(c), c: { ...c } })} ultima={k === sec.contactos.length - 1} />
                  ))}
                </Tarjeta>
              </Fragment>
            )) : (
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}><Text style={[s.filaDetalle, { padding: espacio.m }]}>Todavía no hay nadie cargado.</Text></Tarjeta>
            )}
          </Fragment>
        );
      })}

      <Mensaje texto={error} />
      {hayContactosPropios() && (
        <>
          {confirmarVolver && <Mensaje tipo="info" texto="¿Seguro? Se borran el buzón propio y todos los contactos cargados. Tocá de nuevo para confirmar." />}
          <Boton texto={confirmarVolver ? 'Sí, borrar todo' : 'Borrar todo y volver a lo original'} variante={confirmarVolver ? 'peligro' : 'fantasma'} icono="refresh" deshabilitado={guardando} onPress={async () => {
            if (!confirmarVolver) return setConfirmarVolver(true);
            setGuardando(true);
            setError(null);
            try { await guardarTextoApp(miCuenta, 'contactos', null); fijarContactos(null); setConfirmarVolver(false); recargar(); } catch (e) { setError(textoError(e, 'No se pudo guardar.')); } finally { setGuardando(false); }
          }} />
        </>
      )}

      <Hoja
        visible={edicion != null}
        titulo={edicion?.tipo === 'buzon' ? 'Enlace del buzón' : edicion?.tipo === 'contacto' && edicion.indice == null ? 'Nuevo contacto' : 'Editar contacto'}
        onCerrar={() => setEdicion(null)}
        pie={<Boton texto="Guardar" icono="checkmark" onPress={guardar} cargando={guardando} />}
      >
        {edicion?.tipo === 'buzon' && (
          <>
            <Campo etiqueta="Enlace" value={edicion.url} onChangeText={(url) => setEdicion({ tipo: 'buzon', url })} autoCapitalize="none" keyboardType="url" maxLength={300} ayuda="Vacío = el buzón oficial de la FCQ." />
            {edicion.url.trim() !== BUZON_FACULTAD && <Boton texto="Usar el oficial de la FCQ" variante="fantasma" icono="refresh" onPress={() => setEdicion({ tipo: 'buzon', url: BUZON_FACULTAD })} />}
          </>
        )}
        {edicion?.tipo === 'contacto' && (
          <>
            <Text style={s.filaDetalle}>Grupo</Text>
            {(['repres', 'ceq'] as GrupoContacto[]).map((g) => (
              <Chip key={g} texto={TITULO_GRUPO[g]} elegido={edicion.c.grupo === g} onPress={() => setEdicion({ ...edicion, c: { ...edicion.c, grupo: g } })} />
            ))}
            <Campo etiqueta="Sección (opcional)" value={edicion.c.seccion} onChangeText={(seccion) => setEdicion({ ...edicion, c: { ...edicion.c, seccion } })} maxLength={60} ayuda="Ej.: Consejo Superior Universitario, Presidencia, Finanzas. Escribí una nueva para crearla, o elegí una que ya existe." />
            {nombresDeSeccion(actual, edicion.c.grupo).map((n) => (
              <Chip key={n} texto={n} elegido={edicion.c.seccion.trim().toLowerCase() === n.toLowerCase()} onPress={() => setEdicion({ ...edicion, c: { ...edicion.c, seccion: n } })} />
            ))}
            <Campo etiqueta="Nombre" value={edicion.c.nombre} onChangeText={(nombre) => setEdicion({ ...edicion, c: { ...edicion.c, nombre } })} maxLength={80} />
            <Campo etiqueta="Cargo (opcional)" value={edicion.c.cargo} onChangeText={(cargo) => setEdicion({ ...edicion, c: { ...edicion.c, cargo } })} maxLength={80} />
            <Campo etiqueta="Correo (opcional)" value={edicion.c.correo} onChangeText={(correo) => setEdicion({ ...edicion, c: { ...edicion.c, correo } })} autoCapitalize="none" keyboardType="email-address" maxLength={120} />
            <Campo etiqueta="Teléfono (opcional)" value={edicion.c.telefono} onChangeText={(telefono) => setEdicion({ ...edicion, c: { ...edicion.c, telefono } })} keyboardType="phone-pad" maxLength={30} ayuda="Con un celular de Paraguay, la app muestra sola el botón de WhatsApp." />
            <Campo etiqueta="Enlace (opcional)" value={edicion.c.enlace} onChangeText={(enlace) => setEdicion({ ...edicion, c: { ...edicion.c, enlace } })} autoCapitalize="none" keyboardType="url" maxLength={300} ayuda="Instagram u otro (o WhatsApp si el número no es de Paraguay); empieza con https://" />
            {edicion.indice != null && confirmarQuitar && <Mensaje texto="¿Seguro? Deja de aparecer para todos. Tocá de nuevo para quitarlo." />}
            {edicion.indice != null && <Boton texto={confirmarQuitar ? 'Sí, quitar' : 'Quitar este contacto'} variante="peligro" icono="trash-outline" onPress={quitar} deshabilitado={guardando} />}
          </>
        )}
        <Mensaje texto={error} />
      </Hoja>
    </Pantalla>
  );
}
