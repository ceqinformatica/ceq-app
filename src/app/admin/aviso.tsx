import { router, useLocalSearchParams } from 'expo-router';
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

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin/avisos'));

export default function EditarAviso() {
  useTema();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editando = Boolean(id);
  const [cargando, setCargando] = useState(editando);
  const [original, setOriginal] = useState<AvisoDb | null>(null);
  const [notif, setNotif] = useState<NotificacionDb | null>(null);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [titulo, setTitulo] = useState('');
  const [cuerpo, setCuerpo] = useState('');
  const [imagen, setImagen] = useState('');
  const [carrera, setCarrera] = useState<string | null>(null);
  const [cuando, setCuando] = useState<Cuando>(cuandoAhora());
  const [notificar, setNotificar] = useState(true);
  const [visible, setVisible] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  // Publicar ya con notificación le llega a mucha gente: se confirma con el alcance a la vista.
  const [confirmarPublicar, setConfirmarPublicar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cargarCarreras().then(setCarreras).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const lista = await cargarAvisosAdmin();
      const a = lista.find((x) => x.id === id) ?? null;
      setOriginal(a);
      if (a) {
        setTitulo(a.titulo);
        setCuerpo(a.cuerpo);
        setImagen(a.imagen_url ?? '');
        setCarrera(a.carrera_id ?? null);
        setCuando(cuandoDesde(a.publicar_en));
        setNotificar(a.notificar);
        setVisible(a.publicado);
        setNotif(await notificacionDeAviso(a.id));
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
    const e = validarMensaje(titulo, cuerpo, { limiteCuerpo: LIMITE_AVISO });
    if (e) {
      setError(e);
      return null;
    }
    const img = imagen.trim();
    if (img && !/^https:\/\/\S+$/i.test(img)) {
      setError('La imagen tiene que ser un enlace que empiece con https://');
      return null;
    }
    const r = resolverCuando(cuando);
    if ('error' in r) {
      setError(r.error);
      return null;
    }
    return { img, r };
  };

  const guardar = async () => {
    const v = validar();
    if (!v) return;
    const { img, r } = v;
    // Un aviso que ya salió conserva su fecha original al editarlo.
    const publicarEn = cuando.modo === 'ahora' && yaPublicado && original ? (original.publicar_en ?? original.created_at) : r.fecha.toISOString();
    setGuardando(true);
    try {
      await guardarAviso(id ?? null, {
        titulo: titulo.trim(), cuerpo: cuerpo.trim(), imagen_url: img || null, notificar, publicado: visible, publicar_en: publicarEn, carrera_id: carrera,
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
    if (!confirmarBorrar) return setConfirmarBorrar(true);
    setGuardando(true);
    try {
      await borrarAviso(id);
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
      <Campo etiqueta="Texto" value={cuerpo} onChangeText={setCuerpo} multiline placeholder="Qué, cuándo y dónde." />
      <Campo etiqueta="Imagen (opcional)" value={imagen} onChangeText={setImagen} placeholder="https://…" autoCapitalize="none" keyboardType="url" ayuda="Enlace a una imagen ya publicada (por ejemplo, la de Instagram o la web)." />

      <SelectorCarrera carreras={carreras} valor={carrera} onCambio={setCarrera} mostrarAlcance={notificar} />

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

      {notificar && !sinReenvio && <VistaPrevia titulo={titulo} cuerpo={cuerpo} />}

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
          {confirmarBorrar && <Mensaje texto="¿Seguro? El aviso desaparece de la app para todos. Tocá de nuevo para borrarlo." />}
          <Boton texto={confirmarBorrar ? 'Sí, borrar' : 'Borrar aviso'} variante="peligro" icono="trash-outline" onPress={borrar} deshabilitado={guardando} estilo={{ marginTop: espacio.m }} />
        </>
      )}
      <Text style={{ height: espacio.xl }} />
    </Pantalla>
  );
}
