import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { conSelectorPropio } from '../lib/selector-propio';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { nombreNivel, nota as fmtNota } from '../components/academico';
import { BarraSuperior, Boton, Campo, Cargando, Dato, EstadoVacio, Hoja, Insignia, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { cargarMalla, cargarParaImportar, ImportacionParcial, importarExtracto } from '../datos/academico';
import { usarDatos } from '../datos/usarDatos';
import { detectarConflictos, emparejar, leerExtracto, normalizar, planDeImportacion, UMBRAL_SEGURO, type Conflicto, type Eleccion, type EstadoGuardado, type Extracto, type FilaExtracto, type PlanImportacion } from '../lib/extracto-ealu';
import { textoDePdf } from '../lib/texto-pdf';
import type { MateriaDb } from '../lib/tipos-db';
import { aprobadasConCorrelativasPendientes, textoCorrelativasPendientes, type EstadoMateria } from '../lib/progreso';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { textoError } from '../lib/errores';

const SIN_MATERIAS: MateriaDb[] = [];

const fechaCorta = (f: string | null) => (f ? f.split('-').reverse().join('/') : null);

const volver = () => (router.canGoBack() ? router.back() : router.replace('/carrera'));

/** Una fila del extracto con la materia que se le asignó y si se importa. */
interface Renglon {
  fila: FilaExtracto;
  materiaId: string | null;
  confianza: number;
  incluir: boolean;
}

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
    } catch (e) {
      setPaso({ tipo: 'inicio' });
      setError(`No pudimos leer el PDF: ${textoError(e, 'probá con el extracto descargado del EALU, sin editar.')}`);
    } finally {
      eligiendoPdf.current = false;
    }
  };

  const cambiar = (i: number, cambio: Partial<Renglon>) => setRenglones((rs) => rs.map((r, k) => (k === i ? { ...r, ...cambio } : r)));

  const confirmadasAhora = () => {
    // Una materia por fila: si por algo quedó repetida, vale la primera.
    const vistas = new Set<string>();
    return renglones
      .filter((r) => r.incluir && r.materiaId && !vistas.has(r.materiaId) && vistas.add(r.materiaId))
      .map((r) => ({ fila: r.fila, materia: { id: r.materiaId! } }));
  };

  const guardar = async (plan: PlanImportacion, estados: EstadoGuardado[]) => {
    await importarExtracto(plan);
    // No se bloquea (el EALU manda), pero se avisa si alguna aprobada tiene correlativas sin aprobar.
    const nuevas = new Set([...plan.intentos.filter((i) => i.nota >= 2).map((i) => i.materia_id), ...plan.aprobadasSinNota]);
    const antes = new Map(estados.map((e) => [e.materia_id, e.estado as EstadoMateria]));
    // Solo las que esta importación aprueba: al reimportar el mismo extracto no se avisa de nuevo por las que ya estaban aprobadas.
    const recienAprobadas = [...nuevas].filter((id) => antes.get(id) !== 'aprobada');
    const pendientes = malla ? aprobadasConCorrelativasPendientes(recienAprobadas, malla.prerrequisitos, (id) => (nuevas.has(id) ? 'aprobada' : antes.get(id))) : [];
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
        {paso.tipo === 'listo' && <Listo {...paso} />}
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
        ocupadas={new Set(renglones.filter((r, k) => k !== eligiendoPara && r.incluir).map((r) => r.materiaId).filter((x): x is string => x != null))}
        onCerrar={() => setEligiendoPara(null)}
        onElegir={(id) => {
          if (eligiendoPara != null) {
            // Si otra fila desmarcada tenía esa materia, se la saca: una materia va en una sola fila.
            setRenglones((rs) => rs.map((r, k) =>
              k === eligiendoPara ? { ...r, materiaId: id, incluir: id != null, confianza: id != null ? 1 : 0 }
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
          ...c.propios.map((p) => `Nota ${p.nota}${p.fecha ? ` · ${fechaCorta(p.fecha)}` : ''}`),
          ...(c.notaSuelta != null ? [`Aprobada con nota ${c.notaSuelta}`] : []),
        ].join('  |  ');
        const ealu = `Nota ${c.fila.nota}${c.fila.fecha ? ` · ${fechaCorta(c.fila.fecha)}` : ''}`;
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

function Revision({ extracto, renglones, porId, planAnio, onCambiar, onElegirMateria, onOtroPdf, importando, error }: {
  extracto: Extracto; renglones: Renglon[]; porId: Map<string, MateriaDb>; planAnio: number | null;
  onCambiar: (i: number, c: Partial<Renglon>) => void; onElegirMateria: (i: number) => void; onOtroPdf: () => void; importando: boolean; error: string | null;
}) {
  const indices = renglones.map((r, i) => ({ r, i }));
  const seguras = indices.filter(({ r }) => r.materiaId && r.confianza >= UMBRAL_SEGURO);
  const dudosas = indices.filter(({ r }) => r.materiaId && r.confianza < UMBRAL_SEGURO);
  const sinMateria = indices.filter(({ r }) => !r.materiaId);
  // Filas numeradas que no se pudieron leer (el extracto numera 1, 2, 3…).
  const ultimo = Math.max(0, ...extracto.filas.map((f) => f.numero));
  const descartadas = Math.max(0, ultimo - extracto.filas.length);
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
      </Tarjeta>
      {otroPlan && (
        <Mensaje
          tipo="error"
          texto={`Este extracto es del plan ${extracto.plan}, pero tu perfil está en el plan ${planAnio}. Revisá bien cada materia antes de importar, o cambiá tu plan en tu perfil.`}
        />
      )}
      {descartadas > 0 && (
        <Mensaje tipo="info" texto={`${descartadas === 1 ? 'Hubo 1 fila' : `Hubo ${descartadas} filas`} del PDF que no pudimos leer. Esas cargalas a mano.`} />
      )}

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
    r.fila.nota != null ? `Nota ${r.fila.nota}` : 'Aprobada',
    r.fila.fecha ? r.fila.fecha.split('-').reverse().join('/') : null,
    r.fila.optativa ? 'Optativa' : null,
  ].filter(Boolean).join(' · ');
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
        <Pressable
          key={m.id}
          onPress={() => { setBusqueda(''); onElegir(m.id); }}
          accessibilityRole="button"
          style={({ pressed }) => [est.opcion, pressed && { backgroundColor: fondos.tarjeta }]}
        >
          <Text style={[s.filaTitulo, { flex: 1 }]} numberOfLines={2}>{m.nombre}</Text>
          <Text style={s.filaDetalle}>{m.grupo_optativa_id ? 'Optativa' : nombreNivel(m.semestre)}</Text>
        </Pressable>
      ))}
      {lista.length === 0 && <Text style={[s.filaDetalle, { marginVertical: espacio.m }]}>No hay materias con ese nombre.</Text>}
      <Boton texto="No está en mi malla" variante="fantasma" onPress={() => { setBusqueda(''); onElegir(null); }} />
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

function Listo({ finales, aprobadas, repetidas, reemplazados, conservadas, correlativas }: { finales: number; aprobadas: number; repetidas: number; reemplazados: number; conservadas: number; correlativas: string | null }) {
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
      <Boton texto="Ver mi carrera" icono="school-outline" onPress={() => router.replace('/carrera')} />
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
  opcion: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.m, paddingHorizontal: espacio.s, borderBottomWidth: 1, borderBottomColor: colores.lineaSuave },
  barra: {
    position: 'absolute', left: 0, right: 0, bottom: 0, gap: espacio.xs, backgroundColor: fondos.fondo,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.linea, paddingHorizontal: espacio.l, paddingTop: espacio.m,
  },
  comparacion: { flexDirection: 'row', gap: espacio.m, marginTop: espacio.s },
  comparaEtiqueta: { width: 96, fontFamily: fuentes.semibold, fontSize: 14, color: colores.textoSuave },
  comparaValor: { flex: 1, fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto },
}));
