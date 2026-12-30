import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { BarraSuperior, Boton, Campo, Cargando, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarTextosAdmin, guardarTextoApp } from '../../datos/reglamento';
import { usarDatos } from '../../datos/usarDatos';
import { textoError } from '../../lib/errores';
import { avisoCarnet, glosario, hayAvisoCarnetPropio, hayGlosarioPropio, terminosQueFaltan, validarAvisoCarnet, hayTextoDePaso, fijarTextos, pasosRecorrido, recorridoPropioGuardado, validarPaso, validarTermino, type TerminoGlosario, type TextoPaso } from '../../lib/textos-app';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

type Edicion = { tipo: 'carnet'; texto: string } | { tipo: 'termino'; indice: number | null; t: TerminoGlosario } | { tipo: 'paso'; id: string; t: TextoPaso };

export default function TextosAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { datos, cargando, error: errorCarga, recargar } = usarDatos(async () => {
    const filas = await cargarTextosAdmin();
    fijarTextos(filas);
    return filas;
  }, []);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [guardando, setGuardando] = useState(false);
  // "Quitar este término" pide confirmación: lo ven todos los estudiantes.
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const claveEdicion = edicion?.tipo === 'termino' ? edicion.indice : null;
  useEffect(() => setConfirmarQuitar(false), [edicion?.tipo, claveEdicion]);
  const [error, setError] = useState<string | null>(null);

  const guardarGlosario = async (lista: readonly TerminoGlosario[] | null) => {
    setGuardando(true);
    setError(null);
    try {
      await guardarTextoApp(miCuenta, 'glosario', lista ? [...lista] : null);
      setEdicion(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const guardarPaso = async (id: string, t: TextoPaso | null) => {
    setGuardando(true);
    setError(null);
    try {
      const actual = (datos?.find((f) => f.clave === 'recorrido')?.valor ?? {}) as Record<string, TextoPaso>;
      const nuevo = { ...actual };
      if (t) nuevo[id] = t;
      else delete nuevo[id];
      await guardarTextoApp(miCuenta, 'recorrido', Object.keys(nuevo).length ? nuevo : null);
      setEdicion(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const guardarCarnet = async (texto: string | null) => {
    setGuardando(true);
    setError(null);
    try {
      await guardarTextoApp(miCuenta, 'carnet', texto == null ? null : { aviso: texto });
      setEdicion(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const guardar = () => {
    if (!edicion) return;
    if (edicion.tipo === 'carnet') {
      const r = validarAvisoCarnet(edicion.texto);
      if ('error' in r) return setError(r.error);
      return void guardarCarnet(r.aviso);
    }
    if (edicion.tipo === 'termino') {
      const r = validarTermino(edicion.t);
      if ('error' in r) return setError(r.error);
      const lista = [...glosario()];
      if (edicion.indice == null) lista.push(r.termino);
      else lista[edicion.indice] = r.termino;
      guardarGlosario(lista);
    } else {
      const r = validarPaso(edicion.t);
      if ('error' in r) return setError(r.error);
      guardarPaso(edicion.id, r.paso);
    }
  };

  const quitarTermino = () => {
    if (edicion?.tipo !== 'termino' || edicion.indice == null) return;
    if (!confirmarQuitar) return setConfirmarQuitar(true);
    const lista = glosario().filter((_, i) => i !== edicion.indice);
    if (!lista.length) return setError('El glosario no puede quedar vacío. Para volver al original usá "Volver al glosario original".');
    guardarGlosario(lista);
  };

  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Textos de la app" onVolver={volver} /><Cargando /></Pantalla>;
  const pasos = pasosRecorrido();

  return (
    <Pantalla>
      <BarraSuperior titulo="Textos de la app" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Cambiá el glosario, el recorrido de bienvenida y el texto del carnet. Lo ven todos los estudiantes al abrir la app, sin versión nueva. Si algo queda mal, podés volver al texto original.
      </Text>
      <Mensaje texto={errorCarga} />

      <Seccion accion={{ texto: '+ Nuevo término', onPress: () => { setError(null); setEdicion({ tipo: 'termino', indice: null, t: { termino: '', texto: '' } }); } }}>Glosario</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {glosario().map((g, i, todos) => (
          <Fila key={`${g.termino}-${i}`} titulo={g.termino} detalle={g.texto} onPress={() => { setError(null); setEdicion({ tipo: 'termino', indice: i, t: { ...g } }); }} ultima={i === todos.length - 1} />
        ))}
      </Tarjeta>
      {hayGlosarioPropio() && terminosQueFaltan(glosario()).length > 0 && (
        <>
          <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
            La app trae términos que tu glosario no tiene: {terminosQueFaltan(glosario()).map((t) => t.termino).join(', ')}.
          </Text>
          <Boton
            texto={`Sumar ${terminosQueFaltan(glosario()).length === 1 ? 'ese término' : `esos ${terminosQueFaltan(glosario()).length} términos`}`}
            variante="secundario"
            compacto
            icono="add"
            onPress={() => guardarGlosario([...glosario(), ...terminosQueFaltan(glosario())])}
            deshabilitado={guardando}
            estilo={{ alignSelf: 'flex-start', marginTop: espacio.s }}
          />
        </>
      )}
      {hayGlosarioPropio() && <Boton texto="Volver al glosario original" variante="fantasma" icono="refresh" onPress={() => guardarGlosario(null)} deshabilitado={guardando} />}

      <Seccion>Recorrido de bienvenida</Seccion>
      {recorridoPropioGuardado() ? <Mensaje tipo="info" texto="El recorrido ahora se arma desde el Editor con vista previa (en la compu). Lo que se cambie acá ya no se aplica; para volver a usar esta lista, restaurá el recorrido original desde el editor." /> : <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Se editan el título y el texto de cada paso; el orden y la pestaña que resalta son fijos.</Text>}
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {pasos.map((p, i) => (
          <Fila
            key={p.id}
            titulo={p.titulo}
            detalle={p.texto}
            derecha={hayTextoDePaso(p.id) ? <Insignia texto="Editado" color={colores.azul} fondo={fondos.tarjeta} /> : undefined}
            onPress={recorridoPropioGuardado() ? undefined : () => { setError(null); setEdicion({ tipo: 'paso', id: p.id, t: { titulo: p.titulo, texto: p.texto } }); }}
            ultima={i === pasos.length - 1}
          />
        ))}
      </Tarjeta>

      <Seccion>Carnet de socio</Seccion>
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Lo que ve quien todavía no tiene carnet digital: el costo y cómo se habilita.</Text>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          titulo="Explicación del carnet"
          detalle={avisoCarnet()}
          derecha={hayAvisoCarnetPropio() ? <Insignia texto="Editado" color={colores.azul} fondo={fondos.tarjeta} /> : undefined}
          onPress={() => { setError(null); setEdicion({ tipo: 'carnet', texto: avisoCarnet() }); }}
          ultima
        />
      </Tarjeta>

      <Hoja
        visible={edicion != null}
        titulo={edicion?.tipo === 'carnet' ? 'Texto del carnet' : edicion?.tipo === 'paso' ? 'Editar paso' : edicion?.tipo === 'termino' && edicion.indice == null ? 'Nuevo término' : 'Editar término'}
        onCerrar={() => setEdicion(null)}
        pie={<Boton texto="Guardar" icono="checkmark" onPress={guardar} cargando={guardando} />}
      >
        {edicion?.tipo === 'carnet' && (
          <>
            <Campo etiqueta="Explicación" value={edicion.texto} onChangeText={(texto) => setEdicion({ tipo: 'carnet', texto })} multiline maxLength={400} />
            {hayAvisoCarnetPropio() && <Boton texto="Volver al texto original" variante="fantasma" icono="refresh" onPress={() => guardarCarnet(null)} deshabilitado={guardando} />}
          </>
        )}
        {edicion?.tipo === 'termino' && (
          <>
            <Campo etiqueta="Término" value={edicion.t.termino} onChangeText={(termino) => setEdicion({ ...edicion, t: { ...edicion.t, termino } })} maxLength={80} />
            <Campo etiqueta="Explicación" value={edicion.t.texto} onChangeText={(texto) => setEdicion({ ...edicion, t: { ...edicion.t, texto } })} multiline maxLength={600} />
            {edicion.indice != null && confirmarQuitar && <Mensaje texto="¿Seguro? El término desaparece del glosario de todos. Tocá de nuevo para quitarlo." />}
            {edicion.indice != null && <Boton texto={confirmarQuitar ? 'Sí, quitar' : 'Quitar este término'} variante="peligro" icono="trash-outline" onPress={quitarTermino} deshabilitado={guardando} />}
          </>
        )}
        {edicion?.tipo === 'paso' && (
          <>
            <Campo etiqueta="Título" value={edicion.t.titulo} onChangeText={(titulo) => setEdicion({ ...edicion, t: { ...edicion.t, titulo } })} maxLength={80} />
            <Campo etiqueta="Texto" value={edicion.t.texto} onChangeText={(texto) => setEdicion({ ...edicion, t: { ...edicion.t, texto } })} multiline maxLength={500} />
            {hayTextoDePaso(edicion.id) && (
              <Boton texto="Volver al texto original" variante="fantasma" icono="refresh" onPress={() => guardarPaso(edicion.id, null)} deshabilitado={guardando} />
            )}
          </>
        )}
        <Mensaje texto={error} />
      </Hoja>
    </Pantalla>
  );
}
