import { useState } from 'react';
import { View } from 'react-native';
import { Boton, CabeceraMarca, Campo, Dato, Fila, Mensaje, Pantalla, Seccion, Tarjeta } from '../../components/ui';
import type { ComponentProps } from 'react';
import { cargarPendientes, cargarResumen } from '../../datos/admin';
import { tutoriasPorRevisar } from '../../datos/tutorias';
import { apelacionesPorRevisar } from '../../datos/vetos';
import { usarDatos } from '../../datos/usarDatos';
import { coincide } from '../../lib/buscar-panel';
import { colores, espacio } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { abrirPantalla, volverA } from '../../components/Transformacion';

type Icono = ComponentProps<typeof Fila>['icono'];
type Datos = { usuarios?: number; sugerencias_nuevas?: number; tutorias_por_revisar?: number; apelaciones?: number; pendientes?: { carnets_pendientes?: number; ventanas_activas?: number; horarios_borrador?: number; clases_borrador?: number } | null } | null;
interface Entrada { icono: Icono; titulo: string; ruta: string; detalle: (d: Datos) => string; palabras?: string }

/** Todo lo que se puede hacer desde el panel, agrupado por para qué sirve. */
const GRUPOS: { titulo: string; filas: Entrada[] }[] = [
  {
    titulo: 'Comunicar',
    filas: [
      { icono: 'megaphone-outline', titulo: 'Avisos', ruta: '/admin/avisos', detalle: () => 'Publicar, programar y editar comunicados', palabras: 'comunicados noticias fotos' },
      { icono: 'notifications-outline', titulo: 'Notificaciones', ruta: '/admin/notificaciones', detalle: () => 'Mensajes al celular, ahora o programados' },
      { icono: 'albums-outline', titulo: 'Ventanas flotantes', ruta: '/admin/ventanas', detalle: (d) => (d?.pendientes?.ventanas_activas ? `${d.pendientes.ventanas_activas} visibles ahora` : 'Carteles que aparecen al abrir la app') },
      { icono: 'school-outline', titulo: 'Tutorías', ruta: '/admin/tutorias', detalle: (d) => (d?.tutorias_por_revisar ? `${d.tutorias_por_revisar} por revisar` : 'Reportes y publicaciones de clases particulares'), palabras: 'clases particulares reportes bloquear vetar tutores' },
      { icono: 'stats-chart-outline', titulo: 'Encuestas', ruta: '/admin/encuestas', detalle: () => 'Anónimas, con resultados visibles o privados' },
      { icono: 'chatbubbles-outline', titulo: 'Sugerencias', ruta: '/admin/sugerencias', detalle: (d) => (d?.sugerencias_nuevas ? `${d.sugerencias_nuevas} sin leer` : 'Leer y responder lo que mandan los estudiantes') },
    ],
  },
  {
    titulo: 'Estudiantes y socios',
    filas: [
      { icono: 'people-outline', titulo: 'Estudiantes registrados', ruta: '/admin/estudiantes', detalle: (d) => (d?.usuarios != null ? `${d.usuarios} ${d.usuarios === 1 ? 'cuenta' : 'cuentas'}: buscar y ver sus datos` : 'Ver quién se registró en la app') },
      { icono: 'shield-checkmark-outline', titulo: 'Admins', ruta: '/admin/admins', detalle: () => 'Invitar por correo y ver quién administra', palabras: 'permisos roles invitar' },
      { icono: 'ban-outline', titulo: 'Cuentas suspendidas', ruta: '/admin/vetos', detalle: (d) => (d?.apelaciones ? `${d.apelaciones} ${d.apelaciones === 1 ? 'apelación' : 'apelaciones'} sin responder` : 'Ver las suspensiones, responder apelaciones y levantarlos'), palabras: 'veto vetar bloquear apelacion reporte falso expulsar' },
      { icono: 'card-outline', titulo: 'Socios y carnets', ruta: '/admin/socios', detalle: () => 'Dar de alta a quien pagó, renovar o dar de baja' },
      { icono: 'camera-outline', titulo: 'Revisar solicitudes de carnet', ruta: '/admin/solicitudes-carnet', detalle: (d) => (d?.pendientes?.carnets_pendientes ? `${d.pendientes.carnets_pendientes} por revisar` : 'Fotos de carnets físicos que mandaron') },
      { icono: 'qr-code-outline', titulo: 'Consultar vigencia de un carnet', ruta: '/verificar', detalle: () => 'Escanear el QR de un socio para ver si está al día' },
    ],
  },
  {
    titulo: 'Académico',
    filas: [
      { icono: 'library-outline', titulo: 'Carreras y planes', ruta: '/admin/carreras', detalle: () => 'Materias, horas, laboratorio, correlativas y optativas', palabras: 'materias correlativas optativas laboratorio planes horas regla minimo' },
      { icono: 'reader-outline', titulo: 'Reglamento', ruta: '/admin/reglamento', detalle: () => 'Recuperatorio, nota mínima, pesos, escala y finales', palabras: 'regla reglas nota notas firma recuperatorio pesos escala porcentaje' },
      { icono: 'swap-horizontal-outline', titulo: 'Homologaciones', ruta: '/admin/homologaciones', detalle: () => 'Homologación y convalidación de materias' },
      { icono: 'alert-circle-outline', titulo: 'Materias por revisar', ruta: '/admin/revision', detalle: () => 'Laboratorio dudoso en el plan 2018 (24 materias)' },
      { icono: 'time-outline', titulo: 'Horarios de clases', ruta: '/admin/horarios-clases', detalle: (d) => (d?.pendientes?.clases_borrador ? `${d.pendientes.clases_borrador} en borrador` : 'Subir el PDF de cada carrera') },
      { icono: 'school-outline', titulo: 'Horarios de finales', ruta: '/admin/horarios-finales', detalle: (d) => (d?.pendientes?.horarios_borrador ? `${d.pendientes.horarios_borrador} en borrador` : 'Subir el PDF y repartir las fechas') },
      { icono: 'calendar-outline', titulo: 'Calendario académico', ruta: '/admin/calendario', detalle: () => 'Inscripciones, finales, aranceles y feriados' },
    ],
  },
  {
    titulo: 'Contenido de la app',
    filas: [
      { icono: 'desktop-outline', titulo: 'Editor con vista previa', ruta: '/admin/editor', detalle: () => 'Desde la compu: ver los cambios en un teléfono y una tablet antes de publicar', palabras: 'web compu vista previa recorrido bienvenida ayuda editar publicar' },
      { icono: 'options-outline', titulo: 'Personalizar la app', ruta: '/admin/personalizar', detalle: () => 'Qué se muestra, títulos y redes del CEQ', palabras: 'titulos textos ocultar mostrar funciones redes instagram colores nombre' },
      { icono: 'chatbox-ellipses-outline', titulo: 'Textos de la app', ruta: '/admin/textos', detalle: () => 'Glosario, recorrido de bienvenida y carnet', palabras: 'glosario recorrido bienvenida carnet explicacion' },
      { icono: 'call-outline', titulo: 'Contactos y buzón', ruta: '/admin/contactos', detalle: () => 'Representantes, comisión directiva y buzón de la facultad', palabras: 'telefono correo whatsapp representantes buzon' },
      { icono: 'document-text-outline', titulo: 'Guía de trámites', ruta: '/admin/tramites', detalle: () => 'Pasos, requisitos, plazos y costos' },
      { icono: 'time-outline', titulo: 'Historial de cambios', ruta: '/admin/historial', detalle: () => 'Quién cambió qué, y volver atrás', palabras: 'deshacer volver atras cambios quien cambio auditoria' },
      { icono: 'sparkles-outline', titulo: 'Asistente de reglamentos', ruta: '/admin/asistente', detalle: () => 'Textos con los que responde, topes y apagado' },
    ],
  },
];

export default function PanelAdmin() {
  useTema();
  const { datos, error, refrescando, recargar } = usarDatos(async () => {
    const [resumen, pendientes, tutorias_por_revisar, apelaciones] = await Promise.all([cargarResumen(), cargarPendientes(), tutoriasPorRevisar().catch(() => 0), apelacionesPorRevisar().catch(() => 0)]);
    return { ...resumen, pendientes, tutorias_por_revisar, apelaciones };
  }, []);
  const [q, setQ] = useState('');
  const buscando = q.trim().length > 0;
  const p = datos?.pendientes;
  const pendientesLista: { icono: Icono; titulo: string; detalle: string; ruta: string }[] = [];
  if (p?.carnets_pendientes) pendientesLista.push({ icono: 'camera-outline', titulo: p.carnets_pendientes === 1 ? '1 carnet para validar' : `${p.carnets_pendientes} carnets para validar`, detalle: 'Te llega una notificación cada vez que alguien manda uno', ruta: '/admin/solicitudes-carnet' });
  if (datos?.sugerencias_nuevas) pendientesLista.push({ icono: 'chatbubbles-outline', titulo: datos.sugerencias_nuevas === 1 ? '1 sugerencia sin leer' : `${datos.sugerencias_nuevas} sugerencias sin leer`, detalle: 'Los estudiantes esperan una respuesta', ruta: '/admin/sugerencias' });
  if (datos?.tutorias_por_revisar) pendientesLista.push({ icono: 'school-outline', titulo: datos.tutorias_por_revisar === 1 ? '1 tutoría por revisar' : `${datos.tutorias_por_revisar} tutorías por revisar`, detalle: 'Reportadas (siguen visibles) o esperando que el CEQ las apruebe', ruta: '/admin/tutorias' });
  if (datos?.apelaciones) pendientesLista.push({ icono: 'ban-outline', titulo: datos.apelaciones === 1 ? '1 apelación de una suspensión' : `${datos.apelaciones} apelaciones de suspensiones`, detalle: 'Una persona suspendida pidió que revisen su caso', ruta: '/admin/vetos' });
  if (p?.horarios_borrador) pendientesLista.push({ icono: 'school-outline', titulo: `${p.horarios_borrador} ${p.horarios_borrador === 1 ? 'horario de finales' : 'horarios de finales'} sin publicar`, detalle: 'Revisá las fechas y publicalos para avisar a la carrera', ruta: '/admin/horarios-finales' });
  if (p?.clases_borrador) pendientesLista.push({ icono: 'time-outline', titulo: `${p.clases_borrador} ${p.clases_borrador === 1 ? 'horario de clases' : 'horarios de clases'} sin publicar`, detalle: 'Revisalos y publicalos para que los estudiantes los carguen', ruta: '/admin/horarios-clases' });
  const n = (v: number | undefined) => (v == null ? '…' : String(v));
  return (
    <Pantalla cabecera={<CabeceraMarca titulo="Panel del CEQ" sub="Solo lo ven las cuentas de administración" compacta />} refrescando={refrescando} onRefrescar={recargar}>
      <Tarjeta estilo={{ marginTop: -espacio.l }} onPress={() => abrirPantalla('/admin/estudiantes')} etiqueta="Ver los estudiantes registrados">
        <View style={{ flexDirection: 'row', gap: espacio.m }}>
          <Dato valor={n(datos?.usuarios)} etiqueta="Estudiantes" />
          <Dato valor={n(datos?.celulares)} etiqueta="Celulares con avisos" />
          <Dato valor={n(datos?.programadas)} etiqueta="Programadas" color={colores.azul} />
        </View>
      </Tarjeta>
      <Mensaje texto={error} />
      <View style={{ flexDirection: 'row', gap: espacio.m, marginBottom: espacio.l }}>
        <Boton texto="Nuevo aviso" icono="megaphone" onPress={() => abrirPantalla('/admin/aviso')} estilo={{ flex: 1 }} compacto />
        <Boton texto="Notificar" icono="notifications" variante="secundario" onPress={() => abrirPantalla('/admin/notificaciones?nueva=1')} estilo={{ flex: 1 }} compacto />
      </View>

      <Campo etiqueta="Buscar en el panel" value={q} onChangeText={setQ} limpiable placeholder="Por ejemplo: reglas, avisos, carnet" autoCorrect={false} />

      {pendientesLista.length > 0 && !buscando && (
        <>
          <Seccion>Para atender</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {pendientesLista.map((x, i) => (
              <Fila key={x.titulo} icono={x.icono} titulo={x.titulo} detalle={x.detalle} onPress={() => abrirPantalla(x.ruta)} ultima={i === pendientesLista.length - 1} />
            ))}
          </Tarjeta>
        </>
      )}

      {GRUPOS.map((g) => {
        const filas = buscando ? g.filas.filter((f) => coincide(q, f.titulo, f.detalle(datos), f.palabras, g.titulo)) : g.filas;
        if (!filas.length) return null;
        return (
          <View key={g.titulo}>
            <Seccion>{g.titulo}</Seccion>
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              {filas.map((f, i) => (
                <Fila key={f.ruta} icono={f.icono} titulo={f.titulo} detalle={f.detalle(datos)} onPress={() => abrirPantalla(f.ruta)} ultima={i === filas.length - 1} />
              ))}
            </Tarjeta>
          </View>
        );
      })}
      {buscando && !GRUPOS.some((g) => g.filas.some((f) => coincide(q, f.titulo, f.detalle(datos), f.palabras, g.titulo))) && (
        <Mensaje tipo="info" texto="No encontramos nada con esas palabras. Probá con otra, por ejemplo: reglas, avisos o carnet." />
      )}

      <Mensaje
        tipo="info"
        texto="Los recordatorios de parciales, finales y entregas salen solos: a cada estudiante le llega un aviso antes de cada fecha que carga en su agenda."
      />
      <Boton texto="Volver a la app" variante="fantasma" icono="arrow-back" onPress={() => volverA('/')} />
    </Pantalla>
  );
}
