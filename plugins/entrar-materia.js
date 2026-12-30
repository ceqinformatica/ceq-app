// Cómo se entra a una materia en Android: la pantalla aparece entera, con un fundido corto y una
// subida de unos pocos puntos; al volver, lo mismo al revés. La mueve el sistema y no JavaScript, así
// que no se traba aunque la pantalla todavía se esté armando.
// Es la animación "fade_from_bottom" de react-native-screens, más corta y con menos recorrido: los
// recursos de la app tienen prioridad sobre los de la librería con el mismo nombre. Los dos "quieto"
// son la pantalla de atrás, que tiene que durar lo mismo.
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const ENTRAR = 260;
const VOLVER = 180;
const xml = (cuerpo) => `<?xml version="1.0" encoding="utf-8"?>\n${cuerpo}\n`;
const A = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const curva = (x1, y1, x2, y2) => xml(`<pathInterpolator ${A} android:controlX1="${x1}" android:controlY1="${y1}" android:controlX2="${x2}" android:controlY2="${y2}" />`);
const quieto = (ms) => xml(`<alpha ${A} android:fromAlpha="1.0" android:toAlpha="1.0" android:duration="${ms}" />`);

const ARCHIVOS = {
  'ceq_curva_entrar.xml': curva(0.05, 0.7, 0.1, 1),
  'ceq_curva_volver.xml': curva(0.3, 0, 0.8, 0.15),
  'rns_fade_from_bottom.xml': xml(`<set ${A} android:shareInterpolator="false">
    <alpha android:fromAlpha="0.0" android:toAlpha="1.0" android:interpolator="@android:interpolator/linear" android:duration="130" />
    <translate android:fromYDelta="4%" android:toYDelta="0" android:interpolator="@anim/ceq_curva_entrar" android:duration="${ENTRAR}" />
</set>`),
  'rns_no_animation_350.xml': quieto(ENTRAR),
  'rns_fade_to_bottom.xml': xml(`<set ${A} android:shareInterpolator="false">
    <alpha android:fromAlpha="1.0" android:toAlpha="0.0" android:interpolator="@android:interpolator/linear" android:startOffset="50" android:duration="130" />
    <translate android:fromYDelta="0" android:toYDelta="4%" android:interpolator="@anim/ceq_curva_volver" android:duration="${VOLVER}" />
</set>`),
  'rns_no_animation_250.xml': quieto(VOLVER),
};

module.exports = (config) => withDangerousMod(config, ['android', async (c) => {
  const carpeta = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'anim');
  fs.mkdirSync(carpeta, { recursive: true });
  for (const [nombre, texto] of Object.entries(ARCHIVOS)) fs.writeFileSync(path.join(carpeta, nombre), texto);
  return c;
}]);
module.exports.ENTRAR = ENTRAR;
module.exports.VOLVER = VOLVER;
module.exports.ARCHIVOS = ARCHIVOS;
