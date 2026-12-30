import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { abrirEnlace, compartirTexto } from '../lib/abrir-enlace';
import { TarjetaTutoria } from '../components/TarjetaTutoria';
import { AvisoSinConexion, Boton, BarraSuperior, Campo, Cargando, Chip, EstadoVacio, Fila, Hoja, Mensaje, Opcion, Pantalla, s, Segmentado, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { bloquearTutor, borrarMiTutoria, cargarBloqueados, cargarMiTutoria, cargarTutorias, desbloquearTutor, guardarMiTutoria, pausarMiTutoria, reportarTutoria, whatsappDeTutoria } from '../datos/tutorias';
import { usarDatos } from '../datos/usarDatos';
import { confirmarAccion } from '../lib/confirmar';
import { textoError } from '../lib/errores';
import {
  agregarMateria, buscarTutorias, enlaceWhatsApp, estadoMiTutoria, materiaBuscada, materiasOfrecidas, MAX_DESCRIPCION, MAX_MATERIAS, MODALIDADES, MOTIVOS_REPORTE,
  telefonoLegible, textoCompartir, validarTutoria, type MiTutoria, type Modalidad, type MotivoReporte, type TutoriaPublica,
} from '../lib/tutorias';
import { AVISO_REPORTE } from '../lib/vetos';
import { espacio } from '../tema';
import { useCuenta } from '../components/useCuenta';
import { volverA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/ceq');

async function cargar(uid: string) {
  const [lista, mia, bloqueados] = await Promise.all([cargarTutorias(), cargarMiTutoria(uid), cargarBloqueados()]);
  return { lista, mia, bloqueados };
}

/** Tutorías entre estudiantes: buscar clases particulares y ofrecer las propias. */
export default function Tutorias() {
  const miCuenta = useCuenta();
  useTema();
  const { sesion, perfil } = useSesion();
  const uid = sesion?.user.id ?? '';
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(() => cargar(uid), [uid], { cache: 'tutorias' });
  const [vista, setVista] = useState<'busco' | 'ofrezco'>('busco');
  const [busqueda, setBusqueda] = useState('');
  const [modalidad, setModalidad] = useState<Modalidad | 'todas'>('todas');
  const [menu, setMenu] = useState<TutoriaPublica | null>(null);
  const [reportando, setReportando] = useState<TutoriaPublica | null>(null);
  const [formulario, setFormulario] = useState(false);
  const [verBloqueados, setVerBloqueados] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);

  const lista = datos?.lista ?? [];
  const mia = datos?.mia ?? null;
  const encontradas = buscarTutorias(lista, busqueda, modalidad);
  const atajos = materiasOfrecidas(lista, 6);
  const bloqueados = datos?.bloqueados ?? [];

  const abrir = (url: string) => abrirEnlace(url).catch(() => setAviso({ tipo: 'error', texto: 'No se pudo abrir en este celular.' }));
  // El número no viene en la lista: se pide al usarlo. Mientras llega, un segundo toque no hace nada.
  const pidiendo = useRef(false);
  const conNumero = async (t: TutoriaPublica, usar: (whatsapp: string) => Promise<unknown>) => {
    if (pidiendo.current) return;
    pidiendo.current = true;
    setAviso(null);
    try {
      const whatsapp = mia && t.id === mia.id ? mia.whatsapp : await whatsappDeTutoria(t.id);
      await usar(whatsapp);
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo abrir. Probá de nuevo.') });
    } finally {
      pidiendo.current = false;
    }
  };
  const compartir = (t: TutoriaPublica) => void conNumero(t, (whatsapp) => compartirTexto(textoCompartir({ ...t, whatsapp })).catch(() => undefined));
  const escribir = (t: TutoriaPublica) => void conNumero(t, (whatsapp) => abrir(enlaceWhatsApp({ ...t, whatsapp }, perfil?.nombre, materiaBuscada(t, busqueda))));

  const hacer = async (accion: () => Promise<void>, ok: string) => {
    setAviso(null);
    try {
      await accion();
      setAviso({ tipo: 'exito', texto: ok });
      recargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo hacer.') });
    }
  };
  const bloquear = (t: TutoriaPublica) => {
    setMenu(null);
    confirmarAccion(`¿Bloquear a ${t.nombre}?`, 'No vas a volver a ver sus publicaciones, y ella o él tampoco las tuyas. Lo podés deshacer desde "Personas bloqueadas".', 'Bloquear',
      () => void hacer(() => bloquearTutor(miCuenta, t.id), `Bloqueaste a ${t.nombre}.`));
  };
  const pausar = () => mia && void hacer(() => pausarMiTutoria(miCuenta, mia.id, !mia.pausada), mia.pausada ? 'Tu publicación volvió a verse.' : 'Pausaste tu publicación: nadie la ve.');
  const borrar = () => {
    setMenu(null);
    if (!mia) return;
    confirmarAccion('¿Borrar tu publicación?', 'Deja de verse y se borra tu número de la app. No se puede deshacer.', 'Borrar', () => void hacer(() => borrarMiTutoria(miCuenta, mia.id), 'Borraste tu publicación.'));
  };
  const editar = () => { setMenu(null); setFormulario(true); };

  const comoLista = (m: MiTutoria): TutoriaPublica => ({ id: m.id, nombre: m.nombre, materias: m.materias, modalidad: m.modalidad, descripcion: m.descripcion, created_at: m.created_at, es_mia: true });

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Tutorías" onVolver={volver} />
      <Segmentado opciones={[{ valor: 'busco', texto: 'Busco tutor' }, { valor: 'ofrezco', texto: 'Ofrezco clases' }]} valor={vista} onCambio={(v) => { setAviso(null); setVista(v); }} />
      <View style={{ height: espacio.m }} />
      <Mensaje texto={aviso?.texto ?? null} tipo={aviso?.tipo} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />

      <Cambia clave={vista}>
      {vista === 'busco' ? (
        <>
          <Campo etiqueta="Buscar" value={busqueda} onChangeText={setBusqueda} placeholder="Materia o nombre" returnKeyType="search" autoCorrect={false} limpiable />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
            {([{ valor: 'todas', texto: 'Todas' }, ...MODALIDADES.filter((m) => m.valor !== 'ambas')] as { valor: Modalidad | 'todas'; texto: string }[]).map((m) => (
              <Chip key={m.valor} texto={m.texto} elegido={modalidad === m.valor} onPress={() => setModalidad(m.valor)} />
            ))}
          </View>
          {atajos.length > 1 && !busqueda ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
              {atajos.map((m) => <Chip key={m} texto={m} icono="book-outline" onPress={() => setBusqueda(m)} />)}
            </View>
          ) : null}
          <Cambia clave={modalidad}>
          {cargando && !datos ? (
            <Cargando />
          ) : !datos ? (
            <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar las tutorías" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
          ) : encontradas.length ? (
            encontradas.map((t) => (
              <TarjetaTutoria key={t.id} tutoria={t} onWhatsApp={() => escribir(t)} onCompartir={() => compartir(t)} onMas={() => setMenu(t)} />
            ))
          ) : (
            <EstadoVacio
              icono="school-outline"
              titulo={lista.length ? 'No encontramos tutores' : 'Todavía no hay tutores'}
              texto={lista.length ? 'Probá con otra materia o cambiá la modalidad.' : 'Sé la primera o el primero: en "Ofrezco clases" podés publicar lo que enseñás.'}
              accion={lista.length ? undefined : { texto: 'Ofrecer clases', onPress: () => setVista('ofrezco') }}
            />
          )}
          </Cambia>
          {bloqueados.length ? (
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              <Fila icono="ban-outline" titulo="Personas bloqueadas" detalle={`${bloqueados.length} ${bloqueados.length === 1 ? 'persona' : 'personas'}`} onPress={() => setVerBloqueados(true)} ultima />
            </Tarjeta>
          ) : null}
        </>
      ) : cargando && !datos ? (
        <Cargando />
      ) : !datos ? (
        <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tu publicación" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
      ) : mia ? (
        <>
          {estadoMiTutoria(mia).tono !== 'ok' && <Mensaje texto={`${estadoMiTutoria(mia).texto}. ${estadoMiTutoria(mia).detalle}${mia.moderacion === 'quitada' && mia.motivo_quitada ? ` Motivo: ${mia.motivo_quitada}` : ''}`} tipo={estadoMiTutoria(mia).tono === 'error' ? 'error' : 'info'} />}
          <TarjetaTutoria tutoria={comoLista(mia)} estado={estadoMiTutoria(mia)} onWhatsApp={() => undefined} onCompartir={mia.moderacion === 'aprobada' && !mia.pausada ? () => compartir(comoLista(mia)) : undefined} onMas={mia.moderacion !== 'quitada' ? () => setMenu(comoLista(mia)) : undefined} />
          <View style={{ height: espacio.m }} />
          {mia.moderacion !== 'quitada' ? <Boton texto="Editar mi publicación" icono="create-outline" variante="suave" onPress={editar} /> : null}
          {mia.moderacion !== 'quitada' ? <Boton texto={mia.pausada ? 'Mostrar de nuevo' : 'Pausar mi publicación'} icono={mia.pausada ? 'eye-outline' : 'pause-outline'} variante="secundario" onPress={pausar} /> : null}
          {mia.moderacion !== 'quitada' ? <Boton texto="Borrar mi publicación" icono="trash-outline" variante="peligro" onPress={borrar} /> : null}
        </>
      ) : (
        <>
          <EstadoVacio icono="school-outline" titulo="Ofrecé clases particulares" texto="Sumá las materias que enseñás, cómo das las clases y tu WhatsApp. Quien te busque te escribe con un mensaje ya armado." />
          <Boton texto="Ofrecer clases" icono="add" onPress={() => setFormulario(true)} />
        </>
      )}
      </Cambia>
      <View style={{ height: espacio.xl }} />

      <HojaMenu
        tutoria={menu}
        onCerrar={() => setMenu(null)}
        onReportar={(t) => { setMenu(null); setReportando(t); }}
        onBloquear={bloquear}
        onEditar={editar}
        onPausar={() => { setMenu(null); pausar(); }}
        onBorrar={borrar}
        pausada={!!mia?.pausada}
        moderacion={mia?.moderacion ?? 'aprobada'}
      />
      <HojaReporte
        tutoria={reportando}
        onCerrar={() => setReportando(null)}
        onEnviado={() => { setReportando(null); setAviso({ tipo: 'exito', texto: 'Gracias. El CEQ va a revisar la publicación.' }); recargar(); }}
      />
      <HojaFormulario
        visible={formulario}
        mia={mia}
        nombreInicial={perfil?.nombre ?? ''}
        onCerrar={() => setFormulario(false)}
        onGuardada={() => { setFormulario(false); setAviso({ tipo: 'exito', texto: mia ? 'Cambios guardados.' : 'Listo: tu publicación quedó guardada.' }); recargar(); }}
      />
      <Hoja visible={verBloqueados} titulo="Personas bloqueadas" onCerrar={() => setVerBloqueados(false)}>
        {bloqueados.map((b) => (
          <Tarjeta key={b.id} estilo={{ marginBottom: espacio.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m }}>
              <Text style={[s.filaTitulo, { flex: 1 }]} numberOfLines={1}>{b.nombre}</Text>
              <Boton texto="Desbloquear" variante="suave" compacto onPress={() => void hacer(() => desbloquearTutor(miCuenta, b.id), `Desbloqueaste a ${b.nombre}.`).then(() => bloqueados.length <= 1 && setVerBloqueados(false))} />
            </View>
          </Tarjeta>
        ))}
        <View style={{ height: espacio.l }} />
      </Hoja>
    </Pantalla>
  );
}

function HojaMenu({ tutoria, onCerrar, onReportar, onBloquear, onEditar, onPausar, onBorrar, pausada, moderacion }: {
  tutoria: TutoriaPublica | null; onCerrar: () => void; onReportar: (t: TutoriaPublica) => void; onBloquear: (t: TutoriaPublica) => void;
  onEditar: () => void; onPausar: () => void; onBorrar: () => void; pausada: boolean; moderacion: MiTutoria['moderacion'];
}) {
  return (
    <Hoja visible={tutoria != null} titulo={tutoria?.nombre ?? ''} onCerrar={onCerrar}>
      {tutoria?.es_mia ? (
        <>
          {moderacion !== 'quitada' ? <Boton texto="Editar mi publicación" icono="create-outline" variante="suave" onPress={onEditar} /> : null}
          {moderacion !== 'quitada' ? <Boton texto={pausada ? 'Mostrar de nuevo' : 'Pausar mi publicación'} icono={pausada ? 'eye-outline' : 'pause-outline'} variante="secundario" onPress={onPausar} /> : null}
          {moderacion !== 'quitada' ? <Boton texto="Borrar mi publicación" icono="trash-outline" variante="peligro" onPress={onBorrar} /> : null}
        </>
      ) : tutoria ? (
        <>
          <Boton texto="Reportar la publicación" icono="flag-outline" variante="suave" onPress={() => onReportar(tutoria)} />
          <Boton texto={`Bloquear a ${tutoria.nombre}`} icono="ban-outline" variante="peligro" onPress={() => onBloquear(tutoria)} />
        </>
      ) : null}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

function HojaReporte({ tutoria, onCerrar, onEnviado }: { tutoria: TutoriaPublica | null; onCerrar: () => void; onEnviado: () => void }) {
  const miCuenta = useCuenta();
  const [motivo, setMotivo] = useState<MotivoReporte | null>(null);
  const [detalle, setDetalle] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cerrar = () => { setMotivo(null); setDetalle(''); setError(null); onCerrar(); };
  const enviar = async () => {
    if (!tutoria || !motivo) return;
    setEnviando(true);
    setError(null);
    try {
      await reportarTutoria(miCuenta, tutoria.id, motivo, detalle);
      setMotivo(null);
      setDetalle('');
      onEnviado();
    } catch (e) {
      setError(textoError(e, 'No se pudo enviar el reporte.'));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Hoja visible={tutoria != null} titulo="Reportar publicación" onCerrar={cerrar} pie={<Boton texto="Enviar reporte" icono="send" onPress={enviar} cargando={enviando} deshabilitado={!motivo} />}>
      <Text style={[s.cuerpo, { marginBottom: espacio.m }]}>¿Qué pasa con la publicación de {tutoria?.nombre}? El CEQ la revisa y, si corresponde, la saca.</Text>
      <Mensaje tipo="info" texto={AVISO_REPORTE} />
      {MOTIVOS_REPORTE.map((m) => <Opcion key={m.valor} texto={m.texto} elegida={motivo === m.valor} onPress={() => setMotivo(m.valor)} />)}
      <View style={{ height: espacio.m }} />
      <Campo etiqueta="Contanos más (opcional)" value={detalle} onChangeText={setDetalle} multiline maxLength={300} />
      <Mensaje texto={error} />
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

function HojaFormulario({ visible, mia, nombreInicial, onCerrar, onGuardada }: { visible: boolean; mia: MiTutoria | null; nombreInicial: string; onCerrar: () => void; onGuardada: () => void }) {
  const miCuenta = useCuenta();
  const [nombre, setNombre] = useState(mia?.nombre ?? nombreInicial);
  const [materias, setMaterias] = useState<string[]>(mia?.materias ?? []);
  const [nueva, setNueva] = useState('');
  const [modalidad, setModalidad] = useState<Modalidad>(mia?.modalidad ?? 'presencial');
  const [telefono, setTelefono] = useState(mia ? telefonoLegible(mia.whatsapp) : '');
  const [descripcion, setDescripcion] = useState(mia?.descripcion ?? '');
  const [acepto, setAcepto] = useState(!!mia);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cada vez que se abre, parte de lo guardado (o vacío si todavía no publicó).
  useEffect(() => {
    if (!visible) return;
    setNombre(mia?.nombre ?? nombreInicial);
    setMaterias(mia?.materias ?? []);
    setNueva('');
    setModalidad(mia?.modalidad ?? 'presencial');
    setTelefono(mia ? telefonoLegible(mia.whatsapp) : '');
    setDescripcion(mia?.descripcion ?? '');
    setAcepto(!!mia);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const sumar = () => {
    const r = agregarMateria(materias, nueva);
    if ('error' in r) return setError(r.error);
    setError(null);
    setMaterias(r.lista);
    setNueva('');
  };
  const guardar = async () => {
    setError(null);
    // Lo que quedó escrito sin tocar "Sumar" también cuenta.
    let lista = materias;
    if (nueva.trim()) {
      const r = agregarMateria(materias, nueva);
      if ('error' in r) return setError(r.error);
      lista = r.lista;
    }
    const v = validarTutoria({ nombre, materias: lista, modalidad, telefono, descripcion });
    if ('error' in v) return setError(v.error);
    setGuardando(true);
    try {
      await guardarMiTutoria(miCuenta, v.valor, mia);
      setMaterias(lista);
      setNueva('');
      onGuardada();
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja
      visible={visible}
      titulo={mia ? 'Editar mi publicación' : 'Ofrecer clases'}
      onCerrar={() => { setError(null); onCerrar(); }}
      pie={<Boton texto={mia ? 'Guardar cambios' : 'Publicar'} icono="checkmark" onPress={guardar} cargando={guardando} deshabilitado={!acepto} />}
    >
      <Campo etiqueta="Tu nombre" value={nombre} onChangeText={setNombre} maxLength={60} autoCapitalize="words" />
      <Campo
        etiqueta="Materias que enseñás"
        value={nueva}
        onChangeText={setNueva}
        placeholder="Por ejemplo: Química General I"
        maxLength={60}
        onSubmitEditing={sumar}
        returnKeyType="done"
        ayuda={`Hasta ${MAX_MATERIAS} materias`}
      />
      <Boton texto="Sumar materia" icono="add" variante="suave" compacto onPress={sumar} deshabilitado={!nueva.trim() || materias.length >= MAX_MATERIAS} estilo={{ marginBottom: espacio.m }} />
      {materias.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
          {materias.map((m) => <Chip key={m} texto={m} icono="close" etiqueta={`Quitar ${m}`} onPress={() => setMaterias(materias.filter((x) => x !== m))} />)}
        </View>
      ) : null}
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Modalidad</Text>
      <Segmentado opciones={MODALIDADES} valor={modalidad} onCambio={setModalidad} />
      <View style={{ height: espacio.m }} />
      <Campo etiqueta="Tu WhatsApp" value={telefono} onChangeText={setTelefono} keyboardType="phone-pad" placeholder="0981 123 456" maxLength={20} ayuda="Escribilo así: 0981 123 456 (celular de Paraguay)" />
      <Campo etiqueta="Contá cómo das las clases (opcional)" value={descripcion} onChangeText={setDescripcion} multiline maxLength={MAX_DESCRIPCION} ayuda={`${descripcion.length}/${MAX_DESCRIPCION}`} />
      <Mensaje tipo="info" texto="Tu nombre, tus materias, tu descripción y tu número de WhatsApp los puede ver cualquier persona con cuenta en Portal FCQ, sea o no estudiante, y puede compartirlos. Podés editarla, pausarla o borrarla cuando quieras, salvo que el CEQ la saque (en ese caso la borra el CEQ si se lo pedís)." />
      <Opcion texto="Acepto que se muestren mis datos y confirmo que el WhatsApp es mío" detalle="Sin esto no se puede publicar" elegida={acepto} onPress={() => setAcepto(!acepto)} icono="shield-checkmark-outline" />
      <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>Más detalles en Perfil, Política de privacidad (artículo 3).</Text>
      <Mensaje texto={error} />
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}
