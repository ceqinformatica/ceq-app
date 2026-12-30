/**
 * Asistente de reglamentos. Los estudiantes preguntan a la función de Supabase
 * "preguntar-reglamento" (la clave de la IA vive allá, nunca en la app). El panel
 * lee y edita los documentos con los que responde y sus ajustes (RLS: solo admin).
 */
import { lanzar } from '../lib/errores';
import type { TurnoCharla } from '../lib/curie-charla';
import { conLimite } from '../lib/reintento';
import { leerRespuesta, type AjustesAsistenteNuevos, type DocumentoNuevo, type RespuestaAsistente } from '../lib/asistente';
import { conCuenta, supabase } from '../lib/supabase';
import type { AsistenteAjustesDb, AsistenteDocumentoDb } from '../lib/tipos-db';
import { esperar, MODO_DEMO } from './demo';
import type { Cuenta } from '../lib/cuenta-abierta';

/** `charla`: carrera y plan de la persona (por nombre) y los últimos mensajes de la conversación, para entender la pregunta. Sus materias y sus notas no se mandan a la IA: lo que pregunta de su carrera se contesta en el celular (curie-entender.ts). */
export async function preguntarAlAsistente(pregunta: string, charla?: { perfil?: string | null; historial?: TurnoCharla[] }): Promise<RespuestaAsistente> {
  if (MODO_DEMO) {
    await esperar(600);
    // Solo en la demo: una pregunta sobre cambio de plan se contesta sin IA, para ver cómo se muestran los textos citados.
    if (/plan|convalid|homolog/i.test(pregunta)) {
      return {
        estado: 'ok', modo: 'extractos', respuesta: null,
        fuentes: [
          { n: 1, titulo: 'Materias homologables 2008 a 2018', url: 'https://www.qui.una.py/', texto: 'Quien cambia de plan puede solicitar la homologación de las materias aprobadas que figuran como equivalentes en la tabla oficial. La solicitud se presenta en Secretaría Académica con el extracto de calificaciones y se resuelve por Dirección Académica. Las materias sin equivalencia deben cursarse en el plan nuevo.' },
          { n: 2, titulo: 'Régimen Académico FCQ (Res. CSU 0108-00-2024)', url: null, texto: 'Las equivalencias se otorgan por contenido y carga horaria, con nota mínima de aprobación.' },
        ],
      };
    }
    // En la demo no hay IA: se elige una respuesta de ejemplo según el tema, y si no hay ninguna se dice que es una demostración
    // (antes contestaba siempre lo mismo, y parecía que Curie no entendía la pregunta).
    const reglas = [
      { tema: /\bfinal(es)?\b|\bfirma\b|habilit/i, respuesta: 'Para tener derecho a examen final necesitás el promedio mínimo en los parciales y la asistencia exigida a las clases teóricas y prácticas [1].', titulo: 'Régimen Académico FCQ (Res. CSU 0108-00-2024)', texto: 'Habilitación a examen final ("firma") — Art. 43. Promedio mínimo en parciales y asistencia a clases teóricas y prácticas.' },
      { tema: /falt|ausen|parcial/i, respuesta: 'Podés faltar a un parcial teórico sin justificar y regularizarlo con un examen en el 1.er o 2.º periodo de finales [1].', titulo: 'Régimen Académico FCQ (Res. CSU 0108-00-2024)', texto: 'Parciales — Art. 35, 40, 41. Puede faltar a 1 parcial teórico sin justificar y rinde "regularización".' },
    ];
    const r = reglas.find((x) => x.tema.test(pregunta));
    if (r) return { estado: 'ok', modo: 'ia', respuesta: r.respuesta, fuentes: [{ n: 1, titulo: r.titulo, url: 'https://www.qui.una.py/', texto: r.texto }] };
    return { estado: 'ok', modo: 'extractos', respuesta: null, fuentes: [{ n: 1, titulo: 'Modo demostración', url: null, texto: 'Esta es una versión de demostración: Curie no consulta los reglamentos reales ni usa inteligencia artificial. Probá con una pregunta sobre faltas, parciales o el examen final, o con una sobre cambio de plan u homologación.' }] };
  }
  const { data, error } = await conLimite(supabase.functions.invoke('preguntar-reglamento', { body: { pregunta, ...(charla?.perfil ? { perfil: charla.perfil } : {}), ...(charla?.historial?.length ? { historial: charla.historial } : {}) } }), 45000);
  if (error) {
    // Un 400 trae el motivo en el cuerpo (pregunta muy corta o larga).
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response && ctx.status === 400) {
      const cuerpo = (await ctx.json().catch(() => null)) as { mensaje?: unknown } | null;
      if (typeof cuerpo?.mensaje === 'string') throw new Error(cuerpo.mensaje);
    }
    lanzar(error);
  }
  const r = leerRespuesta(data, pregunta);
  if (!r) throw new Error('No pudimos leer la respuesta. Actualizá la app y probá de nuevo.');
  return r;
}

/** Aviso del panel y si está encendido (lo lee cualquier cuenta con sesión). */
export async function cargarAjustesAsistente(): Promise<AsistenteAjustesDb | null> {
  if (MODO_DEMO) return { id: true, activo: true, limite_usuario: 15, limite_total: 500, aviso: null, actualizado_en: new Date().toISOString() };
  const { data, error } = await supabase.from('asistente_ajustes').select('*').eq('id', true).maybeSingle();
  lanzar(error);
  return data;
}

export async function guardarAjustesAsistente(miCuenta: Cuenta, a: AjustesAsistenteNuevos) {
  if (MODO_DEMO) return esperar();
  const { error } = await conCuenta(miCuenta).from('asistente_ajustes').update(a).eq('id', true);
  lanzar(error);
}

export type ResumenAsistente = { hoy: number; semana: number; documentos: number; fragmentos: number };

export async function cargarResumenAsistente(): Promise<ResumenAsistente | null> {
  if (MODO_DEMO) return { hoy: 12, semana: 80, documentos: 1, fragmentos: 6 };
  const { data, error } = await supabase.rpc('asistente_resumen');
  lanzar(error);
  const d = data as Partial<ResumenAsistente> | null;
  return d ? { hoy: d.hoy ?? 0, semana: d.semana ?? 0, documentos: d.documentos ?? 0, fragmentos: d.fragmentos ?? 0 } : null;
}

let demoDocs: AsistenteDocumentoDb[] = [];

/** Panel: todos los documentos, también los ocultos (sin el texto: pesa mucho). */
export type ResumenDocumento = Omit<AsistenteDocumentoDb, 'texto'>;

export async function cargarDocumentosAsistente(): Promise<ResumenDocumento[]> {
  if (MODO_DEMO) {
    await esperar();
    return demoDocs.map(({ texto: _texto, ...d }) => d);
  }
  const { data, error } = await supabase
    .from('asistente_documentos')
    .select('id, clave, titulo, categoria, fuente_url, publicado, orden, updated_at')
    .order('orden')
    .order('titulo');
  lanzar(error);
  return data ?? [];
}

export async function cargarDocumentoAsistente(id: string): Promise<AsistenteDocumentoDb | null> {
  if (MODO_DEMO) return demoDocs.find((d) => d.id === id) ?? null;
  const { data, error } = await supabase.from('asistente_documentos').select('*').eq('id', id).maybeSingle();
  lanzar(error);
  return data;
}

export async function guardarDocumentoAsistente(miCuenta: Cuenta, id: string | null, doc: DocumentoNuevo, publicado: boolean): Promise<string> {
  if (MODO_DEMO) {
    await esperar();
    const ahora = new Date().toISOString();
    if (id) {
      demoDocs = demoDocs.map((d) => (d.id === id ? { ...d, ...doc, publicado, updated_at: ahora } : d));
      return id;
    }
    const nuevo: AsistenteDocumentoDb = { ...doc, id: `d${demoDocs.length + 1}`, clave: null, publicado, orden: (demoDocs.length + 1) * 10, updated_at: ahora };
    demoDocs.push(nuevo);
    return nuevo.id;
  }
  if (id) {
    const { error } = await conCuenta(miCuenta).from('asistente_documentos').update({ ...doc, publicado }).eq('id', id);
    lanzar(error);
    return id;
  }
  const { data: ultimo } = await supabase.from('asistente_documentos').select('orden').order('orden', { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await conCuenta(miCuenta)
    .from('asistente_documentos')
    .insert({ ...doc, publicado, orden: (ultimo?.orden ?? 0) + 10 })
    .select('id')
    .single();
  lanzar(error);
  return data!.id;
}

export async function borrarDocumentoAsistente(miCuenta: Cuenta, id: string) {
  if (MODO_DEMO) {
    demoDocs = demoDocs.filter((d) => d.id !== id);
    return;
  }
  const { error } = await conCuenta(miCuenta).from('asistente_documentos').delete().eq('id', id);
  lanzar(error);
}
