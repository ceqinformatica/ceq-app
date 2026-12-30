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

/**
 * Lo que la página necesita para portarse como una app: abrir sin internet y ocupar justo lo que se ve.
 *
 * Con el teclado abierto, el iPhone no achica la ventana: corre lo que se ve, la barra de arriba desaparece y a veces
 * no vuelve al cerrarlo. Por eso la app (`#root`) sigue siempre a la parte visible.
 */
export function prepararAppWeb(): () => void {
  if (!WEB_ESTUDIANTES) return () => {};
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register(`${(process.env.EXPO_PUBLIC_BASE_URL ?? '').replace(/\/$/, '')}/sw.js`).catch(() => {});
  }
  const ver = window.visualViewport;
  const app = document.getElementById('root');
  if (!ver || !app) return () => {};
  const seguir = () => {
    // Con la página agrandada con dos dedos también se ve menos, y no es el teclado.
    if (ver.scale > 1.05) return;
    app.style.height = `${ver.height}px`;
    app.style.top = escribiendo() ? `${Math.max(0, ver.pageTop)}px` : '0px';
    if (!escribiendo() && window.scrollY > 0) window.scrollTo(0, 0);
  };
  // Al cerrar el teclado la página puede quedar corrida; se la devuelve cuando ya se sabe que no se pasó a otro campo.
  const acomodar = () => { for (const espera of [80, 500]) setTimeout(seguir, espera); };
  ver.addEventListener('resize', seguir);
  ver.addEventListener('scroll', seguir);
  window.addEventListener('scroll', seguir);
  document.addEventListener('focusout', acomodar);
  return () => {
    ver.removeEventListener('resize', seguir);
    ver.removeEventListener('scroll', seguir);
    window.removeEventListener('scroll', seguir);
    document.removeEventListener('focusout', acomodar);
  };
}

/** El color de lo que queda por fuera de la app: la barra de estado del iPhone y lo que asoma al estirar la página. */
export function pintarBordes(color: string) {
  if (!WEB_ESTUDIANTES) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  document.documentElement.style.setProperty('--borde', color);
}

const escribiendo = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');

/** Cuánto tapa el teclado de una hoja o un cartel: van por encima de la app y no la siguen (ver `prepararAppWeb`). */
export function useHuecoTeclado(): number {
  const [hueco, setHueco] = useState(0);
  useEffect(() => {
    const ver = window.visualViewport;
    if (!WEB_ESTUDIANTES || !ver) return;
    const medir = () => {
      const tapado = Math.round(window.innerHeight - ver.height - ver.offsetTop);
      setHueco(ver.scale <= 1.05 && tapado > 60 && escribiendo() ? tapado : 0);
    };
    ver.addEventListener('resize', medir);
    ver.addEventListener('scroll', medir);
    return () => {
      ver.removeEventListener('resize', medir);
      ver.removeEventListener('scroll', medir);
    };
  }, []);
  useEffect(() => {
    if (!hueco) return;
    const cuadro = requestAnimationFrame(() => document.activeElement?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(cuadro);
  }, [hueco]);
  return hueco;
}
