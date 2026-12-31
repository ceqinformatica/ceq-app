import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { crearClases, DIAS, hora, type Agenda } from '../datos/agenda';
import { horarioOficialDe, PERIODO_HORARIOS_FCQ } from '../datos/horario-oficial';
import { cargarHorarioClasesPublicado, urlPdfHorarioClases } from '../datos/horarios-clases';
import { avisoDeMateria, clasesDeMisMaterias, clasesParaAgregar, conAvisoDeMateria, conAvisoGeneral, seccionSugerida, SIN_AVISOS, textoAvisoDeMateria, type AvisosElegidos } from '../lib/clases-oficiales';
import { abrirArchivoPdf, guardarArchivoPdf } from '../lib/abrir-pdf';
import { textoError } from '../lib/errores';
import { OPCIONES_AVISO, textoAviso } from '../lib/horario';
import { pedirPermisoAlActivar, type EstadoRegistro } from '../lib/notificaciones';
import { infoTipoClase } from '../lib/tipo-clase';
import type { ClaseOficialDb, HorarioClasesDb } from '../lib/tipos-db';
import { colores, espacio, fuentes } from '../tema';
import { AvisoNotificacionesBloqueadas, useNotificacionesBloqueadas } from './aviso-permiso';
import { Boton, BotonIcono, Chip, Fila, Hoja, Mensaje, s, Tarjeta } from './ui';
import { useCuenta } from './useCuenta';
import { Despliega } from './cambio';

/**
 * Tarjeta de la agenda con el horario oficial de tu carrera. Si el CEQ ya
 * publicó el horario de clases, te deja cargar las de tus materias con un
 * toque; si no, abre el PDF de la facultad para copiarlas a mano.
 */
// La misma consulta no se repite cada vez que la tarjeta aparece (NC-5): se
// guarda por carrera y plan durante 5 minutos.
const consultas = new Map<string, { cuando: number; promesa: ReturnType<typeof cargarHorarioClasesPublicado> }>();
function horarioPublicado(carreraId: string | null | undefined, planId: string | null | undefined) {
  const clave = `${carreraId ?? ''}|${planId ?? ''}`;
  const previa = consultas.get(clave);
  if (previa && Date.now() - previa.cuando < 5 * 60_000) return previa.promesa;
  const promesa = cargarHorarioClasesPublicado(carreraId, planId);
  consultas.set(clave, { cuando: Date.now(), promesa });
  // Si falla (sin conexión), la próxima vez se vuelve a intentar.
  promesa.catch(() => consultas.delete(clave));
  return promesa;
}

export function HorarioOficial({ carreraId, planId, datos, recordatoriosApagados, onPermiso, onCargadas, onPublicado }: {
  carreraId: string | null | undefined; planId: string | null | undefined; datos: Agenda | null | undefined; onCargadas: () => void;
  /** Recordatorios apagados en Mi perfil: el aviso se guarda igual, pero no llega. */
  recordatoriosApagados: boolean;
  /** Cómo quedó el permiso de notificaciones al agregar clases con aviso. */
  onPermiso: (r: EstadoRegistro) => void;
  /** Avisa si el CEQ publicó el horario de clases (para el texto de la Agenda vacía). */
  onPublicado?: (hay: boolean) => void;
}) {
  const [oficial, setOficial] = useState<{ horario: HorarioClasesDb; clases: ClaseOficialDb[]; general: boolean } | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [errorPdf, setErrorPdf] = useState<string | null>(null);
  const { url, deTuCarrera } = horarioOficialDe(carreraId);

  useEffect(() => {
    let activo = true;
    horarioPublicado(carreraId, planId)
      .then((r) => {
        if (!activo) return;
        setOficial(r);
        onPublicado?.(!!r);
      })
      .catch(() => {
        if (!activo) return;
        setOficial(null);
        onPublicado?.(false);
      });
    return () => {
      activo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carreraId, planId]);

  // Con un horario publicado que trae su PDF, se abre ese (y se nombra su
  // periodo); si no, el enlace fijo de la facultad con su periodo.
  const conPdf = !!oficial?.horario.pdf_path;
  const [abriendoPdf, setAbriendoPdf] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const abrirPdf = async (guardar = false) => {
    setErrorPdf(null);
    if (!oficial?.horario.pdf_path) {
      WebBrowser.openBrowserAsync(url);
      return;
    }
    if (abriendoPdf) return;
    setAbriendoPdf(true);
    try {
      const firmado = await urlPdfHorarioClases(oficial.horario.pdf_path);
      if (!firmado) throw new Error('No se pudo abrir el PDF');
      if (guardar) setGuardado(await guardarArchivoPdf(firmado, oficial.horario.titulo));
      else await abrirArchivoPdf(firmado, oficial.horario.titulo);
    } catch (e) {
      setErrorPdf(textoError(e, 'No se pudo abrir el PDF. Probá de nuevo con internet.'));
    } finally {
      setAbriendoPdf(false);
    }
  };

  return (
    <>
      <Tarjeta estilo={{ marginTop: espacio.m, paddingVertical: espacio.xs }}>
        {oficial ? (
          <Fila
            icono="download-outline"
            titulo="Cargar mis clases del horario oficial"
            detalle={`${oficial.horario.titulo}${oficial.general ? ' (horario general de la carrera, no de tu plan)' : ''}. Elegí tus materias y el aviso.`}
            onPress={() => setAbierta(true)}
          />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Fila
              icono="document-text-outline"
              titulo={conPdf ? 'PDF original del horario' : deTuCarrera ? 'PDF del horario de tu carrera' : 'Horarios oficiales de la FCQ'}
              detalle={abriendoPdf ? 'Abriendo el PDF…' : conPdf ? (guardado ? 'Listo: quedó en tu celular.' : 'El que subió el CEQ.') : `${PERIODO_HORARIOS_FCQ}. Abrilo y copiá tus clases con el botón Clase.`}
              onPress={() => abrirPdf()}
              derecha={conPdf ? <View /> : undefined}
              ultima
            />
          </View>
          {conPdf ? <BotonIcono icono="download-outline" etiqueta="Descargar el PDF" plano onPress={() => abrirPdf(true)} /> : null}
        </View>
        {errorPdf ? <Mensaje tipo="error" texto={errorPdf} /> : null}
      </Tarjeta>
      {oficial ? (
        <HojaCargarClases
          visible={abierta}
          clases={oficial.clases}
          datos={datos}
          recordatoriosApagados={recordatoriosApagados}
          onPermiso={onPermiso}
          onCerrar={() => setAbierta(false)}
          onListo={() => {
            setAbierta(false);
            onCargadas();
          }}
        />
      ) : null}
    </>
  );
}

/** Los mismos avisos que ofrece el formulario de una clase. */
function OpcionesAviso({ valor, onCambio, de }: { valor: number | null; onCambio: (m: number | null) => void; /** De qué clases es, para el lector de pantalla. */ de: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
      {OPCIONES_AVISO.map((m) => (
        <Chip key={m ?? 'no'} texto={m == null ? 'No' : textoAviso(m).replace(' antes', '')} etiqueta={`${de}: ${textoAviso(m)}`} icono={m == null ? undefined : 'notifications-outline'} elegido={valor === m} onPress={() => onCambio(m)} />
      ))}
    </View>
  );
}

function HojaCargarClases({ visible, clases, datos, recordatoriosApagados, onPermiso, onCerrar, onListo }: {
  visible: boolean; clases: ClaseOficialDb[]; datos: Agenda | null | undefined; recordatoriosApagados: boolean; onPermiso: (r: EstadoRegistro) => void; onCerrar: () => void; onListo: () => void;
}) {
  const miCuenta = useCuenta();
  const mias = useMemo(() => datos?.materias.filter((m) => datos.estados.get(m.id) === 'cursando') ?? [], [datos]);
  const { materias, faltan } = useMemo(() => clasesDeMisMaterias(clases, mias, datos?.horario ?? [], datos?.deOtrasCarreras), [clases, mias, datos]);
  // Por materia: la sección elegida ('' = sin sección) o null si no se agrega.
  const [eleccion, setEleccion] = useState<Map<string, string | null>>(new Map());
  const [avisos, setAvisos] = useState<AvisosElegidos>(SIN_AVISOS);
  // La materia con las opciones de aviso a la vista (una por vez).
  const [avisoAbierto, setAvisoAbierto] = useState<string | null>(null);
  const celularBloquea = useNotificacionesBloqueadas();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setEleccion(new Map(materias.map((m) => {
      const sugerida = seccionSugerida(m);
      const sec = m.secciones.find((x) => x.seccion === sugerida);
      // Si ya tenés todas esas clases, no se vuelve a agregar.
      return [m.materiaId, sec?.clases.every((c) => c.yaEsta) ? null : sugerida ?? ''];
    })));
  }, [visible, materias]);

  // Aparte de la elección: si la agenda se actualiza con la hoja abierta, los avisos elegidos quedan.
  useEffect(() => {
    if (!visible) return;
    setAvisos(SIN_AVISOS);
    setAvisoAbierto(null);
  }, [visible]);

  const aAgregar = clasesParaAgregar(materias, eleccion, avisos);
  const conAviso = aAgregar.some((x) => x.aviso != null);

  const agregar = async () => {
    setGuardando(true);
    setError(null);
    try {
      await crearClases(miCuenta, aAgregar.map(({ materiaId, clase: c, aviso }) => ({
        materia_id: materiaId,
        titulo: null,
        dia_semana: c.dia_semana,
        hora_inicio: hora(c.hora_inicio) + ':00',
        hora_fin: hora(c.hora_fin) + ':00',
        aula: c.aula,
        tipo_clase: c.tipo_clase,
        aviso_minutos: aviso,
      })));
      onListo();
      // Igual que en el formulario: el permiso se pide recién al guardar un aviso (B5).
      if (conAviso && !recordatoriosApagados) pedirPermisoAlActivar().then(onPermiso, () => onPermiso('error'));
    } catch (e) {
      setError(textoError(e, 'No se pudieron agregar las clases.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja visible={visible} titulo="Cargar mis clases" onCerrar={onCerrar}>
      {!mias.length ? (
        <Mensaje tipo="info" texto='Primero marcá qué materias cursás este semestre (botón "Clase" o en Mi carrera).' />
      ) : !materias.length ? (
        <Mensaje tipo="info" texto="Ninguna de las materias que cursás está en el horario oficial publicado. Cargalas a mano con el botón Clase." />
      ) : (
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Estas son las clases de las materias que cursás. Si hay secciones, elegí la tuya.</Text>
      )}
      {aAgregar.length > 0 && (
        <View style={{ marginBottom: espacio.l }}>
          <Text style={[s.etiqueta, { marginBottom: espacio.xs }]}>Avisarme antes de cada clase</Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Vale para todas las que agregues ahora. Abajo podés cambiarlo en cada materia.</Text>
          <OpcionesAviso de="Todas las clases" valor={avisos.general} onCambio={(v) => setAvisos((a) => conAvisoGeneral(a, v))} />
        </View>
      )}
      {materias.map((m) => {
        const e = eleccion.get(m.materiaId);
        const incluida = e != null;
        const sec = m.secciones.find((x) => (x.seccion ?? '') === (e ?? seccionSugerida(m) ?? ''));
        const aviso = avisoDeMateria(avisos, m.materiaId);
        const dice = incluida ? textoAvisoDeMateria(sec?.clases ?? [], aviso) : null;
        const eligiendoAviso = avisoAbierto === m.materiaId;
        return (
          <Tarjeta key={m.materiaId} estilo={{ marginBottom: espacio.m }}>
            <Pressable
              onPress={() => setEleccion((mapa) => new Map(mapa).set(m.materiaId, incluida ? null : seccionSugerida(m) ?? ''))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: incluida }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}
            >
              <Ionicons name={incluida ? 'checkbox' : 'square-outline'} size={24} color={incluida ? colores.marino : colores.textoSuave} />
              <Text style={[s.filaTitulo, { flex: 1 }]}>{m.nombre}</Text>
            </Pressable>
            {m.secciones.length > 1 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s }}>
                {m.secciones.map((x) => (
                  <Chip key={x.seccion ?? ''} texto={`Sección ${x.seccion ?? 'única'}`} elegido={incluida && (x.seccion ?? '') === e} onPress={() => setEleccion((mapa) => new Map(mapa).set(m.materiaId, x.seccion ?? ''))} />
                ))}
              </View>
            )}
            {(sec?.clases ?? []).map((c, i) => (
              <Text key={i} style={[s.filaDetalle, { marginTop: espacio.xs, opacity: incluida ? 1 : 0.5 }]}>
                {DIAS[c.dia_semana - 1]} {hora(c.hora_inicio)} a {hora(c.hora_fin)}
                {infoTipoClase(c.tipo_clase) ? ` - ${infoTipoClase(c.tipo_clase)!.texto}` : ''}
                {c.aula ? ` - ${c.aula}` : ''}
                {c.yaEsta ? ' - ya está en tu agenda' : ''}
              </Text>
            ))}
            {dice ? (
              <>
                <Pressable
                  onPress={() => setAvisoAbierto(eligiendoAviso ? null : m.materiaId)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: eligiendoAviso }}
                  accessibilityLabel={`Aviso de ${m.nombre}. ${dice.texto}. ${dice.nota ? `${dice.nota}. ` : ''}${eligiendoAviso ? 'Listo' : 'Cambiar'}`}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, minHeight: 44, marginTop: espacio.xs }, pressed && { opacity: 0.5 }]}
                >
                  <Ionicons name={aviso == null ? 'notifications-off-outline' : 'notifications-outline'} size={16} color={aviso == null ? colores.textoSuave : colores.marino} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.filaDetalle}>{dice.texto}</Text>
                    {dice.nota ? <Text style={s.filaDetalle}>{dice.nota}</Text> : null}
                  </View>
                  <Text style={[s.filaDetalle, { color: colores.marino, fontFamily: fuentes.semibold }]}>{eligiendoAviso ? 'Listo' : 'Cambiar'}</Text>
                </Pressable>
                <Despliega abierto={eligiendoAviso}>{eligiendoAviso && <OpcionesAviso de={m.nombre} valor={aviso} onCambio={(v) => setAvisos((a) => conAvisoDeMateria(a, m.materiaId, v))} />}</Despliega>
              </>
            ) : null}
          </Tarjeta>
        );
      })}
      {faltan.length > 0 && materias.length > 0 && (
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>No están en el horario oficial: {faltan.join(', ')}. Esas cargalas a mano.</Text>
      )}
      {conAviso && celularBloquea ? (
        <AvisoNotificacionesBloqueadas />
      ) : conAviso && recordatoriosApagados ? (
        <Mensaje tipo="info" texto="Tenés apagados los recordatorios en Mi perfil. Prendelos para que te lleguen estos avisos." />
      ) : null}
      <Mensaje texto={error} />
      {materias.length > 0 && (
        <Boton
          texto={aAgregar.length ? `Agregar ${aAgregar.length} ${aAgregar.length === 1 ? 'clase' : 'clases'}` : 'No hay clases nuevas'}
          icono="add"
          onPress={agregar}
          cargando={guardando}
          deshabilitado={!aAgregar.length || guardando}
        />
      )}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}
