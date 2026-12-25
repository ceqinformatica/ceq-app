/**
 * Versión que se muestra en Perfil y en el asunto del correo de soporte
 * (B8, auditoría externa: todos los APK decían "0.1.0" y no se podían
 * distinguir). La compilación la pone el flujo de GitHub al armar el APK:
 * EXPO_PUBLIC_COMPILACION = "<número de corrida>-<commit>". Sin ella (en
 * desarrollo o en la web), queda solo la versión.
 *
 * Desde la corrida 286 la versión ya trae ese número (0.1.286, ver
 * app.config.js): ahí no se repite y se agrega solo el commit.
 *
 * "compilación N" es el número de corrida de GitHub Actions (el que se ve en
 * la pestaña Actions), no el versionCode de Android: ese lo sube EAS aparte.
 */
export function textoVersion(version: string | null | undefined, compilacion: string | null | undefined): string {
  const v = (version ?? '').trim();
  const m = /^(\d+)-([0-9a-f]{7,40})$/i.exec((compilacion ?? '').trim());
  if (!m) return v;
  if (v.endsWith(`.${m[1]}`)) return `${v} (${m[2].slice(0, 7).toLowerCase()})`;
  const detalle = `compilación ${m[1]} (${m[2].slice(0, 7).toLowerCase()})`;
  return v ? `${v} - ${detalle}` : detalle;
}
