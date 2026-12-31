import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Confirmacion } from '../../components/Confirmacion';
import { Switch, Text, View } from 'react-native';
import { cuandoAhora, cuandoDesde, estadoNotificacion, resolverCuando, SelectorCarrera, SelectorCuando, VistaPrevia, type Cuando } from '../../components/admin';
import { BarraSuperior, Boton, Campo, Cargando, Fila, Insignia, Mensaje, Pantalla, Seccion, Tarjeta } from '../../components/ui';
import { borrarAviso, cargarAvisosAdmin, cargarCarreras, guardarAviso, notificacionDeAviso } from '../../datos/admin';
import { LIMITE_AVISO, LIMITE_TITULO, TITULO_RECOMENDADO, validarMensaje } from '../../lib/programacion';
import type { AvisoDb, Carrera, NotificacionDb } from '../../lib/tipos-db';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';
import { aTextoPlano, desdeTextoPlano, leerContenido, portadaDe, validarContenido, type BloqueAviso, type ContenidoAviso } from '../../lib/aviso-formato';
import { EditorAviso } from '../../components/editor-aviso';
import { useCuenta } from '../../components/useCuenta';
import { volverA } from '../../components/Transformacion';

const volver = () => volverA('/admin/avisos');

/** Texto simple del aviso (notificación, lista y celulares viejos). Un afiche sin texto usa su título. */
const cuerpoDe = (c: ContenidoAviso, titulo: string) => aTextoPlano(c).trim() || titulo.trim();

/** Saca los espacios de sobra de cada parte antes de guardar. */
function limpiar(bloques: BloqueAviso[]): ContenidoAviso {
  return {
    v: 1,
    guardado: new Date().toISOString(),
    bloques: bloques.map((b) => {
      if (b.t === 'imagen') return { ...b, pie: b.pie?.trim() || undefined };
      if (b.t === 'separador') return b;
      if (b.t === 'boton') return { ...b, texto: b.texto.trim(), url: b.url.trim() };
      return { ...b, texto: b.texto.trim() } as BloqueAviso;
    }),
  };
}

export default function EditarAviso() {
  const miCuenta = useCuenta();
  useTema();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = Boolean(id);
  const [cargando, setCargando] = useState(editando);
  const [original, setOriginal] = useState<AvisoDb | null>(null);
  const [notif, setNotif] = useState<NotificacionDb | null>(null);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [titulo, setTitulo] = useState('');
  const [bloques, setBloques] = useState<BloqueAviso[]>([]);
  const [carrera, setCarrera] = useState<string | null>(null);
  const [cuando, setCuando] = useState<Cuando>(cuandoAhora());
  const [notificar, setNotificar] = useState(true);
  const [visible, setVisible] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  // Publicar ya con notificación le llega a mucha gente: se confirma con el alcance a la vista.
  const [confirmarPublicar, setConfirmarPublicar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cargarCarreras().then(setCarreras).catch(() => setError('No se pudieron cargar las carreras. Salí y volvé a entrar antes de publicar: sin la lista no se puede elegir a quién le llega.'));
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const lista = await cargarAvisosAdmin();
      const a = lista.find((x) => x.id === id) ?? null;
      setOriginal(a);
      if (a) {
        setTitulo(a.titulo);
        // Un aviso de solo texto (de antes del editor) se abre como partes sueltas, sin perder nada.
        setBloques((leerContenido(a.contenido) ?? desdeTextoPlano(a.cuerpo, a.imagen_url)).bloques);
        setCarrera(a.carrera_id ?? null);
        setCuando(cuandoDesde(a.publicar_en));
        setNotificar(a.notificar);
        setVisible(a.publicado);
        setNotif(await notificacionDeAviso(a.id));
      } else {
        setError('Este aviso ya no existe: otro administrador lo borró. Volvé a la lista.');
      }
    })()
      .catch((e) => setError(textoError(e, 'No se pudo cargar el aviso.')))
      .finally(() => setCargando(false));
  }, [id]);

  const yaEnviada = notif?.estado === 'enviada';
  // Una que falló o no tenía a quién llegar tampoco se vuelve a mandar al editar (la base solo
  // reencola las pendientes y las canceladas).
  const sinReenvio = yaEnviada || notif?.estado === 'error' || notif?.estado === 'sin_destinatarios';
  const detalleNotificacion = yaEnviada
    ? 'Ya se envió: editar el aviso no la vuelve a mandar.'
    : notif?.estado === 'error'
      ? 'No se pudo enviar. Editar el aviso no la vuelve a mandar: para avisar de nuevo, creá otro aviso.'
      : notif?.estado === 'sin_destinatarios'
        ? 'No había celulares a los que mandarla. Editar el aviso no la vuelve a mandar.'
        : 'Les llega al celular cuando se publica.';
  const yaPublicado = Boolean(original && new Date(original.publicar_en ?? original.created_at) <= new Date());

  // Revisa todo antes de guardar (y antes de pedir confirmación): null si hay un error, que queda a la vista.
  const validar = () => {
    setError(null);
    const contenido = limpiar(bloques);
    const e = validarContenido(contenido) ?? validarMensaje(titulo, cuerpoDe(contenido, titulo), { limiteCuerpo: LIMITE_AVISO });
    if (e) {
      setError(e);
      return null;
    }
    const r = resolverCuando(cuando);
    if ('error' in r) {
      setError(r.error);
      return null;
    }
    return { contenido, r };
  };

  const guardar = async () => {
    const v = validar();
    if (!v) return;
    const { contenido, r } = v;
    // Un aviso que ya salió conserva su fecha original al editarlo.
    const publicarEn = cuando.modo === 'ahora' && yaPublicado && original ? (original.publicar_en ?? original.created_at) : r.fecha.toISOString();
    setGuardando(true);
    try {
      await guardarAviso(miCuenta, id ?? null, {
        titulo: titulo.trim(), cuerpo: cuerpoDe(contenido, titulo), imagen_url: portadaDe(contenido), contenido, notificar, publicado: visible, publicar_en: publicarEn, carrera_id: carrera,
      });
      volver();
    } catch (err) {
      setError(textoError(err, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!id) return;
    setConfirmarBorrar(false);
    setGuardando(true);
    try {
      await borrarAviso(miCuenta, id);
      volver();
    } catch (err) {
      setError(textoError(err, 'No se pudo borrar.'));
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Editar aviso" onVolver={volver} />
        <Cargando />
      </Pantalla>
    );
  }

  const estado = notif ? estadoNotificacion(notif.estado, notif.destinatarios, notif.enviada_en ?? notif.programada_para) : null;
  let textoBoton = 'Guardar cambios';
  if (!editando) textoBoton = cuando.modo === 'programar' ? 'Programar aviso' : notificar ? 'Publicar y notificar' : 'Publicar';

  return (
    <Pantalla>
      <BarraSuperior titulo={editando ? 'Editar aviso' : 'Nuevo aviso'} onVolver={volver} />

      {estado && (
        <View style={{ flexDirection: 'row', marginBottom: espacio.m }}>
          <Insignia texto={`Notificación: ${estado.texto}`} color={estado.color} fondo={estado.fondo} icono="notifications" />
        </View>
      )}

      <Campo
        etiqueta="Título"
        value={titulo}
        onChangeText={setTitulo}
        maxLength={LIMITE_TITULO}
        placeholder="Ej.: Asamblea general del CEQ"
        ayuda={titulo.length > TITULO_RECOMENDADO ? 'En la notificación se puede cortar: mejor un título corto.' : undefined}
      />
      <EditorAviso bloques={bloques} onCambio={setBloques} onError={setError} onOcupado={setSubiendoFoto} />

      <SelectorCarrera carreras={carreras} valor={carrera} onCambio={setCarrera} mostrarAlcance={notificar && !sinReenvio} />

      <Seccion>Cuándo se publica</Seccion>
      <SelectorCuando valor={cuando} onCambio={setCuando} textoAhora={editando && yaPublicado ? 'Ya publicado' : 'Ahora'} />

      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="notifications-outline"
          titulo="Enviar notificación"
          detalle={detalleNotificacion}
          derecha={<Switch value={notificar} onValueChange={setNotificar} disabled={sinReenvio} accessibilityLabel="Enviar notificación" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
          ultima={!editando}
        />
        {editando && (
          <Fila
            icono="eye-outline"
            titulo="Visible en la app"
            detalle="Apagalo para ocultar el aviso sin borrarlo."
            derecha={<Switch value={visible} onValueChange={setVisible} accessibilityLabel="Visible en la app" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
            ultima
          />
        )}
      </Tarjeta>

      {notificar && !sinReenvio && <VistaPrevia titulo={titulo} cuerpo={cuerpoDe({ v: 1, bloques }, titulo)} />}

      <Mensaje texto={error} />
      <Boton
        texto={textoBoton}
        icono={cuando.modo === 'programar' ? 'time' : 'send'}
        onPress={() => {
          // Primero se revisan los datos (texto, imagen y fecha), para no confirmar en vano.
          const v = validar();
          if (!v) return;
          // Sale ya si la fecha resuelta es ahora o dentro de un minuto (también "Programar" con una hora que ya llegó).
          const publicaYa = v.r.fecha.getTime() <= Date.now() + 60_000;
          // Se vuelve a encolar si no había notificación, si estaba cancelada o pendiente para después;
          // con "Ahora" en un aviso que todavía no salió, cualquier pendiente sale ya.
          const pendienteFutura = notif?.estado === 'pendiente' && !!notif.programada_para && new Date(notif.programada_para) > new Date();
          const reenviable = !notif || notif.estado === 'cancelada' || pendienteFutura || (notif.estado === 'pendiente' && cuando.modo === 'ahora' && !yaPublicado);
          const sale = notificar && visible && publicaYa && reenviable;
          if (!sale) return void guardar();
          setConfirmarPublicar(true);
        }}
        cargando={guardando}
        deshabilitado={subiendoFoto || (editando && !original)}
      />
      <Confirmacion
        visible={confirmarPublicar}
        titulo={editando ? '¿Guardar y notificar ahora?' : '¿Publicar y notificar ahora?'}
        detalle={`Les llega una notificación al celular a ${carrera ? `quienes estudian ${carreras.find((c) => c.id === carrera)?.nombre ?? 'esa carrera'}` : 'estudiantes de todas las carreras'} apenas ${editando ? 'lo guardes' : 'lo publiques'}. La notificación no se puede retirar después.`}
        textoBoton={editando ? 'Guardar y notificar' : 'Publicar y notificar'}
        icono="send"
        cargando={guardando}
        onConfirmar={() => { setConfirmarPublicar(false); void guardar(); }}
        onCancelar={() => setConfirmarPublicar(false)}
      />
      {editando && (
        <>
          <Boton texto="Borrar aviso" variante="peligro" icono="trash-outline" onPress={() => setConfirmarBorrar(true)} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
          <Confirmacion
            visible={confirmarBorrar}
            titulo="¿Borrar este aviso?"
            detalle="El aviso desaparece de la app para todos. No se puede deshacer."
            textoBoton="Sí, borrar"
            icono="trash-outline"
            tono="peligro"
            cargando={guardando}
            onConfirmar={() => void borrar()}
            onCancelar={() => setConfirmarBorrar(false)}
          />
        </>
      )}
      <Text style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
