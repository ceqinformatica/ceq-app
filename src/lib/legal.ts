/**
 * Política de privacidad y términos y condiciones, para leerlos dentro de la app
 * (pantallas /privacidad y /terminos), sin abrir una página web.
 *
 * La política parte de la que está publicada en ceqinformatica.github.io/privacidad.html
 * (23/11/2026), corregida con lo que la app hace hoy (lo que ve la administración,
 * las solicitudes de carnet, qué se conserva al borrar la cuenta). Los términos son
 * nuevos. Los dos son un borrador hasta que el CEQ los revise: mientras `revisado`
 * sea false, la pantalla lo dice arriba. Al aprobarlos, poner `revisado: true` y
 * la fecha real en `actualizado`, y llevar los mismos cambios a la página web.
 */

/** Correo de contacto de la Secretaría de Informática del CEQ. */
export const CORREO_CONTACTO = 'informatica@ceq-una.com';

export type SeccionLegal = {
  titulo: string;
  /** Párrafos sueltos. */
  parrafos?: string[];
  /** Lista de puntos (cada uno, un párrafo corto). */
  puntos?: string[];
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

export const PRIVACIDAD: DocumentoLegal = {
  titulo: 'Política de privacidad',
  actualizado: '16 de diciembre de 2026',
  revisado: false,
  intro:
    'Portal CEQ, la app del Centro de Estudiantes de Química (CEQ) de la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción, ayuda a los estudiantes a organizar su vida académica: malla de la carrera, cálculo de firma, notas, horario, calendario, carnet de socio y comunicados del CEQ.',
  secciones: [
    {
      titulo: 'Qué datos usamos',
      puntos: [
        'Al iniciar sesión con correo, con Google o con Microsoft (si está habilitado): tu nombre, tu correo electrónico y tu foto de perfil. No accedemos a tu Gmail, tu Drive, tu Outlook ni a ningún otro dato de esas cuentas.',
        'Lo que cargás vos en la app: carrera y plan, año de ingreso, materias aprobadas y sus notas, evaluaciones, asistencia, horario, eventos y recordatorios.',
        'Si sos socio del CEQ: los datos de tu carnet (nombre, cédula, número de socio, vigencia y foto), más la fecha de pago y alguna observación que anote el CEQ, y el registro de cada vez que se verifica tu carnet.',
        'Si pedís tu carnet desde la app: el nombre, la cédula, la vigencia y la foto del carnet físico que mandás para que el CEQ la revise. La foto se guarda hasta que borres tu cuenta.',
        'Si importás tu extracto de notas: el archivo se lee en tu celular una sola vez para cargar tus materias y no se guarda.',
        'Si activás las notificaciones: un identificador de tu celular para enviarte avisos y recordatorios. Se borra al cerrar sesión o al borrar tu cuenta, salvo una copia en el registro de envíos recientes, que se borra sola en 2 días.',
        'Si mandás una sugerencia o votás en una encuesta: el texto de la sugerencia y tu voto.',
      ],
    },
    {
      titulo: 'Para qué los usamos',
      parrafos: [
        'Solo para que la app funcione para vos: mostrar tu progreso, calcular tu firma y tus promedios, y avisarte de fechas importantes. No vendemos tus datos, no los usamos para publicidad y no los mostramos a otros estudiantes. Solo los ven las personas y los servicios que se explican abajo.',
      ],
    },
    {
      titulo: 'Quién puede verlos',
      parrafos: [
        'Tus datos académicos (notas, evaluaciones, asistencia, horario y agenda) solo los ves vos.',
        'Las personas que administran la app en el CEQ pueden ver los datos de tu cuenta para dar soporte: nombre, correo, cédula, carrera, plan, año de ingreso, tu rol en la app, fecha de registro, último ingreso y si tu carnet está vigente. Pueden corregir tu perfil y cambiarte el rol. Si sos socio, también ven tus datos de socio, la foto de tu carnet y el registro de sus verificaciones, y revisan las solicitudes de carnet con su foto. No ven tus notas.',
        'Para verificar carnets, el CEQ habilita cuentas de validación: personas del CEQ y también comercios. Quien valida puede escanear tu QR o buscarte por número de socio o por cédula, y ve tu nombre, número de socio, cédula, carrera, vigencia, foto y si tenés cuenta en la app. Cada consulta queda registrada, y las búsquedas a mano tienen un límite por hora.',
        'Las sugerencias que envíes las lee la comisión del CEQ, y mientras tengas la cuenta la administración ve quién envió cada una. En las encuestas, nadie en la app puede ver qué votaste: la app guarda por separado que votaste y el voto.',
      ],
    },
    {
      titulo: 'Dónde se guardan',
      parrafos: [
        'En servidores de Supabase, con acceso protegido por usuario. Para funcionar, la app usa además estos servicios: Google o Microsoft, si entrás con esas cuentas; el servicio de notificaciones de Expo, que las entrega a través de Google (Android) o Apple (iPhone); y Brevo, que envía los correos de la app, como confirmar la cuenta, recuperar la contraseña o recuperar el PIN. Supabase y estos servicios pueden guardar los datos en servidores fuera de Paraguay.',
        'El PIN y el desbloqueo con huella o rostro funcionan en tu propio teléfono y no se envían a ningún servidor.',
      ],
    },
    {
      titulo: 'Borrar tus datos',
      parrafos: [
        'Podés borrar tu cuenta en cualquier momento desde la app: en Perfil, bajá hasta el final y tocá Eliminar mi cuenta. Se borran tu perfil, tus materias, notas, evaluaciones, finales, horario, agenda y recordatorios, y los celulares registrados para notificaciones. No se pueden recuperar.',
        'Las fotos de carnet que subiste las borra la app desde tu celular en ese mismo momento. Si eso falla (por ejemplo, sin conexión), pueden quedar guardadas: escribinos y las borramos. El registro de los últimos envíos de notificaciones guarda una copia del identificador de tu celular hasta 2 días, y después se borra solo.',
        'Las sugerencias que enviaste quedan con lo que escribiste, ya sin unirse a tu cuenta. Los votos quedan sin unirse a nadie. Si sos socio, el CEQ conserva tus datos en su padrón de socios (nombre, cédula, número de socio, vigencia, fecha de pago y observación) y el registro de las verificaciones de tu carnet, ya sin unirlos a ninguna cuenta.',
        `Si ya no tenés la app, escribí a ${CORREO_CONTACTO} desde el mismo correo con el que entrás, con el asunto "Eliminar mi cuenta". La borramos dentro de los 30 días y te avisamos por correo.`,
      ],
    },
    {
      titulo: 'Ver y corregir tus datos',
      parrafos: [
        `Casi todo lo que guardamos lo cargaste vos y lo podés ver y cambiar en la app. Para ver o corregir algo que no puedas cambiar vos, como tus datos de socio, escribí a ${CORREO_CONTACTO}.`,
      ],
    },
    {
      titulo: 'Contacto',
      parrafos: [`Secretaría de Informática del CEQ - ${CORREO_CONTACTO}`],
    },
  ],
};

export const TERMINOS: DocumentoLegal = {
  titulo: 'Términos y condiciones',
  actualizado: '16 de diciembre de 2026',
  revisado: false,
  intro:
    'Estos términos explican cómo se usa Portal CEQ, la app del Centro de Estudiantes de Química (CEQ) de la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción, y qué podés esperar de ella. Al crear tu cuenta, aceptás estos términos.',
  secciones: [
    {
      titulo: 'Qué es Portal CEQ',
      parrafos: [
        'Es una app gratuita del CEQ, administrada por su Secretaría de Informática, para ayudarte a organizar tu vida académica. No reemplaza los sistemas ni los trámites oficiales de la Facultad.',
      ],
    },
    {
      titulo: 'Tu cuenta',
      puntos: [
        'Usá tus datos reales y una sola cuenta por persona.',
        'La cuenta es personal: no la compartas. Cuidá tu contraseña y tu PIN.',
        'Podés borrar tu cuenta cuando quieras desde Perfil.',
      ],
    },
    {
      titulo: 'La información académica',
      parrafos: [
        'Los cálculos de firma, promedios, finales restantes y demás resultados son orientativos: salen de lo que cargás vos y de las reglas del reglamento de la Facultad cargadas en la app. Las fechas que publica el CEQ pueden cambiar.',
        'Lo que vale es lo que figura en la Facultad. Si algo no coincide, consultá en la Facultad y avisanos para corregir la app.',
      ],
    },
    {
      titulo: 'El carnet de socio',
      parrafos: [
        'El carnet digital es personal y solo vale mientras esté vigente. El CEQ da de alta, renueva y da de baja a los socios según su padrón.',
      ],
    },
    {
      titulo: 'Uso correcto',
      puntos: [
        'No intentes entrar a cuentas ajenas ni ver datos que no son tuyos.',
        'No uses la app para molestar a otras personas ni para cargar contenido falso u ofensivo, por ejemplo en las sugerencias.',
        'No intentes sobrecargar, copiar en masa ni dañar el servicio.',
      ],
      parrafos: ['Si alguien hace mal uso de la app, el CEQ puede limitar o quitar el acceso a esa cuenta.'],
    },
    {
      titulo: 'Disponibilidad',
      parrafos: [
        'La app la hacen y mantienen estudiantes. Puede tener errores o quedar sin servicio por momentos, y la vamos mejorando. Si encontrás un problema, escribinos.',
      ],
    },
    {
      titulo: 'Responsabilidad',
      parrafos: [
        'El CEQ no se hace responsable por decisiones que tomes solo a partir de los cálculos o las fechas de la app, ni por los datos que cargues mal, ni por los momentos en que la app no funcione. Antes de un trámite o un examen, confirmá en la Facultad.',
      ],
    },
    {
      titulo: 'Tus datos',
      parrafos: ['Cómo usamos y cuidamos tus datos está en la Política de privacidad, que podés leer desde la pantalla de inicio de sesión o desde tu Perfil.'],
    },
    {
      titulo: 'Cambios en estos términos',
      parrafos: ['Si cambiamos estos términos, lo avisamos en la app y actualizamos la fecha de arriba.'],
    },
    {
      titulo: 'Ley aplicable',
      parrafos: ['Estos términos se rigen por las leyes de la República del Paraguay.'],
    },
    {
      titulo: 'Contacto',
      parrafos: [`Secretaría de Informática del CEQ - ${CORREO_CONTACTO}`],
    },
  ],
};

/** Todos los textos de un documento, para revisarlos de una vez (pruebas). */
export function textosDe(d: DocumentoLegal): string[] {
  return [d.titulo, d.actualizado, d.intro, ...d.secciones.flatMap((s) => [s.titulo, ...(s.parrafos ?? []), ...(s.puntos ?? [])])];
}
