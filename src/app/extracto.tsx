import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { conSelectorPropio } from '../lib/selector-propio';
import { useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { nombreNivel, nota as fmtNota } from '../components/academico';
import { FilaTocable } from '../components/FilaTocable';
import { BarraSuperior, Boton, Campo, Cargando, Dato, EstadoVacio, Hoja, Insignia, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { cargarMalla, cargarParaImportar, ImportacionParcial, importarExtracto, quitarAplazos } from '../datos/academico';
import { usarDatos } from '../datos/usarDatos';
import { claveNombre, compararPromedios, detectarConflictos, emparejar, filasConfirmadas, leerExtracto, normalizar, planDeImportacion, UMBRAL_SEGURO, type ComparacionPromedio, type Conflicto, type Eleccion, type EstadoGuardado, type Extracto, type FilaExtracto, type PlanImportacion } from '../lib/extracto-ealu';
import { confirmarAccion } from '../lib/confirmar';
import { textoDePdf } from '../lib/texto-pdf';
import type { MateriaDb } from '../lib/tipos-db';
import { aprobadasConCorrelativasPendientes, textoCorrelativasPendientes, type EstadoMateria } from '../lib/progreso';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { textoError } from '../lib/errores';
import { useCuenta } from '../components/useCuenta';
import { volverA, irA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const SIN_MATERIAS: MateriaDb[] = [];

const fechaCorta = (f: string | null) => (f ? f.split('-').reverse().join('/') : null);

const volver = () => volverA('/carrera');

/** Una fila del extracto con la materia que se le asignó y si se importa. */
interface Renglon {
  fila: FilaExtracto;
  materiaId: string | null;
  confianza: number;
  incluir: boolean;
}

/** Lo guardado en la app, para comparar el promedio con el del EALU. */
type Guardado = Awaited<ReturnType<typeof cargarParaImportar>>;

type Paso =
  | { tipo: 'inicio' }
  | { tipo: 'leyendo' }
  | { tipo: 'revision'; extracto: Extracto }
  | { tipo: 'conflictos' }
  | { tipo: 'listo'; finales: number; aprobadas: number; repetidas: number; reemplazados: number; conservadas: number; correlativas: string | null };

/**
 * Lee el PDF elegido y lo descarta. Nada sale del teléfono y la copia
 * temporal que hace el selector se borra enseguida.
 */
async function bytesDelPdf(asset: DocumentPicker.DocumentPickerAsset): Promise<Uint8Array> {
  if (Platform.OS === 'web') {
    const buf = asset.file ? await asset.file.arrayBuffer() : await (await fetch(asset.uri)).arrayBuffer();
    return new Uint8Array(buf);
  }
  const { File } = await import('expo-file-system');
  const archivo = new File(asset.uri);
  try {
    return await archivo.bytes();
  } finally {
    try {
      archivo.delete();
    } catch {
      // si no se puede borrar, el sistema limpia la caché igual
    }
  }
}

export default function ImportarExtracto() {
  const miCuenta = useCuenta();
  useTema();
  const { perfil } = useSesion();
  const insets = useSafeAreaInsets();
  const planId = perfil?.plan_id ?? '';
  const { datos: malla, cargando, error: errorMalla } = usarDatos(() => cargarMalla(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `malla:${planId}` });
  const [paso, setPaso] = useState<Paso>({ tipo: 'inicio' });
  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);
  const enCurso = useRef(false);
  const [eligiendoPara, setEligiendoPara] = useState<number | null>(null);
  // Diferencias entre lo cargado a mano y el EALU: el estudiante elige qué queda.
  const [conflictos, setConflictos] = useState<Conflicto[]>([]);
  const [elecciones, setElecciones] = useState<Record<string, Eleccion>>({});
  const extractoRef = useRef<Extracto | null>(null);
  // Lo guardado en la app (se lee al revisar y otra vez al terminar) para comparar promedios.
  const [guardado, setGuardado] = useState<Guardado | null>(null);
  const [leyendoGuardado, setLeyendoGuardado] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [errorComparar, setErrorComparar] = useState<string | null>(null);
  // Aplazos de más que el estudiante marcó para quitar (ninguno de entrada).
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set());
  const lecturas = useRef(0);

  /** Lee lo guardado en la app para comparar el promedio. Si llega una lectura más nueva, la vieja se descarta. */
  /** Devuelve el error de la lectura, o null si salió bien. */
  const releerGuardado = async (conservar = false): Promise<string | null> => {
    const yo = ++lecturas.current;
    // Con `conservar`, lo que se ve queda en pantalla hasta que llega lo nuevo: así el lector de
    // pantalla no pierde el foco al quitar aplazos.
    if (!conservar) setGuardado(null);
    setErrorComparar(null);
    setMarcados(new Set());
    setLeyendoGuardado(true);
    try {
      const g = await cargarParaImportar();
      if (yo === lecturas.current) setGuardado(g);
      return null;
    } catch (e) {
      const error = textoError(e, 'No pudimos leer lo que ya cargaste para comparar el promedio.');
      if (yo === lecturas.current) {
        // Lo que se veía ya no es seguro (por ejemplo, aplazos que se acaban de quitar): se saca
        // de la pantalla y queda el error con "Volver a comparar".
        setGuardado(null);
        setErrorComparar(error);
      }
      return error;
    } finally {
      if (yo === lecturas.current) setLeyendoGuardado(false);
    }
  };

  const materias = malla?.materiasDb ?? SIN_MATERIAS;
  const porId = useMemo(() => new Map(materias.map((m) => [m.id, m])), [materias]);

  const eligiendoPdf = useRef(false);
  const elegirPdf = async () => {
    if (eligiendoPdf.current || enCurso.current) return;
    eligiendoPdf.current = true;
    setError(null);
    try {
      const r = await conSelectorPropio(() => DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false }));
      if (r.canceled || !r.assets?.[0]) return;
      setPaso({ tipo: 'leyendo' });
      const texto = textoDePdf(await bytesDelPdf(r.assets[0]));
      const extracto = texto ? leerExtracto(texto) : null;
      if (!extracto || extracto.filas.length === 0) {
        setPaso({ tipo: 'inicio' });
        setError('Este PDF no parece el extracto de notas finales del EALU. Descargalo de nuevo desde el sistema y probá otra vez.');
        return;
      }
      const coincidencias = emparejar(extracto.filas, materias);
      setRenglones(
        coincidencias.map((c) => ({
          fila: c.fila,
          materiaId: c.materia?.id ?? null,
          confianza: c.confianza,
          incluir: c.materia != null && c.confianza >= UMBRAL_SEGURO,
        })),
      );
      extractoRef.current = extracto;
      setPaso({ tipo: 'revision', extracto });
      void releerGuardado();
    } catch (e) {
      setPaso({ tipo: 'inicio' });
      setError(`No pudimos leer el PDF: ${textoError(e, 'probá con el extracto descargado del EALU, sin editar.')}`);
    } finally {
      eligiendoPdf.current = false;
    }
  };

  /** La fila tiene el mismo nombre que la fila `i` del extracto (misma materia: un aplazo y la aprobada). */
  const mismaMateria = (r: Renglon, i: number | null) => i != null && renglones[i] != null && claveNombre(r.fila.nombre) === claveNombre(renglones[i].fila.nombre);

  const cambiar = (i: number, cambio: Partial<Renglon>) => setRenglones((rs) => rs.map((r, k) => (k === i ? { ...r, ...cambio } : r)));

  // Una materia puede venir de varias filas con el mismo nombre (aplazos y la aprobada).
  const confirmadasAhora = () => filasConfirmadas(renglones);

  /** Cómo quedaría el promedio si importa lo marcado (en lo que difiere, manda el EALU como al importar). */
  const comparacionPrevia = useMemo<ComparacionPromedio | null>(() => {
    if (paso.tipo !== 'revision' || !guardado) return null;
    const confirmadas = filasConfirmadas(renglones);
    const choques = detectarConflictos(confirmadas, guardado.finales, guardado.estados);
    const plan = planDeImportacion(confirmadas, guardado.existentes, guardado.aprobadas, choques);
    return compararPromedios({ extracto: paso.extracto, renglones, materias, finales: guardado.finales, estados: guardado.estados, plan });
  }, [paso, guardado, renglones, materias]);

  /** Después de importar: lo que quedó guardado de verdad. */
  const comparacionFinal = useMemo<ComparacionPromedio | null>(() => {
    if (paso.tipo !== 'listo' || !guardado || !extractoRef.current) return null;
    return compararPromedios({ extracto: extractoRef.current, renglones, materias, finales: guardado.finales, estados: guardado.estados, plan: null });
  }, [paso, guardado, renglones, materias]);

  /** Marca para importar las filas del EALU que faltan y tienen materia. */
  const sumarFilas = (indices: number[]) => {
    const marcar = new Set(indices.filter((i) => renglones[i]?.materiaId && !renglones[i].incluir));
    if (marcar.size) setRenglones((rs) => rs.map((r, k) => (marcar.has(k) ? { ...r, incluir: true } : r)));
  };

  /** Quita, con confirmación, los aplazos de más que el estudiante marcó. */
  const pedirQuitarAplazos = (c: ComparacionPromedio) => {
    const elegidos = c.aplazosDeMas.filter((a) => marcados.has(a.id));
    const n = elegidos.length;
    if (!n || quitando || !c.puedeQuitarAplazos) return;
    const nombres = [...new Set(elegidos.map((a) => porId.get(a.materiaId)?.nombre ?? 'Una materia'))];
    confirmarAccion(
      n === 1 ? '¿Quitar este aplazo?' : `¿Quitar estos ${n} aplazos?`,
      `${n === 1 ? 'Es de' : 'Son de'} ${listaNombres(nombres)} y no ${n === 1 ? 'figura' : 'figuran'} en tu extracto del EALU. Se borran de tus finales y dejan de contar en tu promedio y en los 3 llamados de cada materia. Si alguno es real, no lo quites.`,
      n === 1 ? 'Quitar aplazo' : 'Quitar aplazos',
      async () => {
        setQuitando(true);
        let fallo: string | null = null;
        try {
          await quitarAplazos(miCuenta, elegidos);
        } catch (e) {
          fallo = textoError(e, 'No pudimos quitar los aplazos.');
        }
        const relectura = await releerGuardado(true);
        // Si además falló la relectura, se muestran los dos errores (no se tapa el segundo).
        if (fallo) setErrorComparar(relectura ? `${fallo} ${relectura}` : fallo);
        const hecho = fallo ?? (n === 1 ? 'Se quitó el aplazo.' : `Se quitaron ${n} aplazos.`);
        AccessibilityInfo.announceForAccessibility(relectura && !fallo ? `${hecho} ${relectura}` : fallo && relectura ? `${fallo} ${relectura}` : hecho);
        setQuitando(false);
      },
    );
  };

  const guardar = async (plan: PlanImportacion, estados: EstadoGuardado[]) => {
    await importarExtracto(miCuenta, plan);
    // No se bloquea (el EALU manda), pero se avisa si alguna aprobada tiene correlativas sin aprobar.
    const nuevas = new Set([...plan.intentos.filter((i) => i.nota >= 2).map((i) => i.materia_id), ...plan.aprobadasSinNota]);
    const antes = new Map(estados.map((e) => [e.materia_id, e.estado as EstadoMateria]));
    // Solo las que esta importación aprueba: al reimportar el mismo extracto no se avisa de nuevo por las que ya estaban aprobadas.
    const recienAprobadas = [...nuevas].filter((id) => antes.get(id) !== 'aprobada');
    const pendientes = malla ? aprobadasConCorrelativasPendientes(recienAprobadas, malla.prerrequisitos, (id) => (nuevas.has(id) ? 'aprobada' : antes.get(id))) : [];
    // Lo que quedó guardado de verdad, para comparar el promedio con el del EALU.
    void releerGuardado();
    setPaso({
      correlativas: textoCorrelativasPendientes(pendientes.map((id) => porId.get(id)?.nombre ?? 'Una materia')),
      tipo: 'listo',
      finales: plan.intentos.length,
      aprobadas: plan.aprobadasSinNota.length,
      repetidas: plan.repetidas,
      reemplazados: plan.borrar.length,
      conservadas: plan.conservadas,
    });
  };

  /** Primer toque: si lo cargado a mano discrepa del EALU, se pregunta antes de guardar nada. */
  const importar = async () => {
    if (enCurso.current) return; // evita el doble toque
    enCurso.current = true;
    setImportando(true);
    setError(null);
    try {
      const { existentes, aprobadas, finales, estados } = await cargarParaImportar();
      const confirmadas = confirmadasAhora();
      const hallados = detectarConflictos(confirmadas, finales, estados);
      if (hallados.length) {
        setConflictos(hallados);
        // Manda el EALU, pero el estudiante lo ve y lo puede cambiar.
        setElecciones(Object.fromEntries(hallados.map((c) => [c.materiaId, 'ealu' as Eleccion])));
        setPaso({ tipo: 'conflictos' });
        return;
      }
      await guardar(planDeImportacion(confirmadas, existentes, aprobadas), estados);
    } catch (e) {
      // A medias: se dice exactamente qué quedó guardado.
      setError(e instanceof ImportacionParcial ? e.message : textoError(e, 'No se pudo importar.'));
    } finally {
      enCurso.current = false;
      setImportando(false);
    }
  };

  /** Después de elegir en cada diferencia. */
  const aplicarElecciones = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setImportando(true);
    setError(null);
    try {
      // Se vuelve a leer lo guardado: si un intento anterior quedó a medias, no se repite.
      const { existentes, aprobadas, estados } = await cargarParaImportar();
      await guardar(planDeImportacion(confirmadasAhora(), existentes, aprobadas, conflictos, elecciones), estados);
    } catch (e) {
      setError(e instanceof ImportacionParcial ? e.message : textoError(e, 'No se pudo importar.'));
    } finally {
      enCurso.current = false;
      setImportando(false);
    }
  };

  if (cargando && !malla) return <Pantalla><BarraSuperior titulo="Importar extracto" onVolver={volver} /><Cargando /></Pantalla>;
  if (errorMalla && !malla) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Importar extracto" onVolver={volver} />
        <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tu malla" texto={errorMalla} />
      </Pantalla>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: fondos.fondo }}>
      <Pantalla>
        <BarraSuperior titulo="Importar extracto" onVolver={volver} />
        <Cambia clave={paso.tipo}>
        {paso.tipo === 'inicio' && <Inicio onElegir={elegirPdf} error={error} />}
        {paso.tipo === 'leyendo' && <Tarjeta><Cargando texto="Leyendo tu extracto…" /></Tarjeta>}
        {paso.tipo === 'revision' && (
          <Revision
            extracto={paso.extracto}
            renglones={renglones}
            porId={porId}
            planAnio={malla?.plan?.anio ?? null}
            onCambiar={cambiar}
            onElegirMateria={setEligiendoPara}
            onOtroPdf={elegirPdf}
            importando={importando}
            error={error}
            comparacion={comparacionPrevia}
            comparando={leyendoGuardado && !comparacionPrevia}
            errorComparar={errorComparar}
            onReintentarComparar={() => void releerGuardado()}
            onSumar={sumarFilas}
          />
        )}
        {paso.tipo === 'conflictos' && (
          <Diferencias
            conflictos={conflictos}
            elecciones={elecciones}
            porId={porId}
            onElegir={(id, e) => setElecciones((x) => ({ ...x, [id]: e }))}
            onTodas={(e) => setElecciones(Object.fromEntries(conflictos.map((c) => [c.materiaId, e])))}
            error={error}
          />
        )}
        {paso.tipo === 'listo' && (
          <Listo {...paso}>
            {comparacionFinal && (
              <CompararPromedio
                c={comparacionFinal}
                final
                renglones={renglones}
                porId={porId}
                quitando={quitando}
                marcados={marcados}
                onMarcar={(id) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
                onMarcarTodos={(ids) => setMarcados(new Set(ids))}
                onQuitar={() => pedirQuitarAplazos(comparacionFinal)}
              />
            )}
            <EstadoComparacion comparando={leyendoGuardado && !comparacionFinal} error={errorComparar} onReintentar={() => void releerGuardado()} />
          </Listo>
        )}
        </Cambia>
        {(paso.tipo === 'revision' || paso.tipo === 'conflictos') && <View style={{ height: 150 + insets.bottom }} />}
      </Pantalla>

      {paso.tipo === 'revision' && (
        <BarraAccion
          texto={(() => {
            const n = renglones.filter((r) => r.incluir && r.materiaId).length;
            return n ? `Importar ${n} ${n === 1 ? 'materia' : 'materias'}` : 'Elegí qué importar';
          })()}
          icono="cloud-download-outline"
          cargando={importando}
          deshabilitado={importando || !renglones.some((r) => r.incluir && r.materiaId)}
          onPress={importar}
        />
      )}
      {paso.tipo === 'conflictos' && (
        <BarraAccion
          texto="Importar con mis elecciones"
          icono="checkmark"
          cargando={importando}
          deshabilitado={importando}
          onPress={aplicarElecciones}
          secundario={{ texto: 'Volver a la lista', onPress: () => { setError(null); setPaso({ tipo: 'revision', extracto: extractoRef.current! }); } }}
        />
      )}

      <ElegirMateria
        visible={eligiendoPara != null}
        nombreExtracto={eligiendoPara != null ? renglones[eligiendoPara]?.fila.nombre ?? '' : ''}
        materias={materias}
        ocupadas={new Set(renglones.filter((r, k) => k !== eligiendoPara && r.incluir && !mismaMateria(r, eligiendoPara)).map((r) => r.materiaId).filter((x): x is string => x != null))}
        onCerrar={() => setEligiendoPara(null)}
        onElegir={(id) => {
          if (eligiendoPara != null) {
            // Las filas con el mismo nombre (aplazos y la aprobada) cambian juntas. Si otra fila
            // desmarcada tenía esa materia, se la saca: una materia va con un solo nombre del extracto.
            setRenglones((rs) => rs.map((r, k) =>
              k === eligiendoPara || mismaMateria(r, eligiendoPara) ? { ...r, materiaId: id, incluir: id != null, confianza: id != null ? 1 : 0 }
                : id != null && r.materiaId === id ? { ...r, materiaId: null, incluir: false, confianza: 0 } : r));
          }
          setEligiendoPara(null);
        }}
      />
    </View>
  );
}

/** Botón principal fijo abajo, a lo iOS: franja del color del fondo, línea finita y botón cápsula. */
function BarraAccion({ texto, icono, cargando, deshabilitado, onPress, secundario }: {
  texto: string; icono: React.ComponentProps<typeof Boton>['icono']; cargando: boolean; deshabilitado: boolean; onPress: () => void;
  secundario?: { texto: string; onPress: () => void };
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[est.barra, { paddingBottom: Math.max(insets.bottom, espacio.m) }]}>
      <Boton texto={texto} icono={icono} cargando={cargando} deshabilitado={deshabilitado} onPress={onPress} />
      {secundario && <Boton texto={secundario.texto} variante="fantasma" compacto deshabilitado={cargando} onPress={secundario.onPress} />}
    </View>
  );
}

function Diferencias({ conflictos, elecciones, porId, onElegir, onTodas, error }: {
  conflictos: Conflicto[]; elecciones: Record<string, Eleccion>; porId: Map<string, MateriaDb>;
  onElegir: (materiaId: string, e: Eleccion) => void; onTodas: (e: Eleccion) => void; error: string | null;
}) {
  return (
    <>
      <Mensaje
        tipo="info"
        titulo="Encontramos diferencias"
        texto={`${conflictos.length === 1 ? 'Una materia ya tenía' : `${conflictos.length} materias ya tenían`} notas cargadas por vos que no coinciden con tu extracto del EALU. El EALU es lo oficial, pero elegí qué queda en cada una.`}
      />
      <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.m }}>
        <Boton texto="EALU en todas" variante="secundario" compacto onPress={() => onTodas('ealu')} estilo={{ flex: 1 }} />
        <Boton texto="Lo mío en todas" variante="secundario" compacto onPress={() => onTodas('mio')} estilo={{ flex: 1 }} />
      </View>
      <Seccion>Elegí en cada materia</Seccion>
      {conflictos.map((c) => {
        const propio = [
          ...c.propios.map((p) => `Nota ${p.nota}${p.fecha ? ` (${fechaCorta(p.fecha)})` : ''}`),
          ...(c.notaSuelta != null ? [`Aprobada con nota ${c.notaSuelta}`] : []),
        ].join('  |  ');
        const ealu = `Nota ${c.fila.nota}${c.fila.fecha ? ` (${fechaCorta(c.fila.fecha)})` : ''}`;
        return (
          <Tarjeta key={c.materiaId}>
            <Text style={s.filaTitulo} numberOfLines={2}>{porId.get(c.materiaId)?.nombre ?? c.fila.nombre}</Text>
            <View style={est.comparacion}>
              <Text style={est.comparaEtiqueta}>Cargaste vos</Text>
              <Text style={est.comparaValor}>{propio}</Text>
            </View>
            <View style={est.comparacion}>
              <Text style={[est.comparaEtiqueta, { color: colores.marino }]}>Dice el EALU</Text>
              <Text style={[est.comparaValor, { color: colores.marino }]}>{ealu}</Text>
            </View>
            <Segmentado
              valor={elecciones[c.materiaId] ?? 'ealu'}
              onCambio={(v) => onElegir(c.materiaId, v)}
              opciones={[{ valor: 'ealu', texto: 'Usar el EALU' }, { valor: 'mio', texto: 'Conservar lo mío' }]}
              estilo={{ marginTop: espacio.m }}
            />
            {c.aplazos > 0 && (
              <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
                Tus {c.aplazos} {c.aplazos === 1 ? 'aplazo' : 'aplazos'} de esta materia se conservan igual.
              </Text>
            )}
          </Tarjeta>
        );
      })}
      <Mensaje texto={error} />
    </>
  );
}

function Inicio({ onElegir, error }: { onElegir: () => void; error: string | null }) {
  return (
    <>
      <Tarjeta variante="celeste">
        <View style={{ flexDirection: 'row', gap: espacio.m, alignItems: 'flex-start' }}>
          <View style={est.icono}><Ionicons name="document-text-outline" size={22} color={colores.marino} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[s.filaTitulo, { color: colores.marino }]}>Cargá tu historial de una vez</Text>
            <Text style={s.cuerpo}>
              Elegí el PDF de "Notas finales" que descargás del EALU. Vamos a buscar cada materia en tu malla, y vos confirmás antes de guardar.
            </Text>
          </View>
        </View>
      </Tarjeta>
      <Seccion>Cómo conseguirlo</Seccion>
      <Tarjeta>
        {['Entrá al EALU con tu usuario.', 'Abrí "Notas finales" y descargá el PDF.', 'Volvé acá y elegilo.'].map((t, i) => (
          <View key={t} style={{ flexDirection: 'row', gap: espacio.m, alignItems: 'center', marginBottom: i < 2 ? espacio.m : 0 }}>
            <View style={est.numero}><Text style={est.numeroTexto}>{i + 1}</Text></View>
            <Text style={[s.cuerpo, { flex: 1 }]}>{t}</Text>
          </View>
        ))}
      </Tarjeta>
      <Mensaje texto={error} />
      <Boton texto="Elegir PDF" icono="folder-open-outline" onPress={onElegir} estilo={{ marginTop: espacio.m }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: espacio.m }}>
        <Ionicons name="lock-closed-outline" size={14} color={colores.textoSuave} />
        <Text style={[s.filaDetalle, { flex: 1 }]}>El PDF se lee en tu teléfono y no se guarda ni se envía a ningún lado.</Text>
      </View>
    </>
  );
}

function Revision({ extracto, renglones, porId, planAnio, onCambiar, onElegirMateria, onOtroPdf, importando, error, comparacion, comparando, errorComparar, onReintentarComparar, onSumar }: {
  extracto: Extracto; renglones: Renglon[]; porId: Map<string, MateriaDb>; planAnio: number | null;
  onCambiar: (i: number, c: Partial<Renglon>) => void; onElegirMateria: (i: number) => void; onOtroPdf: () => void; importando: boolean; error: string | null;
  comparacion: ComparacionPromedio | null; comparando: boolean; errorComparar: string | null; onReintentarComparar: () => void; onSumar: (indices: number[]) => void;
}) {
  const indices = renglones.map((r, i) => ({ r, i }));
  const seguras = indices.filter(({ r }) => r.materiaId && r.confianza >= UMBRAL_SEGURO);
  const dudosas = indices.filter(({ r }) => r.materiaId && r.confianza < UMBRAL_SEGURO);
  const sinMateria = indices.filter(({ r }) => !r.materiaId);
  // Filas numeradas que el lector no entendió: se muestran tal cual para cargarlas a mano.
  const noLeidas = extracto.noLeidas;
  const aplazos = extracto.filas.filter((f) => f.nota != null && f.nota < 2).length;
  const otroPlan = extracto.plan != null && planAnio != null && extracto.plan !== planAnio;

  return (
    <>
      <Tarjeta>
        <Text style={[s.filaTitulo, { color: colores.marino }]} numberOfLines={2}>{extracto.carrera ?? 'Extracto del EALU'}</Text>
        {extracto.plan != null && <Text style={[s.filaDetalle, { marginTop: 2 }]}>Plan {extracto.plan}</Text>}
        <View style={{ flexDirection: 'row', marginTop: espacio.m }}>
          <Dato valor={String(extracto.filas.length)} etiqueta="Filas leídas" />
          <Dato valor={String(seguras.length + dudosas.length)} etiqueta="Encontradas" color={colores.verde} />
          <Dato valor={fmtNota(extracto.promedio)} etiqueta="Promedio" />
        </View>
        {aplazos > 0 && (
          <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
            Incluye {aplazos} {aplazos === 1 ? 'aplazo' : 'aplazos'} (nota 1): se cargan como finales aplazados de su materia.
          </Text>
        )}
      </Tarjeta>
      {otroPlan && (
        <Mensaje
          tipo="error"
          texto={`Este extracto es del plan ${extracto.plan}, pero tu perfil está en el plan ${planAnio}. Revisá bien cada materia antes de importar, o cambiá tu plan en tu perfil.`}
        />
      )}
      {noLeidas.length > 0 && (
        <Mensaje
          tipo="info"
          titulo={noLeidas.length === 1 ? 'Una fila no la pudimos leer' : `${noLeidas.length} filas no las pudimos leer`}
          texto={`Cargalas a mano desde la materia:\n${noLeidas.slice(0, 6).join('\n')}${noLeidas.length > 6 ? `\ny ${noLeidas.length - 6} más.` : ''}`}
        />
      )}
      {(extracto.ausentes?.length ?? 0) > 0 && (
        <Mensaje
          tipo="info"
          titulo={extracto.ausentes!.length === 1 ? 'Un final figura como ausente' : `${extracto.ausentes!.length} finales figuran como ausente`}
          texto={`No ${extracto.ausentes!.length === 1 ? 'es una nota' : 'son notas'}: no se importa${extracto.ausentes!.length === 1 ? '' : 'n'} ni cuenta${extracto.ausentes!.length === 1 ? '' : 'n'} en tu promedio de la app.\n${extracto.ausentes!.slice(0, 6).map((a) => a.texto).join('\n')}${extracto.ausentes!.length > 6 ? `\ny ${extracto.ausentes!.length - 6} más.` : ''}`}
        />
      )}
      {extracto.saltos.length > 0 && (
        <Mensaje
          tipo="info"
          titulo={extracto.saltos.length === 1 ? 'Puede faltar una fila' : `Pueden faltar ${extracto.saltos.length} filas`}
          texto={`En un nivel completo del extracto no aparece${extracto.saltos.length === 1 ? ' la fila' : 'n las filas'} ${listaNombres(extracto.saltos.map((n) => `${n})`), 6)}. Puede que el PDF ${extracto.saltos.length === 1 ? 'la haya partido o perdido' : 'las haya partido o perdido'}: revisá esas materias en el EALU y cargalas a mano si no están acá.`}
        />
      )}
      {comparacion && <CompararPromedio c={comparacion} renglones={renglones} porId={porId} onSumar={onSumar} />}
      <EstadoComparacion comparando={comparando} error={errorComparar} onReintentar={onReintentarComparar} />

      {seguras.length > 0 && <Seccion>Listas para importar</Seccion>}
      {seguras.map(({ r, i }) => (
        <FilaRenglon key={i} r={r} materia={porId.get(r.materiaId!)} onAlternar={() => onCambiar(i, { incluir: !r.incluir })} onCambiarMateria={() => onElegirMateria(i)} />
      ))}

      {dudosas.length > 0 && (
        <>
          <Seccion>Confirmá estas</Seccion>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>El nombre no coincide del todo. Marcalas si es la misma materia, o elegí otra.</Text>
        </>
      )}
      {dudosas.map(({ r, i }) => (
        <FilaRenglon key={i} r={r} materia={porId.get(r.materiaId!)} dudosa onAlternar={() => onCambiar(i, { incluir: !r.incluir })} onCambiarMateria={() => onElegirMateria(i)} />
      ))}

      {sinMateria.length > 0 && (
        <>
          <Seccion>No las encontramos en tu malla</Seccion>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Si alguna está con otro nombre, elegila. Si no, quedan afuera.</Text>
        </>
      )}
      {sinMateria.map(({ r, i }) => (
        <FilaRenglon key={i} r={r} onCambiarMateria={() => onElegirMateria(i)} />
      ))}

      <Mensaje texto={error} />
      <Boton texto="Elegir otro PDF" variante="fantasma" icono="refresh" onPress={onOtroPdf} deshabilitado={importando} estilo={{ marginTop: espacio.m }} />
    </>
  );
}

function FilaRenglon({ r, materia, dudosa, onAlternar, onCambiarMateria }: {
  r: Renglon; materia?: MateriaDb; dudosa?: boolean; onAlternar?: () => void; onCambiarMateria: () => void;
}) {
  const detalle = [
    r.fila.nota == null ? 'Aprobada' : r.fila.nota < 2 ? 'Aplazo (nota 1)' : `Nota ${r.fila.nota}`,
    r.fila.fecha ? r.fila.fecha.split('-').reverse().join('/') : null,
    r.fila.optativa ? 'Optativa' : null,
  ].filter(Boolean).join(' - ');
  const marcada = r.incluir && materia != null;
  return (
    <View style={est.renglon}>
      {onAlternar && materia ? (
        <Pressable
          onPress={onAlternar}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: marcada }}
          accessibilityLabel={`Importar ${materia.nombre}`}
          hitSlop={8}
          style={[est.casilla, marcada && { backgroundColor: fondos.marino, borderColor: colores.marino }]}
        >
          {marcada && <Ionicons name="checkmark" size={15} color={colores.blanco} />}
        </Pressable>
      ) : (
        <View style={[est.casilla, { borderStyle: 'dashed' }]} />
      )}
      <View style={{ flex: 1, gap: 3 }}>
        {materia ? (
          <>
            <Text style={s.filaTitulo} numberOfLines={2}>{materia.nombre}</Text>
            {normalizar(materia.nombre) !== normalizar(r.fila.nombre) && (
              <Text style={s.filaDetalle} numberOfLines={2}>En el extracto: {r.fila.nombre}</Text>
            )}
          </>
        ) : (
          <Text style={s.filaTitulo} numberOfLines={2}>{r.fila.nombre}</Text>
        )}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <Text style={s.filaDetalle}>{detalle}</Text>
          {dudosa && <Insignia texto="¿Es la misma?" color={colores.amarillo} fondo={fondos.amarilloFondo} />}
        </View>
      </View>
      <Boton texto={materia ? 'Cambiar' : 'Elegir'} icono={materia ? 'swap-horizontal' : 'add'} variante="suave" compacto onPress={onCambiarMateria} />
    </View>
  );
}

function ElegirMateria({ visible, nombreExtracto, materias, ocupadas, onCerrar, onElegir }: {
  visible: boolean; nombreExtracto: string; materias: MateriaDb[]; ocupadas: Set<string>; onCerrar: () => void; onElegir: (id: string | null) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const q = normalizar(busqueda);
  const lista = materias.filter((m) => !ocupadas.has(m.id) && (!q || normalizar(m.nombre).includes(q))).slice(0, 40);
  return (
    <Hoja visible={visible} titulo="Elegir materia" onCerrar={() => { setBusqueda(''); onCerrar(); }}>
      <Text style={[s.cuerpo, { marginBottom: espacio.m }]}>En el extracto figura como “{nombreExtracto}”.</Text>
      <Campo etiqueta="Buscar" value={busqueda} onChangeText={setBusqueda} placeholder="Nombre de la materia" limpiable />
      {lista.map((m) => (
        <FilaTocable
          key={m.id}
          onPress={() => { setBusqueda(''); onElegir(m.id); }}
          accessibilityRole="button"
          estilo={est.opcion}
          estiloContenido={est.opcionContenido}
          estiloPastilla={est.opcionPastilla}
        >
          <Text style={[s.filaTitulo, { flex: 1 }]} numberOfLines={2}>{m.nombre}</Text>
          <Text style={s.filaDetalle}>{m.grupo_optativa_id ? 'Optativa' : nombreNivel(m.semestre)}</Text>
        </FilaTocable>
      ))}
      {lista.length === 0 && <Text style={[s.filaDetalle, { marginVertical: espacio.m }]}>No hay materias con ese nombre.</Text>}
      <Boton texto="No está en mi malla" variante="fantasma" onPress={() => { setBusqueda(''); onElegir(null); }} />
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

function Listo({ finales, aprobadas, repetidas, reemplazados, conservadas, correlativas, children }: { finales: number; aprobadas: number; repetidas: number; reemplazados: number; conservadas: number; correlativas: string | null; children?: React.ReactNode }) {
  const total = finales + aprobadas;
  return (
    <>
      <Tarjeta>
        <EstadoVacio
          icono="checkmark-circle"
          titulo={total || conservadas ? '¡Listo, ya está en tu carrera!' : 'No había nada nuevo'}
          texto={[
            finales ? `${finales} ${finales === 1 ? 'final cargado' : 'finales cargados'} con su nota.` : null,
            aprobadas ? `${aprobadas} ${aprobadas === 1 ? 'materia marcada' : 'materias marcadas'} como aprobada${aprobadas === 1 ? '' : 's'}.` : null,
            reemplazados ? `${reemplazados} ${reemplazados === 1 ? 'nota tuya se reemplazó' : 'notas tuyas se reemplazaron'} por la del EALU.` : null,
            conservadas ? `${conservadas} ${conservadas === 1 ? 'materia quedó' : 'materias quedaron'} como las cargaste vos.` : null,
            repetidas ? `${repetidas} ya ${repetidas === 1 ? 'estaba cargada' : 'estaban cargadas'}, así que no las repetimos.` : null,
          ].filter(Boolean).join(' ')}
        />
      </Tarjeta>
      {correlativas && <View accessibilityLiveRegion="polite"><Mensaje tipo="info" texto={correlativas} /></View>}
      {children}
      <Boton texto="Ver mi carrera" icono="school-outline" onPress={() => irA('/carrera')} />
    </>
  );
}

/** "Física I", "Física I y Cálculo I", "Física I, Cálculo I y 3 más". */
function listaNombres(nombres: string[], max = 3): string {
  if (nombres.length <= 1) return nombres[0] ?? '';
  if (nombres.length <= max) return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
  return `${nombres.slice(0, max).join(', ')} y ${nombres.length - max} más`;
}

/** Mientras se lee lo guardado, o si falló, con la opción de reintentar. */
function EstadoComparacion({ comparando, error, onReintentar }: { comparando: boolean; error: string | null; onReintentar: () => void }) {
  if (comparando) return <Tarjeta><Cargando texto="Comparando tu promedio con el del EALU…" /></Tarjeta>;
  if (!error) return null;
  return (
    <>
      <Mensaje tipo="info" texto={error} />
      <Boton texto="Volver a comparar" variante="fantasma" compacto icono="refresh" onPress={onReintentar} />
    </>
  );
}

/**
 * Compara el promedio del EALU con el de la app (con la fórmula de
 * Estadísticas) y dice en palabras simples por qué no coinciden. Antes de
 * importar ofrece sumar las filas del EALU que quedaron afuera. Después,
 * deja elegir con una casilla qué aplazos de más quitar (ninguno marcado de
 * entrada), solo si no hay motivo para dudar de que sobran: el EALU lista
 * aplazos, todos quedaron en una materia, no hay filas sin leer ni saltos,
 * el promedio del EALU cuadra con sus filas y no coincide ya contando esos
 * aplazos (`motivoNoQuitar`). Si hay motivo, lo explica.
 */
function CompararPromedio({ c, final, renglones, porId, onSumar, onQuitar, quitando, marcados, onMarcar, onMarcarTodos }: {
  c: ComparacionPromedio; final?: boolean; renglones: Renglon[]; porId: Map<string, MateriaDb>;
  onSumar?: (indices: number[]) => void; onQuitar?: () => void; quitando?: boolean;
  marcados?: Set<string>; onMarcar?: (id: string) => void; onMarcarTodos?: (ids: string[]) => void;
}) {
  if (c.ealu == null) {
    return <Mensaje tipo="info" forma="linea" texto="Tu extracto no trae el promedio, así que no lo podemos comparar con el de la app." />;
  }
  const n = (x: number, uno: string, varios: string) => `${x} ${x === 1 ? uno : varios}`;
  const nombreDe = (id: string) => porId.get(id)?.nombre ?? 'Una materia';
  const nombresDeFilas = (is: number[]) => [...new Set(is.map((i) => (renglones[i]?.materiaId ? nombreDe(renglones[i].materiaId!) : renglones[i]?.fila.nombre ?? '')))];
  const tipoApp = c.comparaCon === 'con' ? 'con aplazos' : 'sin aplazos';
  const otro = c.comparaCon === 'con' ? c.appSinAplazos : c.appConAplazos;
  const conNota = (i: number) => renglones[i]?.fila.nota != null;

  // Filas del EALU que no entran: las que tienen materia se pueden sumar antes de importar.
  const faltanAplazos = c.aplazosQueFaltan;
  const faltanAprobadas = c.aprobadasQueFaltan.filter(conNota);
  const sumables = [...faltanAplazos, ...faltanAprobadas].filter((i) => renglones[i]?.materiaId && !renglones[i].incluir);
  const sinMateria = [...faltanAplazos, ...faltanAprobadas].filter((i) => !renglones[i]?.materiaId).length;
  const nombresAplazos = [...new Set(c.aplazosDeMas.map((a) => nombreDe(a.materiaId)))];

  const motivos: string[] = [];
  if (c.aplazosDeMas.length) {
    motivos.push(c.ealuTraeAplazos
      ? `Cargaste ${n(c.aplazosDeMas.length, 'aplazo', 'aplazos')} que el EALU no tiene (${listaNombres(nombresAplazos)}).`
      : `Tenés ${n(c.aplazosDeMas.length, 'aplazo cargado', 'aplazos cargados')} (${listaNombres(nombresAplazos)}) y tu extracto no trae ningún aplazo.`);
  }
  if (faltanAplazos.length) {
    motivos.push(`${n(faltanAplazos.length, 'aplazo', 'aplazos')} del EALU no ${final ? (faltanAplazos.length === 1 ? 'quedó' : 'quedaron') : faltanAplazos.length === 1 ? 'se va a cargar' : 'se van a cargar'} en la app (${listaNombres(nombresDeFilas(faltanAplazos))}).`);
  }
  if (faltanAprobadas.length) {
    motivos.push(`${n(faltanAprobadas.length, 'materia aprobada', 'materias aprobadas')} del EALU no ${final ? (faltanAprobadas.length === 1 ? 'se importó' : 'se importaron') : faltanAprobadas.length === 1 ? 'se va a importar' : 'se van a importar'} (${listaNombres(nombresDeFilas(faltanAprobadas))}).`);
  }
  if (c.aprobadasSoloEnApp.length) {
    motivos.push(`${n(c.aprobadasSoloEnApp.length, 'materia figura', 'materias figuran')} aprobada${c.aprobadasSoloEnApp.length === 1 ? '' : 's'} en la app y no en el EALU (${listaNombres(c.aprobadasSoloEnApp.map(nombreDe))}). Si alguna la cargaste por error, corregila desde Mi carrera.`);
  }
  const avisosAusente = c.aplazosConAusente.map((id) => `En ${nombreDe(id)} el EALU dice ausente y vos tenés un aplazo. Si no rendiste, cambialo a «No rendí» desde "Final", en la materia.`);
  motivos.push(...avisosAusente);
  if (c.conservadas) motivos.push(`En ${n(c.conservadas, 'materia', 'materias')} quedó tu nota en vez de la del EALU.`);
  if (c.noLeidas) motivos.push(`${n(c.noLeidas, 'fila del PDF no la pudimos leer', 'filas del PDF no las pudimos leer')} o puede faltar, así que no entra${c.noLeidas === 1 ? '' : 'n'} en la cuenta.`);

  const comoCalcula = c.formula === 'con'
    ? 'El EALU cuenta cada aplazo como un 1, igual que la app.'
    : c.formula === 'sin'
      ? 'El EALU no cuenta los aplazos, así que lo comparamos con tu promedio sin aplazos.'
      : null;

  // Quitar aplazos: solo después de importar y solo si `motivoNoQuitar` es null (el EALU lista aplazos,
  // todos quedaron en una materia, no hay filas sin leer ni saltos, la fórmula del EALU se sabe y el
  // promedio no coincide ya contando esos aplazos). Si no, se explica el motivo.
  const textosNoQuitar: Record<NonNullable<ComparacionPromedio['motivoNoQuitar']>, string> = {
    ealuSinAplazos: 'Tu extracto no trae aplazos, así que no sabemos si el EALU los lista: no te proponemos quitar ninguno. Si alguno lo cargaste por error, borralo desde "Final", en la materia.',
    aplazosSinUbicar: 'Hay aplazos del EALU que no quedaron en ninguna materia de tu malla, así que no podemos saber cuáles de los tuyos sobran. Revisalos desde "Final", en la materia.',
    filasSinLeer: 'Hay filas del extracto que no pudimos leer, y alguna puede ser uno de esos aplazos: no te proponemos quitar ninguno. Revisalos desde "Final", en la materia.',
    formulaDesconocida: 'El promedio del EALU no cuadra con sus propias filas, así que no podemos saber cuáles de tus aplazos sobran. Revisalos desde "Final", en la materia.',
    ausenteSinUbicar: 'Hay un final que el EALU da como ausente y no lo ubicamos en tu malla: si lo cargaste como aplazo, parecería de más. No te proponemos quitar ninguno. Revisalos desde "Final", en la materia.',
    yaCoincide: 'Tu promedio ya coincide con el del EALU contando esos aplazos: si quitás alguno, dejaría de coincidir. Si igual alguno lo cargaste por error, borralo desde "Final", en la materia.',
  };
  const porQueNoQuitar = c.aplazosDeMas.length && c.motivoNoQuitar ? textosNoQuitar[c.motivoNoQuitar] : null;
  const quitar = final && c.puedeQuitarAplazos && onQuitar && marcados && onMarcar ? (
    <QuitarAplazos aplazos={c.aplazosDeMas} porId={porId} marcados={marcados} onMarcar={onMarcar} onMarcarTodos={onMarcarTodos} onQuitar={onQuitar} quitando={!!quitando} />
  ) : null;
  const avisoAplazos = c.aplazosDeMas.length > 0 && (
    final
      ? porQueNoQuitar && <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>{porQueNoQuitar}</Text>
      : c.puedeQuitarAplazos && <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>Después de importar vas a poder elegir qué aplazos quitar, si alguno lo cargaste por error.</Text>
  );

  if (c.coincide) {
    const extra = c.comparaCon === 'sin' && c.appConAplazos != null && c.appConAplazos !== c.appSinAplazos
      ? ` ${c.formula === 'sin' ? 'El EALU no cuenta los aplazos' : 'El EALU coincide con tu promedio sin aplazos'}: con tus aplazos cargados, tu promedio con aplazos es ${fmtNota(c.appConAplazos)}.`
      : '';
    return (
      <View>
        <Mensaje
          tipo="exito"
          titulo={final ? 'Tu promedio coincide con el del EALU' : 'Tu promedio va a coincidir con el del EALU'}
          texto={`${fmtNota(c.ealu)} en los dos (${tipoApp}).${extra}`}
        />
        {avisosAusente.map((t) => <Text key={t} style={[s.filaDetalle, { marginTop: espacio.s }]}>{t}</Text>)}
        {final && porQueNoQuitar && c.motivoNoQuitar !== 'ealuSinAplazos' && <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>{porQueNoQuitar}</Text>}
        {quitar}
      </View>
    );
  }

  return (
    <View>
      <Seccion>{final ? 'Tu promedio y el del EALU' : 'Cómo va a quedar tu promedio'}</Seccion>
      <Tarjeta>
        {/* Solo el resumen se anuncia al cambiar: no toda la tarjeta (en Android se releería al marcar cada casilla). */}
        <View accessibilityLiveRegion="polite">
          <View style={{ flexDirection: 'row' }}>
            <Dato valor={fmtNota(c.ealu)} etiqueta="EALU" color={colores.marino} />
            <Dato valor={fmtNota(c.app)} etiqueta={`App, ${tipoApp}`} />
          </View>
          <Text style={[s.filaTitulo, { marginTop: espacio.m }]}>No coinciden. Esto es lo que vemos distinto:</Text>
        </View>
        {(motivos.length ? motivos : ['No encontramos la diferencia en tus materias: puede que el EALU calcule el promedio de otra forma o redondee distinto.']).map((m) => (
          <Text key={m} style={[s.cuerpo, { marginTop: espacio.s }]}>{`- ${m}`}</Text>
        ))}
        {comoCalcula && <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>{comoCalcula}</Text>}
        {otro != null && otro !== c.app && (
          <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>Tu promedio {c.comparaCon === 'con' ? 'sin' : 'con'} aplazos en la app: {fmtNota(otro)}.</Text>
        )}
        {!final && sumables.length > 0 && onSumar && (
          <Boton
            texto={sumables.length === 1 ? 'Sumar la fila que falta' : `Sumar las ${sumables.length} filas que faltan`}
            variante="secundario"
            compacto
            icono="add"
            onPress={() => onSumar(sumables)}
            estilo={{ marginTop: espacio.m }}
          />
        )}
        {sinMateria > 0 && (
          <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
            {sinMateria === 1 ? 'Una fila no la encontramos' : `${sinMateria} filas no las encontramos`} en tu malla: {final ? 'cargala' : 'elegí la materia en la lista, o cargala'} a mano.
          </Text>
        )}
        {avisoAplazos}
      </Tarjeta>
      {quitar}
    </View>
  );
}

/** Lista de aplazos de más con una casilla cada uno; ninguno marcado de entrada. */
function QuitarAplazos({ aplazos, porId, marcados, onMarcar, onMarcarTodos, onQuitar, quitando }: {
  aplazos: ComparacionPromedio['aplazosDeMas']; porId: Map<string, MateriaDb>; marcados: Set<string>;
  onMarcar: (id: string) => void; onMarcarTodos?: (ids: string[]) => void; onQuitar: () => void; quitando: boolean;
}) {
  const elegidos = aplazos.filter((a) => marcados.has(a.id)).length;
  const hayAnteriores = aplazos.some((a) => a.cursadaAnterior);
  return (
    <>
      <Seccion>Aplazos que el EALU no tiene</Seccion>
      <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
        {hayAnteriores ? 'Marcá solo los que cargaste por error. Los de una cursada anterior pueden ser reales aunque el EALU no los muestre.' : 'Marcá solo los que cargaste por error.'}
      </Text>
      {aplazos.map((a) => {
        const marcada = marcados.has(a.id);
        const nombre = porId.get(a.materiaId)?.nombre ?? 'Una materia';
        const detalle = [a.fecha ? fechaCorta(a.fecha) : 'Sin fecha', a.cursadaAnterior ? 'cursada anterior' : null].filter(Boolean).join(', ');
        return (
          <Pressable
            key={a.id}
            onPress={() => onMarcar(a.id)}
            disabled={quitando}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: marcada, disabled: quitando }}
            accessibilityLabel={`Quitar aplazo de ${nombre}, ${detalle}`}
            style={est.renglon}
          >
            <View style={[est.casilla, marcada && { backgroundColor: fondos.marino, borderColor: colores.marino }]}>
              {marcada && <Ionicons name="checkmark" size={15} color={colores.blanco} />}
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.filaTitulo} numberOfLines={2}>{nombre}</Text>
              <Text style={s.filaDetalle}>Aplazo (nota 1), {detalle}</Text>
            </View>
          </Pressable>
        );
      })}
      {onMarcarTodos && aplazos.length > 1 && (
        <Boton
          texto={elegidos === aplazos.length ? 'Desmarcar todos' : 'Marcar todos'}
          variante="fantasma"
          compacto
          deshabilitado={quitando}
          onPress={() => onMarcarTodos(elegidos === aplazos.length ? [] : aplazos.map((a) => a.id))}
        />
      )}
      <Boton
        texto={elegidos ? `Quitar ${elegidos === 1 ? 'el aplazo marcado' : `los ${elegidos} aplazos marcados`}` : 'Marcá los aplazos a quitar'}
        variante="secundario"
        icono="trash-outline"
        cargando={quitando}
        deshabilitado={quitando || !elegidos}
        onPress={onQuitar}
        estilo={{ marginTop: espacio.s }}
      />
    </>
  );
}

const est = crearEstilos(() => ({
  icono: { width: 40, height: 40, borderRadius: 12, backgroundColor: fondos.superficieBlanca, alignItems: 'center', justifyContent: 'center' },
  numero: { width: 26, height: 26, borderRadius: 13, backgroundColor: fondos.marino, alignItems: 'center', justifyContent: 'center' },
  numeroTexto: { fontFamily: fuentes.bold, fontSize: 13, color: colores.blanco },
  renglon: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.m, backgroundColor: fondos.superficieBlanca, borderRadius: radio.m,
    padding: espacio.m, marginBottom: espacio.s,
  },
  casilla: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: colores.linea, alignItems: 'center', justifyContent: 'center' },
  opcion: { borderBottomWidth: 1, borderBottomColor: colores.lineaSuave },
  opcionContenido: { gap: espacio.m, paddingVertical: espacio.m, paddingHorizontal: espacio.s },
  // La lista va suelta en la hoja, sin tarjeta: la pastilla usa todo el ancho.
  opcionPastilla: { top: 3, bottom: 3, left: 0, right: 0, borderRadius: radio.m },
  barra: {
    position: 'absolute', left: 0, right: 0, bottom: 0, gap: espacio.xs, backgroundColor: fondos.fondo,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.linea, paddingHorizontal: espacio.l, paddingTop: espacio.m,
  },
  comparacion: { flexDirection: 'row', gap: espacio.m, marginTop: espacio.s },
  comparaEtiqueta: { width: 96, fontFamily: fuentes.semibold, fontSize: 14, color: colores.textoSuave },
  comparaValor: { flex: 1, fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto },
}));
