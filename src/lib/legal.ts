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
 *
 * Cada sección se arma con bloques (párrafo, lista, datos, servicios, pasos, nota,
 * referencia a otro documento, contacto) para que la pantalla los muestre ordenados
 * y no como un solo bloque de texto.
 */

/** Correo de contacto de la Secretaría de Informática del CEQ. */
export const CORREO_CONTACTO = 'informatica@ceq-una.com';

import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

/** Nombre de un ícono de Ionicons. */
export type IconoLegal = ComponentProps<typeof Ionicons>['name'];

/** Ítem de una lista: un título corto opcional (en negrita) y su texto. */
export type ItemLegal = { titulo?: string; texto: string };

export type BloqueLegal =
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'lista'; items: ItemLegal[] }
  /** Datos sueltos que se muestran como etiquetas (por ejemplo, lo que ve un admin). */
  | { tipo: 'datos'; titulo: string; items: string[] }
  /** Servicios externos: nombre y para qué se usan. */
  | { tipo: 'servicios'; items: { nombre: string; uso: string }[] }
  /** Pasos numerados dentro de la app. */
  | { tipo: 'pasos'; titulo: string; items: string[] }
  /** Aviso destacado. */
  | { tipo: 'nota'; texto: string }
  /** Referencia a otro documento o a una norma: se muestra como cita. */
  | { tipo: 'cita'; texto: string; fuente: string; destino?: '/privacidad' | '/terminos' }
  /** Tarjeta con el correo de contacto. */
  | { tipo: 'contacto' };

export type SeccionLegal = {
  titulo: string;
  icono: IconoLegal;
  bloques: BloqueLegal[];
};

export type DocumentoLegal = {
  titulo: string;
  icono: IconoLegal;
  /** Fecha de la última actualización, como se muestra ("16 de diciembre de 2026"). */
  actualizado: string;
  /** false mientras el CEQ no lo haya aprobado: la pantalla muestra un aviso de borrador. */
  revisado: boolean;
  intro: string;
  secciones: SeccionLegal[];
};

const CONTACTO: SeccionLegal = {
  titulo: 'Contacto',
  icono: 'mail-outline',
  bloques: [{ tipo: 'contacto' }],
};

export const PRIVACIDAD: DocumentoLegal = {
  titulo: 'Política de privacidad',
  icono: 'shield-checkmark-outline',
  actualizado: '16 de diciembre de 2026',
  revisado: false,
  intro:
    'Portal CEQ, la app del Centro de Estudiantes de Química (CEQ) de la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción, ayuda a los estudiantes a organizar su vida académica: malla de la carrera, cálculo de firma, notas, horario, calendario, carnet de socio y comunicados del CEQ.',
  secciones: [
    {
      titulo: 'Qué datos usamos',
      icono: 'folder-open-outline',
      bloques: [
        {
          tipo: 'lista',
          items: [
            { titulo: 'Al iniciar sesión', texto: 'Con correo, con Google o con Microsoft (si está habilitado): tu nombre, tu correo electrónico y tu foto de perfil. No accedemos a tu Gmail, tu Drive, tu Outlook ni a ningún otro dato de esas cuentas.' },
            { titulo: 'Lo que cargás vos', texto: 'Carrera y plan, año de ingreso, materias aprobadas y sus notas, evaluaciones, asistencia, horario, eventos y recordatorios.' },
            { titulo: 'Si sos socio del CEQ', texto: 'Los datos de tu carnet (nombre, cédula, número de socio, vigencia y foto), más la fecha de pago y alguna observación que anote el CEQ, y el registro de cada vez que se verifica tu carnet.' },
            { titulo: 'Si pedís tu carnet desde la app', texto: 'El nombre, la cédula, la vigencia y la foto del carnet físico que mandás para que el CEQ la revise. La foto se guarda hasta que borres tu cuenta.' },
            { titulo: 'Si importás tu extracto de notas', texto: 'El archivo se lee en tu celular una sola vez para cargar tus materias y no se guarda.' },
            { titulo: 'Si activás las notificaciones', texto: 'Un identificador de tu celular para enviarte avisos y recordatorios. Se borra al cerrar sesión o al borrar tu cuenta, salvo una copia en el registro de envíos recientes, que se borra sola en 2 días.' },
            { titulo: 'Si mandás una sugerencia o votás en una encuesta', texto: 'El texto de la sugerencia y tu voto.' },
          ],
        },
      ],
    },
    {
      titulo: 'Para qué los usamos',
      icono: 'sparkles-outline',
      bloques: [
        { tipo: 'parrafo', texto: 'Solo para que la app funcione para vos: mostrar tu progreso, calcular tu firma y tus promedios, y avisarte de fechas importantes.' },
        {
          tipo: 'lista',
          items: [
            { texto: 'No vendemos tus datos.' },
            { texto: 'No los usamos para publicidad.' },
            { texto: 'No los mostramos a otros estudiantes.' },
          ],
        },
        { tipo: 'nota', texto: 'Solo los ven las personas y los servicios que se explican abajo.' },
      ],
    },
    {
      titulo: 'Quién puede verlos',
      icono: 'eye-outline',
      bloques: [
        { tipo: 'lista', items: [{ titulo: 'Vos', texto: 'Tus datos académicos (notas, evaluaciones, asistencia, horario y agenda) solo los ves vos.' }] },
        {
          tipo: 'datos',
          titulo: 'Quienes administran la app en el CEQ pueden ver, para dar soporte',
          items: ['Nombre', 'Correo', 'Cédula', 'Carrera', 'Plan', 'Año de ingreso', 'Tu rol en la app', 'Fecha de registro', 'Último ingreso', 'Si tu carnet está vigente'],
        },
        {
          tipo: 'lista',
          items: [
            { texto: 'Pueden corregir tu perfil y cambiarte el rol.' },
            { texto: 'Si sos socio, también ven tus datos de socio, la foto de tu carnet y el registro de sus verificaciones, y revisan las solicitudes de carnet con su foto.' },
            { texto: 'No ven tus notas.' },
          ],
        },
        {
          tipo: 'datos',
          titulo: 'Quien verifica carnets ve',
          items: ['Nombre', 'Número de socio', 'Cédula', 'Carrera', 'Vigencia', 'Foto', 'Si tenés cuenta en la app'],
        },
        {
          tipo: 'lista',
          items: [
            { titulo: 'Quién valida', texto: 'El CEQ habilita cuentas de validación: personas del CEQ y también comercios.' },
            { titulo: 'Cómo te encuentran', texto: 'Pueden escanear tu QR o buscarte por número de socio o por cédula.' },
            { titulo: 'Control', texto: 'Cada consulta queda registrada, y las búsquedas a mano tienen un límite por hora.' },
          ],
        },
        {
          tipo: 'lista',
          items: [
            { titulo: 'Sugerencias', texto: 'Las lee la comisión del CEQ, y mientras tengas la cuenta la administración ve quién envió cada una.' },
            { titulo: 'Encuestas', texto: 'Nadie en la app puede ver qué votaste: la app guarda por separado que votaste y el voto.' },
          ],
        },
      ],
    },
    {
      titulo: 'Dónde se guardan',
      icono: 'server-outline',
      bloques: [
        { tipo: 'parrafo', texto: 'Tus datos se guardan en servidores de Supabase. Para funcionar, la app usa estos servicios:' },
        {
          tipo: 'servicios',
          items: [
            { nombre: 'Supabase', uso: 'Guarda los datos de la app, con acceso protegido por usuario.' },
            { nombre: 'Google o Microsoft', uso: 'Inicio de sesión, si entrás con esas cuentas.' },
            { nombre: 'Expo', uso: 'Notificaciones, que entrega a través de Google (Android) o Apple (iPhone).' },
            { nombre: 'Brevo', uso: 'Correos de la app, como confirmar la cuenta, recuperar la contraseña o recuperar el PIN.' },
          ],
        },
        { tipo: 'nota', texto: 'Supabase y estos servicios pueden guardar los datos en servidores fuera de Paraguay.' },
        { tipo: 'lista', items: [{ titulo: 'En tu celular', texto: 'El PIN y el desbloqueo con huella o rostro funcionan en tu propio teléfono y no se envían a ningún servidor.' }] },
      ],
    },
    {
      titulo: 'Borrar tus datos',
      icono: 'trash-outline',
      bloques: [
        { tipo: 'pasos', titulo: 'Podés borrar tu cuenta en cualquier momento desde la app', items: ['Entrá a Perfil.', 'Bajá hasta el final.', 'Tocá Eliminar mi cuenta.'] },
        {
          tipo: 'lista',
          items: [
            { titulo: 'Qué se borra', texto: 'Tu perfil, tus materias, notas, evaluaciones, finales, horario, agenda y recordatorios, y los celulares registrados para notificaciones. No se pueden recuperar.' },
            { titulo: 'Fotos de carnet', texto: 'Las fotos de carnet que subiste las borra la app desde tu celular en ese mismo momento. Si eso falla (por ejemplo, sin conexión), pueden quedar guardadas: escribinos y las borramos.' },
            { titulo: 'Notificaciones', texto: 'El registro de los últimos envíos de notificaciones guarda una copia del identificador de tu celular hasta 2 días, y después se borra solo.' },
          ],
        },
        {
          tipo: 'lista',
          items: [
            { titulo: 'Qué queda', texto: 'Las sugerencias que enviaste quedan con lo que escribiste, ya sin unirse a tu cuenta. Los votos quedan sin unirse a nadie.' },
            { titulo: 'Si sos socio', texto: 'El CEQ conserva tus datos en su padrón de socios (nombre, cédula, número de socio, vigencia, fecha de pago y observación) y el registro de las verificaciones de tu carnet, ya sin unirlos a ninguna cuenta.' },
          ],
        },
        { tipo: 'nota', texto: `Si ya no tenés la app, escribí a ${CORREO_CONTACTO} desde el mismo correo con el que entrás, con el asunto "Eliminar mi cuenta". La borramos dentro de los 30 días y te avisamos por correo.` },
      ],
    },
    {
      titulo: 'Ver y corregir tus datos',
      icono: 'create-outline',
      bloques: [
        { tipo: 'parrafo', texto: `Casi todo lo que guardamos lo cargaste vos y lo podés ver y cambiar en la app. Para ver o corregir algo que no puedas cambiar vos, como tus datos de socio, escribí a ${CORREO_CONTACTO}.` },
      ],
    },
    CONTACTO,
  ],
};

export const TERMINOS: DocumentoLegal = {
  titulo: 'Términos y condiciones',
  icono: 'document-text-outline',
  actualizado: '16 de diciembre de 2026',
  revisado: false,
  intro:
    'Estos términos explican cómo se usa Portal CEQ, la app del Centro de Estudiantes de Química (CEQ) de la Facultad de Ciencias Químicas de la Universidad Nacional de Asunción, y qué podés esperar de ella. Al crear tu cuenta, aceptás estos términos.',
  secciones: [
    {
      titulo: 'Qué es Portal CEQ',
      icono: 'information-circle-outline',
      bloques: [
        { tipo: 'parrafo', texto: 'Es una app gratuita del CEQ, administrada por su Secretaría de Informática, para ayudarte a organizar tu vida académica.' },
        { tipo: 'nota', texto: 'No reemplaza los sistemas ni los trámites oficiales de la Facultad.' },
      ],
    },
    {
      titulo: 'Tu cuenta',
      icono: 'person-circle-outline',
      bloques: [
        {
          tipo: 'lista',
          items: [
            { titulo: 'Datos reales', texto: 'Usá tus datos reales y una sola cuenta por persona.' },
            { titulo: 'Personal', texto: 'La cuenta es personal: no la compartas. Cuidá tu contraseña y tu PIN.' },
            { titulo: 'Borrarla', texto: 'Podés borrar tu cuenta cuando quieras desde Perfil.' },
          ],
        },
      ],
    },
    {
      titulo: 'La información académica',
      icono: 'school-outline',
      bloques: [
        {
          tipo: 'lista',
          items: [
            { titulo: 'Orientativos', texto: 'Los cálculos de firma, promedios, finales restantes y demás resultados son orientativos: salen de lo que cargás vos y de las reglas del reglamento de la Facultad cargadas en la app.' },
            { titulo: 'Fechas', texto: 'Las fechas que publica el CEQ pueden cambiar.' },
          ],
        },
        { tipo: 'nota', texto: 'Lo que vale es lo que figura en la Facultad. Si algo no coincide, consultá en la Facultad y avisanos para corregir la app.' },
      ],
    },
    {
      titulo: 'El carnet de socio',
      icono: 'card-outline',
      bloques: [
        {
          tipo: 'lista',
          items: [
            { titulo: 'Personal', texto: 'El carnet digital es personal y solo vale mientras esté vigente.' },
            { titulo: 'Padrón', texto: 'El CEQ da de alta, renueva y da de baja a los socios según su padrón.' },
          ],
        },
      ],
    },
    {
      titulo: 'Uso correcto',
      icono: 'hand-left-outline',
      bloques: [
        {
          tipo: 'lista',
          items: [
            { texto: 'No intentes entrar a cuentas ajenas ni ver datos que no son tuyos.' },
            { texto: 'No uses la app para molestar a otras personas ni para cargar contenido falso u ofensivo, por ejemplo en las sugerencias.' },
            { texto: 'No intentes sobrecargar, copiar en masa ni dañar el servicio.' },
          ],
        },
        { tipo: 'nota', texto: 'Si alguien hace mal uso de la app, el CEQ puede limitar o quitar el acceso a esa cuenta.' },
      ],
    },
    {
      titulo: 'Disponibilidad',
      icono: 'pulse-outline',
      bloques: [
        { tipo: 'parrafo', texto: 'La app la hacen y mantienen estudiantes. Puede tener errores o quedar sin servicio por momentos, y la vamos mejorando. Si encontrás un problema, escribinos.' },
      ],
    },
    {
      titulo: 'Responsabilidad',
      icono: 'alert-circle-outline',
      bloques: [
        {
          tipo: 'lista',
          items: [
            { titulo: 'El CEQ no se hace responsable por', texto: 'decisiones que tomes solo a partir de los cálculos o las fechas de la app, los datos que cargues mal y los momentos en que la app no funcione.' },
          ],
        },
        { tipo: 'nota', texto: 'Antes de un trámite o un examen, confirmá en la Facultad.' },
      ],
    },
    {
      titulo: 'Tus datos',
      icono: 'shield-checkmark-outline',
      bloques: [
        { tipo: 'cita', texto: 'Cómo usamos y cuidamos tus datos está en la Política de privacidad, que podés leer desde la pantalla de inicio de sesión o desde tu Perfil.', fuente: 'Política de privacidad de Portal CEQ', destino: '/privacidad' },
      ],
    },
    {
      titulo: 'Cambios en estos términos',
      icono: 'refresh-outline',
      bloques: [{ tipo: 'parrafo', texto: 'Si cambiamos estos términos, lo avisamos en la app y actualizamos la fecha de arriba.' }],
    },
    {
      titulo: 'Ley aplicable',
      icono: 'library-outline',
      bloques: [{ tipo: 'parrafo', texto: 'Estos términos se rigen por las leyes de la República del Paraguay.' }],
    },
    CONTACTO,
  ],
};

/** Textos de un bloque, para revisarlos (pruebas). */
function textosDeBloque(b: BloqueLegal): string[] {
  switch (b.tipo) {
    case 'parrafo':
    case 'nota':
      return [b.texto];
    case 'cita':
      return [b.texto, b.fuente];
    case 'lista':
      return b.items.flatMap((i) => (i.titulo ? [i.titulo, i.texto] : [i.texto]));
    case 'datos':
    case 'pasos':
      return [b.titulo, ...b.items];
    case 'servicios':
      return b.items.flatMap((i) => [i.nombre, i.uso]);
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
