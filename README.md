# Portal FCQ

App del Centro de Estudiantes de la FCQ para la vida académica: malla con
prerrequisitos, calculadora de firma, progreso de carrera, agenda y módulos del
CEQ. Es un proyecto independiente: no se conecta con los sistemas de reservas
ni de guardias.

- **App:** Expo (React Native) con TypeScript y Expo Router.
- **Servidor:** un proyecto propio de Supabase (base de datos, login, archivos y funciones).
- **Arquitectura completa:** ver el documento "Arquitectura app CEQ".

## Estado

App en uso con estudiantes. Incluye: login con Google o correo, PIN y huella o
rostro, malla con prerrequisitos y progreso, **Firma** (parciales, recuperatorio
y regularización, con su promedio), **Finales** (llamados, historial, fechas
oficiales), importación del extracto EALU, agenda y horario (con imagen para
compartir), calendario académico, guía de trámites, carnet de socio con QR,
avisos, encuestas, modo claro y oscuro, uso sin internet con caché, y recorrido
de bienvenida. El panel de **administración** (`src/app/admin/`) maneja avisos y
notificaciones push, socios y carnets, estudiantes y roles, carreras, planes,
materias, reglamento, calendario, horarios y trámites.

Notas de diseño:
- Las pestañas son Inicio, Mi carrera, Firma, Agenda y Más (la ruta sigue siendo `/ceq`). **Firma** lista las materias en curso con sus parciales y el avance de la firma.
- Hay tres roles: `estudiante`, `validador` (solo verifica carnets) y `admin`.
- La app instalada es para Android. En el navegador hay **dos webs distintas**, en
  direcciones de distinto origen, que se arman del mismo código:
  - **El editor del administrador** (`/admin/editor`, ver
    `.github/workflows/publicar-editor.yml`): no abre nada de la app de estudiantes
    y quien no sea admin ve un aviso. La sesión queda en `localStorage` sin cifrar,
    por eso exige un admin original y la base vuelve a controlarlo.
  - **La versión para estudiantes**, pensada para el iPhone (ver "Versión web para
    estudiantes" más abajo): la app con la cuenta de cada uno, sin el panel.
- Todos los perfiles de EAS (`eas.json`) apuntan al mismo proyecto de Supabase;
  no hay un entorno de pruebas separado.

## Estructura

```
src/app/          pantallas (Expo Router)
  (tabs)/         Inicio, Mi carrera, Firma, Agenda, CEQ
  admin/          panel de administración (solo rol admin)
  materia/        ficha de cada materia (estado, parciales, finales)
  login.tsx       entrar con Google o correo
  onboarding.tsx  alta por partes: datos, carrera y plan, otra carrera
  perfil.tsx      datos, cambiar carrera, huella, cerrar sesión
src/components/   sistema de diseño (ui, gráficos, carnet, malla) y bloqueo
src/datos/        lectura y escritura en Supabase para las pantallas, y modo demo
src/context/      sesión, perfil y bloqueo biométrico
src/lib/          Supabase, login, biometría, cálculo de firma y progreso
supabase/migrations/  tablas, seguridad por fila y funciones
```

## Puesta en marcha

### 1. Supabase (proyecto nuevo, separado de reservas)

1. Crear un proyecto en [supabase.com](https://supabase.com) llamado `ceq-app`.
2. En **SQL Editor**, pegar y ejecutar **todos** los archivos de `supabase/migrations/`,
   uno por uno y en orden de nombre (el número del principio es la fecha). Después,
   `supabase/seed_fcq.sql` carga las carreras, planes y materias de la FCQ.
   - Una migración se corre **una sola vez**. Cada archivo empieza con una guarda:
     si ya se aplicaron migraciones más nuevas, se niega a correr, porque pisaría
     reglas posteriores. Para cambiar algo, se hace una migración nueva.
   - Las migraciones nuevas se aplican en el proyecto real en orden de nombre; la
     tabla `migraciones_aplicadas` anota cuáles ya están.
   - El seed solo agrega lo que falta y, con el catálogo ya cargado, se frena: lo
     editado desde el panel no se pisa (ver `supabase/datos-fcq/README.md`).
   - Para pasar a la base trámites o fechas del calendario nuevos de
     `src/datos/`, se genera una migración nueva:
     `node scripts/seed-tramites.ts AAAAMMDDhhmmss_descripcion` o
     `node scripts/seed-calendario.ts AAAAMMDDhhmmss_descripcion`.
3. Copiar `.env.example` a `.env` y completar la URL y la clave `anon` (Project Settings > API).
4. Después de entrar por primera vez a la app, nombrarse admin desde el SQL Editor:
   ```sql
   update perfiles set rol = 'admin' where id = (select id from auth.users where email = 'tu-correo@gmail.com');
   ```

### 2. Entrar con Google

1. En [Google Cloud Console](https://console.cloud.google.com), crear un proyecto del CEQ.
2. Configurar la pantalla de consentimiento (tipo externo, nombre "CEQ").
3. Crear credenciales **ID de cliente de OAuth** de tipo **Aplicación web**.
   En "URI de redireccionamiento autorizados" poner la que muestra Supabase en
   Authentication > Sign In / Providers > Google (termina en `/auth/v1/callback`).
4. En Supabase, activar el proveedor Google y pegar el ID y el secreto del cliente.
5. En Supabase, Authentication > URL Configuration > Redirect URLs, agregar:
   - `ceqapp://auth/callback` (la app instalada)
   - `exp://**` (solo para probar con Expo en desarrollo; sacarla antes de
     repartir la app a todos los estudiantes)

### Ver la interfaz sin Supabase (modo demostración)

```bash
EXPO_PUBLIC_DEMO=1 npx expo start
```

Arranca con una sesión y datos de ejemplo guardados en memoria (malla, firma,
agenda, carnet y avisos inventados) para revisar el diseño. Nunca se usa en
las compilaciones de EAS.

### 3. Correr la app

```bash
npm install
npm start          # abre Expo; escanear el QR con un build de desarrollo
npm test           # pruebas del cálculo de firma y progreso
npm run typecheck  # revisión de tipos
```

Cada PR corre además el workflow **Verificar** en GitHub: tipos, pruebas de
la lógica y pruebas de seguridad de la base (`supabase/tests/politicas.sql`),
que arma la base desde cero en un Postgres temporal y comprueba que ningún
estudiante pueda ver ni cambiar datos de otro.

La huella y Google necesitan un build de desarrollo (no Expo Go):

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```

### 4. Generar el APK para repartir

```bash
npx eas-cli@latest build --profile preview --platform android
```

EAS devuelve un enlace para descargar el APK. Para Play Store se usa
`--profile production` (genera un .aab). Para Samsung Galaxy Store y Huawei
AppGallery, que piden APK, se usa `--profile tiendas`: es un APK de
producción con el número de versión que sigue. Los tres perfiles se pueden
compilar también desde Actions › Compilar APK › Run workflow.

### 5. Versión web para estudiantes (iPhone)

```bash
EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_ANON_KEY=... npm run web:estudiantes
```

Deja la página en `dist-estudiantes/`. Es `expo export` con
`EXPO_PUBLIC_WEB=estudiantes` y lo que agrega `scripts/web-estudiantes.mjs`: ícono
y nombre para la pantalla de inicio, `sw.js` para abrir sin internet (guarda solo
los archivos de la app, nunca datos) y qué puede cargar la página.

Se publica **solo a mano**: Actions › Publicar web de estudiantes › Run workflow. La
primera vez hace falta:

1. Crear en Cloudflare un proyecto de Pages llamado `portal-fcq` y mirar qué
   dirección le da: si el nombre estaba tomado le agrega letras, y
   `portal-fcq.pages.dev` sería de otra persona. Si cambió, corregir `DIRECCION`
   en el flujo.
2. En GitHub, un entorno `web-estudiantes` limitado a `main`, con los secretos
   `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` (ahí, no en el repositorio).
3. Correr el flujo y abrir la dirección: tiene que ser Portal FCQ.
4. Recién entonces, en Supabase > Authentication > URL Configuration, sumar
   `https://portal-fcq.pages.dev/auth/**`. En Google no cambia nada: vuelve a
   Supabase. Si algún día se borra el proyecto de Cloudflare, sacar antes esa línea.

Va en una dirección propia y no junto al editor porque lo que guarda un navegador
se comparte entre todas las páginas de una misma dirección.

## Estilo visual

La app usa la identidad de la página web del CEQ: tipografía **Inter**, azul
marino `#173874` para títulos, botones e íconos, tarjetas celestes `#EFF7FE`,
títulos en mayúsculas y el logo hexagonal. Todo está centralizado en
`src/tema.ts`. Los íconos son Ionicons de línea, en marino.

El logo disponible es de 192 px; para el ícono de la app conviene reemplazar
`assets/logo-ceq.png` por una versión de al menos 1024 px.

## Reglas de firma

El cálculo vive en `src/lib/firma.ts` y lee los mínimos de la tabla
`reglas_firma` (una regla general por plan y excepciones por materia). Los
valores por defecto siguen el Reglamento del Régimen Académico de la FCQ
(Res. CSU 0108-00-2024, Art. 43): teoría 50 %, prácticos 60 %, asistencia a
teoría 60 % y 100 % de las prácticas (`src/lib/reglamento-fcq.ts`).
