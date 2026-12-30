import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useSesion } from '../context/SesionProvider';
import { useNotificacionesBloqueadas } from './aviso-permiso';
import { pedirPermisoAlActivar } from '../lib/notificaciones';
import { agregarFinalesAAgenda, cargarMisFinales, estaEnAgenda } from '../datos/finales-oficiales';
import { usarDatos } from '../datos/usarDatos';
import { rango } from '../lib/calendario';
import { sinRepetir, textoCuandoAvisa, textoDelCambio, textoDelRecordatorio } from '../lib/elegir-finales';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { textoError } from '../lib/errores';
import { avisosDeFinales, clavesDeAviso, cuantosLlamados } from '../lib/finales-publicados';
import { espacio } from '../tema';
import { Boton, BotonIcono, Mensaje, s, Seccion, Tarjeta } from './ui';
import { useCuenta } from './useCuenta';
import { abrirPantalla } from './Transformacion';

/** Avisos que dijiste "Ahora no", guardados en el celular por cuenta (sin crecer para siempre). */
function useAvisosOcultos(uid: string | undefined) {
  const clave = uid ? `ceq.finalesPublicados.v1:${uid}` : null;
  const [lista, setLista] = useState<string[] | null>(null);
  useEffect(() => {
    let vivo = true;
    setLista(null);
    if (!clave) return;
    AsyncStorage.getItem(clave)
      .then((t) => { const v: unknown = t ? JSON.parse(t) : []; if (vivo) setLista(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []); })
      .catch(() => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [clave]);
  const ocultos = useMemo(() => (lista ? new Set(lista) : null), [lista]);
  const ocultar = useCallback((claves: string[]) => {
    setLista((antes) => {
      const nueva = [...(antes ?? []).filter((x) => !claves.includes(x)), ...claves].slice(-200);
      if (clave) AsyncStorage.setItem(clave, JSON.stringify(nueva)).catch(() => {});
      return nueva;
    });
  }, [clave]);
  return { ocultos, ocultar };
}

/**
 * Inicio: "Salieron las fechas de final de …" para materias firmadas cuyas
 * fechas oficiales (las que publicó el CEQ) todavía no están en tu agenda.
 * Con una sola fecha se agrega desde acá; con varias se elige en Fechas de
 * finales. Usa la misma caché que esa pantalla. Se puede dejar para después con
 * "Ahora no"; vuelve solo si el CEQ publica una fecha nueva de esa materia. Si
 * cambió la fecha de un final que ya está en tu agenda, lo dice y la corrige.
 */
export function AvisoFinalesPublicados({ onAgregado, noFirmadas }: {
  onAgregado?: () => void;
  /** Materias guardadas como firmadas que la app muestra como cursando (las notas no las respaldan): no reciben el aviso. */
  noFirmadas?: readonly string[];
}) {
  const miCuenta = useCuenta();
  const { perfil, sesion } = useSesion();
  const { ocultos, ocultar } = useAvisosOcultos(sesion?.user.id);
  const { datos, recargar } = usarDatos(
    () => cargarMisFinales(perfil?.carrera_id, perfil?.plan_id),
    [perfil?.carrera_id, perfil?.plan_id],
    { cache: perfil?.carrera_id ? `finales-oficiales:${perfil.carrera_id}` : null },
  );
  const [agregando, setAgregando] = useState<string | null>(null);
  /** Materias ya agregadas en esta pantalla: se ocultan al instante, sin esperar la recarga. */
  const [agregadas, setAgregadas] = useState<ReadonlySet<string>>(new Set());
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  // Candado contra el doble toque: el estado de React se aplica recién en el próximo dibujo.
  const ocupado = useRef(false);
  const avisos = useMemo(
    () => (datos && ocultos
      ? avisosDeFinales(datos.fechas.filter((f) => f.cambio || !f.materiaId || !noFirmadas?.includes(f.materiaId)), (f) => estaEnAgenda(f, datos.enAgenda), 3, new Date(), ocultos).filter((a) => !agregadas.has(a.materiaId))
      : []),
    [datos, ocultos, agregadas, noFirmadas],
  );

  // El mensaje de éxito no se queda para siempre.
  useEffect(() => {
    if (aviso?.tipo !== 'exito') return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);
  // Sin el permiso del celular no se promete el aviso (auditoría de Codex, A3).
  const celularBloquea = useNotificacionesBloqueadas();

  if (!avisos.length && !aviso) return null;

  const agregar = async (materiaId: string) => {
    const a = avisos.find((x) => x.materiaId === materiaId);
    if (!a || !datos || ocupado.current) return;
    ocupado.current = true;
    setAgregando(materiaId);
    setAviso(null);
    try {
      const { nuevos, cambiados } = await agregarFinalesAAgenda(miCuenta, a.fechas, datos.enAgenda);
      setAgregadas((antes) => new Set(antes).add(materiaId));
      // Recién al activar un recordatorio se pide el permiso de notificaciones (B5).
      const permiso = nuevos + cambiados > 0 && perfil?.notif_recordatorios !== false ? await pedirPermisoAlActivar().catch(() => 'error' as const) : null;
      const sinPermiso = WEB_ESTUDIANTES ? 'web' : celularBloquea || permiso === 'sin_permiso';
      setAviso({
        tipo: 'exito',
        texto: nuevos + cambiados === 0
          ? `El final de ${a.materia} ya estaba en tu agenda.`
          : `Listo: ${cambiados ? `${cambiados === 1 ? 'el final' : 'los finales'} de ${a.materia} ya ${cambiados === 1 ? 'tiene' : 'tienen'} la fecha nueva` : `el final de ${a.materia} quedó`} en tu agenda. ${textoDelRecordatorio(sinPermiso, perfil?.notif_recordatorios === false, cambiados ? textoCuandoAvisa(nuevos, cambiados) : undefined)}`,
      });
      // Inicio vuelve a cargar: "Próximas fechas" y el widget se enteran del alta.
      onAgregado?.();
      void recargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo agregar a tu agenda.') });
    } finally {
      ocupado.current = false;
      setAgregando(null);
    }
  };

  return (
    <>
      <Seccion icono="document-text-outline" accion={{ texto: 'Ver fechas', onPress: () => abrirPantalla('/finales-fechas') }}>Fechas de finales</Seccion>
      {avisos.length > 0 && (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {avisos.map((a, i) => {
            const llamados = cuantosLlamados(a);
            return (
              <View key={a.materiaId} style={[{ paddingVertical: espacio.m }, i < avisos.length - 1 && s.filaLinea]}>
                {a.cambio ? (
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: espacio.s }}>
                    <Text style={[s.filaTitulo, { flex: 1 }]}>{textoDelCambio(a.materia, sinRepetir(a.fechas))}</Text>
                    <BotonIcono icono="close" plano tamano={20} etiqueta={`Cerrar el aviso de ${a.materia}`} deshabilitado={agregando != null} onPress={() => ocultar(clavesDeAviso(a))} />
                  </View>
                ) : (
                  <>
                    <Text style={s.filaTitulo} numberOfLines={2}>Salieron las fechas de final de {a.materia}</Text>
                    <Text style={s.filaDetalle}>
                      {llamados === 1 ? `Un llamado: el ${rango(a.primera, a.primera)}.` : `${llamados} llamados. El primero es el ${rango(a.primera, a.primera)}.`}
                    </Text>
                  </>
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s }}>
                  {/* Un cambio se corrige con un toque si cada fecha vieja tiene una sola nueva. */}
                  {sinRepetir(a.fechas).length === (a.cambio ? new Set(a.fechas.map((f) => f.cambio?.id)).size : 1) ? (
                    <Boton
                      texto={a.cambio ? 'Cambiar en mi agenda' : 'Agregar a mi agenda'}
                      icono="calendar"
                      compacto
                      cargando={agregando === a.materiaId}
                      deshabilitado={agregando != null && agregando !== a.materiaId}
                      onPress={() => agregar(a.materiaId)}
                    />
                  ) : (
                    // Con varias fechas se elige cuál rendir, viendo cómo queda con los otros finales.
                    <Boton texto="Elegir cuál rendir" icono="calendar" compacto deshabilitado={agregando != null} onPress={() => abrirPantalla('/finales-fechas')} />
                  )}
                  {!a.cambio && <Boton texto="Ahora no" variante="secundario" compacto deshabilitado={agregando != null} onPress={() => ocultar(clavesDeAviso(a))} />}
                </View>
              </View>
            );
          })}
        </Tarjeta>
      )}
      <Mensaje tipo={aviso?.tipo} texto={aviso?.texto ?? null} />
    </>
  );
}
