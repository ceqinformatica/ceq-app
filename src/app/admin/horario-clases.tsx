import Ionicons from '@expo/vector-icons/Ionicons';
import { abrirArchivoPdf } from '../../lib/abrir-pdf';
import * as DocumentPicker from 'expo-document-picker';
import { conSelectorPropio } from '../../lib/selector-propio';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { HojaFormato, HojaMateria, itemsDeNombres, itemsDePendientes, ItemsARevisar, Avisos, TarjetaFormato, type ItemARevisar } from '../../components/cargar-formato';
import { CompararPdf } from '../../components/comparar-pdf';
import { Columnas } from '../../components/disposicion';
import { CampoFechaHora } from '../../components/fecha';
import { textoProgreso, useLectorOcr } from '../../components/LectorOcr';
import { ItemRevision, RecorteOcr, type PaginaVista } from '../../components/RecorteOcr';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { useTema } from '../../context/TemaProvider';
import { cargarCarreras } from '../../datos/admin';
import { aniosDePlanes, bytesDeArchivo, fichasDeMaterias, materiasDeCarrera } from '../../datos/finales-oficiales';
import {
  actualizarHorarioClases, borrarHorarioClases, cambiarPdfHorarioClases, cargarHorarioClases, crearHorarioClases, guardarClasesOficiales, ocultarHorarioClases, publicarHorarioClases,
  urlPdfHorarioClases, type ClaseEditable,
} from '../../datos/horarios-clases';
import { estadoAviso, TEXTO_AVISO } from '../../lib/aviso-publicacion';
import { clasesDelPdf, compararClases } from '../../lib/comparar-pdf';
import { textoError } from '../../lib/errores';
import {
  avisoAntesDe, carreraDelFormato, carreraEscrita, leerFormatoClases, paraMirarClases, pedidoParaIA, plantilla, revisarClases, tituloDelFormato,
  type DatosClase, type LecturaFormato, type NombreDesconocido, type Periodo, type RenglonLeido, type RenglonPendiente,
} from '../../lib/formato-horarios';
import { leerHorarioClases, NOMBRE_DIA, planesDeHojas, textoNivel, type ParaRevisar } from '../../lib/horario-clases';
import { detectarCarrera, detectarPlan, normalizar, type FichaMateria } from '../../lib/horario-finales';
import { confianzaMedia, filasDeOcr, textoDeFilas, type FilaDoc, type Zona } from '../../lib/ocr/documento';
import { filasDePdfGeneral } from '../../lib/pdf-texto';
import { infoTipoClase, TIPOS_CLASE, type TipoClase } from '../../lib/tipo-clase';
import type { Carrera, HorarioClasesDb } from '../../lib/tipos-db';
import { colores, espacio, fondos } from '../../tema';
import { useCuenta } from '../../components/useCuenta';
import { volverA } from '../../components/Transformacion';

const volver = () => volverA('/admin/horarios-clases');

/** Clase en edición: la materia puede faltar hasta que el admin la elija. */
type FilaClase = Omit<ClaseEditable, 'materia'> & { clave: string; materia: string | null; origen?: string; zona?: Zona | null; pagina?: number;
  /** `origen` es del texto pegado y no del PDF. */
  delFormato?: boolean };

/** Lo que quedó por revisar del texto pegado (las clases buenas ya están en la lista). */
interface FormatoCargado {
  nombres: NombreDesconocido<DatosClase>[];
  pendientes: RenglonPendiente<DatosClase>[];
  sinUsar: string[];
  /** Puede faltar una parte, la carrera no se reconoció. */
  avisos: string[];
  periodo: Periodo | null;
}

const aFila = (r: RenglonLeido<DatosClase>, materia: string): FilaClase => ({
  clave: nuevaClave(), materia, nivel: r.datos.nivel, seccion: r.datos.seccion, dia_semana: r.datos.dia!, hora_inicio: r.datos.inicio!, hora_fin: r.datos.fin!, aula: r.datos.aula, tipo_clase: r.datos.tipo,
});
const CAMPOS = ['materia', 'nivel', 'seccion', 'dia_semana', 'hora_inicio', 'hora_fin', 'aula', 'tipo_clase'] as const;
const mismaFila = (a: FilaClase, b: FilaClase) => CAMPOS.every((k) => a[k] === b[k]);

let contador = 0;
const nuevaClave = () => `k${++contador}`;

/** "Horario de clases - 1.er periodo 2027" a partir del encabezado. */
function tituloDeHorario(texto: string, ahora = new Date()): string {
  const n = normalizar(texto.slice(0, 1500));
  const m = /\b(1|2|primer|segundo)\s*\.?\s*(?:er|do|o)?\.?\s*(periodo|semestre)\s*(?:academico\s*)?(?:de\s*|del\s*)?(20\d\d)?/.exec(n);
  const anio = m?.[3] ?? /\b(20[2-4]\d)\b/.exec(n)?.[1] ?? String(ahora.getFullYear());
  if (m) {
    const num = m[1] === '1' || m[1] === 'primer' ? '1.er' : '2.º';
    return `Horario de clases - ${num} ${m[2]} ${anio}`;
  }
  return `Horario de clases - ${anio}`;
}

/**
 * Subir el horario de clases de una carrera (PDF de la facultad, casi
 * siempre escaneado), revisar lo que se leyó y publicarlo. Con ?id= abre
 * uno ya cargado.
 */
export default function HorarioClasesAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const lector = useLectorOcr();
  const [horario, setHorario] = useState<HorarioClasesDb | null>(null);
  const [cargando, setCargando] = useState(Boolean(id));
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [carreraId, setCarreraId] = useState<string | null>(null);
  const [detectada, setDetectada] = useState(false);
  const [planes, setPlanes] = useState<number[]>([]);
  const [plan, setPlan] = useState<number | null>(null);
  const [planDetectado, setPlanDetectado] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [materias, setMaterias] = useState<string[]>([]);
  const [fichas, setFichas] = useState<FichaMateria[]>([]);
  // Planes que trae el PDF (una hoja por carrera, plan y nivel): plan → cantidad de hojas.
  const [planesDoc, setPlanesDoc] = useState<Map<number, number>>(new Map());
  const [doc, setDoc] = useState<FilaDoc[] | null>(null);
  // Páginas escaneadas (con su imagen) para mostrar el recorte de lo que hay que revisar.
  const [vistas, setVistas] = useState<PaginaVista[] | null>(null);
  const [revisar, setRevisar] = useState<(ParaRevisar & { clave: string })[]>([]);
  // Ítem "sin hora de fin" que se está completando en el editor.
  const pendiente = useRef<string | null>(null);
  const [pdf, setPdf] = useState<{ bytes: Uint8Array; nombre: string } | null>(null);
  const [filas, setFilas] = useState<FilaClase[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [editando, setEditando] = useState<FilaClase | null>(null);
  const [notificar, setNotificar] = useState(true);
  const [manual, setManual] = useState(false);
  const [guardando, setGuardando] = useState<null | 'guardar' | 'publicar' | 'ocultar' | 'borrar'>(null);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cambios, setCambios] = useState(false);
  // Cargar con el formato de la app (pegado o de un archivo).
  const [conFormato, setConFormato] = useState(!id);
  const [formato, setFormato] = useState<FormatoCargado | null>(null);
  const [pegado, setPegado] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState<NombreDesconocido<DatosClase> | null>(null);
  // Nombres que el admin dejó aunque no estén en la malla, y rarezas a las que dijo "Está bien así".
  const [aceptados, setAceptados] = useState<Set<string>>(new Set());
  // Renglón del formato que se está completando en el editor: sale de la lista solo si se guarda.
  const completando = useRef<{ quitar: () => void } | null>(null);
  const [errorFichas, setErrorFichas] = useState(false);
  const [intento, setIntento] = useState(0);
  // PDF original para comparar: sus renglones (vacío si es escaneado) y las hojas dibujadas.
  const [docPdf, setDocPdf] = useState<FilaDoc[] | null>(null);
  const [comparando, setComparando] = useState(false);
  const [hojas, setHojas] = useState<{ paginas: PaginaVista[]; total: number } | null>(null);
  const [errorHojas, setErrorHojas] = useState<string | null>(null);
  const [adjuntando, setAdjuntando] = useState(false);
  // Qué se avisó antes del segundo toque.
  const [confirmar, setConfirmar] = useState<string | null>(null);

  useEffect(() => {
    cargarCarreras().then(setCarreras).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    cargarHorarioClases(id)
      .then((r) => {
        if (!r) return setError('Ese horario ya no existe.');
        setHorario(r.horario);
        setCarreraId(r.horario.carrera_id);
        setPlan(r.horario.plan_anio);
        setTitulo(r.horario.titulo);
        setFilas(r.clases.map((c) => ({ clave: nuevaClave(), materia: c.materia, nivel: c.nivel, seccion: c.seccion, dia_semana: c.dia_semana, hora_inicio: c.hora_inicio.slice(0, 5), hora_fin: c.hora_fin.slice(0, 5), aula: c.aula, tipo_clase: c.tipo_clase })));
      })
      .catch((e) => setError(textoError(e, 'No se pudo cargar el horario.')))
      .finally(() => setCargando(false));
  }, [id]);

  useEffect(() => {
    setErrorFichas(false);
    // Sin las de la carrera anterior: lo pegado se leería con la malla equivocada.
    setFichas([]);
    if (!carreraId) return setPlanes([]);
    let activo = true;
    aniosDePlanes(carreraId).then((p) => activo && setPlanes(p)).catch(() => {});
    fichasDeMaterias(carreraId).then((f) => activo && setFichas(f)).catch(() => { if (activo) { setFichas([]); setErrorFichas(true); } });
    return () => {
      activo = false;
    };
  }, [carreraId, intento]);

  // PDF con hojas de varios planes: se muestra el plan con más hojas de los que tiene la carrera
  // (un horario por plan, para que cada estudiante vea solo el suyo).
  const planAutomatico = useRef<{ doc: Map<number, number>; planes: number[] } | null>(null);
  useEffect(() => {
    // Una vez por PDF y por lista de planes (cuando llega la de la carrera detectada): después manda lo que elija el admin.
    if (planesDoc.size < 2 || !planes.length) return;
    if (planAutomatico.current?.doc === planesDoc && planAutomatico.current.planes === planes) return;
    planAutomatico.current = { doc: planesDoc, planes };
    const candidatos = [...planesDoc.entries()].filter(([p]) => planes.includes(p)).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const elegido = candidatos[0]?.[0] ?? null;
    const lista = [...planesDoc.keys()].sort();
    const cuales = `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
    if (elegido != null) {
      setPlan(elegido);
      setPlanDetectado(true);
    }
    const texto = elegido != null
      ? `Este PDF trae hojas de los planes ${cuales}. Ahora ves las del plan ${elegido}: guardalo y, para otro plan, subí el mismo PDF en un horario nuevo y elegí ese plan.`
      : `Este PDF trae hojas de los planes ${cuales}, que no están cargados en esta carrera: revisá que sea la carrera correcta.`;
    // Se suma al aviso que ya hubiera (escaneo borroso), reemplazando el de planes anterior.
    setAviso((v) => [v?.split('Este PDF trae hojas')[0].trim(), texto].filter(Boolean).join(' '));
  }, [planesDoc, planes]);

  useEffect(() => {
    if (!carreraId) return setMaterias([]);
    let activo = true;
    materiasDeCarrera(carreraId, plan).then((m) => activo && setMaterias(m)).catch(() => {});
    return () => {
      activo = false;
    };
  }, [carreraId, plan, intento]);

  // Con el documento y las materias se leen las clases (y se vuelven a leer si cambia la carrera o el plan).
  useEffect(() => {
    if (!doc || !materias.length) return;
    const r = leerHorarioClases(doc, materias, plan, fichas);
    setFilas(r.clases.map((c) => ({ clave: nuevaClave(), materia: c.materia, nivel: c.nivel, seccion: c.seccion, dia_semana: c.dia, hora_inicio: c.inicio, hora_fin: c.fin, aula: c.aula, tipo_clase: c.tipo, origen: c.origen, zona: c.zona, pagina: c.pagina })));
    // Las materias fuera de la malla ya aparecen como clases para revisar.
    setRevisar(r.revisar.filter((x) => x.motivo !== 'materia').map((x) => ({ ...x, clave: nuevaClave() })).sort((a, b) => (a.pagina ?? a.zona?.pagina ?? 999) - (b.pagina ?? b.zona?.pagina ?? 999)));
  }, [doc, materias, plan, fichas]);

  const elegirPdf = async () => {
    setError(null);
    setAviso(null);
    const r = await conSelectorPropio(() => DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false }));
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 20 * 1024 * 1024) return setError('El PDF pesa más de 20 MB.');
    setConFormato(false);
    setLeyendo(true);
    try {
      const bytes = await bytesDeArchivo(a as { uri: string; file?: File });
      await new Promise((ok) => setTimeout(ok, 50));
      let filasDoc = filasDePdfGeneral(bytes);
      const directo = filasDoc;
      setVistas(null);
      if (!filasDoc.length) {
        setProgreso(textoProgreso(null));
        const paginas = await lector.leer(bytes, (p) => setProgreso(textoProgreso(p)));
        filasDoc = filasDeOcr(paginas);
        setVistas(paginas.map((p) => ({ ancho: p.ancho, alto: p.alto, imagen: p.imagen })));
        if (filasDoc.length && confianzaMedia(paginas) < 65) setAviso('El escaneo se ve borroso: revisá bien cada clase antes de publicar.');
      }
      const texto = textoDeFilas(filasDoc);
      setPdf({ bytes, nombre: a.name ?? 'horario.pdf' });
      setHojas(null);
      setDocPdf(directo);
      setFormato(null);
      setDoc(filasDoc);
      if (!filasDoc.length) {
        setFilas([]);
        setAviso('No encontramos texto en este PDF. Podés cargar las clases a mano con "Agregar".');
      }
      const c = texto ? detectarCarrera(texto, carreras) : null;
      if (c) setCarreraId(c);
      setDetectada(Boolean(c));
      const hojas = planesDeHojas(filasDoc);
      setPlanesDoc(hojas);
      const p = hojas.size === 1 ? [...hojas.keys()][0] : hojas.size > 1 ? null : detectarPlan(texto);
      setPlan(p);
      setPlanDetectado(Boolean(p));
      if (!titulo) setTitulo(tituloDeHorario(texto));
      setCambios(true);
    } catch (e) {
      setError(`${textoError(e, 'No se pudo leer el PDF.')} Podés cargar las clases a mano con "Agregar".`);
      setManual(true);
    } finally {
      setLeyendo(false);
      setProgreso(null);
    }
  };

  /* ---------------- Formato de la app ---------------- */

  const carrera = carreras.find((c) => c.id === carreraId) ?? null;
  const leerTexto = useCallback(
    (t: string) => leerFormatoClases(t, { fichas: plan == null ? fichas : fichas.filter((f) => f.plan === plan), planesCarrera: planes, planes: plan == null ? [] : [plan], carreraId, carreras }),
    [fichas, planes, plan, carreraId, carreras],
  );
  /** Abre la hoja con lo pegado; si todavía no hay carrera, la toma del texto. */
  const abrirTexto = (t: string | null) => {
    setError(null);
    const dicha = !carreraId && t ? carreraEscrita(t) : null;
    const id = dicha ? carreraDelFormato(dicha, carreras) : null;
    if (id) { setCarreraId(id); setDetectada(false); }
    setPegado(t ?? plantilla('clases', { carrera: carrera?.nombre ?? null, plan }));
  };
  const cargarFormato = (L: LecturaFormato<DatosClase>, modo: 'reemplazar' | 'sumar') => {
    const base = modo === 'sumar' ? filas : [];
    const nuevas = L.filas.map((r) => aFila(r, r.datos.materia!)).filter((f) => !base.some((x) => mismaFila(x, f)));
    setFilas([...base, ...nuevas]);
    const previo = modo === 'sumar' ? formato : null;
    setFormato({
      nombres: [...(previo?.nombres ?? []), ...L.nombres],
      pendientes: [...(previo?.pendientes ?? []), ...L.pendientes],
      sinUsar: [...(previo?.sinUsar ?? []), ...L.sinUsar.map((x) => x.texto)],
      avisos: L.avisos,
      periodo: L.periodo ?? previo?.periodo ?? null,
    });
    // Desde acá manda lo pegado: cambiar algo no vuelve a leer el PDF encima.
    setDoc(null);
    setVistas(null);
    if (modo === 'reemplazar') setRevisar([]);
    if (plan == null && L.plan != null && planes.includes(L.plan)) { setPlan(L.plan); setPlanDetectado(false); }
    if (!titulo) setTitulo(tituloDelFormato('clases', L.periodo));
    setPegado(null);
    setCambios(true);
    setAviso(null);
    setConfirmar(null);
  };
  const quitarNombre = (n: NombreDesconocido<DatosClase>) => setFormato((v) => (v ? { ...v, nombres: v.nombres.filter((x) => x !== n) } : v));
  const quitarPendiente = (p: RenglonPendiente<DatosClase>) => setFormato((v) => (v ? { ...v, pendientes: v.pendientes.filter((x) => x !== p) } : v));
  /** El admin dijo qué materia es (o que el nombre queda como está): entran todos sus renglones. */
  const resolverNombre = (n: NombreDesconocido<DatosClase>, materia: string) => {
    setEligiendo(null);
    if (!materias.includes(materia)) setAceptados((v) => new Set(v).add(materia));
    setFilas((l) => [...l, ...n.filas.map((r) => aFila(r, materia)).filter((f) => !l.some((x) => mismaFila(x, f)))]);
    quitarNombre(n);
    setCambios(true);
  };
  const completar = (p: RenglonPendiente<DatosClase>) => {
    completando.current = { quitar: () => quitarPendiente(p) };
    const d = p.datos;
    setEditando({ clave: nuevaClave(), materia: d.materia, nivel: d.nivel, seccion: d.seccion, dia_semana: d.dia ?? 0, hora_inicio: d.inicio ?? '', hora_fin: d.fin ?? '', aula: d.aula, tipo_clase: d.tipo, origen: p.texto, delFormato: true });
  };

  /* ---------------- PDF original ---------------- */

  /** Elige el PDF sin leerlo: queda para comparar y para que lo descarguen los estudiantes. */
  const adjuntarPdf = async () => {
    setError(null);
    setAviso(null);
    const r = await conSelectorPropio(() => DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false }));
    const a = r.assets?.[0];
    if (r.canceled || !a) return;
    if (a.size && a.size > 20 * 1024 * 1024) return setError('El PDF pesa más de 20 MB.');
    setAdjuntando(true);
    try {
      const bytes = await bytesDeArchivo(a as { uri: string; file?: File });
      if (String.fromCharCode(...bytes.subarray(0, 4)) !== '%PDF') throw new Error('Ese archivo no es un PDF.');
      if (horario) {
        const path = await cambiarPdfHorarioClases(miCuenta, horario, horario.carrera_id, bytes);
        setHorario((h) => (h ? { ...h, pdf_path: path } : h));
        setAviso(horario.publicado ? 'Listo: los estudiantes ya pueden abrir y descargar este PDF.' : 'PDF guardado con el borrador.');
      }
      setPdf({ bytes, nombre: a.name ?? 'horario.pdf' });
      setHojas(null);
      setDocPdf(filasDePdfGeneral(bytes));
      setConfirmar(null);
      setCambios(true);
    } catch (e) {
      setError(textoError(e, 'No se pudo adjuntar el PDF.'));
    } finally {
      setAdjuntando(false);
    }
  };
  const hayPdf = Boolean(pdf || horario?.pdf_path);
  const abrirComparacion = async () => {
    setComparando(true);
    if (hojas) return;
    setErrorHojas(null);
    try {
      let bytes = pdf?.bytes;
      if (!bytes) {
        const url = await urlPdfHorarioClases(horario?.pdf_path ?? null);
        const r = url ? await fetch(url).catch(() => null) : null;
        if (!r?.ok) throw new Error('No se pudo bajar el PDF. Probá de nuevo con internet.');
        bytes = new Uint8Array(await r.arrayBuffer());
        setDocPdf(filasDePdfGeneral(bytes));
      }
      const d = await lector.dibujar(bytes, (p) => setProgreso(textoProgreso(p)));
      setHojas({ total: d.total, paginas: d.paginas.map((p) => ({ ancho: p.ancho, alto: p.alto, imagen: p.imagen })) });
    } catch (e) {
      setErrorHojas(textoError(e, 'No se pudo abrir el PDF.'));
    } finally {
      setProgreso(null);
    }
  };
  // Se controla lo pegado y los borradores; lo que se está leyendo del PDF tiene sus propios motivos.
  const controlar = Boolean(formato || (horario && !horario.publicado));
  const delPdf = useMemo(() => (controlar && docPdf?.length && fichas.length ? clasesDelPdf(docPdf, { fichas, plan }) : null), [controlar, docPdf, fichas, plan]);
  const comparacion = useMemo(() => (delPdf ? compararClases(filas, delPdf) : null), [delPdf, filas]);

  const sinMateria = filas.filter((f) => !f.materia);
  // Lo que conviene mirar antes de publicar, cada cosa con su motivo.
  const dudosas = useMemo(() => {
    const enMalla = new Set(materias);
    const l: { fila: FilaClase; motivo: string }[] = [];
    for (const f of filas) {
      if (!f.materia) l.push({ fila: f, motivo: 'No reconocimos la materia. Elegila (o borrá la clase).' });
      else if (materias.length && !enMalla.has(f.materia) && !aceptados.has(f.materia)) l.push({ fila: f, motivo: `"${f.materia}" no está en la malla de este plan. Elegí la materia correcta, o dejala así si es una optativa.` });
    }
    const pag = (x: { fila: FilaClase }) => x.fila.pagina ?? x.fila.zona?.pagina ?? 999;
    return l.sort((a, b) => pag(a) - pag(b));
  }, [filas, materias, aceptados]);
  const rarezas = useMemo(() => {
    if (!controlar) return [];
    const l = revisarClases(filas);
    if (comparacion?.estado === 'ok') for (const [fila, motivo] of comparacion.distintas) l.push({ fila, id: `pdf|${motivo}`, motivo });
    return l.filter((r) => !aceptados.has(r.id));
  }, [controlar, filas, comparacion, aceptados]);
  const claveFalta = (f: { materia: string; dia: number; inicio: string }) => `falta|${f.materia}|${f.dia}|${f.inicio}`;
  const faltanDelPdf = useMemo(() => (comparacion?.faltan ?? []).filter((f) => !aceptados.has(claveFalta(f))), [comparacion, aceptados]);
  const paraMirar = useMemo(() => {
    if (!formato) return [];
    return [
      ...formato.avisos,
      ...paraMirarClases(filas, fichas, plan),
      ...(formato.sinUsar.length ? [`No se usaron: ${formato.sinUsar.map((x) => `"${x.length > 60 ? `${x.slice(0, 60)}…` : x}"`).join(', ')}.`] : []),
    ];
  }, [formato, filas, fichas, plan]);
  const aceptar = (id: string) => setAceptados((v) => new Set(v).add(id));
  // Lo que no se guarda hasta resolverlo.
  const itemsFormato: ItemARevisar[] = [
    ...itemsDeNombres(formato?.nombres ?? [], { onEs: resolverNombre, onElegir: setEligiendo }),
    ...itemsDePendientes(formato?.pendientes ?? [], { onCompletar: completar, onNoVa: quitarPendiente }),
  ];
  // Lo que puede estar bien, plegado.
  const itemsAviso: ItemARevisar[] = [
    ...faltanDelPdf.map((f): ItemARevisar => ({
      clave: `x-${claveFalta(f)}`,
      motivo: `Está en el PDF y falta acá: ${f.materia}, ${NOMBRE_DIA[f.dia].toLowerCase()} de ${f.inicio} a ${f.fin}.`,
      acciones: [
        { texto: 'Agregar', icono: 'add', onPress: () => setEditando({ clave: nuevaClave(), materia: f.materia, nivel: f.nivel, seccion: f.seccion, dia_semana: f.dia, hora_inicio: f.inicio, hora_fin: f.fin, aula: f.aula, tipo_clase: f.tipo }) },
        { texto: 'No va', icono: 'close', variante: 'fantasma', onPress: () => aceptar(claveFalta(f)) },
      ],
    })),
    ...rarezas.map((r): ItemARevisar => ({
      clave: `r-${r.id}`,
      motivo: r.motivo,
      acciones: [
        { texto: 'Está bien', icono: 'checkmark', variante: 'suave', onPress: () => aceptar(r.id) },
        { texto: 'Corregir', icono: 'create-outline', variante: 'fantasma', onPress: () => setEditando(filas.find((x) => x.clave === r.fila) ?? null) },
      ],
    })),
  ];
  const sinCompletar = (formato?.pendientes.length ?? 0) + (formato?.nombres.reduce((t, n) => t + n.filas.length, 0) ?? 0);
  // Lo que se confirmó era con lo que faltaba en ese momento.
  useEffect(() => { setConfirmar(null); }, [sinCompletar, hayPdf]);
  const distintasDelPdf = faltanDelPdf.length + rarezas.filter((r) => r.id.startsWith('pdf|')).length;
  const totalRevisar = dudosas.length + revisar.length + itemsFormato.length;

  const resolver = (clave: string) => setRevisar((l) => l.filter((x) => x.clave !== clave));
  const completarClase = (r: ParaRevisar & { clave: string }) => {
    const ultima = filas[filas.length - 1];
    // Se quita de la lista solo si la clase se guarda (ver aplicarEdicion).
    pendiente.current = r.clave;
    setEditando({ clave: nuevaClave(), materia: r.materia && materias.includes(r.materia) ? r.materia : null, nivel: ultima?.nivel ?? null, seccion: null, dia_semana: r.dia ?? 1, hora_inicio: r.inicio ?? '07:00', hora_fin: '', aula: null, tipo_clase: null, origen: r.texto, zona: r.zona });
  };
  const ponerNivel = (r: ParaRevisar & { clave: string }, nivel: number) => {
    setFilas((l) => l.map((f) => (f.nivel == null && f.pagina != null && f.pagina === r.pagina ? { ...f, nivel } : f)));
    resolver(r.clave);
    setCambios(true);
  };
  const grupos = useMemo(() => {
    const m = new Map<string, { titulo: string; filas: FilaClase[] }>();
    for (const f of filas) {
      if (!f.materia) continue;
      const k = `${f.nivel ?? 99}|${f.seccion ?? ''}`;
      const t = [f.nivel ? textoNivel(f.nivel) : 'Sin nivel', f.seccion ? `sección ${f.seccion}` : ''].filter(Boolean).join(' - ');
      m.set(k, { titulo: t, filas: [...(m.get(k)?.filas ?? []), f] });
    }
    return [...m.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }))
      .map(([k, g]) => ({ clave: k, titulo: g.titulo, filas: g.filas.sort((a, b) => a.dia_semana - b.dia_semana || a.hora_inicio.localeCompare(b.hora_inicio)) }));
  }, [filas]);

  const aplicarEdicion = (f: FilaClase | null) => {
    const original = editando;
    setEditando(null);
    completando.current?.quitar();
    completando.current = null;
    if (pendiente.current) {
      const clave = pendiente.current;
      pendiente.current = null;
      setRevisar((l) => l.filter((x) => x.clave !== clave));
    }
    if (!original) return;
    setFilas((l) => {
      const existe = l.some((x) => x.clave === original.clave);
      if (!f) return l.filter((x) => x.clave !== original.clave);
      return existe ? l.map((x) => (x.clave === original.clave ? f : x)) : [...l, f];
    });
    setCambios(true);
  };

  const guardar = async (): Promise<string | null> => {
    if (!carreraId) {
      setError('Elegí la carrera.');
      return null;
    }
    if (titulo.trim().length < 3) {
      setError('Poné un título (por ejemplo, "Horario de clases - 1.er periodo 2027").');
      return null;
    }
    const listas = filas.filter((f): f is FilaClase & { materia: string } => Boolean(f.materia)).map(({ clave: _c, origen: _o, delFormato: _d, ...c }) => c);
    if (horario) {
      if (titulo.trim() !== horario.titulo || plan !== horario.plan_anio) await actualizarHorarioClases(miCuenta, horario.id, { titulo, plan_anio: plan });
      await guardarClasesOficiales(miCuenta, horario.id, listas);
      setFilas((l) => l.filter((f) => f.materia));
      setCambios(false);
      return horario.id;
    }
    const nuevo = await crearHorarioClases(miCuenta, carreraId, plan, titulo, pdf?.bytes ?? null, listas);
    const r = await cargarHorarioClases(nuevo);
    if (r) setHorario(r.horario);
    setFilas((l) => l.filter((f) => f.materia));
    setCambios(false);
    return nuevo;
  };

  const accion = async (tipo: 'guardar' | 'publicar' | 'ocultar') => {
    setError(null);
    setAviso(null);
    if (tipo === 'publicar' && !filas.some((f) => f.materia)) return setError('No hay clases con materia para publicar.');
    const antes = avisoAntesDe(tipo, { que: 'clases', publicado: Boolean(horario?.publicado), sinCompletar, hayPdf });
    if (antes && confirmar !== antes) return setConfirmar(antes);
    setConfirmar(null);
    setGuardando(tipo);
    try {
      if (tipo === 'ocultar') {
        await ocultarHorarioClases(miCuenta, horario!.id);
        setHorario((h) => (h ? { ...h, publicado: false } : h));
        setAviso('Listo: los estudiantes ya no lo ven.');
        return;
      }
      const hid = await guardar();
      if (!hid) return;
      if (tipo === 'publicar') {
        const avisar = notificar && estadoAviso(horario) === 'pendiente';
        const n = await publicarHorarioClases(miCuenta, hid, avisar);
        const ahora = new Date().toISOString();
        setHorario((h) => (h ? { ...h, publicado: true, publicado_en: h.publicado_en ?? ahora, avisado_en: avisar ? ahora : h.avisado_en } : h));
        setAviso(`Publicado: ${n} clases.${avisar ? ' Les avisamos a los estudiantes de la carrera.' : ''}`);
      } else {
        setAviso(horario?.publicado ? 'Cambios guardados: los estudiantes ya los ven.' : 'Borrador guardado. Todavía no lo ven los estudiantes.');
      }
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(null);
    }
  };

  const borrar = async () => {
    if (!horario) return volver();
    if (!confirmarBorrar) return setConfirmarBorrar(true);
    setGuardando('borrar');
    try {
      await borrarHorarioClases(miCuenta, horario);
      volver();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
      setGuardando(null);
    }
  };

  const [abriendoPdf, setAbriendoPdf] = useState(false);
  const verPdf = async () => {
    if (abriendoPdf) return;
    setAbriendoPdf(true);
    try {
      const url = await urlPdfHorarioClases(horario?.pdf_path ?? null);
      if (!url) throw new Error('No se pudo abrir el PDF. Probá de nuevo con internet.');
      await abrirArchivoPdf(url, horario?.titulo ?? 'Horario de clases');
    } catch (e) {
      setError(textoError(e, 'No se pudo abrir el PDF.'));
    } finally {
      setAbriendoPdf(false);
    }
  };

  const agregarAMano = () => {
    const ultima = filas[filas.length - 1];
    setEditando({ clave: nuevaClave(), materia: null, nivel: ultima?.nivel ?? null, seccion: ultima?.seccion ?? null, dia_semana: 1, hora_inicio: '07:00', hora_fin: '08:30', aula: null, tipo_clase: null });
  };

  if (cargando) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Horario de clases" onVolver={volver} />
        <Cargando />
      </Pantalla>
    );
  }

  const nuevo = !horario;
  // Sin PDF leído también se puede armar el borrador a mano (por ejemplo, si el lector falló).
  const hayAlgo = Boolean(pdf || horario || manual || conFormato);
  // Título, PDF y publicar aparecen recién cuando hay algo cargado.
  const empezado = Boolean(pdf || horario || manual || formato || filas.length);

  const tarjetaFormato = (
    <TarjetaFormato
      abierta={conFormato}
      cargado={formato != null}
      sinPedido={!carreraId ? 'Elegí la carrera y el plan, arriba.' : errorFichas ? 'No se pudieron cargar las materias. Revisá la conexión.' : !fichas.length ? 'Cargando las materias…' : plan == null && planes.length > 1 ? 'Elegí el plan, arriba: va un horario por plan.' : null}
      pedido={() => pedidoParaIA('clases', { carrera: carrera?.nombre ?? '', fichas, planes: plan == null ? planes : [plan] })}
      onAbrir={() => { setConFormato(true); setError(null); }}
      onLeerPdf={nuevo && !formato ? elegirPdf : undefined}
      onTexto={abrirTexto}
      onError={setError}
    />
  );

  const datosGenerales = (
    <>
      {nuevo && !conFormato && (
        <Tarjeta variante="celeste">
          <Text style={s.filaTitulo}>{pdf ? pdf.nombre : 'Que la app lea el PDF'}</Text>
          <Text style={[s.filaDetalle, { marginTop: 2 }]}>
            {leyendo && progreso
              ? `${progreso} La primera vez descarga el lector (unos 8 MB).`
              : pdf
                ? doc?.length
                  ? carreraId
                    ? `Encontramos ${filas.length} clases${totalRevisar ? `, ${totalRevisar} para revisar` : ''}.`
                    : 'Elegí la carrera para reconocer las materias.'
                  : 'Sin texto para leer.'
                : 'Si está escaneado puede leerse mal.'}
          </Text>
          <Boton
            texto={pdf ? 'Elegir otro PDF' : 'Elegir PDF'}
            icono="document-attach-outline"
            variante="suave"
            compacto
            onPress={elegirPdf}
            cargando={leyendo}
            estilo={{ marginTop: espacio.m, alignSelf: 'flex-start' }}
          />
          {!pdf && !manual && !leyendo && (
            <Boton texto="Cargar a mano, sin PDF" icono="create-outline" variante="fantasma" compacto onPress={() => setManual(true)} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
          )}
        </Tarjeta>
      )}
      {nuevo && !conFormato && !leyendo ? tarjetaFormato : null}
      {hayAlgo && (
        <>
          <Text style={s.etiqueta}>Carrera{detectada && nuevo ? ' (detectada en el PDF)' : ''}</Text>
          {nuevo && !carreraId && doc?.length ? <Mensaje tipo="info" texto="No encontramos la carrera en el PDF: elegila para reconocer las materias." /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
            {carreras.map((c) => (
              <Chip key={c.id} texto={c.sigla ?? c.nombre} elegido={carreraId === c.id} onPress={nuevo && !(formato && filas.length) ? () => { setCarreraId(c.id); setPlan(conFormato ? null : plan); setDetectada(false); } : undefined} />
            ))}
          </View>
          {carreraId && planes.length > 0 && (
            <>
              <Text style={s.etiqueta}>Plan{planDetectado && plan ? ' (detectado en el PDF)' : ''}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
                {planes.map((p) => <Chip key={p} texto={`Plan ${p}`} elegido={plan === p} onPress={() => { setPlan(p); setPlanDetectado(false); setCambios(true); }} />)}
                <Chip texto="Todos" elegido={plan == null} onPress={() => { setPlan(null); setPlanDetectado(false); setCambios(true); }} />
              </View>
            </>
          )}
          {conFormato ? tarjetaFormato : null}
          {empezado ? <Campo etiqueta="Título" value={titulo} onChangeText={(t) => { setTitulo(t); setCambios(true); }} maxLength={120} placeholder="Ej.: Horario de clases - 1.er periodo 2027" /> : null}
        </>
      )}
      {empezado && (conFormato || horario || manual) ? (
        <Tarjeta>
          <Text style={s.filaTitulo}>PDF original</Text>
          <Text style={[s.filaDetalle, { marginTop: 2 }]}>
            {hayPdf
              ? comparacion?.estado === 'otro'
                ? 'Casi nada coincide con lo cargado. ¿Es el de este horario?'
                : `${pdf ? pdf.nombre : 'Ya está subido'}.${horario?.publicado ? ' Si lo cambiás, los estudiantes ven el nuevo enseguida.' : ''}${docPdf?.length ? ' La app lo compara sola.' : docPdf ? ' Comparalo con lo cargado.' : ''}`
              : 'Para comparar y para que los estudiantes lo descarguen.'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.m }}>
            {hayPdf && filas.length ? <Boton texto="Comparar" icono="git-compare-outline" compacto onPress={abrirComparacion} /> : null}
            <Boton texto={hayPdf ? 'Cambiar el PDF' : 'Adjuntar el PDF'} icono="document-attach-outline" variante="secundario" compacto onPress={adjuntarPdf} cargando={adjuntando} />
          </View>
        </Tarjeta>
      ) : null}
      {horario && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
          {horario.publicado ? <Insignia texto="Publicado" icono="eye-outline" /> : <Insignia texto="Borrador" icono="create-outline" color={colores.gris} fondo={fondos.grisFondo} />}
          {horario.pdf_path ? (
            <Boton texto="Ver PDF" icono="open-outline" variante="suave" compacto cargando={abriendoPdf} onPress={verPdf} estilo={{ marginTop: 0 }} />
          ) : null}
          {!conFormato ? <Boton texto="Volver a cargar con el formato" icono="clipboard-outline" variante="suave" compacto onPress={() => setConFormato(true)} estilo={{ marginTop: 0 }} /> : null}
        </View>
      )}
      <Mensaje tipo="info" texto={aviso} />
      <Mensaje texto={error} />
    </>
  );

  const acciones = empezado && (
    <>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        <Fila
          icono="notifications-outline"
          titulo="Avisar a los estudiantes"
          detalle={horario?.publicado && estadoAviso(horario) === 'pendiente' ? 'Publicado sin aviso: para avisar, ocultalo y volvé a publicarlo.' : TEXTO_AVISO[estadoAviso(horario)]}
          derecha={<Switch value={notificar && estadoAviso(horario) === 'pendiente'} disabled={estadoAviso(horario) !== 'pendiente' || Boolean(horario?.publicado)} onValueChange={setNotificar} accessibilityLabel="Avisar a los estudiantes" trackColor={{ true: fondos.marino, false: colores.linea }} thumbColor={colores.blanco} />}
          ultima
        />
      </Tarjeta>
      {confirmar ? <Mensaje texto={confirmar} /> : null}
      {!horario?.publicado && (
        <Boton texto={confirmar ? 'Publicar igual' : 'Publicar'} icono="send" onPress={() => accion('publicar')} cargando={guardando === 'publicar'} deshabilitado={Boolean(guardando)} estilo={{ marginBottom: espacio.m }} />
      )}
      <Boton
        texto={!horario?.publicado ? 'Guardar borrador' : confirmar ? 'Guardar igual' : 'Guardar cambios'}
        icono="save-outline"
        variante={horario?.publicado ? 'primario' : 'secundario'}
        onPress={() => accion('guardar')}
        cargando={guardando === 'guardar'}
        deshabilitado={Boolean(guardando) || (!cambios && !nuevo)}
        estilo={{ marginBottom: espacio.m }}
      />
      {horario?.publicado && (
        <Boton texto="Ocultar a los estudiantes" icono="eye-off-outline" variante="fantasma" onPress={() => accion('ocultar')} cargando={guardando === 'ocultar'} deshabilitado={Boolean(guardando)} />
      )}
      {sinCompletar > 0 && !confirmar && <Mensaje tipo="info" texto={`Falta resolver ${sinCompletar}: si salís antes, volvé a pegar el texto.`} />}
      {sinMateria.length > 0 && <Mensaje tipo="info" texto={`Las ${sinMateria.length} clases sin materia no se guardan: elegí la materia o borralas.`} />}
      {horario && (
        <>
          {confirmarBorrar && <Mensaje texto="¿Seguro? Se borra el horario y sus clases para todos (las agendas de los estudiantes no se tocan). Tocá de nuevo para borrarlo." />}
          <Boton texto={confirmarBorrar ? 'Sí, borrar' : 'Borrar horario'} variante="peligro" icono="trash-outline" onPress={borrar} cargando={guardando === 'borrar'} deshabilitado={Boolean(guardando)} estilo={{ marginTop: espacio.m }} />
        </>
      )}
    </>
  );

  // Con el formato va antes de publicar; con el lector del PDF, arriba de la lista.
  const revision = empezado && (
    <>
      {totalRevisar > 0 && (
        <>
          <Text style={[s.etiqueta, { color: colores.rojo }]}>{formato ? 'Falta resolver' : 'Para revisar'} ({totalRevisar})</Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
            {formato || !(dudosas.length + revisar.length) ? 'Estas filas no se publican hasta que las resuelvas.' : vistas ? 'Lo que no pudimos leer bien, con el pedazo del PDF marcado en rojo.' : 'Lo que no pudimos leer bien.'}
          </Text>
          <Tarjeta estilo={{ paddingVertical: espacio.xs, borderWidth: 1, borderColor: colores.rojo }}>
            <ItemsARevisar items={itemsFormato} cierra={!dudosas.length && !revisar.length} />
            {dudosas.map(({ fila, motivo }, i) => (
              <ItemRevision key={fila.clave} motivo={motivo} pagina={fila.pagina ?? fila.zona?.pagina} ultima={i === dudosas.length - 1 && !revisar.length}>
                <FilaDeClase f={fila} ultima onPress={() => setEditando(fila)} mostrarOrigen={!vistas} />
                <RecorteOcr paginas={vistas} zona={fila.zona} titulo={null} />
              </ItemRevision>
            ))}
            {revisar.map((r, i) => (
              <ItemRevision
                key={r.clave}
                pagina={r.pagina ?? r.zona?.pagina}
                motivo={
                  r.motivo === 'sin-fin'
                    ? `${r.materia ?? 'Una clase'}: empieza el ${NOMBRE_DIA[r.dia ?? 1].toLowerCase()} a las ${r.inicio}, pero no leímos a qué hora termina.`
                    : `${r.texto}. Elegilo para las clases de esa hoja:`
                }
                ultima={i === revisar.length - 1}
              >
                <RecorteOcr paginas={vistas} zona={r.zona} titulo={null} />
                {r.motivo === 'sin-fin' ? (
                  <View style={{ flexDirection: 'row', gap: espacio.s, flexWrap: 'wrap' }}>
                    <Boton texto="Completar la clase" icono="add" variante="secundario" compacto onPress={() => completarClase(r)} />
                    <Boton texto="No va" icono="close" variante="fantasma" compacto onPress={() => resolver(r.clave)} />
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
                    {NIVELES.map((n) => <Chip key={n} texto={String(n)} onPress={() => ponerNivel(r, n)} />)}
                  </View>
                )}
              </ItemRevision>
            ))}
          </Tarjeta>
        </>
      )}
      <Avisos items={itemsAviso} textos={paraMirar} delPdf={distintasDelPdf} />
    </>
  );

  const lista = empezado && (
    <>
      <Seccion accion={{ texto: 'Agregar', onPress: agregarAMano }}>{filas.length ? `${filas.length} clases` : 'Clases'}</Seccion>
      {!filas.length && (
        <Tarjeta>
          <Text style={s.filaDetalle}>{conFormato ? 'Todavía no hay clases.' : 'Todavía no hay clases. Cargalas a mano con "Agregar".'}</Text>
        </Tarjeta>
      )}
      {formato ? null : revision}
      {grupos.map((g) => (
        <View key={g.clave}>
          <Text style={s.etiqueta}>{g.titulo}</Text>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {g.filas.map((f, i) => <FilaDeClase key={f.clave} f={f} ultima={i === g.filas.length - 1} onPress={() => setEditando(f)} />)}
          </Tarjeta>
        </View>
      ))}
    </>
  );

  return (
    <Pantalla>
      <BarraSuperior titulo={nuevo ? 'Subir horario de clases' : 'Horario de clases'} onVolver={volver} />
      <Columnas proporcion={1} izquierda={<>{datosGenerales}{formato ? revision : null}{acciones}</>} derecha={<>{lista}</>} />
      <HojaFormato
        visible={pegado != null}
        tipo="clases"
        inicial={pegado ?? ''}
        plantilla={plantilla('clases', { carrera: carrera?.nombre ?? null, plan })}
        leer={leerTexto}
        hay={filas.length}
        esperando={!carreraId ? 'El texto no dice la carrera: elegila para reconocer las materias.' : errorFichas ? 'No se pudieron cargar las materias. Revisá la conexión.' : !fichas.length ? 'Cargando las materias…' : null}
        onReintentar={errorFichas ? () => setIntento((n) => n + 1) : undefined}
        onCargar={cargarFormato}
        onCerrar={() => setPegado(null)}
      >
        {!carreraId ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
            {carreras.map((c) => <Chip key={c.id} texto={c.sigla ?? c.nombre} onPress={() => setCarreraId(c.id)} />)}
          </View>
        ) : null}
      </HojaFormato>
      <HojaMateria escrito={eligiendo?.escrito ?? null} materias={materias} onElegir={(m) => eligiendo && resolverNombre(eligiendo, m)} onNoVa={() => { if (eligiendo) quitarNombre(eligiendo); setEligiendo(null); setCambios(true); }} onCerrar={() => setEligiendo(null)} />
      <CompararPdf
        visible={comparando}
        paginas={hojas?.paginas ?? null}
        total={hojas?.total ?? 0}
        progreso={progreso}
        error={errorHojas}
        filas={filas.filter((f) => f.materia).map((f) => ({ clave: f.clave, grupo: f.nivel ? textoNivel(f.nivel) : 'Sin nivel', titulo: f.materia!, detalle: detalleClase(f), marcada: rarezas.some((r) => r.fila === f.clave) }))}
        resumen={comparacion?.estado === 'ok' ? (comparacion.distintas.size + faltanDelPdf.length ? `La app comparó sola: ${comparacion.iguales} coinciden, ${comparacion.distintas.size} no y ${faltanDelPdf.length} del PDF no están.` : 'La app comparó sola y todo coincide con el PDF.') : null}
        onFila={(k) => setEditando(filas.find((f) => f.clave === k) ?? null)}
        onReintentar={abrirComparacion}
        onCerrar={() => setComparando(false)}
      />
      <EditorClase fila={editando} materias={materias} vistas={vistas} onListo={aplicarEdicion} onCerrar={() => { pendiente.current = null; completando.current = null; setEditando(null); }} />
      {lector.vista}
    </Pantalla>
  );
}

/** "Lunes - 07:30 a 09:30 - Teoría - Aula 12". */
const detalleClase = (f: FilaClase) => [NOMBRE_DIA[f.dia_semana], `${f.hora_inicio} a ${f.hora_fin}`, infoTipoClase(f.tipo_clase)?.texto ?? '', f.aula ?? ''].filter(Boolean).join(' - ');

function FilaDeClase({ f, ultima, onPress, mostrarOrigen }: { f: FilaClase; ultima: boolean; onPress: () => void; mostrarOrigen?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Editar ${f.materia ?? 'clase'} ${NOMBRE_DIA[f.dia_semana]}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s + 2, borderBottomWidth: ultima ? 0 : 1, borderBottomColor: colores.linea, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {f.materia ? <Text style={[s.filaTitulo, { fontSize: 15 }]} numberOfLines={1}>{f.materia}</Text> : null}
        <Text style={s.filaDetalle}>
          <Text style={{ color: colores.texto }}>{NOMBRE_DIA[f.dia_semana]}</Text>{detalleClase(f).slice(NOMBRE_DIA[f.dia_semana].length)}
        </Text>
        {mostrarOrigen && f.origen ? <Text style={[s.filaDetalle, { fontSize: 12, marginTop: 2 }]} numberOfLines={2}>"{f.origen}"</Text> : null}
      </View>
      <Ionicons name="create-outline" size={18} color={colores.textoSuave} />
    </Pressable>
  );
}

const NIVELES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Hoja para corregir (o agregar) una clase. */
function EditorClase({ fila, materias, vistas, onListo, onCerrar }: { fila: FilaClase | null; materias: string[]; vistas: PaginaVista[] | null; onListo: (f: FilaClase | null) => void; onCerrar: () => void }) {
  const [materia, setMateria] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [nivel, setNivel] = useState<number | null>(null);
  const [seccion, setSeccion] = useState('');
  const [dia, setDia] = useState(1);
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [aula, setAula] = useState('');
  const [tipo, setTipo] = useState<TipoClase | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fila) return;
    setMateria(fila.materia);
    setBusca('');
    setNivel(fila.nivel);
    setSeccion(fila.seccion ?? '');
    setDia(fila.dia_semana);
    setInicio(fila.hora_inicio);
    setFin(fila.hora_fin);
    setAula(fila.aula ?? '');
    setTipo(fila.tipo_clase);
    setError(null);
  }, [fila]);

  const opciones = useMemo(() => {
    const q = normalizar(busca);
    return (q ? materias.filter((m) => normalizar(m).includes(q)) : materias).slice(0, 12);
  }, [busca, materias]);

  const listo = () => {
    if (!fila) return;
    if (!materia) return setError('Elegí la materia.');
    if (!dia) return setError('Elegí el día.');
    if (!/^\d{2}:\d{2}$/.test(inicio) || !/^\d{2}:\d{2}$/.test(fin)) return setError('Elegí la hora de inicio y de fin.');
    if (fin <= inicio) return setError('La clase tiene que terminar después de empezar.');
    onListo({ ...fila, materia, nivel, seccion: seccion.trim() || null, dia_semana: dia, hora_inicio: inicio, hora_fin: fin, aula: aula.trim() || null, tipo_clase: tipo });
  };

  return (
    <Hoja visible={Boolean(fila)} titulo={fila?.materia ? 'Editar clase' : 'Clase'} onCerrar={onCerrar}>
      {fila?.zona && vistas?.[fila.zona.pagina]?.imagen ? (
        <RecorteOcr key={fila.clave} paginas={vistas} zona={fila.zona} titulo={`Así está en el PDF (página ${fila.zona.pagina + 1})`} />
      ) : fila?.origen ? (
        <Mensaje tipo="info" texto={`${fila.delFormato ? 'En el texto' : 'En el PDF'}: "${fila.origen}"`} />
      ) : null}
      <Text style={s.etiqueta}>Materia</Text>
      {materia ? (
        <View style={{ flexDirection: 'row', marginBottom: espacio.m }}>
          <Chip texto={materia} elegido icono="close" onPress={() => setMateria(null)} />
        </View>
      ) : (
        <>
          <Campo etiqueta="Buscar materia" value={busca} onChangeText={setBusca} placeholder="Ej.: orgánica" autoCapitalize="none" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m, marginTop: -espacio.s }}>
            {opciones.map((m) => <Chip key={m} texto={m} onPress={() => setMateria(m)} />)}
            {!opciones.length && <Text style={s.filaDetalle}>No hay materias con ese nombre en la carrera.</Text>}
          </View>
        </>
      )}
      <Text style={s.etiqueta}>Día</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {[1, 2, 3, 4, 5, 6].map((d) => <Chip key={d} texto={NOMBRE_DIA[d]} elegido={dia === d} onPress={() => setDia(d)} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: espacio.m }}>
        <CampoFechaHora etiqueta="Empieza" modo="time" valor={inicio} onCambio={setInicio} estilo={{ flex: 1 }} />
        <CampoFechaHora etiqueta="Termina" modo="time" valor={fin} onCambio={setFin} estilo={{ flex: 1 }} />
      </View>
      <Text style={s.etiqueta}>Tipo</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {TIPOS_CLASE.map((t) => <Chip key={t.valor} texto={t.largo} icono={t.icono} elegido={tipo === t.valor} onPress={() => setTipo(tipo === t.valor ? null : t.valor)} />)}
      </View>
      <Campo etiqueta="Aula (opcional)" value={aula} onChangeText={setAula} maxLength={60} placeholder="Ej.: Aula 12" />
      <Text style={s.etiqueta}>Nivel</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {NIVELES.map((n) => <Chip key={n} texto={String(n)} elegido={nivel === n} onPress={() => setNivel(nivel === n ? null : n)} />)}
      </View>
      <Campo etiqueta="Sección (opcional)" value={seccion} onChangeText={setSeccion} maxLength={20} placeholder="Ej.: A" />
      <Mensaje texto={error} />
      <Boton texto="Listo" icono="checkmark" onPress={listo} />
      {fila && <Boton texto="Borrar esta clase" variante="peligro" icono="trash-outline" onPress={() => onListo(null)} estilo={{ marginTop: espacio.m }} />}
    </Hoja>
  );
}
