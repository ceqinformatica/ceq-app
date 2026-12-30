import { useEffect, useState } from 'react';
import type { Instalacion } from './app-web';
import { esIphone, navegadorDeOtraApp } from './navegador';
import { WEB_ESTUDIANTES } from './version-web';

const agente = typeof navigator === 'undefined' ? '' : navigator.userAgent;

/** Desde dónde se abrió: un iPhone, el ícono de la pantalla de inicio, o el navegador de otra app. */
export const INSTALACION: Instalacion = {
  iphone: WEB_ESTUDIANTES && esIphone(agente, navigator.maxTouchPoints),
  enInicio: WEB_ESTUDIANTES && ((navigator as { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches),
  dentroDe: WEB_ESTUDIANTES ? navegadorDeOtraApp(agente) : null,
};

/** Lo que la página necesita para portarse como una app: abrir sin internet y no quedar corrida al cerrar el teclado. */
export function prepararAppWeb(): () => void {
  if (!WEB_ESTUDIANTES) return () => {};
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register(`${(process.env.EXPO_PUBLIC_BASE_URL ?? '').replace(/\/$/, '')}/sw.js`).catch(() => {});
  }
  // Safari corre toda la página para mostrar el campo donde se escribe, y a veces no la devuelve a su lugar.
  const acomodar = () => setTimeout(() => { if (!escribiendo()) window.scrollTo(0, 0); }, 80);
  document.addEventListener('focusout', acomodar);
  return () => document.removeEventListener('focusout', acomodar);
}

/** El color de lo que queda por fuera de la app: la barra de estado del iPhone y lo que asoma al estirar la página. */
export function pintarBordes(color: string) {
  if (!WEB_ESTUDIANTES) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  document.documentElement.style.setProperty('--borde', color);
}

const escribiendo = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');

/**
 * Cuánto tapa el teclado del iPhone. La ventana no se achica cuando aparece: Safari corre la página para arriba hasta
 * que se ve el campo. Se la devuelve a su lugar (así la barra de arriba no desaparece) y se le deja libre abajo lo que
 * tapa el teclado. Si no se deja devolver, no hay nada que dejar libre: por eso se descuenta lo corrido.
 */
export function useHuecoTeclado(): number {
  const [hueco, setHueco] = useState(0);
  useEffect(() => {
    const ver = window.visualViewport;
    if (!WEB_ESTUDIANTES || !ver) return;
    let despues: ReturnType<typeof setTimeout> | undefined;
    const medir = () => {
      // Con la página agrandada con dos dedos también se ve menos, y no es el teclado.
      const teclado = ver.scale <= 1.05 && escribiendo() && window.innerHeight - ver.height > 120;
      const tapado = teclado ? Math.round(window.innerHeight - ver.height - ver.pageTop) : 0;
      setHueco(tapado > 0 ? tapado : 0);
      clearTimeout(despues);
      if (teclado && ver.pageTop > 0) despues = setTimeout(() => window.scrollTo(0, 0), 60);
    };
    ver.addEventListener('resize', medir);
    ver.addEventListener('scroll', medir);
    window.addEventListener('scroll', medir);
    return () => {
      clearTimeout(despues);
      ver.removeEventListener('resize', medir);
      ver.removeEventListener('scroll', medir);
      window.removeEventListener('scroll', medir);
    };
  }, []);
  // Con el lugar ya hecho, el campo donde se está escribiendo tiene que quedar a la vista.
  useEffect(() => {
    if (!hueco) return;
    const cuadro = requestAnimationFrame(() => document.activeElement?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(cuadro);
  }, [hueco]);
  return hueco;
}
