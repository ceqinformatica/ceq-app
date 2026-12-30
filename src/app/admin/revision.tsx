import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';
import { BarraSuperior, Cargando, Chip, EstadoVacio, Fila, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarCarrerasAdmin, cargarPlanAdmin } from '../../datos/catalogo-admin';
import { usarDatos } from '../../datos/usarDatos';
import { cargarRevisiones, desmarcarRevisada, marcarRevisadas, validarSecretaria } from '../../datos/revision-materias';
import { useSesion } from '../../context/SesionProvider';
import { confirmarAccion } from '../../lib/confirmar';
import { textoError } from '../../lib/errores';
import { aRevisar, marcasLocalesParaSubir, MATERIAS_A_REVISAR, ordenarParaRevisar, textoRevisada, textoValidada, type MarcaRevision, type MateriaARevisar } from '../../lib/revision-materias';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
/** Donde quedaban las marcas cuando eran solo de este celular: se suben una vez y se borra. */
const CLAVE = 'ceq.revision2018.v1';

interface Item { materiaId: string; planId: string; carrera: string; nombre: string; revisar: MateriaARevisar }

/** Materias del plan 2018 con laboratorio dudoso (auditoría 4/12): se abren, se corrigen y se marcan como revisadas. */
export default function RevisionMaterias() {
  const miCuenta = useCuenta();
  useTema();
  const { sesion } = useSesion();
  const yo = sesion?.user.id ?? null;
  const { datos, cargando, error, setDatos } = usarDatos(async () => {
    const { carreras, planes } = await cargarCarrerasAdmin();
    const items: Item[] = [];
    const del2018 = planes.filter((p) => p.anio === 2018);
    // Sin la lista compartida (sin red o sin la migración 20261218010000) igual se ve qué revisar.
    const [cargados, revisiones] = await Promise.all([
      Promise.all(del2018.map((p) => cargarPlanAdmin(p.id))),
      cargarRevisiones().catch((e: unknown) => textoError(e, 'No se pudo leer cuáles ya se revisaron.')),
    ]);
    for (const pa of cargados) {
      if (!pa) continue;
      const sigla = (carreras.find((c) => c.id === pa.plan.carrera_id)?.sigla ?? pa.carrera?.sigla) ?? null;
      for (const m of pa.materias) {
        const r = aRevisar(sigla, m.nombre);
        if (r) items.push({ materiaId: m.id, planId: pa.plan.id, carrera: pa.carrera?.nombre ?? sigla ?? '', nombre: m.nombre, revisar: r });
      }
    }
    return typeof revisiones === 'string'
      ? { items, revisiones: new Map<string, MarcaRevision>(), conValidacion: false, errorRevisiones: revisiones as string | null }
      : { items, revisiones: revisiones.marcas, conValidacion: revisiones.conValidacion, errorRevisiones: null as string | null };
  }, []);
  const [errorMarca, setErrorMarca] = useState<string | null>(null);
  /** Materias con un cambio de marca en camino (para no mandar dos a la vez). */
  const [enCamino, setEnCamino] = useState<Set<string>>(new Set());
  const enCaminoRef = useRef(new Set<string>());
  const ponerMarca = useCallback((id: string, marca: MarcaRevision | null) => setDatos((d) => {
    if (!d) return d;
    const revisiones = new Map(d.revisiones);
    if (marca) revisiones.set(id, marca); else revisiones.delete(id);
    return { ...d, revisiones };
  }), [setDatos]);

  // Una vez: las marcas que este celular guardaba solo para sí pasan a la lista compartida.
  const subidas = useRef(false);
  useEffect(() => {
    if (!datos || datos.errorRevisiones || subidas.current) return;
    subidas.current = true;
    AsyncStorage.getItem(CLAVE).then(async (v) => {
      if (v == null) return;
      let locales: unknown = null;
      try { locales = JSON.parse(v); } catch { /* sin marcas legibles */ }
      const ids = marcasLocalesParaSubir(locales, new Set(datos.revisiones.keys()), new Set(datos.items.map((i) => i.materiaId)));
      if (ids.length) {
        await marcarRevisadas(miCuenta, ids);
        setDatos((d) => (d ? { ...d, revisiones: new Map([...d.revisiones, ...ids.filter((id) => !d.revisiones.has(id)).map((id): [string, MarcaRevision] => [id, { materiaId: id, porId: yo, porNombre: null, en: new Date().toISOString() }])]) } : d));
      }
      await AsyncStorage.removeItem(CLAVE);
    }).catch(() => {
      // Si no se pudo subir, queda guardado y se reintenta la próxima vez que se abra.
    });
  }, [datos, yo, setDatos, miCuenta]);

  const alternar = useCallback(async (id: string) => {
    if (!datos || datos.errorRevisiones || enCaminoRef.current.has(id)) return;
    const antes = datos.revisiones.get(id) ?? null;
    // Desmarcarla borraría también la confirmación: primero se quita esa.
    if (antes?.validada) return setErrorMarca('Esa materia está confirmada con la Secretaría. Para desmarcarla, primero quitá la confirmación.');
    setErrorMarca(null);
    enCaminoRef.current.add(id);
    setEnCamino(new Set(enCaminoRef.current));
    ponerMarca(id, antes ? null : { materiaId: id, porId: yo, porNombre: null, en: new Date().toISOString() });
    try {
      if (antes) await desmarcarRevisada(miCuenta, id);
      else await marcarRevisadas(miCuenta, [id]);
    } catch (e) {
      ponerMarca(id, antes);
      setErrorMarca(textoError(e, antes ? 'No se pudo desmarcar.' : 'No se pudo marcar.'));
    } finally {
      enCaminoRef.current.delete(id);
      setEnCamino(new Set(enCaminoRef.current));
    }
  }, [datos, yo, ponerMarca, miCuenta]);

  // "Confirmada con la Secretaría" va aparte de "Revisada": la marca solo dice que un admin ya la miró.
  const cambiarValidada = useCallback(async (id: string) => {
    const antes = datos?.revisiones.get(id);
    if (!datos || !antes || !datos.conValidacion || enCaminoRef.current.has(id)) return;
    setErrorMarca(null);
    enCaminoRef.current.add(id);
    setEnCamino(new Set(enCaminoRef.current));
    ponerMarca(id, { ...antes, validada: antes.validada ? null : { porId: yo, porNombre: null, en: new Date().toISOString() } });
    try {
      await validarSecretaria(miCuenta, id, !antes.validada);
    } catch (e) {
      ponerMarca(id, antes);
      setErrorMarca(textoError(e, 'No se pudo anotar la confirmación.'));
    } finally {
      enCaminoRef.current.delete(id);
      setEnCamino(new Set(enCaminoRef.current));
    }
  }, [datos, yo, ponerMarca, miCuenta]);
  // Poner o quitar la confirmación la ven todos los admins: se pregunta antes.
  const alternarValidada = (i: Item) => {
    const ya = Boolean(datos?.revisiones.get(i.materiaId)?.validada);
    confirmarAccion(
      ya ? '¿Quitar la confirmación?' : '¿La confirmaste con la Secretaría?',
      ya
        ? `${i.nombre} deja de figurar como confirmada con la Secretaría para todos los admins.`
        : `Anotá esto solo si la Secretaría o la cátedra te confirmó cómo es ${i.nombre}. Lo ven todos los admins, con tu nombre.`,
      ya ? 'Quitar' : 'Sí, la confirmé',
      () => { cambiarValidada(i.materiaId); },
    );
  };

  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Materias por revisar" onVolver={volver} /><Cargando /></Pantalla>;
  const items = datos?.items ?? [];
  const revisiones = datos?.revisiones ?? new Map<string, MarcaRevision>();
  const hechas = { has: (id: string) => revisiones.has(id) };
  const grupos = ordenarParaRevisar(items);
  const sinValidar = items.filter((i) => hechas.has(i.materiaId) && !revisiones.get(i.materiaId)?.validada).length;
  const faltan = items.filter((i) => !hechas.has(i.materiaId)).length;

  return (
    <Pantalla>
      <BarraSuperior titulo="Materias por revisar" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        En estas materias del plan 2018 el laboratorio no coincide con el plan 2026. Confirmá con la Secretaría o la cátedra si tienen práctica de laboratorio y corregí las horas. Tocá la materia para editarla y la casilla de la derecha para marcarla como revisada. Cuando la Secretaría o la cátedra la confirme, anotalo con «Confirmada con la Secretaría». Las marcas las ven todos los admins.
      </Text>
      <Mensaje texto={error} />
      <Mensaje texto={datos?.errorRevisiones ? `${datos.errorRevisiones} Por ahora no se pueden marcar.` : errorMarca} />
      {items.length === 0 ? (
        <EstadoVacio icono="checkmark-circle-outline" titulo="No encontramos estas materias en el plan 2018" texto={`La lista tiene ${MATERIAS_A_REVISAR.length} materias. Si cambiaste los nombres en el panel, ya no se reconocen.`} />
      ) : (
        <>
          <Mensaje tipo={faltan ? 'info' : 'exito'} texto={datos?.errorRevisiones ? null : (faltan ? `Faltan revisar ${faltan} de ${items.length}.` : 'Ya están todas revisadas.') + (datos?.conValidacion && sinValidar ? ` ${sinValidar === 1 ? 'Una revisada espera' : `${sinValidar} revisadas esperan`} la confirmación de la Secretaría.` : '') + (items.length < MATERIAS_A_REVISAR.length ? ` Hay ${MATERIAS_A_REVISAR.length - items.length} de la lista que no se encontraron (¿cambiaste el nombre?).` : '')} />
          {datos && !datos.errorRevisiones && !datos.conValidacion ? (
            <Mensaje tipo="info" texto="Para anotar qué se confirmó con la Secretaría falta aplicar la migración 20261221010000 en Supabase. Mientras tanto se marcan solo las revisadas." />
          ) : null}
          {grupos.map(({ carrera: c, items: deEsta }) => (
            <Tarjeta key={c} estilo={{ paddingVertical: espacio.xs, marginTop: espacio.s }}>
              <Seccion>{c}</Seccion>
              {deEsta.map((i, k, arr) => (
                <View key={i.materiaId}>
                {i.revisar.prioridad ? (
                  <View style={{ flexDirection: 'row', marginTop: espacio.s }}>
                    <Insignia texto={`Prioridad: ${i.revisar.prioridad}`} icono="alert-circle-outline" color={colores.rojo} fondo={fondos.rojoFondo} />
                  </View>
                ) : null}
                <Fila
                  key={i.materiaId}
                  icono={hechas.has(i.materiaId) ? 'checkmark-circle' : 'help-circle-outline'}
                  colorIcono={hechas.has(i.materiaId) ? colores.blanco : undefined}
                  fondoIcono={hechas.has(i.materiaId) ? fondos.primario : undefined}
                  titulo={i.nombre}
                  detalle={`Plan 2018: ${i.revisar.plan2018.replace(/^2018: /, '')}\nPlan 2026: ${i.revisar.plan2026.replace(/^2026: /, '')}${revisiones.has(i.materiaId) ? `\n${textoRevisada(revisiones.get(i.materiaId)!, yo)}` : ''}${revisiones.get(i.materiaId)?.validada ? `\n${textoValidada(revisiones.get(i.materiaId)!.validada!, yo)}` : ''}`}
                  derecha={
                    <Pressable onPress={() => alternar(i.materiaId)} disabled={enCamino.has(i.materiaId) || !!datos?.errorRevisiones} hitSlop={10} style={{ opacity: enCamino.has(i.materiaId) || datos?.errorRevisiones ? 0.4 : 1 }} accessibilityRole="checkbox" accessibilityState={{ checked: hechas.has(i.materiaId), disabled: enCamino.has(i.materiaId) || !!datos?.errorRevisiones }} accessibilityLabel={`Marcar ${i.nombre} como revisada`}>
                      <Ionicons name={hechas.has(i.materiaId) ? 'checkbox' : 'square-outline'} size={26} color={hechas.has(i.materiaId) ? colores.verde : colores.textoSuave} />
                    </Pressable>
                  }
                  onPress={() => router.push(`/admin/materia?id=${i.materiaId}&plan=${i.planId}`)}
                  ultima={k === arr.length - 1 && !(datos?.conValidacion && hechas.has(i.materiaId))}
                />
                {datos?.conValidacion && hechas.has(i.materiaId) ? (
                  <View style={{ flexDirection: 'row', paddingLeft: 52, paddingRight: espacio.s, paddingBottom: espacio.s }}>
                    <Chip
                      texto={revisiones.get(i.materiaId)?.validada ? 'Confirmada con la Secretaría' : 'Confirmé con la Secretaría'}
                      etiqueta={revisiones.get(i.materiaId)?.validada ? `${i.nombre}: confirmada con la Secretaría. Tocá para quitar la confirmación.` : `${i.nombre}: anotar que se confirmó con la Secretaría.`}
                      icono={revisiones.get(i.materiaId)?.validada ? 'shield-checkmark' : 'shield-outline'}
                      elegido={Boolean(revisiones.get(i.materiaId)?.validada)}
                      onPress={() => alternarValidada(i)}
                    />
                  </View>
                ) : null}
                </View>
              ))}
            </Tarjeta>
          ))}
        </>
      )}
    </Pantalla>
  );
}
