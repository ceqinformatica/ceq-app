// La pantalla de carga que pinta Android antes de que la app corra, en claro y en oscuro.
// Los dos temas y las imágenes se eligen desde modules/tema-al-abrir, según lo que la persona puso en Perfil y no
// según el celular. El claro es el de siempre (expo-splash-screen, en app.json): es el que sale recién instalada.
// Va antes que expo-splash-screen en app.json: los plugins se aplican del último al primero, y este completa lo de aquel.
const { withAndroidStyles, withDangerousMod, withMainActivity } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

/** La franja del modo oscuro (src/tema.ts), como el celeste del claro es la franja del claro. Una prueba controla que coincidan. */
const FONDO_OSCURO = '#112C40';
const LOGO_OSCURO = '#FFFFFF';

const xml = (cuerpo) => `<?xml version="1.0" encoding="utf-8"?>\n${cuerpo}\n`;
const A = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const blanco = xml(`<bitmap ${A} android:gravity="center" android:src="@drawable/splashscreen_logo" android:tint="${LOGO_OSCURO}" />`);
const normal = xml(`<bitmap ${A} android:gravity="center" android:src="@drawable/splashscreen_logo" />`);
const carga = (color, logo) => xml(`<layer-list ${A}>
    <item android:drawable="@color/${color}" />
    <item android:drawable="@drawable/${logo}" />
</layer-list>`);

const ARCHIVOS = {
  'drawable/splashscreen_logo_oscuro.xml': blanco,
  'drawable/splashscreen_logo_sistema.xml': normal,
  'drawable-night/splashscreen_logo_sistema.xml': blanco,
  // Android 11 o menos: el fondo de la ventana hasta que la app dibuja.
  'drawable/splashscreen_logo_claro.xml': normal,
  'drawable/carga_clara.xml': carga('splashscreen_background', 'splashscreen_logo_claro'),
  'drawable/carga_oscura.xml': carga('carga_fondo_oscuro', 'splashscreen_logo_oscuro'),
  'drawable/carga_sistema.xml': carga('carga_fondo_sistema', 'splashscreen_logo_sistema'),
  'values/tema_al_abrir.xml': xml(`<resources>
    <color name="carga_fondo_oscuro">${FONDO_OSCURO}</color>
    <color name="carga_fondo_sistema">@color/splashscreen_background</color>
    <bool name="sin_imagen_del_sistema">true</bool>
    <style name="Theme.App.SplashScreen.Oscuro" parent="Theme.App.SplashScreen">
        <item name="windowSplashScreenBackground">@color/carga_fondo_oscuro</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splashscreen_logo_oscuro</item>
    </style>
    <style name="Theme.App.SplashScreen.Sistema" parent="Theme.App.SplashScreen">
        <item name="windowSplashScreenBackground">@color/carga_fondo_sistema</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splashscreen_logo_sistema</item>
    </style>
</resources>`),
  'values-night/tema_al_abrir.xml': xml(`<resources>
    <color name="carga_fondo_sistema">${FONDO_OSCURO}</color>
</resources>`),
  'values-v31/tema_al_abrir.xml': xml(`<resources>
    <bool name="sin_imagen_del_sistema">false</bool>
</resources>`),
};

const conArchivos = (config) => withDangerousMod(config, ['android', async (c) => {
  const res = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
  for (const [nombre, texto] of Object.entries(ARCHIVOS)) {
    fs.mkdirSync(path.dirname(path.join(res, nombre)), { recursive: true });
    fs.writeFileSync(path.join(res, nombre), texto);
  }
  return c;
}]);

const conEstilo = (config) => withAndroidStyles(config, (c) => {
  const tema = c.modResults.resources.style?.find((s) => s.$.name === 'Theme.App.SplashScreen');
  if (!tema) throw new Error('tema-al-abrir: falta Theme.App.SplashScreen. Este plugin va antes que expo-splash-screen en app.json.');
  tema.item = [...(tema.item ?? []).filter((i) => i.$.name !== 'android:windowDisablePreview'), { $: { name: 'android:windowDisablePreview' }, _: '@bool/sin_imagen_del_sistema' }];
  return c;
});

const REGISTRO = /^( *)SplashScreenManager\.registerOnActivity\(this\)$/m;
/** En Android 11 o menos la pone la app. Ver modules/tema-al-abrir. */
function completarActividad(texto) {
  if (texto.includes('PrimeraImagen.ponerla')) return texto;
  if (!REGISTRO.test(texto)) throw new Error('tema-al-abrir: MainActivity no registra la pantalla de carga. Este plugin va antes que expo-splash-screen en app.json.');
  return texto.replace(REGISTRO, (_, s) => [
    `${s}if (android.os.Build.VERSION.SDK_INT >= 31) SplashScreenManager.registerOnActivity(this)`,
    `${s}else expo.modules.temaalabrir.PrimeraImagen.ponerla(this)`,
  ].join('\n'));
}

const conActividad = (config) => withMainActivity(config, (c) => {
  c.modResults.contents = completarActividad(c.modResults.contents);
  return c;
});

module.exports = (config) => conActividad(conEstilo(conArchivos(config)));
module.exports.ARCHIVOS = ARCHIVOS;
module.exports.FONDO_OSCURO = FONDO_OSCURO;
module.exports.completarActividad = completarActividad;
