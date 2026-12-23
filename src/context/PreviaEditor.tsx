import { router, usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ES_PREVIA } from '../lib/es-previa';
import { esMensajeAPrevia, ORIGEN_MENSAJE, type MensajeDePrevia } from '../lib/editor-previa';
import { fijarTextos } from '../lib/textos-app';
import { useRecorrido } from './RecorridoProvider';
import { useTema } from './TemaProvider';

const VersionCtx = createContext(0);

/** Sube cada vez que el editor manda un borrador nuevo: la navegación se vuelve a dibujar con los textos nuevos. */
export const useVersionPrevia = () => useContext(VersionCtx);

type SinOrigen<T> = T extends unknown ? Omit<T, 'origen'> : never;
function avisar(m: SinOrigen<MensajeDePrevia>) {
  try {
    window.parent.postMessage({ origen: ORIGEN_MENSAJE, ...m }, window.location.origin);
  } catch {
    // Sin ventana madre: nada que avisar.
  }
}

/**
 * Solo dentro del editor web: recibe el borrador (textos, funciones, recorrido),
 * el tema y la pantalla que pide el editor, y avisa qué se toca. Fuera del
 * editor no hace nada y deja pasar a los hijos tal cual.
 */
export function PreviaEditor({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  // Estable: si cambiara en cada dibujo, el receptor se volvería a armar y avisaría "listo" una y otra vez.
  const alBorrador = useCallback(() => setVersion((v) => v + 1), []);
  if (!ES_PREVIA) return <>{children}</>;
  return (
    <VersionCtx.Provider value={version}>
      <Receptor alBorrador={alBorrador} />
      {children}
    </VersionCtx.Provider>
  );
}

function Receptor({ alBorrador }: { alBorrador: () => void }) {
  const { cambiarPreferencia } = useTema();
  const { previsualizar, paso, activo } = useRecorrido();
  const ruta = usePathname();
  const rutaRef = useRef(ruta);
  rutaRef.current = ruta;
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    const alMensaje = (e: MessageEvent) => {
      if (e.source !== window.parent || e.origin !== window.location.origin || !esMensajeAPrevia(e.data)) return;
      const m = e.data;
      if (m.tipo === 'borrador') {
        fijarTextos(m.filas);
        alBorrador();
      } else if (m.tipo === 'ir') {
        try {
          router.navigate(m.ruta as never);
        } catch {
          // La navegación todavía no está lista.
        }
      } else if (m.tipo === 'tema') cambiarPreferencia(m.oscuro ? 'oscuro' : 'claro');
      else if (m.tipo === 'recorrido') previsualizar(m.paso);
      else if (m.tipo === 'editar') setEditando(m.activo);
    };
    window.addEventListener('message', alMensaje);
    return () => window.removeEventListener('message', alMensaje);
  }, [alBorrador, cambiarPreferencia, previsualizar]);

  // Un solo "listo" por carga de la vista previa.
  useEffect(() => avisar({ tipo: 'listo' }), []);

  useEffect(() => avisar({ tipo: 'ruta', ruta }), [ruta]);
  useEffect(() => avisar({ tipo: 'paso', paso: activo ? paso : null }), [activo, paso]);

  useEffect(() => {
    if (!editando) return;
    return montarSelector((texto) => avisar({ tipo: 'toque', texto, ruta: rutaRef.current }));
  }, [editando]);
  return null;
}

/**
 * Capa transparente sobre la app de ejemplo: resalta el texto bajo el cursor y
 * al tocar avisa cuál es (sin que la app reaccione al toque). Devuelve cómo quitarla.
 */
function montarSelector(alTocar: (texto: string) => void): () => void {
  const capa = document.createElement('div');
  capa.setAttribute('data-ceq-selector', '');
  capa.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:pointer;background:transparent;touch-action:none';
  const caja = document.createElement('div');
  caja.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #299DE1;background:rgba(41,157,225,.14);border-radius:6px;display:none';
  document.body.append(capa, caja);

  const textoEn = (x: number, y: number): HTMLElement | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === capa || el === caja || !(el instanceof HTMLElement)) continue;
      const t = el.innerText?.trim();
      if (t && t.length <= 600) return el;
    }
    return null;
  };
  const alMover = (e: PointerEvent) => {
    const el = textoEn(e.clientX, e.clientY);
    if (!el) {
      caja.style.display = 'none';
      return;
    }
    const r = el.getBoundingClientRect();
    Object.assign(caja.style, { display: 'block', left: `${r.left - 3}px`, top: `${r.top - 3}px`, width: `${r.width + 6}px`, height: `${r.height + 6}px` });
  };
  const alHacerClic = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const el = textoEn(e.clientX, e.clientY);
    if (el) alTocar(el.innerText.trim());
  };
  capa.addEventListener('pointermove', alMover);
  capa.addEventListener('click', alHacerClic);
  return () => {
    capa.removeEventListener('pointermove', alMover);
    capa.removeEventListener('click', alHacerClic);
    capa.remove();
    caja.remove();
  };
}
