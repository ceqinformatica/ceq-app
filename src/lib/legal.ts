/**
 * Política de privacidad y términos y condiciones, para leerlos dentro de la app
 * (pantallas /privacidad y /terminos), sin abrir una página web.
 *
 * Tienen la misma forma y el mismo tono que los documentos de la página de reservas
 * del CEQ (reservas.ceq-una.com): redacción formal e impersonal ("el Usuario"),
 * términos definidos con mayúscula inicial y artículos numerados, con apartados
 * (2.1., 2.2.) e incisos (a, b, c). El contenido es el mismo de la versión anterior
 * (lo que la app hace hoy); solo cambió la redacción y la presentación.
 *
 * Los dos son un borrador hasta que el CEQ los revise: mientras `revisado` sea
 * false, la pantalla lo dice arriba. Al aprobarlos, poner `revisado: true` y la
 * fecha real en `actualizado`, y llevar los mismos cambios a la página web.
 */

/** Correo de contacto de la Secretaría de Informática del CEQ. */
export const CORREO_CONTACTO = 'informatica@ceq-una.com';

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
  /** Fecha de la última actualización, como se muestra ("16 de diciembre de 2026"). */
  actualizado: string;
  /** false mientras el CEQ no lo haya aprobado: la pantalla muestra un aviso de borrador. */
  revisado: boolean;
  intro: string;
  secciones: SeccionLegal[];
};

/** Encabezado de un artículo: "Artículo 3. Destinatarios y acceso". */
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

export const PRIVACIDAD: DocumentoLegal = {
  titulo: 'Política de privacidad',
  actualizado: '18 de diciembre de 2026',
  revisado: false,
  intro:
    `La presente Política de Privacidad (en adelante, la «Política») informa de qué manera el ${CEQ_COMPLETO} trata los datos personales de quienes utilizan Portal CEQ (en adelante, la «App»), su aplicación para ayudar a los estudiantes a organizar su vida académica: malla de la carrera, cálculo de firma, notas, horario, calendario, carnet de socio y comunicados del CEQ. Los términos con mayúscula inicial tienen el significado que les asignan los Términos y Condiciones.`,
  secciones: [
    {
      titulo: 'Datos personales que se tratan',
      bloques: [
        { tipo: 'parrafo', texto: 'Según el uso que haga de la App, se tratan los siguientes datos del Usuario:' },
        {
          tipo: 'incisos',
          items: [
            { titulo: 'Datos de inicio de sesión', texto: 'al iniciar sesión con correo electrónico, con Google o con Microsoft (si está habilitado), el nombre, el correo electrónico y la foto de perfil. La App no accede a Gmail, Drive, Outlook ni a ningún otro dato de esas cuentas.' },
            { titulo: 'Datos que carga el Usuario', texto: 'carrera y plan, año de ingreso, materias aprobadas y sus notas, evaluaciones, asistencia, horario, eventos y recordatorios.' },
            { titulo: 'Datos de socio', texto: 'si el Usuario es socio del CEQ, los datos de su carnet (nombre, cédula, número de socio, vigencia y foto), la fecha de pago y la observación que, en su caso, anote el CEQ, así como el registro de cada verificación de su carnet.' },
            { titulo: 'Solicitud de carnet', texto: 'si el Usuario solicita su carnet desde la App, el nombre, la cédula, la vigencia y la foto del carnet físico que envía para su revisión por el CEQ. La foto se conserva hasta que el Usuario elimine su cuenta.' },
            { titulo: 'Extracto de notas', texto: 'si el Usuario importa su extracto de notas, el archivo se lee una sola vez en su celular para cargar sus materias y no se guarda.' },
            { titulo: 'Notificaciones', texto: 'si el Usuario las activa, un identificador de su celular para enviarle avisos y recordatorios. Este identificador se borra al cerrar sesión o al eliminar la cuenta, salvo una copia en el registro de envíos recientes, que se borra automáticamente a los dos (2) días.' },
            { titulo: 'Sugerencias y encuestas', texto: 'el texto de las sugerencias que envíe el Usuario y su voto en las encuestas.' },
          ],
        },
      ],
    },
    {
      titulo: 'Finalidades',
      bloques: [
        { tipo: 'apartado', texto: 'Los datos se tratan exclusivamente para el funcionamiento de la App para el propio Usuario: mostrar su progreso, calcular su firma y sus promedios, y avisarle de fechas importantes.' },
        { tipo: 'apartado', texto: 'Los datos no se venden, no se utilizan con fines publicitarios y no se muestran a otros estudiantes. Solo acceden a ellos las personas y los proveedores de servicios que se indican en los artículos 3 y 4.' },
      ],
    },
    {
      titulo: 'Destinatarios y acceso',
      bloques: [
        { tipo: 'apartado', texto: 'Los datos académicos del Usuario (notas, evaluaciones, asistencia, horario y agenda) solo son visibles para el propio Usuario.' },
        { tipo: 'apartado', texto: 'Las personas que administran la App en el CEQ pueden ver, para dar soporte, el nombre, el correo electrónico, la cédula, la carrera, el plan, el año de ingreso, el rol en la App, la fecha de registro y el último ingreso del Usuario, y si su carnet está vigente. Pueden corregir su perfil y cambiarle el rol. No ven sus notas.' },
        { tipo: 'apartado', texto: 'Si el Usuario es socio, quienes administran la App también ven sus datos de socio, la foto de su carnet y el registro de sus verificaciones, y revisan las solicitudes de carnet con su foto.' },
        { tipo: 'apartado', texto: 'El CEQ habilita cuentas de validación de carnets a personas del CEQ y también a comercios. Quienes validan pueden escanear el código QR del carnet o buscar al socio por número de socio o por cédula, y ven su nombre, número de socio, cédula, carrera, vigencia y foto, y si tiene cuenta en la App. Cada consulta queda registrada, y las búsquedas manuales tienen un límite por hora.' },
        { tipo: 'apartado', texto: 'Las sugerencias las lee la comisión del CEQ y, mientras el Usuario conserve su cuenta, quienes administran la App ven quién envió cada una.' },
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
            { titulo: 'Google o Microsoft', texto: 'inicio de sesión, cuando el Usuario ingresa con esas cuentas.' },
            { titulo: 'Expo', texto: 'envío de notificaciones, que entrega a través de Google (Android) o Apple (iPhone).' },
            { titulo: 'Brevo', texto: 'envío de los correos de la App, como la confirmación de la cuenta, la recuperación de la contraseña o la recuperación del PIN.' },
          ],
        },
        { tipo: 'apartado', texto: 'Supabase y estos proveedores pueden almacenar los datos en servidores ubicados fuera de Paraguay.' },
        { tipo: 'apartado', texto: 'El PIN y el desbloqueo con huella o rostro funcionan en el propio celular del Usuario y no se envían a ningún servidor.' },
      ],
    },
    {
      titulo: 'Eliminación de la cuenta y de los datos',
      bloques: [
        { tipo: 'apartado', texto: 'El Usuario puede eliminar su cuenta en cualquier momento desde la App, con los siguientes pasos:' },
        { tipo: 'pasos', items: ['Ingresar a Perfil.', 'Desplazarse hasta el final.', 'Tocar «Eliminar mi cuenta».'] },
        { tipo: 'apartado', texto: 'Al eliminar la cuenta se borran, sin posibilidad de recuperación, el perfil, las materias, notas, evaluaciones, finales, horario, agenda y recordatorios del Usuario, y los celulares registrados para notificaciones.' },
        { tipo: 'apartado', texto: 'En ese mismo momento, la App borra desde el celular del Usuario las fotos de carnet que haya subido. Si ese borrado falla (por ejemplo, por falta de conexión), las fotos pueden quedar guardadas; en tal caso, el Usuario puede solicitar su eliminación por correo electrónico y el CEQ las borrará.' },
        { tipo: 'apartado', texto: 'El registro de los últimos envíos de notificaciones conserva una copia del identificador del celular por un plazo máximo de dos (2) días, vencido el cual se borra automáticamente.' },
        { tipo: 'apartado', texto: 'Se conservan las sugerencias enviadas, con su texto, ya sin vinculación con la cuenta, y los votos, sin vinculación con ninguna persona.' },
        { tipo: 'apartado', texto: 'Si el Usuario es socio, el CEQ conserva sus datos en su padrón de socios (nombre, cédula, número de socio, vigencia, fecha de pago y observación) y el registro de las verificaciones de su carnet, ya sin vincularlos a ninguna cuenta.' },
        { tipo: 'nota', texto: `Quien ya no tenga la App puede solicitar la eliminación de su cuenta escribiendo a ${CORREO_CONTACTO} desde el mismo correo con el que ingresa, con el asunto «Eliminar mi cuenta». El CEQ la eliminará dentro de los treinta (30) días y lo informará por correo electrónico.` },
      ],
    },
    {
      titulo: 'Acceso y rectificación',
      bloques: [
        { tipo: 'apartado', texto: 'Casi todos los datos que guarda la App los carga el propio Usuario, quien puede consultarlos y modificarlos en la App.' },
        { tipo: 'apartado', texto: `Para consultar o corregir datos que no pueda modificar por sí mismo, como sus datos de socio, el Usuario puede escribir a ${CORREO_CONTACTO}.` },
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
  actualizado: '18 de diciembre de 2026',
  revisado: false,
  intro:
    `Los presentes Términos y Condiciones de Uso (en adelante, los «Términos») regulan el uso de Portal CEQ, la aplicación del ${CEQ_COMPLETO}, y establecen lo que el Usuario puede esperar de ella.`,
  secciones: [
    {
      titulo: 'Definiciones',
      bloques: [
        { tipo: 'parrafo', texto: 'A los efectos de estos Términos, se entiende por:' },
        {
          tipo: 'lista',
          items: [
            { titulo: 'App', texto: 'Portal CEQ, la aplicación del CEQ para organizar la vida académica.' },
            { titulo: 'Usuario', texto: 'toda persona que crea una cuenta en la App y la utiliza.' },
            { titulo: 'Socio', texto: 'el Usuario que figura en el padrón de socios del CEQ.' },
            { titulo: 'Facultad', texto: 'la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción.' },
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
      titulo: 'Cuenta del Usuario',
      bloques: [
        { tipo: 'apartado', texto: 'El Usuario debe utilizar sus datos reales y tener una sola cuenta por persona.' },
        { tipo: 'apartado', texto: 'La cuenta es personal: el Usuario no debe compartirla y debe cuidar su contraseña y su PIN.' },
        { tipo: 'apartado', texto: 'El Usuario puede eliminar su cuenta en cualquier momento desde Perfil.' },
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
            { texto: 'Intentar sobrecargar, copiar de forma masiva o dañar el servicio.' },
          ],
        },
        { tipo: 'parrafo', texto: 'Ante un mal uso de la App, el CEQ podrá limitar o quitar el acceso a la cuenta involucrada.' },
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
      bloques: [{ tipo: 'apartado', texto: 'Si el CEQ modifica estos Términos, lo informará en la App y actualizará la fecha indicada al inicio.' }],
    },
    {
      titulo: 'Ley aplicable',
      bloques: [{ tipo: 'apartado', texto: 'Estos Términos se rigen por las leyes de la República del Paraguay.' }],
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
      return [`Secretaría de Informática del CEQ - ${CORREO_CONTACTO}`];
  }
}

/** Todos los textos de una sección. */
export function textosDeSeccion(s: SeccionLegal): string[] {
  return [s.titulo, ...s.bloques.flatMap(textosDeBloque)];
}

/** Todos los textos de un documento, para revisarlos de una vez (pruebas). */
export function textosDe(d: DocumentoLegal): string[] {
  return [d.titulo, d.actualizado, d.intro, ...d.secciones.flatMap(textosDeSeccion)];
}
