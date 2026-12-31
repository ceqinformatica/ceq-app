/**
 * Política de privacidad y términos y condiciones, para leerlos dentro de la app
 * (pantallas /privacidad y /terminos), sin abrir una página web.
 *
 * Tienen la misma forma y el mismo tono que los documentos de la página de reservas
 * del CEQ (reservas.ceq-una.com): redacción formal e impersonal ("el Usuario"),
 * términos definidos con mayúscula inicial y artículos numerados, con apartados
 * (2.1., 2.2.) e incisos (a, b, c). Lo que dicen sobre la app es lo que la app hace
 * hoy; además suman, adaptadas, las partes de reservas que la app no tenía (marco
 * normativo, responsable, derechos, seguridad, menores, jurisdicción y versión).
 *
 * Los dos son un borrador hasta que el CEQ los revise: mientras `revisado` sea
 * false, la pantalla lo dice arriba. Al aprobarlos, poner `revisado: true` y la
 * fecha real en `actualizado`, y llevar los mismos cambios a la página web.
 */

/** Correo de contacto de la Secretaría de Informática del CEQ. */
export const CORREO_CONTACTO = 'informatica@ceq-una.com';

/** Domicilio del CEQ, el mismo que figura en los documentos de la página de reservas. */
export const DOMICILIO_CEQ =
  'Centro de Estudiantes de Química, Facultad de Ciencias Químicas, Universidad Nacional de Asunción, Campus Universitario, San Lorenzo, Paraguay';

/** Ítem de una lista: un término o título corto opcional (en negrita) y su texto. */
export type ItemLegal = { titulo?: string; texto: string };

export type BloqueLegal =
  /** Párrafo sin número (por ejemplo, el que presenta una enumeración). */
  | { tipo: 'parrafo'; texto: string }
  /** Apartado numerado: se muestra como "3.2." según el artículo y su orden. */
  | { tipo: 'apartado'; texto: string }
  /** Incisos: se muestran como a), b), c). */
  | { tipo: 'incisos'; items: ItemLegal[] }
  /** Lista sin letras, con el término en negrita (definiciones, proveedores). */
  | { tipo: 'lista'; items: ItemLegal[] }
  /** Pasos numerados dentro de la app. */
  | { tipo: 'pasos'; items: string[] }
  /** Aviso destacado. */
  | { tipo: 'nota'; texto: string }
  /** Remisión a otro documento de la app, que se puede tocar para abrirlo. */
  | { tipo: 'remision'; texto: string; nombre: string; destino: '/privacidad' | '/terminos' }
  /** Contacto de la Secretaría de Informática, con el correo y un botón para escribir. */
  | { tipo: 'contacto' };

/** Un artículo del documento: "Artículo N. Título". */
export type SeccionLegal = {
  titulo: string;
  bloques: BloqueLegal[];
};

export type DocumentoLegal = {
  titulo: string;
  /** Número de versión, como en reservas ("1.0"). Cambia con cada modificación aprobada. */
  version: string;
  /** Fecha de la última actualización, como se muestra ("16 de diciembre de 2026"). */
  actualizado: string;
  /** false mientras el CEQ no lo haya aprobado: la pantalla muestra un aviso de borrador. */
  revisado: boolean;
  intro: string;
  secciones: SeccionLegal[];
};

/** Encabezado de un artículo: "Artículo 5. Destinatarios y acceso". */
export function encabezadoArticulo(numero: number, s: SeccionLegal): string {
  return `Artículo ${numero}. ${s.titulo}`;
}

/**
 * Número de cada bloque de un artículo: "3.1.", "3.2." para los apartados, en orden,
 * y null para los demás bloques.
 */
export function numerosDeApartados(numero: number, s: SeccionLegal): (string | null)[] {
  let n = 0;
  return s.bloques.map((b) => (b.tipo === 'apartado' ? `${numero}.${++n}.` : null));
}

/** Letra de un inciso según su posición: a), b), ..., z). */
export function letraInciso(i: number): string {
  return `${String.fromCharCode(97 + (i % 26))})`;
}

const CEQ_COMPLETO =
  'Centro de Estudiantes de Química de la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción (en adelante, el «CEQ»)';

/** Cuánto dura una suspensión. En la base lo dice fin_de_suspension() (20261231080000); una prueba compara los dos. */
export const MESES_SUSPENSION = 6;
export const DURACION_SUSPENSION = 'un semestre';

export const PRIVACIDAD: DocumentoLegal = {
  titulo: 'Política de privacidad',
  version: '1.11',
  actualizado: '31 de diciembre de 2026',
  revisado: false,
  intro:
    `La presente Política de Privacidad (en adelante, la «Política») informa de qué manera el ${CEQ_COMPLETO} trata los datos personales de quienes utilizan Portal FCQ (en adelante, la «App»), su aplicación para ayudar a los estudiantes a organizar su vida académica: malla de la carrera, cálculo de firma, notas, horario, calendario, carnet de socio y comunicados del CEQ. Los términos con mayúscula inicial tienen el significado que les asignan los Términos y Condiciones.`,
  secciones: [
    {
      titulo: 'Marco normativo',
      bloques: [
        { tipo: 'parrafo', texto: 'El tratamiento de datos personales se realiza conforme a la Constitución Nacional, en particular sus artículos 33 (derecho a la intimidad) y 135 (habeas data); a la Ley N° 1682/2001 «Que reglamenta la información de carácter privado» y sus modificaciones; y a la Ley N° 7593/2025 «De Protección de Datos Personales en la República del Paraguay», a cuyos principios el CEQ se adecua desde la vigencia de esta Política, así como a las demás normas aplicables y a las que las modifiquen o reglamenten.' },
      ],
    },
    {
      titulo: 'Responsable del tratamiento',
      bloques: [
        { tipo: 'parrafo', texto: `El responsable del tratamiento es el Centro de Estudiantes de Química, con domicilio en la Facultad de Ciencias Químicas, Universidad Nacional de Asunción, Campus Universitario, San Lorenzo, Paraguay. El tratamiento es gestionado por su Secretaría de Informática. Canal de contacto para cualquier asunto relativo a datos personales: ${CORREO_CONTACTO}.` },
      ],
    },
    {
      titulo: 'Datos personales que se tratan',
      bloques: [
        { tipo: 'parrafo', texto: 'Según el uso que haga de la App, se tratan los siguientes datos del Usuario:' },
        {
          tipo: 'incisos',
          items: [
            { titulo: 'Datos de inicio de sesión', texto: 'al iniciar sesión con correo electrónico, con Google o con Microsoft (si está habilitado), el nombre, el correo electrónico y la foto de perfil. La App no accede a Gmail, Drive, Outlook ni a ningún otro dato de esas cuentas.' },
            { titulo: 'Datos que carga el Usuario', texto: 'cédula, carrera y plan, año de ingreso (los de cada carrera, si lleva más de una), materias aprobadas y sus notas, evaluaciones, asistencia, horario, eventos y recordatorios, el día en que marca cada entrega como hecha, y los enlaces y notas que guarde en sus materias. El Usuario no debe guardar en ellos contraseñas ni datos personales de otras personas.' },
            { titulo: 'Datos de socio', texto: 'si el Usuario es socio del CEQ, los datos de su carnet (nombre, cédula, número de socio, vigencia y foto), la fecha de pago y la observación que, en su caso, anote el CEQ, así como el registro de cada verificación de su carnet.' },
            { titulo: 'Solicitud de carnet', texto: 'si el Usuario solicita su carnet desde la App, el nombre, la cédula, la vigencia y la foto del carnet físico que envía para su revisión por el CEQ. La foto se conserva hasta que el Usuario elimine su cuenta.' },
            { titulo: 'Extracto de notas', texto: 'si el Usuario importa su extracto de notas, el archivo se lee una sola vez en su celular para cargar sus materias y no se guarda.' },
            { titulo: 'Notificaciones', texto: 'si el Usuario las activa, un identificador de su celular, o de su navegador si utiliza la versión web, para enviarle avisos y recordatorios. Este identificador se borra al cerrar sesión o al eliminar la cuenta, salvo una copia en el registro de envíos recientes, que se borra automáticamente a los dos (2) días.' },
            { titulo: 'Consultas al asistente de reglamentos', texto: 'la pregunta que el Usuario escribe se envía, sin su nombre, a un servicio externo de inteligencia artificial para redactar la respuesta, junto con la pregunta anterior si repregunta, con el nombre de su carrera y de su plan y con los últimos mensajes de la conversación (hasta cuatro: las preguntas que ya respondió la inteligencia artificial y sus respuestas; lo que se respondió en el celular con sus datos académicos no se incluye) para entender a qué se refiere; no se envían sus materias, sus notas ni su avance: lo que pregunta sobre su propia carrera se responde en su celular, sin inteligencia artificial, y, si no se puede responder ahí, la pregunta se envía sin esos datos; en la pregunta se ajustan algunas palabras para buscar mejor (por ejemplo, los errores de tecleo), y lo demás se envía tal como el Usuario lo escribió, por lo que no debe incluir en ella sus notas ni otros datos personales; el CEQ no guarda la pregunta en sus servidores, salvo lo que el Usuario envíe al reportar una respuesta; las conversaciones con el asistente (preguntas, respuestas y las fuentes que se muestran; hasta las últimas treinta (30), con los últimos cuarenta (40) mensajes de cada una) quedan solo en el celular del Usuario (o en el navegador, si utiliza la App desde uno), salvo lo que envíe al reportar una respuesta, separadas por cuenta, y se borran desde el historial del chat (una por una o todas juntas), al cerrar sesión o al eliminar la cuenta; el CEQ solo registra la cuenta y la hora de cada consulta, para limitar cuántas se pueden hacer por día, y lo borra a los noventa (90) días.' },
            { titulo: 'Tutorías', texto: 'si el Usuario ofrece clases particulares, el nombre que escribe, las materias que enseña, la modalidad, su número de WhatsApp y una descripción. Cualquier persona con cuenta en la App, sea o no estudiante, puede ver esos datos y compartirlos, y el Usuario los publica solo después de aceptarlo expresamente. El número se entrega recién cuando alguien toca WhatsApp o compartir, con un tope por día. Puede editar, pausar o borrar su publicación en cualquier momento, salvo que el CEQ la haya sacado. De quien busca tutor solo se guarda cuántos números pidió en el día, no cuáles, y ese registro se borra la próxima vez que pide uno otro día o al eliminar la cuenta; el mensaje de WhatsApp se arma en su celular. Si el Usuario reporta una publicación, se guardan quién lo hizo, el motivo y el texto que escriba, que ve solo el CEQ, y cómo lo resolvió el CEQ; la persona reportada no ve quién la reportó, aunque administre la App, y su caso lo revisa otra persona del CEQ; si bloquea a alguien, se guarda quién bloqueó a quién, para no mostrarle sus publicaciones. Los bloqueos que hizo el Usuario se borran al eliminar su cuenta; sus reportes se conservan sin su nombre. Los reportes contra una publicación se conservan aunque se borre, hasta que la persona reportada elimine su cuenta; si vuelve a publicar, los que estén sin resolver pasan a la nueva publicación. Quienes administran la App ven quién hizo cada reporte y cuántos de los suyos se desestimaron mientras el Usuario conserve su cuenta. Si el CEQ saca una publicación, el Usuario no puede editarla ni borrarla: puede pedirle al CEQ su borrado, o eliminar su cuenta. En ese caso se conserva una huella de su correo (un código que se calcula a partir del correo y desde el cual no se lo puede leer), aunque elimine la cuenta, para que el CEQ revise su próxima publicación antes de que se vea; se borra cuando el CEQ le aprueba una.' },
            { titulo: 'Suspensión de la cuenta', texto: 'si el CEQ suspende la cuenta del Usuario, se guardan el motivo, la fecha, hasta cuándo dura, quién lo decidió, el reporte que la originó si se suspendió a quien lo hizo, la apelación que escriba el Usuario y la respuesta del CEQ. Lo ven el Usuario, salvo quién lo decidió y el reporte, y quienes administran la App. También se guarda la huella de su correo. Si el Usuario elimina su cuenta suspendida, se borra el texto de su apelación y se conservan el motivo, las fechas, la respuesta y la huella, sin su nombre ni su correo, para que la suspensión siga hasta la misma fecha si vuelve a registrarse con el mismo correo; se borran al llegar esa fecha, o antes si el CEQ levanta la suspensión. Si el Usuario conserva su cuenta, la huella se borra cuando la suspensión termina o se levanta, y el resto queda en el panel del CEQ hasta que elimine la cuenta.' },
            { titulo: 'Sugerencias, reportes y encuestas', texto: 'el texto de las sugerencias que envíe el Usuario y su voto en las encuestas; y, si el Usuario reporta una respuesta del asistente Curie, el motivo, su comentario, la pregunta y la respuesta, que la App le muestra antes de enviarlos. Si la respuesta usó sus datos académicos, el texto de esa respuesta no se envía. La pregunta y el comentario se envían tal como los escribió el Usuario, por lo que no debe incluir en ellos sus notas ni otros datos personales.' },
          ],
        },
      ],
    },
    {
      titulo: 'Finalidades',
      bloques: [
        { tipo: 'apartado', texto: 'Los datos se tratan exclusivamente para el funcionamiento de la App para el propio Usuario: mostrar su progreso, calcular su firma y sus promedios, y avisarle de fechas importantes.' },
        { tipo: 'apartado', texto: 'Los datos no se venden, no se utilizan con fines publicitarios y no se muestran a otros estudiantes, salvo lo que el propio Usuario decida publicar en Tutorías. Solo acceden a ellos las personas y los proveedores de servicios que se indican en los artículos 5 y 6.' },
      ],
    },
    {
      titulo: 'Destinatarios y acceso',
      bloques: [
        { tipo: 'apartado', texto: 'Los datos académicos del Usuario (notas, evaluaciones, asistencia, horario, agenda, y los enlaces y notas que guarde en sus materias) solo son visibles para el propio Usuario. La App no envía esos datos, ni las materias del Usuario, a los servicios de inteligencia artificial (ver el apartado de inteligencia artificial).' },
        { tipo: 'apartado', texto: 'Las personas que administran la App en el CEQ pueden ver, para dar soporte, el nombre, el correo electrónico, la foto de perfil, la cédula, la carrera, el plan, el año de ingreso, el rol en la App, la fecha de registro y el último ingreso del Usuario, y si su carnet está vigente. Pueden corregir su perfil y cambiarle el rol. No ven sus notas.' },
        { tipo: 'apartado', texto: 'Si el Usuario es socio, quienes administran la App también ven sus datos de socio, la foto de su carnet y el registro de sus verificaciones, y revisan las solicitudes de carnet con su foto.' },
        { tipo: 'apartado', texto: 'El CEQ habilita cuentas de validación de carnets a personas del CEQ y también a comercios. Quienes validan pueden escanear el código QR del carnet o buscar al socio por número de socio o por cédula, y ven su nombre, número de socio, cédula, carrera, vigencia y foto, y si tiene cuenta en la App. Cada consulta queda registrada, y las búsquedas manuales tienen un límite por hora.' },
        { tipo: 'apartado', texto: 'Las sugerencias, incluidos los reportes de respuestas de Curie, las lee la Comisión Directiva del CEQ y, mientras el Usuario conserve su cuenta, quienes administran la App ven quién envió cada una.' },
        { tipo: 'apartado', texto: 'Lo que el Usuario publica en Tutorías (nombre, materias, modalidad, descripción y número de WhatsApp) puede verlo cualquier persona con cuenta en la App.' },
        { tipo: 'apartado', texto: 'En las encuestas, nadie en la App puede ver qué votó cada Usuario: la App guarda por separado el registro de que votó y el voto.' },
      ],
    },
    {
      titulo: 'Almacenamiento y proveedores de servicios',
      bloques: [
        { tipo: 'apartado', texto: 'Los datos se guardan en servidores de Supabase. Para su funcionamiento, la App utiliza los siguientes proveedores de servicios:' },
        {
          tipo: 'lista',
          items: [
            { titulo: 'Supabase', texto: 'almacenamiento de los datos de la App, con acceso protegido por usuario.' },
            { titulo: 'GitHub', texto: 'preparación y almacenamiento de las copias de seguridad cifradas de la base de datos, en un repositorio privado.' },
            { titulo: 'Google o Microsoft', texto: 'inicio de sesión, cuando el Usuario ingresa con esas cuentas.' },
            { titulo: 'Expo', texto: 'envío de las notificaciones de la aplicación, que entrega a través de Google (Android) o Apple (iPhone).' },
            { titulo: 'Google, Apple, Mozilla o Microsoft', texto: 'entrega de las notificaciones de la versión para navegador, según el que utilice el Usuario. El contenido se les envía cifrado: solo lo puede leer el navegador del Usuario.' },
            { titulo: 'Servicios de inteligencia artificial (Cloudflare y, como respaldo, Groq)', texto: 'asistente Curie: se envía, sin su nombre, la pregunta del Usuario (y la anterior, si repregunta), el nombre de su carrera y de su plan y los últimos mensajes de la conversación con el asistente (hasta cuatro: las preguntas que ya respondió la inteligencia artificial y sus respuestas; lo que se respondió en el celular con sus datos académicos no se incluye). No se envían sus materias, sus notas ni su avance. Esos servicios pueden conservar lo que reciben según sus propios términos. El Usuario no debe escribir en sus preguntas sus notas ni otros datos personales. El CEQ solo guarda en sus servidores cuántas consultas hace cada cuenta por día (no la pregunta) y borra ese registro a los 90 días. El historial del chat se guarda únicamente en el celular del Usuario (o en el navegador, si utiliza la App desde uno), salvo lo que el Usuario decida enviar al CEQ al reportar una respuesta.' },
            { titulo: 'Cloudflare', texto: 'publicación de la versión de la App para navegador. Recibe los datos técnicos de cada visita, como la dirección IP, y no los datos que carga el Usuario.' },
            { titulo: 'Brevo', texto: 'envío de los correos de la App, como la confirmación de la cuenta, la recuperación de la contraseña o la recuperación del PIN.' },
          ],
        },
        { tipo: 'apartado', texto: 'Supabase y estos proveedores pueden almacenar los datos en servidores ubicados fuera de Paraguay.' },
        { tipo: 'apartado', texto: 'Si el Usuario utiliza la App desde un navegador, su sesión, una copia de los datos que ve y sus conversaciones con el asistente se guardan en ese navegador, y se borran de él al cerrar sesión. Solo permanecen el aspecto elegido y, si cerró sesión desde la pantalla de bloqueo, el PIN. En una computadora, si no pide mantener la sesión abierta, la App también los borra cuando se vuelve a abrir después de haber cerrado la pestaña; hasta entonces, el navegador puede conservarlos. Por eso, en una computadora compartida el Usuario debe cerrar sesión al terminar.' },
        { tipo: 'apartado', texto: 'El PIN y el desbloqueo con huella o rostro funcionan en el propio celular del Usuario y no se envían a ningún servidor.' },
      ],
    },
    {
      titulo: 'Eliminación de la cuenta y de los datos',
      bloques: [
        { tipo: 'apartado', texto: 'El Usuario puede eliminar su cuenta en cualquier momento desde la App, con los siguientes pasos:' },
        { tipo: 'pasos', items: ['Ingresar a Perfil.', 'Desplazarse hasta el final.', 'Tocar «Eliminar mi cuenta».'] },
        { tipo: 'apartado', texto: 'Al eliminar la cuenta se borran de la App, en forma definitiva para el Usuario, el perfil, las materias, notas, evaluaciones, finales, horario, agenda y recordatorios del Usuario, los enlaces y notas que guardó en sus materias, su publicación de tutorías, y los celulares y navegadores registrados para notificaciones. Si el CEQ le había sacado una publicación o suspendido la cuenta, se conserva lo que indica el artículo 3.' },
        { tipo: 'apartado', texto: 'Antes de eliminar la cuenta, la App borra desde el celular del Usuario las fotos de carnet que haya subido. Si ese borrado falla (por ejemplo, por falta de conexión), la cuenta no se elimina y la App lo informa; en tal caso, el Usuario puede intentarlo de nuevo o solicitar la eliminación por correo electrónico.' },
        { tipo: 'apartado', texto: 'El registro de los últimos envíos de notificaciones conserva una copia del identificador del celular o del navegador por un plazo máximo de dos (2) días, vencido el cual se borra automáticamente.' },
        { tipo: 'apartado', texto: 'Se conservan las sugerencias y los reportes enviados, con su texto, ya sin vinculación con la cuenta, y los votos, sin vinculación con ninguna persona.' },
        { tipo: 'apartado', texto: 'Si el Usuario es socio, el CEQ conserva sus datos en su padrón de socios (nombre, cédula, número de socio, vigencia, fecha de pago y observación) y el registro de las verificaciones de su carnet, ya sin vincularlos a ninguna cuenta.' },
        { tipo: 'apartado', texto: 'Los datos eliminados pueden permanecer en las copias de seguridad cifradas del CEQ. Se hace una copia por semana y se conservan las últimas veintiséis (26), normalmente unos seis (6) meses: al hacerse una copia nueva, la más antigua se borra. Las copias incluyen toda la base de datos: los datos de la cuenta, entre ellos el correo electrónico y la contraseña protegida con hash, y los registros mencionados en esta Política, aunque su plazo de borrado en la App sea menor. No incluyen los archivos, como las fotos de carnet.' },
        { tipo: 'apartado', texto: 'Las copias de seguridad se utilizan únicamente para recuperar el servicio ante una falla o una pérdida de datos. Si se restaura una copia, el CEQ volverá a eliminar las cuentas que se hubieran eliminado después de ella, en la medida en que pueda identificarlas.' },
        { tipo: 'nota', texto: `Quien ya no tenga la App puede solicitar la eliminación de su cuenta escribiendo a ${CORREO_CONTACTO} desde el mismo correo con el que ingresa, con el asunto «Eliminar mi cuenta». El CEQ la eliminará dentro de los treinta (30) días y lo informará por correo electrónico.` },
      ],
    },
    {
      titulo: 'Derechos del titular',
      bloques: [
        { tipo: 'apartado', texto: 'El titular de los datos puede ejercer, en forma gratuita, los derechos de acceso, rectificación, actualización, supresión y oposición al tratamiento, así como revocar su consentimiento y ejercer los demás derechos que le reconozca la legislación vigente, incluida la garantía constitucional de habeas data.' },
        { tipo: 'apartado', texto: 'Casi todos los datos que guarda la App los carga el propio Usuario, quien puede consultarlos y modificarlos en la App, y eliminarlos como se indica en el artículo 7.' },
        { tipo: 'apartado', texto: `Para consultar o corregir datos que no pueda modificar por sí mismo, como sus datos de socio, o para ejercer cualquier otro derecho, el Usuario puede escribir a ${CORREO_CONTACTO}, preferentemente desde el correo con el que ingresa a la App, indicando el derecho que ejerce y los datos a los que se refiere. El CEQ podrá solicitar información adicional razonable para verificar la identidad del solicitante y responderá en un plazo máximo de quince (15) días hábiles desde la recepción de la solicitud. La eliminación de la cuenta solicitada por correo electrónico se realiza en el plazo indicado en el artículo 7.` },
        { tipo: 'apartado', texto: 'Si el titular considera que su solicitud no fue debidamente atendida, podrá recurrir ante la autoridad de control competente o ante los órganos jurisdiccionales de la República del Paraguay.' },
      ],
    },
    {
      titulo: 'Medidas de seguridad',
      bloques: [
        { tipo: 'apartado', texto: 'El CEQ aplica medidas técnicas y organizativas razonables para proteger los datos contra su pérdida, alteración, acceso no autorizado o divulgación, entre ellas:' },
        {
          tipo: 'incisos',
          items: [
            { texto: 'cifrado de las comunicaciones entre la App y sus servidores (HTTPS);' },
            { texto: 'contraseñas protegidas con hash por el servicio de inicio de sesión;' },
            { texto: 'acceso a los datos protegido por usuario, de modo que cada Usuario solo accede a sus propios datos (salvo lo que otros publican en Tutorías) y quienes administran la App no acceden a sus datos académicos;' },
            { texto: 'copias de seguridad semanales de la base de datos, cifradas y guardadas en un repositorio privado;' },
            { texto: 'registro de cada consulta y límite por hora a las búsquedas manuales;' },
            { texto: 'PIN y desbloqueo con huella o rostro que funcionan solo en el celular del Usuario.' },
          ],
        },
        { tipo: 'apartado', texto: 'Ningún sistema es completamente invulnerable. En caso de un incidente de seguridad que afecte datos personales, el CEQ adoptará sin demora las medidas necesarias para mitigarlo, lo comunicará a los titulares afectados y, cuando corresponda, a la autoridad competente.' },
      ],
    },
    {
      titulo: 'Menores de edad',
      bloques: [
        { tipo: 'parrafo', texto: 'La App está dirigida a los estudiantes de la Facultad de Ciencias Químicas. Los datos de personas menores de dieciocho (18) años solo podrán proporcionarse con la autorización de su padre, madre o tutor.' },
      ],
    },
    {
      titulo: 'Modificaciones',
      bloques: [
        { tipo: 'parrafo', texto: 'El CEQ podrá modificar esta Política para adecuarla a cambios normativos o de la App. La versión vigente se publica en la App, con indicación de su número de versión y su fecha de actualización. Cuando los cambios sean sustanciales, se informarán de manera visible en la App.' },
      ],
    },
    {
      titulo: 'Contacto',
      bloques: [
        { tipo: 'parrafo', texto: 'Para cualquier consulta sobre esta Política o sobre el tratamiento de sus datos, el Usuario puede dirigirse a la Secretaría de Informática del CEQ:' },
        { tipo: 'contacto' },
      ],
    },
  ],
};

export const TERMINOS: DocumentoLegal = {
  titulo: 'Términos y condiciones',
  version: '1.2',
  actualizado: '30 de diciembre de 2026',
  revisado: false,
  intro:
    `Los presentes Términos y Condiciones de Uso (en adelante, los «Términos») regulan el uso de Portal FCQ, la aplicación del ${CEQ_COMPLETO}, y establecen lo que el Usuario puede esperar de ella.`,
  secciones: [
    {
      titulo: 'Definiciones',
      bloques: [
        { tipo: 'parrafo', texto: 'A los efectos de estos Términos, se entiende por:' },
        {
          tipo: 'lista',
          items: [
            { titulo: 'App', texto: 'Portal FCQ, la aplicación del CEQ para organizar la vida académica.' },
            { titulo: 'Usuario', texto: 'toda persona que crea una cuenta en la App y la utiliza.' },
            { titulo: 'Socio', texto: 'el Usuario que figura en el padrón de socios del CEQ.' },
            { titulo: 'Facultad', texto: 'la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción.' },
            { titulo: 'Comisión Directiva', texto: 'el órgano de conducción del CEQ.' },
          ],
        },
      ],
    },
    {
      titulo: 'Aceptación',
      bloques: [{ tipo: 'apartado', texto: 'Al crear su cuenta, el Usuario acepta estos Términos.' }],
    },
    {
      titulo: 'Naturaleza del servicio',
      bloques: [
        { tipo: 'apartado', texto: 'La App es un servicio gratuito del CEQ, administrado por su Secretaría de Informática, para ayudar al Usuario a organizar su vida académica.' },
        { tipo: 'apartado', texto: 'La App no reemplaza los sistemas ni los trámites oficiales de la Facultad.' },
      ],
    },
    {
      titulo: 'Capacidad del Usuario',
      bloques: [
        { tipo: 'apartado', texto: 'El Usuario declara ser mayor de edad o contar con la autorización de su padre, madre o tutor, quien será responsable del cumplimiento de estos Términos.' },
      ],
    },
    {
      titulo: 'Cuenta del Usuario',
      bloques: [
        { tipo: 'apartado', texto: 'El Usuario debe utilizar sus datos reales y tener una sola cuenta por persona.' },
        { tipo: 'apartado', texto: 'La cuenta es personal: el Usuario no debe compartirla y debe cuidar su contraseña y su PIN.' },
        { tipo: 'apartado', texto: 'El Usuario puede eliminar su cuenta en cualquier momento desde Perfil.' },
      ],
    },
    {
      titulo: 'Tutorías entre estudiantes',
      bloques: [
        { tipo: 'apartado', texto: 'La App permite que los estudiantes ofrezcan y busquen clases particulares. El CEQ solo facilita el contacto: no organiza, controla ni garantiza las clases, su calidad ni su precio, que se acuerdan directamente entre las personas.' },
        { tipo: 'apartado', texto: 'Quien ofrece clases debe publicar datos verdaderos, usar un número de WhatsApp que sea suyo y es responsable de lo que publica. No se pueden publicar contenidos ofensivos, engañosos o publicitarios.' },
        { tipo: 'apartado', texto: 'Cualquier Usuario puede reportar o bloquear una publicación. El CEQ puede sacar las publicaciones que incumplan estos Términos y revisar antes de que se vea la siguiente publicación de esa persona.' },
        { tipo: 'apartado', texto: 'Están prohibidos los reportes falsos: reportar a propósito una publicación con un motivo que no es cierto, o para perjudicar a quien la hizo. El CEQ puede ver quién hizo cada reporte, y un reporte falso es motivo de suspensión de la cuenta. Un reporte hecho de buena fe no se sanciona, aunque el CEQ decida mantener la publicación.' },
      ],
    },
    {
      titulo: 'Información académica',
      bloques: [
        { tipo: 'apartado', texto: 'Los cálculos de firma, promedios, finales restantes y demás resultados que muestra la App son orientativos: se obtienen de los datos que carga el Usuario y de las reglas del reglamento de la Facultad cargadas en la App.' },
        { tipo: 'apartado', texto: 'Las fechas que publica el CEQ pueden cambiar.' },
        { tipo: 'nota', texto: 'Prevalece lo que figura en la Facultad. Ante cualquier diferencia, se recomienda al Usuario consultar en la Facultad y avisar al CEQ para corregir la App.' },
      ],
    },
    {
      titulo: 'Carnet de socio',
      bloques: [
        { tipo: 'apartado', texto: 'El carnet digital es personal y solo es válido mientras esté vigente.' },
        { tipo: 'apartado', texto: 'El CEQ da de alta, renueva y da de baja a los Socios según su padrón.' },
      ],
    },
    {
      titulo: 'Conductas prohibidas',
      bloques: [
        { tipo: 'parrafo', texto: 'Queda prohibido al Usuario:' },
        {
          tipo: 'incisos',
          items: [
            { texto: 'Intentar acceder a cuentas ajenas o a datos que no le pertenecen.' },
            { texto: 'Utilizar la App para molestar a otras personas o para cargar contenido falso u ofensivo, por ejemplo en las sugerencias.' },
            { texto: 'Hacer reportes falsos.' },
            { texto: 'Intentar sobrecargar, copiar de forma masiva o dañar el servicio.' },
          ],
        },
        { tipo: 'parrafo', texto: 'Ante un mal uso de la App, el CEQ podrá suspender la cuenta involucrada, como indica el artículo siguiente.' },
      ],
    },
    {
      titulo: 'Suspensión de una cuenta y apelación',
      bloques: [
        { tipo: 'apartado', texto: 'El CEQ puede suspender una cuenta cuando el Usuario:' },
        {
          tipo: 'incisos',
          items: [
            { texto: 'Hace reportes falsos.' },
            { texto: 'Publica en Tutorías datos falsos, un número de WhatsApp que no es suyo o contenidos ofensivos, engañosos o publicitarios.' },
            { texto: 'Usa la App para molestar a otras personas o para cargar contenido falso u ofensivo.' },
            { texto: 'Intenta acceder a cuentas ajenas o a datos que no le pertenecen.' },
            { texto: 'Intenta sobrecargar, copiar de forma masiva o dañar el servicio.' },
          ],
        },
        { tipo: 'apartado', texto: `La suspensión dura ${DURACION_SUSPENSION}, contado como ${MESES_SUSPENSION} meses desde el día en que se decide, y termina sola en esa fecha. El Usuario ve la fecha al abrir la App.` },
        { tipo: 'apartado', texto: 'La suspensión quita el acceso a la App. La decide una persona de la administración del CEQ, nunca un sistema automático, y siempre con un motivo, que el Usuario puede leer al abrir la App.' },
        { tipo: 'apartado', texto: 'El Usuario con la cuenta suspendida puede apelar una vez desde la App. La administración del CEQ lee la apelación y le responde en la misma pantalla, y puede mantener la suspensión o levantarla. También puede levantarla antes de la fecha sin que haya una apelación.' },
        { tipo: 'apartado', texto: 'Mientras dure la suspensión, el Usuario conserva la posibilidad de leer estos Términos y la Política de Privacidad, cerrar sesión y eliminar su cuenta. Si se registra de nuevo con el mismo correo, la suspensión continúa hasta la misma fecha.' },
        { tipo: 'apartado', texto: 'Si se suspende al Usuario por lo que publicó en Tutorías, el CEQ también saca la publicación. No vuelve sola al terminar la suspensión: antes la tiene que aprobar el CEQ.' },
        { tipo: 'apartado', texto: 'La suspensión alcanza solo a la App: no cambia la condición de Socio ni los derechos del Usuario en el CEQ o en la Facultad.' },
      ],
    },
    {
      titulo: 'Disponibilidad',
      bloques: [
        { tipo: 'apartado', texto: 'La App es desarrollada y mantenida por estudiantes. Puede presentar errores o quedar sin servicio por momentos, y se mejora de forma continua.' },
        { tipo: 'apartado', texto: `El Usuario puede informar cualquier problema escribiendo a ${CORREO_CONTACTO}.` },
      ],
    },
    {
      titulo: 'Limitación de responsabilidad',
      bloques: [
        { tipo: 'parrafo', texto: 'El CEQ no se hace responsable por:' },
        {
          tipo: 'incisos',
          items: [
            { texto: 'las decisiones que el Usuario tome únicamente a partir de los cálculos o las fechas de la App;' },
            { texto: 'los datos que el Usuario cargue de forma incorrecta;' },
            { texto: 'los períodos en que la App no funcione.' },
          ],
        },
        { tipo: 'nota', texto: 'Antes de realizar un trámite o rendir un examen, se recomienda al Usuario confirmar la información en la Facultad.' },
      ],
    },
    {
      titulo: 'Datos personales',
      bloques: [
        { tipo: 'remision', texto: 'El tratamiento de los datos del Usuario se rige por la Política de Privacidad, que puede consultarse desde la pantalla de inicio de sesión o desde el Perfil.', nombre: 'Política de privacidad', destino: '/privacidad' },
      ],
    },
    {
      titulo: 'Modificaciones',
      bloques: [{ tipo: 'apartado', texto: 'Si el CEQ modifica estos Términos, lo informará en la App y actualizará el número de versión y la fecha indicados al inicio.' }],
    },
    {
      titulo: 'Ley aplicable y jurisdicción',
      bloques: [
        { tipo: 'apartado', texto: 'Estos Términos se rigen por las leyes de la República del Paraguay.' },
        { tipo: 'apartado', texto: 'Las partes procurarán resolver de buena fe cualquier controversia, en primer lugar, mediante comunicación con el CEQ y, de ser necesario, ante la Comisión Directiva. De no lograrse una solución, serán competentes los juzgados y tribunales de la República del Paraguay.' },
      ],
    },
    {
      titulo: 'Contacto',
      bloques: [
        { tipo: 'parrafo', texto: 'Para consultas relativas a estos Términos, el Usuario puede dirigirse a la Secretaría de Informática del CEQ:' },
        { tipo: 'contacto' },
      ],
    },
  ],
};

/** Textos de un bloque, para revisarlos (pruebas). */
function textosDeBloque(b: BloqueLegal): string[] {
  switch (b.tipo) {
    case 'parrafo':
    case 'apartado':
    case 'nota':
      return [b.texto];
    case 'remision':
      return [b.texto, b.nombre];
    case 'incisos':
    case 'lista':
      return b.items.flatMap((i) => (i.titulo ? [i.titulo, i.texto] : [i.texto]));
    case 'pasos':
      return b.items;
    case 'contacto':
      return [`Secretaría de Informática del CEQ - ${CORREO_CONTACTO}`, DOMICILIO_CEQ];
  }
}

/** Todos los textos de una sección. */
export function textosDeSeccion(s: SeccionLegal): string[] {
  return [s.titulo, ...s.bloques.flatMap(textosDeBloque)];
}

/** Todos los textos de un documento, para revisarlos de una vez (pruebas). */
export function textosDe(d: DocumentoLegal): string[] {
  return [d.titulo, d.version, d.actualizado, d.intro, ...d.secciones.flatMap(textosDeSeccion)];
}
