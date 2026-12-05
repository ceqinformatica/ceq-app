import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text } from 'react-native';
import { BarraSuperior, Cargando, EstadoVacio, Fila, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarCarrerasAdmin, cargarPlanAdmin } from '../../datos/catalogo-admin';
import { usarDatos } from '../../datos/usarDatos';
import { aRevisar, MATERIAS_A_REVISAR, type MateriaARevisar } from '../../lib/revision-materias';
import { colores, espacio, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
const CLAVE = 'ceq.revision2018.v1';

interface Item { materiaId: string; planId: string; carrera: string; nombre: string; revisar: MateriaARevisar }

/** Materias del plan 2018 con laboratorio dudoso (auditoría 4/12): se abren, se corrigen y se marcan como revisadas. */
export default function RevisionMaterias() {
  useTema();
  const { datos, cargando, error } = usarDatos(async () => {
    const { carreras, planes } = await cargarCarrerasAdmin();
    const items: Item[] = [];
    const del2018 = planes.filter((p) => p.anio === 2018);
    const cargados = await Promise.all(del2018.map((p) => cargarPlanAdmin(p.id)));
    for (const pa of cargados) {
      if (!pa) continue;
      const sigla = (carreras.find((c) => c.id === pa.plan.carrera_id)?.sigla ?? pa.carrera?.sigla) ?? null;
      for (const m of pa.materias) {
        const r = aRevisar(sigla, m.nombre);
        if (r) items.push({ materiaId: m.id, planId: pa.plan.id, carrera: pa.carrera?.nombre ?? sigla ?? '', nombre: m.nombre, revisar: r });
      }
    }
    return items;
  }, []);
  const [hechas, setHechas] = useState<Set<string>>(new Set());
  const hechasRef = useRef(hechas);
  hechasRef.current = hechas;
  useEffect(() => {
    AsyncStorage.getItem(CLAVE).then((v) => {
      try { const g = new Set<string>(v ? (JSON.parse(v) as string[]) : []); setHechas((prev) => new Set([...g, ...prev])); } catch { /* sin marcas */ }
    }).catch(() => undefined);
  }, []);
  const alternar = useCallback((id: string) => {
    const n = new Set(hechasRef.current);
    if (n.has(id)) n.delete(id); else n.add(id);
    hechasRef.current = n;
    setHechas(n);
    AsyncStorage.setItem(CLAVE, JSON.stringify([...n])).catch(() => undefined);
  }, []);

  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Materias por revisar" onVolver={volver} /><Cargando /></Pantalla>;
  const items = datos ?? [];
  const porCarrera = [...new Set(items.map((i) => i.carrera))];
  const faltan = items.filter((i) => !hechas.has(i.materiaId)).length;

  return (
    <Pantalla>
      <BarraSuperior titulo="Materias por revisar" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        En estas materias del plan 2018 el laboratorio no coincide con el plan 2026. Confirmá con la Secretaría o la cátedra si tienen práctica de laboratorio y corregí las horas. Tocá la materia para editarla y la casilla de la derecha para marcarla como revisada (la marca queda solo en este celular).
      </Text>
      <Mensaje texto={error} />
      {items.length === 0 ? (
        <EstadoVacio icono="checkmark-circle-outline" titulo="No encontramos estas materias en el plan 2018" texto={`La lista tiene ${MATERIAS_A_REVISAR.length} materias. Si cambiaste los nombres en el panel, ya no se reconocen.`} />
      ) : (
        <>
          <Mensaje tipo={faltan ? 'info' : 'exito'} texto={(faltan ? `Faltan revisar ${faltan} de ${items.length}.` : 'Revisaste todas.') + (items.length < MATERIAS_A_REVISAR.length ? ` Hay ${MATERIAS_A_REVISAR.length - items.length} de la lista que no se encontraron (¿cambiaste el nombre?).` : '')} />
          {porCarrera.map((c) => (
            <Tarjeta key={c} estilo={{ paddingVertical: espacio.xs, marginTop: espacio.s }}>
              <Seccion>{c}</Seccion>
              {items.filter((i) => i.carrera === c).map((i, k, arr) => (
                <Fila
                  key={i.materiaId}
                  icono={hechas.has(i.materiaId) ? 'checkmark-circle' : 'help-circle-outline'}
                  fondoIcono={hechas.has(i.materiaId) ? colores.verde : fondos.marino}
                  titulo={i.nombre}
                  detalle={`Plan 2018: ${i.revisar.plan2018.replace(/^2018: /, '')}\nPlan 2026: ${i.revisar.plan2026.replace(/^2026: /, '')}`}
                  derecha={
                    <Pressable onPress={() => alternar(i.materiaId)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: hechas.has(i.materiaId) }} accessibilityLabel={`Marcar ${i.nombre} como revisada`}>
                      <Ionicons name={hechas.has(i.materiaId) ? 'checkbox' : 'square-outline'} size={26} color={hechas.has(i.materiaId) ? colores.verde : colores.textoSuave} />
                    </Pressable>
                  }
                  onPress={() => router.push(`/admin/materia?id=${i.materiaId}&plan=${i.planId}`)}
                  ultima={k === arr.length - 1}
                />
              ))}
            </Tarjeta>
          ))}
        </>
      )}
    </Pantalla>
  );
}
