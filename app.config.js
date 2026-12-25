// Igual que app.json, con dos agregados:
// - La dirección base cuando se arma la web para publicarla en una subcarpeta
//   (EXPO_BASE_URL=/ceq-app, /ceq-app/vista).
// - El número de compilación en la versión visible: 0.1.0 pasa a 0.1.286 en la
//   corrida 286 de "Compilar APK", que es quien define EXPO_PUBLIC_COMPILACION
//   ("286-<commit>"). Sin ella (desarrollo, web, pruebas) queda la de app.json.
//   Es solo lo que se lee: para actualizar, Android mira el versionCode, que
//   sube EAS por su cuenta, y la firma.
const conCorrida = (version, compilacion) => {
  const corrida = /^(\d+)-[0-9a-f]{7,40}$/i.exec((compilacion ?? '').trim())?.[1];
  return corrida ? version.replace(/^(\d+\.\d+)\.\d+$/, `$1.${corrida}`) : version;
};

module.exports = ({ config }) => ({
  ...config,
  version: conCorrida(config.version, process.env.EXPO_PUBLIC_COMPILACION),
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
