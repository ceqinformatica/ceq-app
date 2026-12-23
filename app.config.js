// Igual que app.json; solo agrega la dirección base cuando se arma la web para
// publicarla en una subcarpeta (EXPO_BASE_URL=/ceq-app, /ceq-app/vista).
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
