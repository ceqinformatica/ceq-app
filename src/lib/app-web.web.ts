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
 * Cuánto tapa el teclado del iPhone. La ventana no se achica cuando aparece: hay que comparar con lo que se ve.
 * Después de dejarle lugar, se lleva a la vista el campo donde se está escribiendo.
 */
export function useHuecoTeclado(): number {
  const [hueco, setHueco] = useState(0);
  useEffect(() => {
    const ver = window.visualViewport;
    if (!WEB_ESTUDIANTES || !ver) return;
    const medir = () => {
      // Con la página agrandada con dos dedos también se ve menos, y no es el teclado.
      const tapado = ver.scale > 1.05 ? 0 : Math.round(window.innerHeight - ver.height);
      setHueco(tapado > 120 && escribiendo() ? tapado : 0);
    };
    ver.addEventListener('resize', medir);
    return () => ver.removeEventListener('resize', medir);
  }, []);
  useEffect(() => {
    if (!hueco) return;
    const cuadro = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.activeElement?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(cuadro);
  }, [hueco]);
  return hueco;
}
