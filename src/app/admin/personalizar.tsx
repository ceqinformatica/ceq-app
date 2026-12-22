import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Interruptor } from '../../components/admin-catalogo';
import { BarraSuperior, Boton, BotonIcono, Campo, Cargando, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarTextosAdmin, guardarTextoApp } from '../../datos/reglamento';
import { usarDatos } from '../../datos/usarDatos';
import { ajustesApp, fijarAjustesApp, FUNCIONES, funcionesOrdenadas, ORDENABLES, hayTextoPropio, MAX_REDES, TEXTOS, textoApp, validarRed, validarTextoApp, valorGuardable, type AjustesApp, type IdFuncion, type IdTexto, type Red } from '../../lib/ajustes-app';
import { textoError } from '../../lib/errores';
import { fijarTextos } from '../../lib/textos-app';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
type Edicion = { tipo: 'texto'; id: IdTexto; valor: string } | { tipo: 'red'; indice: number | null; r: Red };

/** Todo lo que el CEQ puede acomodar sin pedir una versión nueva: funciones visibles, títulos y redes. */
export default function PersonalizarAdmin() {
  useTema();
  const { datos, cargando, error: errorCarga, recargar } = usarDatos(async () => {
    const filas = await cargarTextosAdmin();
    fijarTextos(filas);
    return filas;
  }, []);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);

  const ocupado = useRef(false);
  const guardarTodo = async (nuevo: AjustesApp) => {
    if (ocupado.current) return; // un toque más mientras se guarda partiría del estado viejo
    ocupado.current = true;
    setGuardando(true);
    setError(null);
    try {
      const valor = valorGuardable(nuevo);
      await guardarTextoApp('ajustes', valor);
      fijarAjustesApp(valor); // aunque falle la relectura, lo que se ve es lo guardado
      setEdicion(null);
      setConfirmarQuitar(false);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      ocupado.current = false;
      setGuardando(false);
    }
  };

  const alternar = (id: IdFuncion, visible: boolean) => {
    const actual = ajustesApp();
    const apagadas = visible ? actual.apagadas.filter((x) => x !== id) : [...actual.apagadas, id];
    return guardarTodo({ ...actual, apagadas });
  };
  const mover = (id: IdFuncion, delta: -1 | 1) => {
    const actual = ajustesApp();
    const orden = funcionesOrdenadas();
    const fila = orden.filter((x) => (ORDENABLES as readonly string[]).includes(x));
    const i = fila.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= fila.length) return;
    const a = orden.indexOf(fila[i]);
    const b = orden.indexOf(fila[j]);
    [orden[a], orden[b]] = [orden[b], orden[a]];
    return guardarTodo({ ...actual, orden });
  };
  const abrir = (e: Edicion) => { setError(null); setConfirmarQuitar(false); setEdicion(e); };

  const guardar = () => {
    if (!edicion) return;
    const actual = ajustesApp();
    if (edicion.tipo === 'texto') {
      const r = validarTextoApp(edicion.id, edicion.valor);
      if ('error' in r) return setError(r.error);
      const textos = { ...actual.textos };
      // Igual al original: no se guarda como propio (así sigue al original si cambia).
      if (r.texto === TEXTOS.find((t) => t.id === edicion.id)?.defecto) delete textos[edicion.id];
      else textos[edicion.id] = r.texto;
      return void guardarTodo({ ...actual, textos });
    }
    const r = validarRed(edicion.r);
    if ('error' in r) return setError(r.error);
    const redes = [...actual.redes];
    if (edicion.indice == null) {
      if (redes.length >= MAX_REDES) return setError(`Hay un máximo de ${MAX_REDES} redes.`);
      redes.push(r.red);
    } else redes[edicion.indice] = r.red;
    void guardarTodo({ ...actual, redes });
  };

  const volverAlOriginal = (id: IdTexto) => {
    const actual = ajustesApp();
    const textos = { ...actual.textos };
    delete textos[id];
    return guardarTodo({ ...actual, textos });
  };
  const quitarRed = () => {
    if (edicion?.tipo !== 'red' || edicion.indice == null) return;
    if (!confirmarQuitar) return setConfirmarQuitar(true);
    const actual = ajustesApp();
    return guardarTodo({ ...actual, redes: actual.redes.filter((_, i) => i !== edicion.indice) });
  };

  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Personalizar la app" onVolver={volver} /><Cargando /></Pantalla>;
  // Sin lo guardado cargado no se edita: guardar pisaría los ajustes que ya hay.
  if (!datos) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Personalizar la app" onVolver={volver} />
        <Mensaje texto={errorCarga ?? 'No se pudo cargar.'} />
        <Boton texto="Reintentar" icono="refresh" onPress={recargar} />
      </Pantalla>
    );
  }
  const actual = ajustesApp();
  const grupos = [...new Set(TEXTOS.map((t) => t.grupo))];
  const def = edicion?.tipo === 'texto' ? TEXTOS.find((t) => t.id === edicion.id) : null;

  return (
    <Pantalla>
      <BarraSuperior titulo="Personalizar la app" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Elegí qué se muestra y cómo se llaman los títulos principales. Los cambios llegan a todos los estudiantes sin versión nueva de la app. Las reglas académicas no se tocan desde acá: están en Reglamento y en Carreras y planes.
      </Text>
      <Mensaje texto={errorCarga} />
      <Mensaje texto={error && !edicion ? error : null} />

      <Seccion>Qué se muestra</Seccion>
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Apagar algo solo lo esconde en la pestaña CEQ; no borra nada y se vuelve a prender cuando quieras. Con las flechas elegís el orden de las cuatro filas de servicios.</Text>
      <Tarjeta>
        {funcionesOrdenadas().map((id) => {
          const f = FUNCIONES.find((x) => x.id === id)!;
          const filas = funcionesOrdenadas().filter((x) => (ORDENABLES as readonly string[]).includes(x));
          const k = filas.indexOf(id);
          return (
            <View key={id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Interruptor titulo={f.titulo} detalle={f.detalle} valor={!actual.apagadas.includes(id)} onCambio={(v) => alternar(id, v)} />
              </View>
              {k >= 0 && <BotonIcono icono="chevron-up" etiqueta={`Subir ${f.titulo}`} plano deshabilitado={k === 0 || guardando} onPress={() => mover(id, -1)} />}
              {k >= 0 && <BotonIcono icono="chevron-down" etiqueta={`Bajar ${f.titulo}`} plano deshabilitado={k === filas.length - 1 || guardando} onPress={() => mover(id, 1)} />}
            </View>
          );
        })}
      </Tarjeta>

      {grupos.map((g) => (
        <Fragmento key={g} titulo={`Títulos: ${g}`}>
          {TEXTOS.filter((t) => t.grupo === g).map((t, i, todos) => (
            <Fila
              key={t.id}
              titulo={textoApp(t.id)}
              detalle={t.donde}
              derecha={hayTextoPropio(t.id) ? <Insignia texto="Editado" color={colores.azul} fondo={fondos.tarjeta} /> : undefined}
              onPress={() => abrir({ tipo: 'texto', id: t.id, valor: textoApp(t.id) })}
              ultima={i === todos.length - 1}
            />
          ))}
        </Fragmento>
      ))}

      <Seccion accion={{ texto: '+ Nueva red', onPress: () => abrir({ tipo: 'red', indice: null, r: { etiqueta: '', enlace: '' } }) }}>Redes y enlaces del CEQ</Seccion>
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Aparecen en la sección de contacto de la pestaña CEQ. Por ejemplo: Instagram, página web, grupo de WhatsApp.</Text>
      {actual.redes.length ? (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {actual.redes.map((r, i) => (
            <Fila key={`${r.etiqueta}-${i}`} icono="globe-outline" titulo={r.etiqueta} detalle={r.enlace} onPress={() => abrir({ tipo: 'red', indice: i, r: { ...r } })} ultima={i === actual.redes.length - 1} />
          ))}
        </Tarjeta>
      ) : (
        <Mensaje tipo="info" texto="Todavía no cargaste ninguna red." />
      )}

      <Hoja
        visible={edicion != null}
        titulo={edicion?.tipo === 'red' ? (edicion.indice == null ? 'Nueva red' : 'Editar red') : 'Editar título'}
        onCerrar={() => setEdicion(null)}
        pie={<Boton texto="Guardar" icono="checkmark" onPress={guardar} cargando={guardando} />}
      >
        {edicion?.tipo === 'texto' && def && (
          <>
            <Campo etiqueta={def.donde} value={edicion.valor} onChangeText={(valor) => setEdicion({ ...edicion, valor })} maxLength={def.max} ayuda={`Original: ${def.defecto}`} />
            {hayTextoPropio(def.id) && <Boton texto="Volver al original" variante="fantasma" icono="refresh" onPress={() => volverAlOriginal(def.id)} deshabilitado={guardando} />}
          </>
        )}
        {edicion?.tipo === 'red' && (
          <>
            <Campo etiqueta="Nombre" value={edicion.r.etiqueta} onChangeText={(etiqueta) => setEdicion({ ...edicion, r: { ...edicion.r, etiqueta } })} maxLength={40} placeholder="Instagram" />
            <Campo etiqueta="Enlace" value={edicion.r.enlace} onChangeText={(enlace) => setEdicion({ ...edicion, r: { ...edicion.r, enlace } })} autoCapitalize="none" keyboardType="url" placeholder="https://" maxLength={300} />
            {edicion.indice != null && confirmarQuitar && <Mensaje texto="¿Seguro? Desaparece de la app de todos. Tocá de nuevo para quitarla." />}
            {edicion.indice != null && <Boton texto={confirmarQuitar ? 'Sí, quitar' : 'Quitar esta red'} variante="peligro" icono="trash-outline" onPress={quitarRed} deshabilitado={guardando} />}
          </>
        )}
        <Mensaje texto={error} />
      </Hoja>
    </Pantalla>
  );
}

function Fragmento({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <Seccion>{titulo}</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>{children}</Tarjeta>
    </>
  );
}
