// Transición entre pantallas en Android: la nueva entra de costado y la de atrás acompaña un poco;
// al volver, lo mismo al revés. react-native-screens ya trae esa animación ("ios_from_right"), pero a
// 200 ms y con otra curva. Acá se escriben los mismos recursos en la app, que tienen prioridad sobre
// los de la librería, con la duración y la curva de src/lib/transiciones.ts (una prueba controla que coincidan).
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const DURACION = 350;
const CURVA = [0.2, 0, 0, 1];
/** Cuánto se corre la pantalla de atrás. */
const ATRAS = '-25%';

const curva = `<?xml version="1.0" encoding="utf-8"?>
<pathInterpolator xmlns:android="http://schemas.android.com/apk/res/android"
    android:controlX1="${CURVA[0]}" android:controlY1="${CURVA[1]}"
    android:controlX2="${CURVA[2]}" android:controlY2="${CURVA[3]}" />
`;
const deCostado = (desde, hasta) => `<?xml version="1.0" encoding="utf-8"?>
<translate xmlns:android="http://schemas.android.com/apk/res/android"
    android:duration="${DURACION}"
    android:interpolator="@anim/ceq_curva_pantalla"
    android:fromXDelta="${desde}" android:toXDelta="${hasta}" />
`;

const ARCHIVOS = {
  'ceq_curva_pantalla.xml': curva,
  'rns_ios_from_right_foreground_open.xml': deCostado('100%', '0%'),
  'rns_ios_from_right_background_open.xml': deCostado('0%', ATRAS),
  'rns_ios_from_right_background_close.xml': deCostado(ATRAS, '0%'),
  'rns_ios_from_right_foreground_close.xml': deCostado('0%', '100%'),
};

const conTransiciones = (config) =>
  withDangerousMod(config, ['android', async (c) => {
    const carpeta = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'anim');
    fs.mkdirSync(carpeta, { recursive: true });
    for (const [nombre, texto] of Object.entries(ARCHIVOS)) fs.writeFileSync(path.join(carpeta, nombre), texto);
    return c;
  }]);

module.exports = conTransiciones;
module.exports.DURACION = DURACION;
module.exports.CURVA = CURVA;
module.exports.ARCHIVOS = ARCHIVOS;
