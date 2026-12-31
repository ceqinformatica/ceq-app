# Contexto de la app del CEQ para auditoría

Foto del 14/12/2026, sobre `main` en `c250aae`. Lo que dice sobre PRs y migraciones es de esa fecha y puede haber cambiado.

## Cómo usar este documento

Este es el contexto de **Portal FCQ** (repo `ceqinformatica/ceq-app`) para quien lo audite: leelo antes de reportar hallazgos. Describe el estado de `main` en el commit `c250aae` (merge del PR #166, 14/12/2026) y de los PRs #167 a #171 (el #171 ya se unió).

Lo crucial es la sección **Reglas de la facultad: cómo debería funcionar la app**. Explica, regla por regla, qué dice el reglamento de la FCQ, qué tiene que hacer la app y dónde está en el código, para que compares lo que hace con lo que debería hacer.

Pedidos para el auditor:

- Escribí en español rioplatense, breve y concreto (igual que la guía de `.gemini/styleguide.md` del repo).
- Antes de reportar algo como error, revisá la sección **Decisiones de diseño tomadas a propósito**. Lo que figura ahí no es un error; si igual te parece un riesgo, marcalo como "nota sobre una decisión de diseño", no como bug.
- No reportes fallas de uso que no pueden pasar en la interfaz real (por ejemplo, un tipo de evaluación que la app no deja crear). En seguridad e integridad de datos es al revés: la clave publicable permite llamar a la API a mano, así que lo que se logre así sí se reporta (decí que depende de llamar a la API).
- Si un hallazgo depende de una regla académica, contrastalo con el Reglamento del Régimen Académico de la FCQ-UNA (Res. CSU 0108-00-2024) y decí si el reglamento lo confirma, lo contradice o no tiene regla.
- Para cada punto, decí si está **comprobado** (leído en el código final o reproducido) o es **sospecha**, y dónde (`archivo:línea`).
- Los PRs se abren y se unen con un flujo propio (ver **Cómo se trabaja**). No unas nada a `main` ni apliques migraciones a la base: hay un solo proyecto de Supabase y es producción.

## Qué es la app y para quién

Portal FCQ es la app del Centro de Estudiantes de Química (CEQ) de la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción (FCQ-UNA, Paraguay). Ya la usan estudiantes reales. La mantiene CEQ Informática.

- **Para quién:** estudiantes de grado de la FCQ (14 planes de estudio, planes 2018 y 2026) y el CEQ como administrador.
- **Qué resuelve:** seguir la carrera (malla con correlativas, progreso), calcular la **firma** de cada materia (habilitación a final) según el reglamento, registrar finales, agenda y horario, carnet de socio digital con QR, y los servicios del CEQ (avisos, encuestas, sugerencias, guía de trámites, calendario académico).
- **Plataforma:** Android (APK repartido por EAS, Play Store y tiendas Samsung y Huawei) y, para iPhone, una versión web que se arma aparte (ver "Versión web para estudiantes"). La web de GitHub Pages es otra cosa: solo el editor del administrador original con vista previa (`/admin/editor`; la vista previa es la misma app en modo demo bajo `/vista/`, sin datos reales): guarda la sesión en `localStorage` sin cifrar, así que en la web real no se abre nada de la app de estudiantes.
- **Proyecto independiente:** no se conecta con los sistemas de reservas ni de guardias del CEQ.
- **Idioma:** toda la interfaz, los comentarios y los mensajes de error están en español rioplatense.

### Glosario mínimo

| Término | Qué significa en la app |
| --- | --- |
| Firma | Habilitación para rendir el final de una materia (Art. 43). "Firmada" = la materia ya la tiene. |
| Parcial | Evaluación parcial teórica. Mínimo 2 por materia (Art. 35), salvo materias sin teoría. |
| Recu | Examen de recuperación (Art. 46): reemplaza el parcial teórico más bajo. |
| Regu | Examen de regularización (Art. 41 y 45): alternativa al Recu. |
| PG | Promedio general de la cursada (Art. 44). |
| Llamado | Cada fecha de examen final de un período. Tope de 3 por firma. |
| Semestre opuesto | Cursar la materia en el semestre en que no se dicta normalmente. |
| EALU | Sistema académico de la FCQ; su extracto de "Notas finales" se importa en PDF. |
| Malla | Plan de estudios con correlativas (prerrequisitos). |

## Reglas de la facultad: cómo debería funcionar la app

Esta es la sección central. La app existe para que el estudiante sepa, según las reglas de la FCQ, si tiene la firma de cada materia, qué le falta, cuántos finales le quedan y qué nota necesita. Para auditar la lógica, compará cada fila con el código: la columna **Estado** dice si coincide, si es una posible discrepancia o si falta confirmar la regla.

**Fuente:** Reglamento del Régimen Académico de las carreras de Grado de la FCQ-UNA, [Res. CSU 0108-00-2024](https://www.qui.una.py/v2/wp-content/uploads/2024/06/Reglamento-de-Regimen-Academico-de-las-carreras-de-Grado-de-la-FCQ-UNA-2024-.pdf) (Acta N.º 3, 14/02/2024), publicado en la página "Reglamentos de la FCQ".

**Qué está verificado y qué no:** el PDF oficial está escaneado (sin texto) y el sitio de la FCQ no se pudo descargar desde el entorno donde se armó este documento. La auditoría del 11/12 lo leyó página por página entre los Art. 17 y 61; de ahí salen los artículos marcados **leído**. Los marcados **citado por el código** (Art. 7, 9, 11, 23, 50 y 62) solo aparecen en comentarios del repo y nadie los contrastó con el PDF: si tenés el texto, confirmalos.

Los números editables (umbrales del Recu, pesos del final, escala) tienen el valor del reglamento por defecto y el admin los puede cambiar desde el panel (`reglamento_ajustes`, `reglas_firma` por plan y por materia). Por eso la lógica lee `ajustes()` y la regla de la materia, no constantes fijas.

### 1. Cursada y evaluaciones parciales

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 35 (leído): mínimo 2 evaluaciones parciales teóricas, salvo materias cuya naturaleza lo haga inadecuado | Arma 2 parciales por defecto. Una materia con laboratorio y 0 h de teoría no lleva parciales teóricos y firma solo con el laboratorio. Pasantía, Trabajo de Grado y Práctica Pre-profesional no arman parciales | `firma-carga.ts` (`esSoloLaboratorio`), `firma.ts:214`, `materia/[id].tsx:169`; lo de Pasantía en el PR #167 | Coincide. Pasantía y Trabajo de Grado: falta confirmar en sus propios reglamentos |
| Art. 37 (leído): cada parcial se califica con hasta 1 decimal | Acepta porcentajes con decimales | `form-evaluacion.tsx` | Sin regla para el redondeo del promedio (ver discrepancias) |
| Tipos de evaluación | Solo Parcial, Laboratorio, Recuperación y Regularización. Toda evaluación de teoría que no es Recu ni Regu es un parcial | `form-evaluacion.tsx:29-33` | Decisión de diseño (no hay TP) |

### 2. Firma: habilitación para rendir el final

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 43 a (leído): 60 % mínimo en las evaluaciones parciales prácticas, "si las hubiere" | Si la materia tiene laboratorio, sin su nota no hay firma, aunque la teoría alcance. No dice "Llegás a la firma" sin esa nota | `firma.ts:265-280`, `REGLA_FCQ` en `reglamento-fcq.ts` | Coincide (arreglado en el PR #124) |
| Art. 43 b (leído): 50 % mínimo en las evaluaciones parciales teóricas | Promedio teórico ponderado ≥ 50 % | `firma.ts` | Coincide |
| Art. 43 (leído): 60 % de asistencia a teoría | Calcula el porcentaje y las faltas que quedan | `firma.ts:175` (`evaluarAsistencia`) | Coincide. Ver discrepancia sobre la asistencia no cargada |
| Art. 43 d (leído): cumplir y aprobar el 100 % de las clases prácticas | Asistencia de laboratorio al 100 % | `REGLA_FCQ.minimoAsistenciaLab = 100` | Coincide |
| Art. 44 (leído): PG = (promedio teórico + promedio práctico) / 2; sin prácticas, solo el teórico | Ese promedio es el "promedio de firma". Una materia puede tener otro peso del laboratorio, cargado por el admin | `promedioGeneralFcq` en `reglamento-fcq.ts` | Coincide |
| Firma "de raíz" | Una materia figura firmada solo si las notas cargadas la respaldan; si faltan, se ve como cursando y avisa qué falta | `firmaSinRespaldo` en `datos/academico.ts:134` (PR #123) | Decisión del proyecto, coherente con el Art. 43 |

### 3. Regularización (Regu)

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 40 y 41 (leído): quien faltó a un parcial teórico lo regulariza con un examen en el 1.º o 2.º período de finales | La nota de la Regu ocupa el lugar del parcial faltado; nunca cuenta como un parcial más | `aplicarRegularizacion` en `reglamento-fcq.ts`; en la base, `tipo = 'regularizacion'` solo con `llamado in (1, 2)` (`20261122170000_recuperatorio_en_llamado.sql`) | Coincide |
| Art. 40: con dos parciales ausentes no se puede regularizar | Si hay 2 o más parciales sin rendir, la Regu no cuenta y lo explica | `firma/[id].tsx:33` (`dos-faltas`) | Coincide (la doble ausencia está en el Art. 40; el 41 dice cuándo se rinde) |
| La Regu usa un llamado pero no es un final | No gasta uno de los 3 finales ni lleva nota de final | `llamadosUsados` en `finales.ts`; restricción `examenes_finales_nota_segun_tipo` | Coincide |

### 4. Recuperatorio (Recu)

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 46 (leído): se puede rendir con el promedio teórico desde 30 % y menos de 50 % | Ofrece el Recu solo en ese rango y con todos los parciales rendidos | `puedeRecuperar` en `reglamento-fcq.ts`; `firma/[id].tsx:289` | Coincide |
| Art. 46 a: hay que haber cumplido la asistencia | No ofrece el Recu sin la asistencia mínima | `firma/[id].tsx:289` | Citado por el código; confirmar el inciso |
| Art. 46 (leído): con 60 % o más, reemplaza "el menor porcentaje obtenido en las evaluaciones parciales teóricas" | Reemplaza el parcial teórico más bajo; el Recu no cuenta como un parcial más | `aplicarRecuperatorio` y `teoriaTrasRecuperar` | Coincide |
| Art. 46 (leído): después del Recu, PG ≥ 50 % | Con el Recu aplicado, la firma pide PG ≥ 50 % y no el mínimo de teoría | `firma.ts:321` | Coincide |
| Se rinde en el 1.er período de finales | `tipo = 'recuperatorio'` solo con `llamado = 1` | Migración `20261122170000` | Citado por el código y la guía de trámites |
| Art. 23: en el semestre opuesto no hay Recu | No lo ofrece en una cursada de semestre opuesto | `form-evaluacion.tsx:49` | Citado por el código |
| Art. 45 (leído) nombra Recu y Regu como alternativas | La app permite uno solo de los dos por cursada | Migración `20261123050000` | **Decisión de Josie, no del reglamento**: el Art. 45 no prohíbe usar ambos |

### 5. Examen final y calificación

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 57 (leído): calificación = 0,40 × PG + 0,60 × examen final, y el final tiene que llegar a 60 % | Con el final por debajo de 60 % la nota es 1. "Qué nota necesito en el final" usa la misma fórmula | `calificacionFinal` y `finalNecesario` en `reglamento-fcq.ts` | Coincide (probado en los bordes) |
| Art. 58 (leído): escala de 1 a 5; 1 es reprobado; aprobado de 2 a 5, entero, redondeando desde 0,5 | Umbrales por defecto: 2 desde 60 %, 3 desde 71 %, 4 desde 81 %, 5 desde 91 %. La nota se calcula sin redondear antes el rendimiento | `notaDesdeRendimiento`, `AJUSTES_POR_DEFECTO` en `ajustes-reglamento.ts` | Coincide según la auditoría del 11/12 |
| Art. 58 en la base | Una nota final a mano tiene que ser entera de 2 a 5 | Trigger `validar_nota_final` (`20261211020000`) | Coincide |

### 6. Llamados, aplazos y vencimiento de la firma

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 52 (leído): tres períodos de finales por semestre | En cada semestre hay llamados 1 a 3. El 3.er período del 2.º semestre es en febrero: enero y febrero cuentan como el 2.º semestre del año anterior (como el carnet) | `periodoDe` en `finales.ts`; `periodo_actual` en la base | Coincide |
| Art. 62: hasta 3 finales por cursada | Los 3 finales son de la materia y se comparten entre el semestre normal y el opuesto. Recu, Regu y "ausente" no gastan un final. La base no deja cargar un cuarto | `LLAMADOS_POR_MATERIA` y `llamadosUsados` en `finales.ts`; tope en `guardar_final` | **Citado por el código**, fuera de lo leído (17 a 61) |
| Art. 62 (leído): con 3 aplazos, o sin aprobar en 2 períodos en que se ofrece, se cursa de nuevo "(teoría y práctica)" y se pierde el opuesto | Pide volver a cursar todo: borra también el laboratorio (con Deshacer). Si a la persona le confirmaron que lo conserva, lo puede elegir | `aplazosDeLaCursada` en `finales.ts`; `ConfirmarRecursada` en `finales.tsx`; `recursar_materia(…, p_laboratorio)` | Coincide. Falta que Dirección Académica diga cómo lo aplica |
| Art. 49 (leído): la firma dura dos períodos académicos en que se ofrece la materia | La app no afirma que la firma venció, porque no sabe en qué períodos se ofreció: si hay llamados en dos períodos sin aprobar, le pide al estudiante que lo confirme | `vigenciaPorConfirmar` en `finales.ts` | Decisión pendiente (N-I5) |
| Al recursar, los intentos anteriores | Quedan en el historial y cuentan para el promedio con aplazos, pero los 3 finales se cuentan de nuevo | Columna `cursada_anterior` (`20261122160000`) | Citado por el código (Art. 45, 49-50 y 62) |

### 7. Volver a cursar y semestre opuesto

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 45 (leído): quien no llegó a la firma recursa y conserva el promedio del laboratorio | La ficha ofrece "Volver a cursar" cuando la firma ya es imposible, o si le quedaba la Regu, el Recu o regularizar una práctica (Art. 31) y no lo hace. La asistencia a teoría se da por perdida solo si las faltas contadas ya no dejan llegar al mínimo con el total del semestre; sin el total no se afirma. La Regu y el Recu no arreglan un laboratorio perdido. Se borran los parciales, la asistencia de teoría y la firma; el laboratorio aprobado y con las prácticas completas se conserva. "Deshacer" devuelve todo desde un respaldo | `situacionDeFirma` en `volver-a-cursar.ts`; `recursar_materia`, `deshacer_recursada` | Coincide |
| Art. 7 c: el semestre opuesto pide prácticas aprobadas y asistencia cumplida | Conserva el laboratorio y la asistencia; el estudiante confirma que cumple. Si lo que cargó dice que no cumple, no lo ofrece | `cursar_semestre_opuesto`, `semestreOpuesto` en `finales.ts` | Citado por el código |
| Art. 23: en el opuesto solo hay parciales y finales | Sin Recu | Migración `20261124060000` | Citado por el código |
| Art. 23 y plan 2018 | El Art. 23 dejaba afuera al plan 2018; el código dice que "una resolución posterior" lo abre, así que hoy no se oculta para ningún plan | `finales.ts:284` | **Por confirmar**: no se encontró esa resolución |
| Semestre opuesto con firma | La firma se conserva; sin firma se anulan los parciales | PR #108 | Decisión del proyecto |
| Art. 62: con 3 aplazos o la firma vencida se pierde el opuesto | No ofrece el opuesto con 3 aplazos ni sin finales disponibles | `semestreOpuesto` | Citado por el código |

### 8. Correlatividades, inscripción y plazos

| Regla oficial | Cómo debería comportarse la app | Dónde | Estado |
| --- | --- | --- | --- |
| Art. 7 a 9: para inscribirse hay que tener aprobados los prerrequisitos | Una materia se puede cursar cuando sus correlativas están cumplidas. La base admite correlativas de tipo `firmada` o `aprobada`; las 2842 del catálogo son `aprobada` | `requisitosFaltantes` en `progreso.ts`; `20261122100000_reglamento_fcq.sql`; `seed_fcq.sql` | **Por confirmar**: si algún plan permite cursar con la correlativa solo firmada, el catálogo estaría mal cargado |
| Art. 9: hasta 7 asignaturas por semestre | No se controla | `MAX_MATERIAS_SEMESTRE` sin uso en `reglamento-fcq.ts:36` (el PR #170 la borra) | **Posible discrepancia** si se quiere avisar |
| Art. 11: el plazo máximo de la carrera es el doble de su duración | Solo se informa en la guía de trámites | `guia-tramites-fcq.ts:497` | Citado por el código |

### 9. Posibles discrepancias entre el código y el reglamento

Ninguna es un error seguro; son los puntos donde conviene mirar.

- **Asistencia no cargada:** si el estudiante no marca su asistencia, la ficha de firma dice "Damos por cumplida la asistencia mínima" (`firma/[id].tsx:282`). El Art. 43 exige 60 % y 100 %; la app supone que se cumple.
- **Firma escrita a mano (B18):** acepta de 0 a 100 sin compararla con las notas, cuando el mínimo posible para firmar es 50 % (Art. 43 a 46). Pendiente de decisión.
- **Redondeo en el borde (B13):** con 49,99 de teoría se muestra 50 y puede dar la firma. El Art. 37 no dice cómo redondear el promedio.
- **Recu y Regu por el nombre (B17):** se reconocen porque el nombre dice "recuperat" o "regulariz".
- **Calculadora con un solo parcial:** dice "¡Llegás a la firma!" aunque el Art. 35 pide 2. Es una decisión del PR #147.
- **"¿Cómo te fue?" (N-B10):** no pregunta por el Recu cuando ya hay dos parciales en el rango del Art. 46.
- **Artículos citados solo por el código:** 7, 9, 11, 23, 50 y 62 (los 3 finales y los 3 aplazos dependen del 62).
- **Promedios con y sin aplazos, seminarios fuera del promedio:** no se encontró el artículo que los defina (`progreso.ts:174`, `estadisticas.ts`).

## Stack, arquitectura y convenciones del repo

La app es Expo (React Native) con TypeScript estricto y un único proyecto de Supabase como servidor; no hay backend propio.

| Capa | Qué se usa |
| --- | --- |
| Cliente | Expo SDK 58, React Native 0.88, React 19.3, Expo Router, TypeScript 6 con `strict: true` |
| Acceso | Supabase Auth con PKCE: Google (nativo y por navegador), Microsoft ("azure" en Supabase), correo y contraseña, enlaces mágicos. Sesión en SecureStore |
| Bloqueo local | PIN por cuenta (con espera exponencial y tope de intentos) y huella o rostro |
| Datos | Postgres de Supabase con RLS en todas las tablas; lógica sensible en funciones `SECURITY DEFINER` con `search_path` fijo |
| Tareas programadas | `pg_cron` + `pg_net`: cartero de notificaciones cada minuto (el de la versión web, cada 30 segundos), recordatorios de clases, vaciado del horario al terminar el semestre |
| Push | App: servicio de push de Expo, llamado desde la base (`procesar_notificaciones`). Versión web: la función `notificaciones-web`, llamada por la base (`mandar_notificaciones_web`) |
| Archivos | Supabase Storage: `carnets`, `solicitudes-carnet`, `horarios-clases`, `horarios-finales` (privados) y `ventanas` (público) |
| Sin conexión | Caché local por pantalla (`src/datos/cache.ts`); muestra lo guardado con aviso |
| Extras | Widget de Android (próximas clases y exámenes), lector OCR de PDFs en el panel (pdf.js y Tesseract desde jsDelivr) |
| Compilación | EAS: perfiles `development`, `preview` (APK), `production` (.aab) y `tiendas` |

### Estructura

- `src/app/` solo rutas (Expo Router): pestañas en `(tabs)/`, panel en `admin/`, acceso en `auth/`.
- `src/components/` componentes y sistema de diseño (`ui.tsx`).
- `src/datos/` lectura y escritura en Supabase, y el **modo demo** (`EXPO_PUBLIC_DEMO=1`) con datos en memoria.
- `src/lib/` lógica pura sin React ni Supabase, con pruebas en `src/lib/__tests__/` (`node --test`, unas 418 en `main`).
- `src/tema.ts` colores y estilos; las pantallas usan `crearEstilos` y `useTema` para el modo oscuro.
- `supabase/migrations/` 47 migraciones en `c250aae` (48 con #171); `supabase/tests/politicas.sql` pruebas de seguridad; `supabase/seed_fcq.sql` catálogo de carreras, planes y materias.

### Convenciones (de `AGENTS.md`)

- Cada cambio de base es una migración nueva e idempotente; cada tabla nueva lleva RLS y su prueba en `politicas.sql`.
- Antes de terminar: `npm run typecheck`, `npm run lint` y `npm test`.
- No se prueban cambios destructivos contra Supabase: es producción.

### CI en GitHub Actions

- `verificar.yml`: tipos, lint y pruebas de la app; después arma la base desde cero en un Postgres temporal, aplica las migraciones (las que repite, dos veces) y corre `politicas.sql`.
- `compilar-apk.yml`: compila el APK con EAS en cada cambio de `main` o a mano. La versión visible y el nombre del archivo llevan el número de corrida (0.1.286, `ceq-preview-0.1.286.apk`); el `versionCode` lo sube EAS aparte.
- `publicar-web-estudiantes.yml`: arma y publica la versión web para estudiantes. Solo a mano.
- `mantener-supabase-activo.yml`: una consulta cada 3 días para que el plan gratis no pause el proyecto.
- `.gemini/`: configuración de Gemini Code Assist para revisar PRs en español.

## Pantallas y funciones

La app tiene cinco pestañas en una barra flotante en cápsula, más pantallas apiladas y un panel de administración. Hay tres roles: `estudiante`, `validador` (solo verifica carnets) y `admin`.

| Pantalla | Qué hace |
| --- | --- |
| Inicio | En qué semana del semestre va, clases de hoy, próximas fechas, "¿Cómo te fue?" para cargar la nota de un examen que ya pasó, primeros pasos para quien no cargó materias, aviso cuando el CEQ publica fechas de final de materias firmadas |
| Mi carrera | Malla con correlativas y progreso, diagrama de correlativas a pantalla completa, marcar varias materias como cursando, importar el extracto del EALU |
| Firma | Materias en curso con sus parciales y el avance de la firma; ficha de firma por materia; calculadora de firma aparte |
| Agenda | Horario semanal, fechas (parciales, finales, entregas que se marcan como hechas) con recordatorio push, horario oficial publicado por el CEQ, imagen del horario para compartir (1080 × 1080) |
| Más (`/ceq`) | Carnet de socio, avisos, encuestas anónimas, sugerencias con respuesta del CEQ, guía de trámites, calendario académico, fechas de finales, contactos por área del CEQ y de la Representación Estudiantil (`/contactos`) |
| Ficha de materia (`materia/[id]`) | Apuntes y enlaces propios, estado, parciales y firma, finales con sus fechas y llamados, volver a cursar (con "Deshacer"), semestre opuesto |
| Estadísticas y "Finales que me quedan" | Promedios con y sin aplazos, aplazos que cuentan |
| Carnet | Frente y dorso como el carnet físico, QR, foto; pedido de carnet con foto para que el CEQ lo apruebe |
| Validar carnet | Para `validador` y `admin`: escanea el QR y muestra si el socio está vigente |
| Perfil | En este orden: mis carreras (cada una con plan e ingreso, agregar, cambiar, progreso), panel o carnet según el rol, notificaciones, seguridad (huella, PIN, contraseña), apariencia, ayuda y contacto, privacidad y cuenta |
| Acceso | Entrar con Google, Microsoft o correo; recuperar PIN y contraseña por enlace del correo |
| Panel (`admin/`) | Avisos y notificaciones push, ventanas flotantes, encuestas, sugerencias, socios y solicitudes de carnet, estudiantes y roles, carreras, planes, materias, reglamento editable, calendario, horarios de clases y de finales (con un formato de texto y el PDF oficial al lado, o leyendo el PDF con OCR), trámites, asistente de reglamentos (documentos, topes y apagado) y textos de la app |

Otras piezas: recorrido de bienvenida (una vez por cuenta, o a pedido desde Perfil), modo claro y oscuro, widget de Android, y el modo demo para revisar el diseño sin Supabase (nunca entra en las compilaciones de EAS).

## Modelo de datos, RLS y migraciones

La base tiene 55 tablas (entre ellas `apuntes_materia` y `carreras_estudiante`; las de Tutorías: `tutorias`, `tutorias_reportes`, `tutorias_bloqueos`; `tutorias_sacadas` y `tutorias_numeros_pedidos`; las publicaciones salen directo y las reportadas las revisa el CEQ en el panel; y las del veto: `vetos` y `clave_huellas`), todas con RLS, y la seguridad real está en el servidor: el panel solo se oculta en la interfaz, pero lo protegen RLS, `es_admin()` y `proteger_rol`.

| Grupo | Tablas | Quién accede |
| --- | --- | --- |
| Del estudiante | `perfiles`, `materias_estudiante`, `evaluaciones`, `asistencias`, `examenes_finales`, `eventos`, `horario`, `apuntes_materia`, `dispositivos`, `sugerencias`, `solicitudes_carnet` | Solo el dueño (pruebas cruzadas entre dos usuarios en `politicas.sql`); el admin lee lo que necesita el panel |
| Socios | `socios`, `verificaciones_carnet` | El socio lee su fila; el validador consulta por `verificar_carnet()` con tope por hora y registro |
| Catálogo y contenido | `carreras`, `planes`, `materias`, `prerrequisitos`, `grupos_optativas`, `reglas_firma`, `reglamento_ajustes`, `textos_app`, `tramites`, `calendario_academico`, `fechas_finales`, `horarios_clases`, `horarios_finales`, `clases_oficiales`, `avisos`, `encuestas`, `opciones_encuesta`, `ventanas` | Lo lee cualquier usuario con sesión; lo edita solo admin |
| Internas | `votos`, `ya_votaron`, `notificaciones`, `envios_push`, `navegadores`, `envios_web`, `ajustes_notificaciones_web`, `admins_por_correo`, `migraciones_aplicadas`, `calendario_claves_borradas` | Sin acceso directo; solo por funciones o vistas |

### Veto de cuentas (30/12/2026)

- En todo lo que lee una persona se dice "suspendida", "suspender" y "suspensión", nunca "veto" (pedido de Josie, 30/12/2026); los nombres internos (tablas, funciones, rutas) siguen con "veto". Al reportar no se avisa de la suspensión, para no asustar a quien reporta de buena fe: las razones están en los términos.
- Lo pone una persona de la administración, con motivo, a quien hizo un reporte falso (`vetar_cuenta`) o a quien publicó una tutoría (`vetar_tutor`, que además saca la publicación); se levanta y se responden las apelaciones en `admin/vetos`. No se puede vetar a un admin. `perfiles.vetado` es la marca que lee la app (pantalla `vetada`); el detalle vive en `vetos`.
- Dura un semestre, contado como seis meses: lo dicen `fin_de_suspension()` en la base y `MESES_SUSPENSION` en `src/lib/legal.ts` (una prueba los compara). `vetos.hasta` es el día en que vuelve a entrar, a las 0:00 de Paraguay. `es_vetado()` mira esa fecha, así que termina sola aunque no corra nada; `terminar_vetos()` (pg_cron, 0:05, y `mi_veto()` para la propia) saca la marca y borra la huella. No usar `perfiles.vetado` solo para saber si alguien está suspendido.
- Con su propia publicación, quien administra es una persona más: no recibe el aviso, no ve quién la reportó (ni por funciones ni leyendo `tutorias_reportes`), no la modera y no puede suspender desde ese reporte. Los errores y los totales no lo delatan. Si no hay otra persona con administración, el panel lo dice. `vetar_cuenta` pide siempre un reporte que quien decide pueda ver.
- Se cumple en la base: cada tabla tiene la política restrictiva "vetados no entran" y el disparador `frenar_vetado` (para lo que escriben las funciones `security definer`). **Toda migración que cree una tabla termina con `select public.frenar_vetados_en_tablas();`**: si falta, `politicas.sql` falla.
- El veto y la publicación sacada siguen a la persona si elimina la cuenta y vuelve con el mismo correo (el veto, hasta la misma fecha), con una huella (`huella_correo`), no con el correo.

### Funciones clave

- Escritura académica por RPC para mantener todo sincronizado: `guardar_parcial`, `borrar_parcial`, `guardar_final`, `borrar_final`, `recalcular_final`, `recursar_materia`, `deshacer_recursada`, `cursar_semestre_opuesto`. Triggers `validar_nota_final` (nota de 2 a 5, entera) y tope de 3 llamados.
- Roles: `crear_perfil` da `admin` solo si el correo está en `admins_por_correo` y confirmado; `cambiar_rol` desde el panel; `proteger_rol` impide que un estudiante se cambie el rol.
- Carnet: `solicitar_carnet`, `aprobar_solicitud_carnet`, `verificar_carnet`, `renovar_codigo_carnet`. El QR lleva 128 bits aleatorios y se verifica en el servidor. El carnet vale hasta el día anterior al inicio de clases del semestre siguiente (`carnet_vale_hasta`, con el período o el inicio de clases del calendario académico; lo que no parezca eso se ignora; sin esa fecha, fin de febrero o 31 de julio).
- Notificaciones: `procesar_notificaciones` (cartero, cada minuto), `mandar_notificaciones_web` (ver "Versión web para estudiantes"), `encolar_recordatorios_clases`, `registrar_dispositivo`, `notificar_aviso`. Los personales salen con `enviar_notificaciones_personales`: hasta 100 mensajes por pedido y 500 por minuto (Expo acepta 100 y 600 por segundo), nunca después de `vence_en` (el inicio de la clase), y vuelven a la cola hasta 3 veces si Expo rechaza el pedido.
- Varias carreras: `perfiles.plan_id` es la carrera a la vista y `carreras_estudiante` la lista. Las clases, los avisos y los recordatorios cuentan para todas las de la lista; malla, notas y firma siguen la que está a la vista. Al cambiar el plan del perfil, el trigger `lista_sigue_al_perfil` reemplaza el anterior en la lista, salvo que el nuevo ya esté (eso es pasar de una a otra). La app vieja no conoce la lista: por eso lo hace la base.
- Encuestas: `votar()` y la vista `resultados_encuesta`; los votos no se leen por la API y no guardan fecha, para que no se crucen con `ya_votaron`.
- Cuenta: `eliminar_mi_cuenta`.

### Migraciones

- Se aplican **a mano** desde el SQL Editor de Supabase, en orden de nombre. No hay `supabase/config.toml` ni entorno de pruebas.
- Desde `20261211010000_control_migraciones.sql`, cada migración empieza con una **guarda**: si en `migraciones_aplicadas` ya hay una más nueva, se niega a correr; al final se registra. `scripts/control-migraciones.mjs` agrega la guarda y `migraciones.test.ts` exige que esté en todas.
- Hay dos pares de migraciones con el mismo timestamp (`20261204030000` y `20261205020000`), conocidos: el control usa el nombre completo.
- Para cambiar algo ya aplicado se hace una migración nueva; nunca se edita una vieja.

## Decisiones de diseño tomadas a propósito

Nada de esta lista es un error de uso: son decisiones de Josie o del CEQ, ya revisadas en auditorías anteriores. Si ves un riesgo real en alguna, reportalo como nota sobre la decisión, no como bug; pero en la tabla de **Seguridad y operación** un riesgo real se reporta con su gravedad.

### Interfaz y textos

| Decisión | Por qué / origen |
| --- | --- |
| Paleta celeste del CEQ, sin verde ni naranja; los estados se distinguen con azules y grises (el ámbar queda solo para el riesgo de la firma) | Identidad del CEQ; rediseño celeste (PR #139, #155) |
| Gris de iOS en las pestañas no elegidas y estilo Apple en general | Rediseño elegido (PR #93, #95); el bajo contraste queda como nota de accesibilidad |
| Blanco sobre el celeste de la FCQ (3,00:1) y bordes de campos suaves | Notas de accesibilidad aceptadas (N-I8) |
| Sin carteles aclaratorios extra | Pedido de Josie (6/12); se explica con el glosario y textos existentes |
| Un solo botón "Guardar firma", Regu directo y glosario flotante en la ficha | PR #102 |
| "Firma" en el selector de estado, "Firmada" en la malla, el diagrama y Estadísticas | Pedido de Josie (`academico.tsx:106`) |
| Pantalla aparte para cargar parciales | PR #100 |
| La calculadora dice "¡Llegás a la firma!" aunque haya un solo parcial | PR #147, "parciales libres": es una calculadora de escenarios |
| Tutorial del diagrama una vez por sesión | Definido al unir el PR #120 |
| El horario no se vacía solo al terminar las clases: Inicio lo pregunta una vez por semestre, según el calendario de la facultad. "Todavía no" abre "Fin del semestre" | Pedido de Josie (26/12); la respuesta queda en cada celular |
| Entregas con tilde: el botón "Ya lo entregué" está a la vista en Agenda > Fechas. Las hechas quedan en "Entregadas" hasta 30 días después de su fecha, con "Deshacer" hasta el día de la entrega (después no volvería a ninguna lista), y no salen en Inicio, el widget ni los recordatorios | Pedido de Josie (30/12); el día lo pone la base (`eventos.entregado_el`) |
| "Semana 6 de 15" en Inicio cuenta las semanas del calendario de la facultad. El fin de clases que eligió el estudiante no cambia la cuenta: dice cuándo terminan las suyas y después la tarjeta no se ve. En vacaciones o sin esas fechas no aparece | Pedido de Josie (30/12); `avance-semestre.ts` |
| Al cargar las clases del horario oficial se elige un aviso para todas (arranca en "No", como el formulario de clase) y se puede cambiar en cada materia. Si una materia tiene uno propio, cambiar el de todas no se lo pisa. Las clases que ya estaban en la agenda no se tocan, tampoco su aviso | Pedido de Josie (30/12); `clasesParaAgregar` en `clases-oficiales.ts` |
| Apuntes y enlaces por materia: tocar un enlace lo abre afuera de la app y el lápiz lo edita. Solo https. Hasta 25 por materia y 300 por cuenta. Son privados: ni el panel ni Curie los leen. Una materia con apuntes no se puede borrar del catálogo | Pedido de Josie (30/12); tabla `apuntes_materia` |
| Fechas de finales: un solo calendario con flechas (salta entre los meses con finales) y, debajo, siempre a la vista, cada materia una sola vez con sus llamados juntos. Celeste si ese día hay finales, azul si vas a rendir (en la agenda, de la otra carrera o cargado a mano). Tocar un final lo guarda solo en la agenda, y tocarlo otra vez lo saca: no hay botón de guardar. Si lo volvés a marcar, queda con el recordatorio que tenía. Si no se pudo guardar, la marca vuelve a como estaba. Tocar un día deja abajo solo lo de ese día, con el nivel de cada materia; "Ver todos" (o "Ver por nivel") vuelve. Lo que ya pasó no se muestra. Arriba de todo se elige "Mis materias" o "Toda la carrera", con el mismo calendario y sin cambiar de pantalla; en toda la carrera se elige el nivel (abre en el que tenés más materias; las optativas al final) y solo se marcan las que cursás o firmaste | Pedido de Josie (30/12): las dos versiones anteriores le parecieron complejas; quiere ver todo sin tocar nada y recién después elegir; `elegir-finales.ts`, `rendir.ts` |
| Inicio: con varias fechas de una materia, "Elegir cuál rendir" lleva a Fechas de finales. Si ya hay un llamado de esa materia en la agenda, el aviso no insiste con los otros hasta que ese pase. Un final de la agenda al que el CEQ le cambió la fecha o la hora se avisa siempre, y "Cambiar en mi agenda" corrige solo esa fecha | Consecuencia de elegir solo algunos (30/12); `finales-publicados.ts` |
| Cada final dice su llamado en la lista ("2.º llamado - 08:00 - Aula 3") y en la agenda el título no se corta. El carnet va solo grande en Más: los accesos "Carnet" de Más y de Inicio se cambiaron por Tutorías, que el panel puede ocultar y no lleva orden | Pedidos de Josie al probar la 0.1.297 (30/12); `elegir-finales.ts`, `ceq.tsx`, `index.tsx`, `ajustes-app.ts` |
| Ficha de la materia: nombre y estado en la franja (tocar el estado lo cambia); arriba de todo, los apuntes de esa materia (hasta tres tarjetas y "Ver todos", o una sola fila para agregar); después, un selector de dos partes. "Parciales y firma": cuánto falta para la firma, los parciales, la asistencia en una fila que se abre y un solo "Agregar evaluación"; la Regu, el Recu y volver a cursar aparecen solo cuando tocan; prerrequisitos plegados, salvo si está pendiente. "Final": cuánto necesitás, las fechas publicadas, los intentos y registrar. Parciales y firma se esconde y no se desmonta al cambiar de parte. No hay pantalla general de apuntes | Pedido de Josie (30/12): "no se ve" los apuntes y "arriba tenés mil cosas de la firma"; no los quiso al lado de Firma y Final; `materia/[id].tsx`, `resumen-firma.ts`, `apuntes-materia.tsx`, `apuntes/[id].tsx` |
| "Nota" es solo la calificación final, del 1 al 5. Lo de parciales, laboratorio, Recu y Regu se dice "parcial", "puntaje" o "porcentaje", y un apunte se dice "apunte". Vale para todo lo que lee la persona; los nombres internos del código y de la base siguen igual | Pedido de Josie (30/12): "Nota es lo último de lo último, es el 1, 2, 3, 4 o 5 y ya" |
| Movimiento adentro de la app: el del login. Al cambiar de pestaña, lo que se va se recoge y lo que llega sube por partes; lo que cambia con un selector, igual (`Cambia`); lo que se abre adentro crece hasta su alto (`Despliega`, `Filas`). Corto y sin pausas, y se puede interrumpir | Pedido de Josie (30/12): "todos tengan los efectos", "más breve"; `Pestanas.tsx`, `cambio.tsx`, `transformacion.ts`, `despliegue.ts` |
| Abrir una pantalla: todas aparecen enteras, con un fundido corto y una subida mínima, y al volver al revés. Las mueve el sistema (recursos de Android en `plugins/entrar-pantalla.js`); en la versión web para estudiantes, el mismo movimiento con estilos (`ApareceEntera.tsx`), y volver es directo. Se abre con `abrirPantalla` y se vuelve con `volverA`, nunca `router.push`; una pantalla nueva ya entra así sola | Pedidos de Josie al probar la 0.1.305 y la 0.1.307 (30/12): el efecto que crecía desde lo tocado le pareció "horrible" en la materia y "super exagerado" en Tutorías y Avisos; "Sí, todas". `apareceEntera` en `transformacion.ts` |
| Pasar de pestaña con el dedo: alcanza un golpe corto y rápido (20 puntos), o 48 puntos aunque sea lento, siempre más de costado que para arriba o para abajo: así un toque que resbala o una lista desplazada en arco no cambian de pestaña. En Android lo reconoce una vista nativa propia (`modules/gesto-pestanas`), antes de que la lista vertical se quede con el dedo; en la web e iOS, PanResponder. Lo que se desliza de costado (el Diagrama, los chips) tiene prioridad: `ZONA_HORIZONTAL` | Pedido de Josie (30/12): había que deslizar lento y mucho; `GestoPestanas.android.tsx`, `deslizar-pestanas.ts` |
| Horarios de clases y de finales en el panel: el camino principal es un formato de texto fijo (`PORTAL FCQ - FINALES - V1` y `- CLASES - V1`), una fila por renglón y columnas con `\|`. El admin lo escribe o copia un pedido listo para Claude o ChatGPT, y pega la respuesta. `-` es "el documento no lo dice" y `?` "no se lee". La app no le manda nada a ninguna IA, no adivina materias sin preguntar y no publica sola. El llamado sale de la columna "Per." de la planilla (una del 2.º y 3.er período empieza en 2); si falta, lo numera la app por fecha y lo avisa. A la vista quedan los tres pasos y lo que falta resolver; lo demás va plegado. El lector del PDF (OCR) queda como segunda opción | Pedido de Josie (30/12): el OCR lee mal; `formato-horarios.ts` |
| Con el formato se sube también el PDF original: se ven los dos juntos para compararlos y los estudiantes lo descargan. Si el PDF tiene texto, la app marca sola lo que no coincide; si es escaneado no acusa errores. Publicar sin el PDF pide confirmarlo | Pedido de Josie (30/12); `comparar-pdf.ts` |
| Imagen del horario cuadrada (1080 × 1080), no una captura | Para historias y WhatsApp (`imagen-horario.ts`) |

### Lógica académica

| Decisión | Por qué / origen |
| --- | --- |
| Solo existen los tipos Parcial, Laboratorio, Recuperación y Regularización. No hay "TP" en la interfaz | Toda evaluación de teoría que no es Recu ni Regu es un parcial, así que reemplazar la más baja cumple el Art. 46. El tipo "TP" que queda en `academico.ts` es código muerto (B38) |
| Recu y Regu: uno solo de los dos por cursada | Decisión del proyecto (migración `20261123050000`), no del reglamento |
| "Firma de raíz": una materia figura firmada solo si las notas cargadas no la contradicen | PR #123; si hay notas que no la respaldan se ve como cursando; sin ninguna nota cargada se respeta la firma marcada a mano (B18) |
| Semestre opuesto: con firma se conserva; sin firma se anulan los parciales | PR #108 |
| Al importar el extracto, el EALU manda y la app consulta ante diferencias | PR #112 |
| La app no afirma que una firma venció | El Art. 49 depende de datos que la app no tiene con certeza; pendiente de decisión (N-I5) |

### Seguridad y operación

| Decisión | Por qué / origen |
| --- | --- |
| Las claves que aparecen en el repo (clave publicable de Supabase, `google-services.json`, client\_id de Google) son públicas por diseño | Hasta `c250aae` no hay `service_role` ni claves privadas en ningún commit; cualquier clave o secreto nuevo se reporta siempre |
| Migraciones aplicadas a mano desde el SQL Editor, un solo proyecto de Supabase (producción) | Forma de trabajo elegida; el riesgo de re-correr una vieja lo cubre la guarda |
| La app instalada es solo para Android. En el iPhone se usa la versión web para estudiantes, que va en una dirección propia; la web de GitHub Pages es solo el editor del administrador original | Pedido de Josie (30/12), para no pagar la cuenta de Apple |
| La huella acepta también el patrón o PIN del celular | Comportamiento normal de Android (N-B1) |
| Recuperar el PIN por correo no protege de quien tiene el celular desbloqueado con el correo abierto | Límite conocido (PR #75), sin arreglo desde la app |
| El panel se oculta en la interfaz, pero se protege en el servidor | RLS, `es_admin()` y `proteger_rol` |
| Encuestas: los votos no guardan fecha y no se leen por la API; las privadas no muestran resultados al votante | Anonimato |
| Celulares sin servicios de Google (Huawei) no tienen token push, y no es un error | `notificaciones.ts` |
| Al eliminar la cuenta, la fila del socio queda en el padrón "como socio sin cuenta" | Comentario del código; falta que el CEQ confirme si es la intención |

### Cómo se trabaja

- La configuración de los paneles de Supabase y Expo la maneja Josie.
- Los arreglos los hace un agente en ramas `claude/...`. El auditor del proyecto CEQ (otro agente) las revisa y aprueba antes de abrir el PR.
- Nadie une PRs salvo Josie. Después de unir, Josie corre a mano la migración nueva en Supabase.
- Cada auditoría separa **comprobado** de **sospecha**, y descarta lo que es decisión de diseño o no puede pasar en la interfaz real.
- El "revisor de estudiante nuevo" prueba la app como una persona que la usa por primera vez; sus puntos de gusto quedan para que decida Josie.

## Historia de auditorías y lo ya corregido

Desde el 5/12 la app pasó por cinco rondas de auditoría completas y varias pruebas como estudiante nuevo; ninguna encontró algo crítico, y el único hallazgo alto (A3) está corregido.

| Fecha | Auditoría | Resultado | PRs |
| --- | --- | --- | --- |
| 14/12 | Segunda auditoría completa sobre `c250aae` + segunda revisión del revisor de estudiante nuevo | 0 crítico, 0 alto, 7 medios (2 nuevos), 1 regresión del #166 | #167 a #171 (aprobados por el auditor del CEQ; #171 unido) |
| 13/12 | Auditoría completa + revisión del revisor de estudiante nuevo | 0 crítico, 0 alto, 11 medios (13 de los 21 del 11/12 ya corregidos) | #162 a #166 (unidos el 14/12) |
| 11/12 | Auditoría de código 2 | 3 medios nuevos; verificó lo dicho en #124 a #127 | #128 a #138 (unidos el 11/12) |
| 11/12 | Auditoría independiente | 0 crítico, 1 alto (A3), 21 medios | #124 a #127 |
| 5/12 a 6/12 | Auditoría externa, Antigravity y compilación 7 | Correcciones de firma, textos y Atrás | #115, #117, #119 |
| 4/12 a 13/12 | Pruebas como estudiante nuevo (rondas 2 a 7) | Ajustes de uso | #104, #109, #140, #150, #153 |

### Lo más importante que ya está corregido en `main`

- **A3 (alto):** re-correr una migración vieja deshacía reglas nuevas. Ahora hay tabla de control y guarda en todas (#124, #126, #128).
- **A1:** el rol admin por correo exige correo confirmado.
- **M3:** "Contraseña nueva" exige un código canjeado.
- **M6:** materias solo de laboratorio firman con el laboratorio (Art. 35) (#162).
- **M7:** "Llegás a la firma" no aparece sin la nota del laboratorio.
- **M8:** borrar un final aprobado devuelve el estado anterior (`estado_antes_final`).
- **M9:** nota final entera de 2 a 5 (trigger).
- **M10, M13, M17, M18:** explicación de la firma, confirmaciones y glosario completo.
- **N-M1 (13/12):** un estudiante podía trabar la cola de recordatorios de todos; corregido en parte por #166 (CHECK de `aviso_minutos`, permisos por columna, 10 por persona por pasada) y por #171.
- **N-M2:** pasar una materia firmada a "Pendiente" pide confirmación.
- **N-M3 y M23:** el seed y los scripts ya no pisan lo editado en el panel ni reescriben migraciones viejas.

Los informes completos de cada ronda están fuera del repo; si necesitás el detalle de un código de hallazgo (por ejemplo N-M1), pedíselo a Josie.

## Pendiente y abierto

En `main` no hay nada crítico ni alto. Lo que sigue abierto se divide en PRs sin unir y decisiones de producto.

### PRs de esa ronda (a `c250aae` eran abiertos; #171 ya se unió, el #173 "Invitar admins por correo" toca `admins_por_correo`)

| PR | Rama | Qué cierra |
| --- | --- | --- |
| #167 | `claude/ficha-solo-laboratorio` | Ficha de materias solo de laboratorio (sin teoría), confirmación al pasar a Pendiente o a Cursando con una firma escondida (NL-1), Pasantía y Trabajo de Grado sin parciales (NL-2) |
| #168 | `claude/seed-y-documentos` | Seed igual a producción, control de nombres de migraciones con los 14 dígitos, CI que carga el seed |
| #169 | `claude/acceso-y-cuenta` | Enlaces del correo que fallaron, salida con solo huella, selectores que no bloquean la app |
| #170 | `claude/agenda-e-inicio` | Agenda, Inicio, contraste, errores en inglés, aviso de finales con hora de Paraguay |
| #171 | `claude/avisos-y-celulares` | Posponer un parcial ya avisado vuelve a avisar (regresión N2-B2), cola de recordatorios con contrapresión (N2-M1), celulares solo por la función y con tope (N2-M2), topes de largo y de filas, 5 fotos por día en Storage |

### Migraciones

- `20261213010000_recordatorios_y_limites.sql` (PR #166) y `20261214010000_avisos_y_celulares.sql` (PR #171): migraciones de Supabase aplicadas a mano por Josie, en ese orden; la segunda se frena sola si falta la primera. El estado en producción no se documenta acá.

### Pendientes de decisión de Josie (no son errores)

M4 (aprobación de fotos del carnet), N-B10 (Recu en "¿Cómo te fue?"), N-I5 (vigencia de la firma), B18 (firma a mano de 0 a 100), B22 (Listo gris con Aprobada), B25 (paso "Tu perfil" del recorrido), B29 ("Finales que me quedan" solo desde Estadísticas), B33 (versión 0.1.0 en todos los builds), N-C8 (títulos de recordatorios en la pantalla bloqueada), N-C3 (borrar fotos solo después de borrar la cuenta) y varios puntos de uso del revisor de estudiante nuevo (orden de Firma e Inicio, editar nombre y año, simplificar la ficha).

### Deuda conocida, sin error concreto

- M20: las reglas están repetidas en SQL, `src/lib` y el modo demo (180 menciones de `MODO_DEMO`).
- M21: `politicas.sql` no prueba `textos_app`, `reglamento_ajustes`, `cambiar_rol`, `guardar_materia_admin`, `materia_en_uso` ni Storage.
- M22: pantallas muy grandes (`agenda.tsx` 887 líneas, `materia/[id].tsx` 749).
- M24: sin pruebas en `auth.ts`, `pinGuardado.ts`, `almacenSeguro.ts`, `notificaciones.ts`, `biometria.ts` ni en `src/datos`.
- B37: sin reporte de fallos ni ErrorBoundary. `npm run lint` usa `--quiet` y esconde unas 180 advertencias de hooks.

## Qué conviene revisar

Lo más valioso es contrastar la lógica académica con el reglamento; la seguridad ya pasó por varias rondas, pero no la des por cerrada.

1. **Reglas de la facultad:** recorré la sección central fila por fila contra `src/lib/firma.ts`, `reglamento-fcq.ts`, `finales.ts`, `progreso.ts` y las funciones SQL que las repiten (`recalcular_final`, `guardar_final`, `recursar_materia`, `cursar_semestre_opuesto`). Buscá casos donde la app y la base calculen distinto.
2. **Artículos sin confirmar:** si tenés el texto del reglamento, confirmá los Art. 7, 9, 11, 23, 50 y 62 y la resolución que abre el semestre opuesto al plan 2018.
3. **PRs #167 a #170 y #173:** que no rompan una regla académica. Además, que la migración `20261214010000` (#171) se pueda correr dos veces y después de la `20261213010000`.
4. **Coherencia entre las tres copias de las reglas:** SQL, `src/lib` y el modo demo (M20).
5. **Seguridad nueva:** cualquier tabla o función agregada desde el 14/12, con RLS y su prueba en `politicas.sql`.

Para correr todo: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npx expo export` (Android y web), y la base en un Postgres 16 temporal con `supabase/tests/stub_supabase.sql`, las migraciones en orden y `supabase/tests/politicas.sql`, como hace `verificar.yml`.


## Asistente de reglamentos (22/12/2026)

- Pantalla `/asistente` (pestaña "Más" > "Preguntale a Curie"; chat con botón flotante en toda la app). La app llama a la función de Supabase `preguntar-reglamento`; la clave de la IA vive solo en sus secretos (`IA_CLAVE`, opcionales `IA_URL` e `IA_MODELO`; por defecto Google AI Studio, capa gratuita, pero sirve cualquier endpoint compatible con OpenAI).
- Responde SOLO con los pasajes que encuentra en `asistente_documentos` (cargados en el panel: Asistente de reglamentos) y en la guía de trámites, y muestra las fuentes. Sin pasajes parecidos no llama a la IA ("no lo encontré"). Sin clave o si la IA falla, devuelve los pasajes tal cual.
- Lo que preguntan de su propia carrera ("qué examen me falta rendir", "puedo cursar Física II", "mi promedio") se contesta en el celular con sus materias, sin IA y sin gastar consultas: `src/lib/curie-entender.ts` lleva cada palabra a una idea (rendir, faltar, firmar…), perdona errores de tipeo y exige entender TODAS las palabras; si queda una desconocida o de reglamento, la pregunta sigue a los textos. `src/lib/curie-respuestas.ts` arma la respuesta. Una respuesta personal equivocada es peor que un "no encontré": "tengo que", "si apruebo" o "cuántas oportunidades tengo" son reglamento, y una palabra común ("trabajar", "celular") no nombra una materia. Sin internet contesta con la copia guardada y dice de cuándo es. Para sumar una forma de preguntar: agregar la palabra al `LEXICO` y la frase a `curie-entender.test.ts`, y correr `curie-entender-reglamento.test.ts` (711 preguntas de reglamento contra los 14 planes). Una palabra que existe no se corrige como tipeo (`curie-palabras.ts`, generada con `scripts/curie-palabras.mjs`; créditos y licencia en `TERCEROS.md`), y una respuesta que no sabe aplicar un filtro (semestre, día, "este año") lo dice.
- A la IA no le llegan nunca las materias ni las notas (decisión de Josie, 26/12): la app manda solo la pregunta (y la anterior, si repregunta; con el tecleo corregido y las palabras del reglamento que suma `curie-tecleo.ts`), la carrera y el plan por nombre y hasta 4 mensajes de la charla, sin lo que contesta el celular ni la pregunta que lo pidió. Las frases que antes viajaban con un resumen ("mi situación académica", "cuándo puedo rendir Física II") se contestan en el celular (`fraseEntera` en `src/lib/curie-entender.ts`). La función `preguntar-reglamento` descarta el campo `contexto` y las preguntas sin respuesta del historial que mandan las versiones hasta la 0.1.296: hay que publicarla (con JWT apagado) antes de publicar Privacidad 1.8.
- Chat nuevo e historial (26/12): cada entrada a la app (abrirla, o volver después de más de un minuto afuera, lo mismo que espera el PIN) empieza con un chat vacío. No se cambia de chat si hay una respuesta en camino o que llegó mientras tanto, si se está leyendo un documento oficial o con un reporte abierto. La conversación abierta vive fuera de la pantalla (`src/lib/charla-curie.ts`) y se guarda sola en el celular (`src/lib/almacen-curie.ts`): una clave por conversación, por cuenta, las últimas 30 con 40 mensajes cada una. A la IA solo van mensajes de la conversación abierta. Todo se borra al cerrar sesión o eliminar la cuenta; si cambian estos números, cambiar también `legal.ts` y la página web de privacidad.
- Las preguntas de reglamento se preparan en el celular antes de mandarlas (`src/lib/curie-tecleo.ts`), porque la búsqueda del servidor compara palabras exactas: se corrige el tecleo sin tocar palabras que existen ("fañto a in ginal" pasa a "falto a un final", y la respuesta empieza con `Entendí: "…"`) y se agregan las palabras del reglamento ("falto" lleva "inasistencia"), que no se muestran nunca. Al sumar temas ahí, no usar cifras ni palabras que en `asistente_buscar` disparan otra búsqueda (requisito, habilitar, aprobar, cursar, secretaría). Si la IA arranca con "no encontré" y lo que sigue es de otra cosa, `limpiarRespuesta` (`src/lib/asistente.ts`) deja una sola frase; lo que el reglamento niega ("no hay justificativo") es una respuesta y no se toca. Las palabras que no se corrigen (nombres de materias, con ñ, apellidos) están en `PALABRAS_DEL_TECLEO`. Para medir la búsqueda: `scripts/medir-curie.mjs` con `curie-preguntas.txt` y `curie-preguntas-mal.txt` (en `src/lib/__tests__`), contra una base local con el reglamento completo cargado.
- Topes por persona y por día, total diario y apagado se editan en el panel (`asistente_ajustes`). No se guarda el texto de las preguntas, solo la cuenta (`asistente_consultas`), salvo lo que la persona decide reportar.
- Reportar una respuesta (lo pide Google Play a las apps con IA): "Reportar" debajo de cada respuesta redactada por la IA. Llega como sugerencia con la categoría "Reporte de Curie" (`src/lib/reporte-curie.ts`), sin tablas nuevas; el CEQ la lee y la responde en Panel > Sugerencias. La hoja muestra lo que se envía. Si la respuesta usó las materias o las notas de la persona, su texto no se manda.
- El documento inicial es un resumen del CEQ de los artículos 3, 31, 32, 35, 38, 40 a 46, 57 y 58 (los confirmados contra el PDF), no el texto completo: el CEQ debe pegar el reglamento completo y las resoluciones en el panel.

## Versión web para estudiantes (30/12/2026)

La misma app en el navegador, con la cuenta de cada uno, pensada para usarla en el iPhone y agregarla a la pantalla de inicio. Se arma con `npm run web:estudiantes` (`EXPO_PUBLIC_WEB=estudiantes`; en el código, `WEB_ESTUDIANTES`). Sin esa variable, la web es el editor de siempre.

- **Dirección propia:** lo que guarda un navegador se comparte entre las páginas de un mismo origen. Junto al editor, la sesión de un estudiante y la del administrador quedaban en el mismo lugar.
- **Dónde queda la sesión** (`src/lib/almacen-web.ts`): en el iPhone, en el navegador, como en la app. En una computadora, en la pestaña, salvo que se tilde "Mantener la sesión abierta". Chrome y Firefox devuelven esa memoria al reabrir una pestaña cerrada: por eso se anota la hora al dejar la página y, si no fue una recarga, se borra todo antes de que Supabase lea la sesión (`pestanaReabierta`). Hasta que alguien la reabre, los datos los tiene el navegador: a la persona se le dice que cierre la sesión al terminar, no que alcanza con cerrar la pestaña. Los datos de la persona pasan todos por `almacenPersonal`; AsyncStorage directo queda solo para marcas sin datos (lo controla `web-estudiantes.test.ts`).
- **Cerrar sesión** borra todo lo de la persona de ese navegador, también el PIN de esa cuenta. Desde la pantalla de bloqueo el PIN se conserva: si no, alcanzaba con salir y volver a entrar para sacárselo. Cierra solo ese navegador, no el celular. La sesión que otra pestaña pidió mantener no se toca. Al volver a una pestaña dormida, si lo guardado ya no es de la cuenta que se ve, la página se carga de nuevo.
- **El PIN en la web** frena a quien agarra el teléfono desbloqueado, nada más: la sesión no está cifrada con él. En una computadora no se ofrece, porque las herramientas del navegador la muestran igual.
- **Enlaces del correo:** solo sirven en el navegador que los pidió. En el iPhone fallan seguido (Gmail tiene su navegador, y la app de la pantalla de inicio no comparte nada con Safari), así que la página muestra un código para copiar y pegar donde se pidió (`EnlaceDelCorreo.tsx`). Es el mismo dato del enlace: solo no abre nada.
- **Qué no tiene:** huella, widget, leer el QR de un carnet con la cámara y el panel. Donde la app los ofrece, la web lo dice o no los muestra.
- **Notificaciones** (31/12/2026): las mismas que la app y con las mismas preferencias de Perfil. Cada 30 segundos `mandar_notificaciones_web` arma un envío por navegador anotado (`navegadores`) y llama con `pg_net` a la función `notificaciones-web` pasándole solo el número de lote. La función lo retira una sola vez (`tomar_lote_web`), cifra cada mensaje para su navegador (`cifrado.ts`, RFC 8291 y 8292) y anota cómo le fue (`cerrar_lote_web`).
  - **La clave la crea la función** la primera vez que se abre su dirección y queda en Supabase Vault (`clave_notificaciones_web`): nadie la ve ni la copia, y no va en el respaldo semanal. Si se pierde, se crea otra y cada navegador se vuelve a anotar solo al abrir la página (`mismaClave`).
  - **Se activan con un botón** (`ActivarAvisos.tsx`): Safari solo muestra el cartel pegado al toque. En el iPhone, solo desde la pantalla de inicio y con iOS 16.4 o más nuevo; si falta eso, la pantalla lo dice. En una computadora no se ofrecen, porque puede ser compartida.
  - **Sin repetir:** a un navegador de Android no se le manda nada si la cuenta ya recibe por la app (`recibe_por_la_app`). Lo que solo sirve en el panel tampoco va: la página no lo tiene.
  - **De quién es un navegador:** de una sola cuenta, la última que entró, y de la sesión con la que se anotó (`navegadores.sesion`). Cuando esa sesión se termina, también desde otro lado (salir en la app cierra todas), deja de recibir (`navegadores_que_reciben`) y se borra. La página, si se entera primero, se suelta sola (`soltarNavegador`). Cambiar la contraseña abre otra sesión de la misma cuenta y cierra la anterior: `useNotificaciones` se anota de nuevo cuando cambia la sesión, no solo la cuenta.
  - **El encargado nuevo entra al activar:** los demás cambios esperan a que se cierre la app, pero el que estaba puede no saber mostrar notificaciones (`encargadoAlDia`).
- **Todas las pantallas en el archivo principal** (`asyncRoutes` en `app.config.js`): Expo las separa en la web, una por archivo, y la primera vez que se abría cada una el efecto pasaba con la pantalla vacía y el contenido aparecía después de golpe.
- **Letras e íconos fuera de `node_modules`** (`sacarNodeModules` en `scripts/web-estudiantes.mjs`): Expo los deja en `assets/node_modules` y Cloudflare saltea en silencio las carpetas con ese nombre. La primera publicación (31/12) salió sin su letra ni sus íconos. El flujo ahora compara cada archivo publicado con el armado.
- **Safari:** abrir una página o compartir solo funciona pegado a un toque. Si pasó mucho entre el toque y el enlace, `UltimoToque.tsx` pide uno más. Lo guardado por una página que no está en la pantalla de inicio se borra a los 7 días sin abrirla: hay que volver a entrar.
