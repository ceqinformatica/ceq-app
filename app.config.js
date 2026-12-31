// Igual que app.json, con tres agregados:
// - La dirección base cuando se arma la web para publicarla en una subcarpeta
//   (EXPO_BASE_URL=/ceq-app, /ceq-app/vista).
// - El número de compilación en la versión visible: 0.1.0 pasa a 0.1.286 en la
//   corrida 286 de "Compilar APK", que es quien define EXPO_PUBLIC_COMPILACION
//   ("286-<commit>"). Sin ella (desarrollo, web, pruebas) queda la de app.json.
//   Es solo lo que se lee: para actualizar, Android mira el versionCode, que
//   sube EAS por su cuenta, y la firma.
// - En la versión web para estudiantes, las pantallas van en el archivo principal
//   y no una por archivo, que es lo que hace Expo en la web: así, la primera vez
//   que se abre cada una entra con su contenido puesto y no queda vacía mientras llega.
const conCorrida = (version, compilacion) => {
  const corrida = /^(\d+)-[0-9a-f]{7,40}$/i.exec((compilacion ?? '').trim())?.[1];
  return corrida ? version.replace(/^(\d+\.\d+)\.\d+$/, `$1.${corrida}`) : version;
};

const conPantallasAdentro = (plugins) => (process.env.EXPO_PUBLIC_WEB === 'estudiantes'
  ? plugins.map((p) => (p === 'expo-router' ? ['expo-router', { asyncRoutes: { web: false } }] : p))
  : plugins);

module.exports = ({ config }) => ({
  ...config,
  version: conCorrida(config.version, process.env.EXPO_PUBLIC_COMPILACION),
  plugins: conPantallasAdentro(config.plugins),
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
