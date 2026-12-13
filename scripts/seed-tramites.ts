/**
 * Pasa a la base los trámites nuevos de src/datos/guia-tramites-fcq.ts con
 * una migración nueva. Uso: node scripts/seed-tramites.ts AAAAMMDDhhmmss_descripcion
 */
// @ts-ignore: script de Node sin tipos
import { escribirMigracionNueva } from './control-migraciones.mjs';
import { GUIA_TRAMITES_FCQ } from '../src/datos/guia-tramites-fcq.ts';
import { sqlSemilla } from '../src/lib/tramites.ts';

// La migración 20261122190000_guia_tramites ya se aplicó y tiene la guarda: no
// se reescribe. Los trámites nuevos de la guía van en una migración nueva
// (solo agrega los que faltan; lo editado en el panel no se pisa).
const nombre = process.argv[2];
if (!nombre) {
  console.error('Uso: node scripts/seed-tramites.ts AAAAMMDDhhmmss_descripcion');
  console.error('Escribe una migración NUEVA que agrega los trámites de la guía que todavía no están en la base.');
  process.exit(1);
}
const sql = `-- Agrega a la tabla tramites los trámites de src/datos/guia-tramites-fcq.ts que
-- todavía no están (por clave). No pisa lo editado en el panel.
-- GENERADO por scripts/seed-tramites.ts.
${sqlSemilla(GUIA_TRAMITES_FCQ)}
`;
const ruta = escribirMigracionNueva(nombre, sql);
console.log(`Listo: ${GUIA_TRAMITES_FCQ.length} trámites en ${ruta}`);
