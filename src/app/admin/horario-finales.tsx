import Ionicons from '@expo/vector-icons/Ionicons';
import { abrirArchivoPdf } from '../../lib/abrir-pdf';
import * as DocumentPicker from 'expo-document-picker';
import { conSelectorPropio } from '../../lib/selector-propio';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { HojaFormato, HojaMateria, itemsDeNombres, itemsDePendientes, ItemsARevisar, Avisos, TarjetaFormato, type ItemARevisar } from '../../components/cargar-formato';
import { CompararPdf } from '../../components/comparar-pdf';
import { Columnas } from '../../components/disposicion';
import { textoProgreso, useLectorOcr } from '../../components/LectorOcr';
import { CampoFechaHora } from '../../components/fecha';
import { ItemRevision, RecorteOcr, type PaginaVista } from '../../components/RecorteOcr';
import { BarraSuperior, Boton, Campo, Cargando, Chip, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { useTema } from '../../context/TemaProvider';
import { cargarCarreras } from '../../datos/admin';
import {
  aniosDePlanes, borrarHorario, bytesDeArchivo, cambiarPdfHorario, cargarHorario, crearHorario, fichasDeMaterias, guardarFechas, materiasDeCarrera, ocultarHorario, publicarHorario, renombrarHorario,
  urlPdfHorario, type FechaEditable,
} from '../../datos/finales-oficiales';
import { estadoAviso, TEXTO_AVISO } from '../../lib/aviso-publicacion';
import { compararFinales, finalesDelPdf } from '../../lib/comparar-pdf';
import { textoError } from '../../lib/errores';
import {
  carreraDelFormato, carreraEscrita, leerFormatoFinales, paraMirarFinales, pedidoParaIA, plantilla, renumerar, revisarFinales, tituloDelFormato,
  type DatosFinal, type LecturaFormato, type NombreDesconocido, type Periodo, type RenglonLeido, type RenglonPendiente,
} from '../../lib/formato-horarios';
import { clave as claveMateria, detectarCarrera, detectarPlan, isoATexto, leerHorarioFinales, planesDelTexto, textoAIso, textoLlamado, tituloSugerido, type FichaMateria } from '../../lib/horario-finales';
import { compararPorNivel, nivelesPorMateria } from '../../lib/orden-niveles';
import { nombreNivel } from '../../components/academico';
import { confianzaMedia, filasDeOcr, textoDeFilas, ubicar, type FilaDoc, type Zona } from '../../lib/ocr/documento';
import { textoDePdfGeneral } from '../../lib/pdf-texto';
import type { Carrera, HorarioFinalesDb } from '../../lib/tipos-db';
import { colores, espacio, fondos } from '../../tema';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin/horarios-finales'));

/** Fila en edición: la materia puede faltar hasta que el admin la elija. */
type Fila = Omit<FechaEditable, 'materia'> & { clave: string; materia: string | null; origen?: string; zona?: Zona | null; planes?: number[]; opuesto?: boolean; deducida?: boolean;
  /** El llamado no vino escrito: sale del orden de las fechas de la materia. */
  auto?: boolean;
  /** `origen` es del texto pegado y no del PDF. */
  delFormato?: boolean };

/** Lo que quedó por revisar del texto pegado (las filas buenas ya están en la lista). */
interface FormatoCargado {
  nombres: NombreDesconocido<DatosFinal>[];
  pendientes: RenglonPendiente<DatosFinal>[];
  sinUsar: string[];
  /** Puede faltar una parte, la carrera no se reconoció. */
  avisos: string[];
  periodo: Periodo | null;
}

const aFila = (r: RenglonLeido<DatosFinal>, materia: string): Fila => ({
  clave: nuevaClave(), materia, llamado: r.datos.llamado ?? 1, auto: r.datos.llamado == null, fecha: r.datos.fecha!, hora: r.datos.hora, aula: r.datos.aula, planes: r.datos.planes, opuesto: r.datos.opuesto,
});
const mismaFila = (a: Fila, b: Fila) => a.materia === b.materia && a.fecha === b.fecha && a.hora === b.hora && a.aula === b.aula && String(a.planes ?? []) === String(b.planes ?? []) && (a.auto || b.auto || a.llamado === b.llamado);

/** "Plan 2018", "Planes 2018 y 2026". */
const textoPlanes = (p: number[]) => (p.length === 1 ? `Plan ${p[0]}` : `Planes ${p.slice(0, -1).join(', ')} y ${p[p.length - 1]}`);

let contador = 0;
const nuevaClave = () => `f${++contador}`;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return `${DIAS[new Date(a, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
};

/**
 * Subir el horario de finales de una carrera (PDF de la Dirección
 * Académica), revisar lo que se detectó y publicarlo. Con ?id= abre uno ya
 * cargado para corregirlo, publicarlo u ocultarlo.
 */
export default function HorarioFinalesAdmin() {
  useTema();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [horario, setHorario] = useState<HorarioFinalesDb | null>(null);
  const [cargando, setCargando] = useState(Boolean(id));
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [carreraId, setCarreraId] = useState<string | null>(null);
  const [detectada, setDetectada] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [materias, setMaterias] = useState<string[]>([]);
  const [fichas, setFichas] = useState<FichaMateria[]>([]);
  const [texto, setTexto] = useState<string | null>(null);
  // PDF escaneado: renglones con su lugar en la página y la imagen de cada página, para los recortes.
  const [escaneo, setEscaneo] = useState<{ filas: FilaDoc[]; vistas: PaginaVista[] } | null>(null);
  const [pdf, setPdf] = useState<{ bytes: Uint8Array; nombre: string } | null>(null);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  // Planes elegidos para leer el PDF (vacío = todos); los que nombra el PDF y los de la carrera.
  const [planesElegidos, setPlanesElegidos] = useState<number[]>([]);
  const [planesPdf, setPlanesPdf] = useState<number[]>([]);
  const [planesCarrera, setPlanesCarrera] = useState<number[]>([]);
  const [escaneado, setEscaneado] = useState(false);
  const lector = useLectorOcr();
  const [editando, setEditando] = useState<Fila | null>(null);
  const [notificar, setNotificar] = useState(true);
  const [guardando, setGuardando] = useState<null | 'guardar' | 'publicar' | 'ocultar' | 'borrar'>(null);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cambios, setCambios] = useState(false);
  // Cargar con el formato de la app (pegado o de un archivo).
  const [conFormato, setConFormato] = useState(!id);
  const [formato, setFormato] = useState<FormatoCargado | null>(null);
  const [pegado, setPegado] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState<NombreDesconocido<DatosFinal> | null>(null);
  // Nombres que el admin dejó aunque no estén en la malla, y rarezas a las que dijo "Está bien así".
  const [aceptados, setAceptados] = useState<Set<string>>(new Set());
  // Renglón pendiente que se está completando en el editor: sale de la lista solo si se guarda.
  const completando = useRef<{ quitar: () => void } | null>(null);
  const [errorFichas, setErrorFichas] = useState(false);
  const [intento, setIntento] = useState(0);
  // PDF original para comparar: su texto (vacío si es escaneado) y las hojas dibujadas.
  const [textoPdf, setTextoPdf] = useState<string | null>(null);
  const [comparando, setComparando] = useState(false);
  const [hojas, setHojas] = useState<{ paginas: PaginaVista[]; total: number } | null>(null);
  const [errorHojas, setErrorHojas] = useState<string | null>(null);
  const [adjuntando, setAdjuntando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  useEffect(() => {
    cargarCarreras().then(setCarreras).catch(() => {});
  }, []);

  // Horario ya cargado.
  useEffect(() => {
    if (!id) return;
    cargarHorario(id)
      .then((r) => {
        if (!r) return setError('Ese horario ya no existe.');
        setHorario(r.horario);
        setCarreraId(r.horario.carrera_id);
        setTitulo(r.horario.titulo);
        setFilas(r.fechas.map((f) => ({ clave: nuevaClave(), materia: f.materia, llamado: f.llamado, fecha: f.fecha, hora: f.hora?.slice(0, 5) ?? null, aula: f.aula, planes: f.planes ?? [], opuesto: Boolean(f.semestre_opuesto) })));
      })
      .catch((e) => setError(textoError(e, 'No se pudo cargar el horario.')))
      .finally(() => setCargando(false));
  }, [id]);

  // Materias de la carrera elegida (para reconocer y para elegir a mano).
  useEffect(() => {
    setPlanesCarrera([]);
    setErrorFichas(false);
    // Sin las de la carrera anterior: lo pegado se leería con la malla equivocada.
    setFichas([]);
    if (!carreraId) return;
    let activo = true;
    fichasDeMaterias(carreraId).then((f) => activo && setFichas(f)).catch(() => { if (activo) { setFichas([]); setErrorFichas(true); } });
    aniosDePlanes(carreraId).then((p) => activo && setPlanesCarrera(p)).catch(() => {});
    return () => {
      activo = false;
    };
  }, [carreraId, intento]);
  const unPlan = planesElegidos.length === 1 ? planesElegidos[0] : null;
  // Tocar un plan lo suma o lo saca (2018 + 2026 = ambos).
  // El último plan marcado no se desmarca (para ver todos está "Todos").
  const elegirPlan = (p: number) => setPlanesElegidos((v) => (v.includes(p) ? (v.length > 1 ? v.filter((x) => x !== p) : v) : [...v, p].sort((a, b) => a - b)));
  // Planes para elegir: los del PDF y los de la carrera.
  const opcionesPlan = useMemo(() => [...new Set([...planesPdf, ...planesCarrera])].sort((a, b) => a - b), [planesPdf, planesCarrera]);

  useEffect(() => {
    if (!carreraId) return setMaterias([]);
    let activo = true;
    materiasDeCarrera(carreraId, unPlan).then((m) => activo && setMaterias(m)).catch(() => {});
    return () => {
      activo = false;
    };
  }, [carreraId, unPlan, intento]);

  // Al tener el texto y las materias, se detecta todo (y se vuelve a detectar si cambia la carrera).
  useEffect(() => {
    if (texto == null || !materias.length) return;
    // Con planes elegidos quedan solo sus filas (en planillas con "IQ2018" / "IQ2026" por fila);
    // la misma mesa en los dos planes queda una sola fila con ambos.
    const r = leerHorarioFinales(texto, materias, new Date(), { fichas, planes: planesElegidos, escaneo: escaneo != null });
    setFilas(r.filas.map((f) => ({ clave: nuevaClave(), materia: f.materia, llamado: f.llamado, fecha: f.fecha, hora: f.hora, aula: f.aula, origen: f.origen, zona: escaneo ? ubicar(escaneo.filas, f.origen) : null, planes: f.planes, opuesto: f.opuesto, deducida: f.deducida })));
  }, [texto, materias, fichas, planesElegidos, escaneo]);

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
      // Leer el PDF lleva un momento: se deja dibujar el "Leyendo…" primero.
      await new Promise((ok) => setTimeout(ok, 50));
      const textoDirecto = textoDePdfGeneral(bytes);
      let t = textoDirecto;
      setEscaneado(false);
      setEscaneo(null);
      if (!t.trim()) {
        // PDF escaneado: se lee la imagen con OCR (en el dispositivo).
        setProgreso(textoProgreso(null));
        try {
          const paginas = await lector.leer(bytes, (p) => setProgreso(textoProgreso(p)));
          // Una fila de la planilla por renglón: se arma con las líneas de la tabla.
          const filasDoc = filasDeOcr(paginas, { tablas: true });
          t = textoDeFilas(filasDoc);
          setEscaneado(true);
          setEscaneo({ filas: filasDoc, vistas: paginas.map((p) => ({ ancho: p.ancho, alto: p.alto, imagen: p.imagen })) });
          if (t.trim() && confianzaMedia(paginas) < 65) setAviso('El escaneo se ve borroso: revisá bien cada fecha antes de publicar.');
        } catch (e) {
          setAviso(`${textoError(e, 'No se pudo leer el PDF escaneado.')} Podés cargar las fechas a mano y el PDF queda para que lo vean los estudiantes.`);
          t = '';
        } finally {
          setProgreso(null);
        }
      }
      setPdf({ bytes, nombre: a.name ?? 'horario.pdf' });
      setHojas(null);
      setTexto(t);
      setTextoPdf(textoDirecto);
      setFormato(null);
      // Por defecto, todos los planes que nombra el PDF ("ambos" si trae 2018 y 2026).
      const enPdf = planesDelTexto(t);
      const unico = detectarPlan(t);
      const delPdf = enPdf.length ? enPdf : unico != null ? [unico] : [];
      setPlanesPdf(delPdf);
      setPlanesElegidos(delPdf);
      if (!t.trim()) {
        setFilas([]);
        setAviso((v) => v ?? 'No encontramos texto en este PDF. Podés cargar las fechas a mano y el PDF queda para que lo vean los estudiantes.');
      }
      const c = t ? detectarCarrera(t, carreras) : null;
      if (c) setCarreraId(c);
      setDetectada(Boolean(c));
      if (!titulo) setTitulo(tituloSugerido(t));
      setCambios(true);
    } catch (e) {
      setError(textoError(e, 'No se pudo leer el PDF.'));
    } finally {
      setLeyendo(false);
    }
  };

  /* ---------------- Formato de la app ---------------- */

  const carrera = carreras.find((c) => c.id === carreraId) ?? null;
  const planesParaCargar = planesElegidos.length ? planesElegidos : planesCarrera;
  const leerTexto = useCallback(
    (t: string) => leerFormatoFinales(t, { fichas, planesCarrera, planes: planesElegidos, carreraId, carreras }),
    [fichas, planesCarrera, planesElegidos, carreraId, carreras],
  );
  /** Abre la hoja con lo pegado; si todavía no hay carrera, la toma del texto. */
  const abrirTexto = (t: string | null) => {
    setError(null);
    const dicha = !carreraId && t ? carreraEscrita(t) : null;
    const id = dicha ? carreraDelFormato(dicha, carreras) : null;
    if (id) { setCarreraId(id); setDetectada(false); }
    setPegado(t ?? plantilla('finales', { carrera: carrera?.nombre ?? null }));
  };
  const cargarFormato = (L: LecturaFormato<DatosFinal>, modo: 'reemplazar' | 'sumar') => {
    const base = modo === 'sumar' ? filas : [];
    const nuevas = L.filas.map((r) => aFila(r, r.datos.materia!)).filter((f) => !base.some((x) => mismaFila(x, f)));
    setFilas(renumerar([...base, ...nuevas]));
    const previo = modo === 'sumar' ? formato : null;
    setFormato({
      nombres: [...(previo?.nombres ?? []), ...L.nombres],
      pendientes: [...(previo?.pendientes ?? []), ...L.pendientes],
      sinUsar: [...(previo?.sinUsar ?? []), ...L.sinUsar.map((x) => x.texto)],
      avisos: L.avisos,
      periodo: L.periodo ?? previo?.periodo ?? null,
    });
    // Desde acá manda lo pegado: cambiar algo no vuelve a leer el PDF encima.
    setTexto(null);
    setEscaneo(null);
    if (!titulo) setTitulo(tituloDelFormato('finales', L.periodo));
    setPegado(null);
    setCambios(true);
    setAviso(null);
    setConfirmar(false);
  };
  const quitarNombre = (n: NombreDesconocido<DatosFinal>) => setFormato((v) => (v ? { ...v, nombres: v.nombres.filter((x) => x !== n) } : v));
  const quitarPendiente = (p: RenglonPendiente<DatosFinal>) => setFormato((v) => (v ? { ...v, pendientes: v.pendientes.filter((x) => x !== p) } : v));
  /** El admin dijo qué materia es (o que el nombre queda como está): entran todos sus renglones. */
  const resolverNombre = (n: NombreDesconocido<DatosFinal>, materia: string) => {
    setEligiendo(null);
    if (!materias.includes(materia)) setAceptados((v) => new Set(v).add(materia));
    setFilas((l) => renumerar([...l, ...n.filas.map((r) => aFila(r, materia)).filter((f) => !l.some((x) => mismaFila(x, f)))]));
    quitarNombre(n);
    setCambios(true);
  };
  const completar = (p: RenglonPendiente<DatosFinal>) => {
    completando.current = { quitar: () => quitarPendiente(p) };
    const d = p.datos;
    setEditando({ clave: nuevaClave(), materia: d.materia, llamado: d.llamado ?? 1, auto: d.llamado == null, fecha: d.fecha ?? '', hora: d.hora, aula: d.aula, planes: d.planes, opuesto: d.opuesto, origen: p.texto, delFormato: true });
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
        const path = await cambiarPdfHorario(horario, horario.carrera_id, bytes);
        setHorario((h) => (h ? { ...h, pdf_path: path } : h));
        setAviso(horario.publicado ? 'Listo: los estudiantes ya pueden abrir y descargar este PDF.' : 'PDF guardado con el borrador.');
      }
      setPdf({ bytes, nombre: a.name ?? 'horario.pdf' });
      setHojas(null);
      setTextoPdf(textoDePdfGeneral(bytes));
      setConfirmar(false);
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
        const url = await urlPdfHorario(horario?.pdf_path ?? null);
        const r = url ? await fetch(url).catch(() => null) : null;
        if (!r?.ok) throw new Error('No se pudo bajar el PDF. Probá de nuevo con internet.');
        bytes = new Uint8Array(await r.arrayBuffer());
        setTextoPdf(textoDePdfGeneral(bytes));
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
  const delPdf = useMemo(
    () => (controlar && textoPdf?.trim() && fichas.length ? finalesDelPdf(textoPdf, { fichas, planes: planesElegidos }) : null),
    [controlar, textoPdf, fichas, planesElegidos],
  );
  const comparacion = useMemo(() => (delPdf ? compararFinales(filas, delPdf) : null), [delPdf, filas]);

  const sinMateria = filas.filter((f) => !f.materia);
  const vistas = escaneo?.vistas ?? null;
  // Lo que conviene mirar antes de publicar, cada cosa con su motivo.
  const dudosas = useMemo(() => {
    const enMalla = new Set(materias);
    const l: { fila: Fila; motivo: string }[] = [];
    for (const f of filas) {
      if (!f.materia) l.push({ fila: f, motivo: 'No reconocimos la materia. Elegila (o borrá la fecha).' });
      else if (materias.length && !enMalla.has(f.materia) && !aceptados.has(f.materia)) l.push({ fila: f, motivo: `"${f.materia}" no está en la malla. Elegí la materia correcta.` });
      else if (f.deducida) l.push({ fila: f, motivo: `${f.materia}: no se leyó el nombre en el PDF; la deducimos por la fecha, la hora y los docentes. Tocala y guardala para confirmarla (hasta entonces no se publica).` });
      else if (!f.hora && !formato) l.push({ fila: f, motivo: `${f.materia}: no leímos la hora.` });
    }
    const pag = (x: { fila: Fila }) => x.fila.zona?.pagina ?? 999;
    return l.sort((a, b) => pag(a) - pag(b));
  }, [filas, materias, aceptados, formato]);
  const rarezas = useMemo(() => {
    if (!controlar) return [];
    const incompletas = new Set((formato?.pendientes ?? []).flatMap((p) => (p.datos.materia ? [claveMateria(p.datos.materia)] : [])));
    const l = revisarFinales(filas, { fichas, periodo: formato?.periodo, hoy: formato ? new Date() : undefined, incompletas, autos: new Set(filas.filter((f) => f.auto).map((f) => f.clave)) });
    if (comparacion?.estado === 'ok') for (const [fila, motivo] of comparacion.distintas) l.push({ fila, id: `pdf|${motivo}`, motivo });
    return l.filter((r) => !aceptados.has(r.id));
  }, [controlar, filas, fichas, formato, comparacion, aceptados]);
  const faltanDelPdf = useMemo(() => (comparacion?.faltan ?? []).filter((f) => !aceptados.has(`falta|${f.materia}|${f.fecha}`)), [comparacion, aceptados]);
  const paraMirar = useMemo(() => {
    if (!formato) return [];
    return [
      ...formato.avisos,
      ...(filas.some((f) => f.auto) ? ['Los llamados los numeró la app, por fecha. Comparalos con la columna Per. del PDF.'] : []),
      ...paraMirarFinales(filas, fichas, planesParaCargar),
      ...(formato.sinUsar.length ? [`No se usaron: ${formato.sinUsar.map((x) => `"${x.length > 60 ? `${x.slice(0, 60)}…` : x}"`).join(', ')}.`] : []),
    ];
  }, [formato, filas, fichas, planesParaCargar]);
  // Con el formato, "sin hora" es lo que dice el documento: avisa, no frena.
  const sinHora = formato ? filas.filter((f) => f.materia && !f.hora && !aceptados.has(`hora|${f.clave}`)) : [];
  const aceptar = (id: string) => setAceptados((v) => new Set(v).add(id));
  // Lo que no se guarda hasta resolverlo.
  const itemsFormato: ItemARevisar[] = [
    ...itemsDeNombres(formato?.nombres ?? [], { onEs: resolverNombre, onElegir: setEligiendo }),
    ...itemsDePendientes(formato?.pendientes ?? [], { onCompletar: completar, onNoVa: quitarPendiente }),
  ];
  // Lo que puede estar bien, plegado.
  const itemsAviso: ItemARevisar[] = [
    ...faltanDelPdf.map((f): ItemARevisar => ({
      clave: `x-${f.materia}-${f.fecha}`,
      motivo: `Está en el PDF y falta acá: ${f.materia}, ${isoATexto(f.fecha)}${f.hora ? `, ${f.hora}` : ''}.`,
      acciones: [
        { texto: 'Agregar', icono: 'add', onPress: () => setEditando({ clave: nuevaClave(), materia: f.materia, llamado: f.llamado, auto: true, fecha: f.fecha, hora: f.hora, aula: null, planes: f.planes, opuesto: f.opuesto, origen: f.origen }) },
        { texto: 'No va', icono: 'close', variante: 'fantasma', onPress: () => aceptar(`falta|${f.materia}|${f.fecha}`) },
      ],
    })),
    ...sinHora.map((f): ItemARevisar => ({
      clave: `h-${f.clave}`,
      motivo: `${f.materia}, ${textoLlamado(f.llamado)}: no tiene hora.`,
      acciones: [
        { texto: 'Está bien', icono: 'checkmark', variante: 'suave', onPress: () => aceptar(`hora|${f.clave}`) },
        { texto: 'Corregir', icono: 'create-outline', variante: 'fantasma', onPress: () => setEditando(f) },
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
  useEffect(() => { setConfirmar(false); }, [sinCompletar, hayPdf]);
  const distintasDelPdf = faltanDelPdf.length + rarezas.filter((r) => r.id.startsWith('pdf|')).length;
  const totalRevisar = dudosas.length + itemsFormato.length;
  // Nivel de cada materia (del plan elegido; si no, el primero en que aparece), para ordenar por nivel y no alfabéticamente.
  const nivelDe = useMemo(() => nivelesPorMateria(fichas, unPlan), [fichas, unPlan]);
  const porMateria = useMemo(() => {
    const m = new Map<string, Fila[]>();
    for (const f of filas) if (f.materia) m.set(f.materia, [...(m.get(f.materia) ?? []), f]);
    return [...m.entries()]
      .map(([nombre, l]) => [nombre, l.sort((a, b) => a.llamado - b.llamado || a.fecha.localeCompare(b.fecha))] as const)
      .sort((a, b) => compararPorNivel(nivelDe, a[0], b[0]));
  }, [filas, nivelDe]);
  const materiasPorNivel = useMemo(() => [...materias].sort((a, b) => compararPorNivel(nivelDe, a, b)), [materias, nivelDe]);

  /** Resultado de la hoja: la fila corregida, una nueva, o null para borrarla. */
  const aplicarEdicion = (f: Fila | null) => {
    const original = editando;
    setEditando(null);
    completando.current?.quitar();
    completando.current = null;
    if (!original) return;
    setFilas((l) => {
      const existe = l.some((x) => x.clave === original.clave);
      if (!f) return l.filter((x) => x.clave !== original.clave);
      // Corregida a mano: ya no es una deducción.
      // Si el admin eligió el llamado, ese número queda; si no, se sigue calculando con las fechas.
      const g = { ...f, deducida: false, auto: original.auto && f.llamado === original.llamado };
      return renumerar(existe ? l.map((x) => (x.clave === original.clave ? g : x)) : [...l, g]);
    });
    setCambios(true);
  };

  const validar = (): string | null => {
    if (!carreraId) return 'Elegí la carrera.';
    if (titulo.trim().length < 3) return 'Poné un título (por ejemplo, "Finales diciembre 2026").';
    return null;
  };

  /** Guarda (crea si es nuevo). Las fechas sin materia no se guardan. */
  const guardar = async (): Promise<string | null> => {
    const e = validar();
    if (e) {
      setError(e);
      return null;
    }
    const listas = filas.filter((f): f is Fila & { materia: string } => Boolean(f.materia) && !f.deducida).map(({ materia, llamado, fecha, hora, aula, planes, opuesto }) => ({ materia, llamado, fecha, hora, aula, planes: planes ?? [], semestre_opuesto: Boolean(opuesto) }));
    if (horario) {
      if (titulo.trim() !== horario.titulo) await renombrarHorario(horario.id, titulo);
      await guardarFechas(horario.id, listas);
      setFilas((l) => l.filter((f) => f.materia || f.deducida));
      setCambios(false);
      return horario.id;
    }
    const nuevo = await crearHorario(carreraId!, titulo, pdf?.bytes ?? null, listas);
    const r = await cargarHorario(nuevo);
    if (r) setHorario(r.horario);
    setFilas((l) => l.filter((f) => f.materia || f.deducida));
    setCambios(false);
    return nuevo;
  };

  const accion = async (tipo: 'guardar' | 'publicar' | 'ocultar') => {
    setError(null);
    setAviso(null);
    if (tipo === 'publicar' && !filas.some((f) => f.materia && !f.deducida)) return setError('No hay fechas con materia confirmada para publicar.');
    if (tipo === 'publicar' && (!hayPdf || sinCompletar > 0) && !confirmar) return setConfirmar(true);
    setConfirmar(false);
    setGuardando(tipo);
    try {
      if (tipo === 'ocultar') {
        await ocultarHorario(horario!.id);
        setHorario((h) => (h ? { ...h, publicado: false } : h));
        setAviso('Listo: los estudiantes ya no lo ven.');
        return;
      }
      const hid = await guardar();
      if (!hid) return;
      if (tipo === 'publicar') {
        const avisar = notificar && estadoAviso(horario) === 'pendiente';
        const n = await publicarHorario(hid, avisar);
        const ahora = new Date().toISOString();
        setHorario((h) => (h ? { ...h, publicado: true, publicado_en: h.publicado_en ?? ahora, avisado_en: avisar ? ahora : h.avisado_en } : h));
        setAviso(`Publicado: ${n} fechas.${avisar ? ' Les avisamos a los estudiantes de la carrera.' : ''}`);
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
      await borrarHorario(horario);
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
      const url = await urlPdfHorario(horario?.pdf_path ?? null);
      if (!url) throw new Error('No se pudo abrir el PDF. Probá de nuevo con internet.');
      await abrirArchivoPdf(url, horario?.titulo ?? 'Horario de finales');
    } catch (e) {
      setError(textoError(e, 'No se pudo abrir el PDF.'));
    } finally {
      setAbriendoPdf(false);
    }
  };

  const agregarAMano = () =>
    setEditando({ clave: nuevaClave(), materia: null, llamado: 1, fecha: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(), hora: null, aula: null });

  if (cargando) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Horario de finales" onVolver={volver} />
        <Cargando />
      </Pantalla>
    );
  }

  const nuevo = !horario;
  const hayAlgo = Boolean(pdf || horario || conFormato);
  const hayFilas = filas.length > 0;
  // Título, PDF y publicar aparecen recién cuando hay algo cargado.
  const empezado = Boolean(pdf || horario || formato || hayFilas);

  const tarjetaFormato = (
    <TarjetaFormato
      abierta={conFormato}
      cargado={formato != null}
      sinPedido={!carreraId ? 'Elegí la carrera, arriba.' : errorFichas ? 'No se pudieron cargar las materias. Revisá la conexión.' : !fichas.length ? 'Cargando las materias…' : null}
      pedido={() => pedidoParaIA('finales', { carrera: carrera?.nombre ?? '', fichas, planes: planesParaCargar })}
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
                ? texto
                  ? carreraId
                    ? `${escaneado ? 'PDF escaneado leído. ' : ''}Encontramos ${filas.length} fechas${dudosas.length ? `, ${dudosas.length} para revisar` : ''}.`
                    : 'Elegí la carrera para ver las fechas.'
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
        </Tarjeta>
      )}
      {nuevo && !conFormato && !leyendo ? tarjetaFormato : null}
      {hayAlgo && (
        <>
          <Text style={s.etiqueta}>Carrera{detectada && nuevo ? ' (detectada en el PDF)' : ''}</Text>
          {nuevo && !carreraId && texto ? <Mensaje tipo="info" texto="No encontramos la carrera en el PDF: elegila para reconocer las materias." /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
            {carreras.map((c) => (
              <Chip key={c.id} texto={c.sigla ?? c.nombre} elegido={carreraId === c.id} onPress={nuevo && !(formato && hayFilas) ? () => { setCarreraId(c.id); setDetectada(false); } : undefined} />
            ))}
          </View>
          {((nuevo && texto) || (conFormato && !(formato && hayFilas))) && opcionesPlan.length > 0 ? (
            <>
              <Text style={s.etiqueta}>Plan{planesPdf.length ? ` (en el PDF: ${textoPlanes(planesPdf).replace(/^Planes? /, '')})` : ''}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
                {opcionesPlan.map((p) => (
                  <Chip key={p} texto={`Plan ${p}`} elegido={planesElegidos.includes(p)} onPress={() => { elegirPlan(p); setCambios(true); }} />
                ))}
                {opcionesPlan.length > 1 ? (
                  <Chip texto={opcionesPlan.length === 2 ? 'Ambos' : 'Todos'} elegido={!planesElegidos.length || opcionesPlan.every((p) => planesElegidos.includes(p))} onPress={() => { setPlanesElegidos([]); setCambios(true); }} />
                ) : null}
              </View>
            </>
          ) : null}
          {conFormato ? tarjetaFormato : null}
          {empezado ? <Campo etiqueta="Título" value={titulo} onChangeText={(t) => { setTitulo(t); setCambios(true); }} maxLength={120} placeholder="Ej.: Finales diciembre 2026" /> : null}
        </>
      )}
      {empezado && (conFormato || horario) ? (
        <Tarjeta>
          <Text style={s.filaTitulo}>PDF original</Text>
          <Text style={[s.filaDetalle, { marginTop: 2 }]}>
            {hayPdf
              ? comparacion?.estado === 'otro'
                ? 'Casi nada coincide con lo cargado. ¿Es el de este horario?'
                : `${pdf ? pdf.nombre : 'Ya está subido'}.${horario?.publicado ? ' Si lo cambiás, los estudiantes ven el nuevo enseguida.' : ''}${textoPdf?.trim() ? ' La app lo compara sola.' : textoPdf != null ? ' Comparalo con lo cargado.' : ''}`
              : 'Para comparar y para que los estudiantes lo descarguen.'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.m }}>
            {hayPdf && hayFilas ? <Boton texto="Comparar" icono="git-compare-outline" compacto onPress={abrirComparacion} /> : null}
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
      {confirmar ? (
        <Mensaje
          texto={[
            sinCompletar ? `Falta resolver ${sinCompletar}: no se publican. Los llamados pueden quedar mal numerados.` : '',
            hayPdf ? '' : 'Falta el PDF original: los estudiantes no lo van a poder ver.',
            'Tocá de nuevo para publicar igual.',
          ].filter(Boolean).join(' ')}
        />
      ) : null}
      {!horario?.publicado && (
        <Boton texto={confirmar ? 'Publicar igual' : 'Publicar'} icono="send" onPress={() => accion('publicar')} cargando={guardando === 'publicar'} deshabilitado={Boolean(guardando)} estilo={{ marginBottom: espacio.m }} />
      )}
      <Boton
        texto={horario?.publicado ? 'Guardar cambios' : 'Guardar borrador'}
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
      {sinMateria.length > 0 && <Mensaje tipo="info" texto={`Las ${sinMateria.length} fechas sin materia no se guardan: elegí la materia o borralas.`} />}
      {filas.some((f) => f.deducida) && <Mensaje tipo="info" texto={`${filas.filter((f) => f.deducida).length} fechas con la materia deducida (no se leyó el nombre) no se guardan hasta que las confirmes: tocalas en "Para revisar" y guardá.`} />}
      {horario && (
        <>
          {confirmarBorrar && <Mensaje texto="¿Seguro? Se borra el horario y sus fechas para todos. Tocá de nuevo para borrarlo." />}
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
            {formato || !dudosas.length ? 'Estas filas no se publican hasta que las resuelvas.' : vistas ? 'Lo que no pudimos leer bien, con el renglón del PDF marcado en rojo.' : 'Lo que no pudimos leer bien.'}
          </Text>
          <Tarjeta estilo={{ paddingVertical: espacio.xs, borderWidth: 1, borderColor: colores.rojo }}>
            <ItemsARevisar items={itemsFormato} cierra={!dudosas.length} />
            {dudosas.map(({ fila, motivo }, i) => (
              <ItemRevision key={fila.clave} motivo={motivo} pagina={fila.zona?.pagina} ultima={i === dudosas.length - 1}>
                <FilaFecha f={fila} ultima onPress={() => setEditando(fila)} mostrarOrigen={!(fila.zona && vistas?.[fila.zona.pagina]?.imagen)} />
                <RecorteOcr paginas={vistas} zona={fila.zona} titulo={null} />
              </ItemRevision>
            ))}
          </Tarjeta>
        </>
      )}
      <Avisos items={itemsAviso} textos={paraMirar} delPdf={distintasDelPdf} numerados={Boolean(formato) && filas.some((f) => f.auto)} />
    </>
  );

  const lista = empezado && (
    <>
      <Seccion accion={{ texto: 'Agregar', onPress: agregarAMano }}>
        {hayFilas ? `${filas.length} fechas - ${porMateria.length} materias` : 'Fechas'}
      </Seccion>
      {!hayFilas && (
        <Tarjeta>
          <Text style={s.filaDetalle}>{texto === '' ? 'Cargá las fechas a mano con "Agregar".' : conFormato ? 'Todavía no hay fechas.' : 'No hay fechas todavía.'}</Text>
        </Tarjeta>
      )}
      {formato ? null : revision}
      {porMateria.map(([nombre, l], i) => {
        const nivel = nivelDe.get(nombre)?.nivel ?? null;
        const nuevoNivel = i === 0 || (nivelDe.get(porMateria[i - 1][0])?.nivel ?? null) !== nivel;
        return (
          <View key={nombre}>
            {nuevoNivel && <Text style={[s.etiqueta, { marginTop: i === 0 ? 0 : espacio.m, marginBottom: espacio.s }]}>{nivel == null ? 'Sin nivel' : nombreNivel(nivel)}</Text>}
            <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
              <Text style={[s.filaTitulo, { paddingTop: espacio.s }]}>{nombre}</Text>
              {l.map((f, j) => <FilaFecha key={f.clave} f={f} ultima={j === l.length - 1} onPress={() => setEditando(f)} />)}
            </Tarjeta>
          </View>
        );
      })}
    </>
  );

  return (
    <Pantalla>
      <BarraSuperior titulo={nuevo ? 'Subir horario de finales' : 'Horario de finales'} onVolver={volver} />
      <Columnas
        proporcion={1}
        izquierda={<>{datosGenerales}{formato ? revision : null}{acciones}</>}
        derecha={<>{lista}</>}
      />
      <HojaFormato
        visible={pegado != null}
        tipo="finales"
        inicial={pegado ?? ''}
        plantilla={plantilla('finales', { carrera: carrera?.nombre ?? null })}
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
      <HojaMateria escrito={eligiendo?.escrito ?? null} materias={materiasPorNivel} onElegir={(m) => eligiendo && resolverNombre(eligiendo, m)} onNoVa={() => { if (eligiendo) quitarNombre(eligiendo); setEligiendo(null); setCambios(true); }} onCerrar={() => setEligiendo(null)} />
      <CompararPdf
        visible={comparando}
        paginas={hojas?.paginas ?? null}
        total={hojas?.total ?? 0}
        progreso={progreso}
        error={errorHojas}
        filas={filas.filter((f) => f.materia).map((f) => ({ clave: f.clave, grupo: nivelDe.get(f.materia!)?.nivel != null ? nombreNivel(nivelDe.get(f.materia!)!.nivel!) : 'Sin nivel', titulo: f.materia!, detalle: detalleFecha(f), marcada: rarezas.some((r) => r.fila === f.clave) }))}
        resumen={comparacion?.estado === 'ok' ? (comparacion.distintas.size + faltanDelPdf.length ? `La app comparó sola: ${comparacion.iguales} coinciden, ${comparacion.distintas.size} no y ${faltanDelPdf.length} del PDF no están.` : 'La app comparó sola y todo coincide con el PDF.') : null}
        onFila={(k) => setEditando(filas.find((f) => f.clave === k) ?? null)}
        onReintentar={abrirComparacion}
        onCerrar={() => setComparando(false)}
      />
      <EditorFecha fila={editando} materias={materiasPorNivel} planes={opcionesPlan} vistas={vistas} onListo={aplicarEdicion} onCerrar={() => { completando.current = null; setEditando(null); }} />
      {lector.vista}
    </Pantalla>
  );
}

/** "1.er llamado - mié 25/11 - 14:00 h - Aula 12". */
const detalleFecha = (f: Fila) => [textoLlamado(f.llamado), fechaCorta(f.fecha), f.hora ? `${f.hora.slice(0, 5)} h` : '', f.aula ?? ''].filter(Boolean).join(' - ');

function FilaFecha({ f, ultima, onPress, mostrarOrigen }: { f: Fila; ultima: boolean; onPress: () => void; mostrarOrigen?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Editar ${f.materia ?? 'fecha'} ${textoLlamado(f.llamado)}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s + 2, borderBottomWidth: ultima ? 0 : 1, borderBottomColor: colores.linea, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaDetalle}>
          <Text style={{ color: colores.texto }}>{textoLlamado(f.llamado)}</Text>{detalleFecha(f).slice(textoLlamado(f.llamado).length)}
        </Text>
        {f.planes?.length || f.opuesto ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs, marginTop: 4 }}>
            {f.planes?.length ? <Insignia texto={textoPlanes(f.planes)} icono="school-outline" /> : null}
            {f.opuesto ? <Insignia texto="Semestre opuesto" icono="swap-horizontal-outline" color={colores.gris} fondo={fondos.grisFondo} /> : null}
          </View>
        ) : null}
        {mostrarOrigen && f.origen ? <Text style={[s.filaDetalle, { fontSize: 12, marginTop: 2 }]} numberOfLines={2}>"{f.origen}"</Text> : null}
      </View>
      <Ionicons name="create-outline" size={18} color={colores.textoSuave} />
    </Pressable>
  );
}

/** Hoja para corregir (o agregar) una fecha: materia, llamado, día, hora y aula. */
function EditorFecha({ fila, materias, planes, vistas, onListo, onCerrar }: { fila: Fila | null; materias: string[]; planes: number[]; vistas: PaginaVista[] | null; onListo: (f: Fila | null) => void; onCerrar: () => void }) {
  const [materia, setMateria] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [llamado, setLlamado] = useState(1);
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [aula, setAula] = useState('');
  const [suyos, setSuyos] = useState<number[]>([]);
  const [opuesto, setOpuesto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fila) return;
    setMateria(fila.materia);
    setBusca('');
    setLlamado(fila.llamado);
    setFecha(isoATexto(fila.fecha));
    setHora(fila.hora?.slice(0, 5) ?? '');
    setAula(fila.aula ?? '');
    setSuyos(fila.planes ?? []);
    setOpuesto(Boolean(fila.opuesto));
    setError(null);
  }, [fila]);

  const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const opciones = useMemo(() => {
    const q = sinTildes(busca.trim());
    return (q ? materias.filter((m) => sinTildes(m).includes(q)) : materias).slice(0, 12);
  }, [busca, materias]);

  const listo = () => {
    if (!fila) return;
    if (!materia) return setError('Elegí la materia.');
    const iso = textoAIso(fecha);
    if (!iso) return setError('Elegí la fecha.');
    onListo({ ...fila, materia, llamado, fecha: iso, hora: hora || null, aula: aula.trim() || null, planes: suyos, opuesto });
  };

  return (
    <Hoja visible={Boolean(fila)} titulo={fila?.materia ? 'Editar fecha' : 'Fecha de final'} onCerrar={onCerrar}>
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
          <Campo etiqueta="Buscar materia" value={busca} onChangeText={setBusca} placeholder="Ej.: orgánica" autoCapitalize="none" limpiable />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m, marginTop: -espacio.s }}>
            {opciones.map((m) => <Chip key={m} texto={m} onPress={() => setMateria(m)} />)}
            {!opciones.length && <Text style={s.filaDetalle}>No hay materias con ese nombre en la carrera.</Text>}
          </View>
        </>
      )}
      <Text style={s.etiqueta}>Llamado</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {[1, 2, 3, 4, 5].map((n) => <Chip key={n} texto={textoLlamado(n)} elegido={llamado === n} onPress={() => setLlamado(n)} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: espacio.m }}>
        <CampoFechaHora etiqueta="Fecha" modo="date" valor={fecha} onCambio={setFecha} estilo={{ flex: 3 }} />
        <CampoFechaHora etiqueta="Hora" modo="time" valor={hora} onCambio={setHora} opcional estilo={{ flex: 2 }} />
      </View>
      <Campo etiqueta="Aula (opcional)" value={aula} onChangeText={setAula} maxLength={60} placeholder="Ej.: Aula 12" />
      {planes.length > 1 ? (
        <>
          <Text style={s.etiqueta}>Plan</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
            {planes.map((p) => <Chip key={p} texto={`Plan ${p}`} elegido={suyos.includes(p)} onPress={() => setSuyos((v) => (v.includes(p) ? v.filter((x) => x !== p) : [...v, p].sort((a, b) => a - b)))} />)}
            <Chip texto="Todos" elegido={!suyos.length} onPress={() => setSuyos([])} />
          </View>
        </>
      ) : null}
      <View style={{ flexDirection: 'row', marginBottom: espacio.m }}>
        <Chip texto="Semestre opuesto" icono={opuesto ? 'checkmark' : undefined} elegido={opuesto} onPress={() => setOpuesto((v) => !v)} />
      </View>
      <Mensaje texto={error} />
      <Boton texto="Listo" icono="checkmark" onPress={listo} />
      {fila && (
        <Boton texto="Borrar esta fecha" variante="peligro" icono="trash-outline" onPress={() => onListo(null)} estilo={{ marginTop: espacio.m }} />
      )}
    </Hoja>
  );
}
