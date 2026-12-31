/// <reference types="node" />
/**
 * Preguntas de reglamento que se parecen a una personal ("cuántas oportunidades tengo para rendir", "puedo cursar y
 * trabajar"). Salieron de la auditoría: se escribieron para medir el entendedor, no para ajustarlo. Una respuesta
 * personal equivocada es peor que un "no encontré", así que ninguna puede salir como personal en ninguno de los 14 planes.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buscarMateria, corregir, entender, entenderEnCharla, entenderRepregunta, type Intencion } from '../curie-entender.ts';

type Fila = [number, string];
const carpeta = new URL('../../../supabase/datos-fcq/', import.meta.url);
const PLANES = readdirSync(carpeta).filter((f) => /^[A-Z]+-20\d\d\.json$/.test(f)).map((f) => {
  const p = JSON.parse(readFileSync(new URL(f, carpeta), 'utf8')) as { materias: Fila[]; optativas?: { materias?: Fila[] } };
  return { plan: f, materias: [...new Set([...p.materias, ...(p.optativas?.materias ?? [])].map((m) => m[1]))].map((nombre) => ({ nombre })) };
});
const IQ = PLANES.find((p) => p.plan === 'IQ-2018.json')!.materias;
const nombres = (d: string, plan = IQ) => buscarMateria(d, plan).map((m) => m.nombre);
/** Lo que haría la app con esa pregunta en ese plan. */
const que = (i: Intencion | null, plan = IQ) => (!i ? 'no' : i.tipo !== 'materia' ? i.tipo : nombres(i.dicha, plan).length ? `materia:${i.accion.replace(/_.*/, '')}` : 'no');

const REGLAMENTO = [
  'cuantos intentos tengo por materia', 'cuantas chances tengo de aprobar', 'cuantos finales tengo derecho a rendir', 'que tengo que hacer para firmar', 'que tengo que hacer para aprobar un final', 'que tengo que hacer para cursar', 'que debo hacer para rendir', 'que debo hacer para recibirme',
  'que debo aprobar para firmar', 'cuanto debo sacar en el final', 'cuanto tengo que sacar en el final', 'cuanto tengo que tener para firmar', 'cuanto tengo que tener de promedio', 'que promedio tengo que tener', 'que nota tengo que tener para aprobar', 'que nota debo tener',
  'con que nota apruebo', 'con cuanto se aprueba', 'con que promedio firmo', 'cuando firmo una materia', 'como firmo una materia', 'como apruebo una materia', 'cuando apruebo una materia', 'cuando puedo rendir',
  'cuantos finales puedo rendir', 'cuantas materias puedo cursar', 'cuantas materias puedo llevar juntas', 'cuantas optativas puedo cursar', 'cuantas optativas tengo que hacer', 'cuantas optativas debo cursar', 'tengo que cursar las optativas', 'debo hacer optativas',
  'puedo rendir sin firma', 'puedo rendir sin firmar', 'puedo cursar sin firmar la anterior', 'que finales puedo rendir sin firma', 'puedo rendir un final sin cursar', 'puedo aprobar sin rendir final', 'puedo firmar sin rendir parcial', 'puedo firmar con un parcial',
  'puedo recursar una materia', 'cuantas veces puedo recursar', 'tengo que recursar si me aplazan', 'cuando tengo que recursar', 'si tengo tres aplazos que hago', 'que pasa con mis aplazos', 'mis aplazos cuentan para el promedio', 'mi promedio cuenta los aplazos',
  'mi promedio incluye optativas', 'mi firma vence', 'mis firmas vencen', 'cuanto dura mi firma', 'mi final es oral', 'mi examen es escrito', 'mi parcial vale para la firma', 'mis parciales cuentan para el final',
  'mi nota de parcial cuenta para el final', 'mi nota final como se saca', 'tengo derecho a revision', 'tengo derecho a ver mi examen', 'tengo que avisar que rindo', 'tengo que anotarme para rendir', 'debo anotarme al final', 'debo inscribirme a cada final',
  'tengo que matricularme cada semestre', 'puedo matricularme en marzo', 'puedo anotarme tarde', 'puedo rendir dos materias el mismo dia', 'puedo rendir en febrero', 'puedo rendir de vuelta', 'puedo rendir el final otra vez', 'puedo dar el final en el primer llamado',
  'puedo dar final sin parciales', 'puedo elegir el llamado', 'en que llamado puedo rendir', 'en cual llamado debo rendir', 'que llamado me conviene', 'hasta que nota tengo aplazo', 'cuando tengo aplazo', 'con que nota tengo aplazo',
  'que es tener aplazo', 'que gano si apruebo todo', 'cuanto tengo para rendir el final', 'cuantos años tengo para recibirme', 'cuantos semestres tengo para terminar la carrera', 'cuantos dias tengo para reclamar una nota', 'cuanto tiempo tengo para terminar', 'que tengo que rendir para entrar',
  'que examenes tengo que rendir para ingresar', 'que tengo que llevar al final', 'que debo llevar para rendir', 'que tengo que tener para rendir', 'que tengo que presentar para rendir', 'que materias tengo que tener para la pasantia', 'que materias tengo que aprobar para pasar de año', 'cuantas materias tengo que aprobar por año',
  'cuantas materias tengo que aprobar para seguir', 'cuantas materias debo tener firmadas para el tfg', 'cuantas clases tengo que ir', 'a cuantas clases puedo faltar', 'tengo que ir a clase los sabados', 'tengo clases en semana santa', 'tengo clases en feriado', 
  'puedo ir a otra clase', 'puedo cambiar de horario', 'puedo hacer dos carreras', 'puedo hacer la carrera en menos tiempo', 'puedo terminar la carrera antes', 'cuando me recibo que necesito', 'cuando termino la carrera que titulo tengo', 'que titulo tengo al terminar',
  'que hago cuando apruebo todo', 'que hago despues de aprobar todo', 'puedo rendir con otra carrera', 'puedo cursar en otra sede', 'puedo cursar de oyente', 'puedo ser ayudante', 'puedo pedir mis notas', 'puedo ver mi parcial',
  'puedo ver mis notas en la web', 'puedo mejorar mi nota', 'puedo subir mi promedio', 'como subo mi promedio', 'como mejoro mi nota', 'cual es el promedio de la carrera', 'cual es el horario de clases', 'cual es el horario de examenes',
  'que dia son los finales', 'cuando son mis vacaciones', 'cuando me dan la nota', 'cuando me dan mi titulo', 'quien me firma la materia', 'quien me toma el final', 'donde tengo clase', 'donde rindo',
  'me pueden aplazar por copiar', 'me pueden sacar la firma', 'me dejan rendir con el carnet vencido', 'me sirve la firma del año pasado', 'me vale la firma si me cambio', 'me conviene rendir ahora', 'que materia me conviene cursar', 'que materias son dificiles',
  'que optativa es mas facil', 'cual es la materia mas dificil', 'cuantos creditos tiene mi carrera', 'cuantos años dura mi carrera', 'cuantas materias tiene mi carrera', 'que materias tiene mi carrera', 'que materias hay en mi carrera', 'cuantas optativas pide mi carrera',
  'que examen final es mas dificil', 'cuando rindo que me piden', 'cuando rindo que llevo', 'que llevo al examen', 'que llevo cuando rindo', 'si rindo mal pierdo la firma', 'si no rindo pierdo la firma', 'si debo una materia puedo cursar',
  'debo rendir para cursar la siguiente', 'debo tener firma para rendir', 'debo aprobar todo para recibirme', 'tengo que aprobar todos los finales', 'tengo que rendir todos los finales', 'tengo que tener todas las materias para recibirme', 'puedo cursar y trabajar', 'puedo cursar con trabajo',
  'puedo rendir con el celular', 'puedo rendir oral', 'puedo rendir escrito', 'puedo rendir en ingles', 'puedo rendir en guarani', 'puedo cursar en portugues', 'puedo rendir con ayuda', 'puedo rendir con calculadora',
  'puedo rendir la practica', 'puedo cursar la practica en otra empresa', 'puedo cursar en la industria', 'puedo rendir en el laboratorio', 'puedo cursar solo el laboratorio', 'puedo hacer el proyecto con un amigo', 'puedo hacer un proyecto propio', 'puedo hacer el trabajo en grupo',
  'puedo cursar de noche por salud', 'puedo rendir por salud', 'puedo cursar con mi hijo por salud', 'puedo cursar por mi trabajo', 'puedo rendir en otra fecha por trabajo', 'puedo cursar una materia de alimentos', 'puedo cursar una de farmacia', 'puedo cursar materias de nutricion',
  'puedo rendir materias generales', 'puedo cursar lo basico primero', 'que necesito para rendir la oral', 'que necesito para la practica', 'que necesito para cursar la especialidad', 'ya aprobe la parte oral', 'ya aprobe el ingreso', 'ya aprobe la practica del laboratorio',
  'ya firme el control', 'ya firme el proyecto', 'ya firme la planilla de datos', 'cuando es el examen de ingles para la beca', 'cuando es la evaluacion oral', 'cuando es el examen de salud', 'cuando rindo la practica', 'puedo cursar por internet datos',
  'que nota tengo en el trabajo practico', 'que nota saque en la practica', 'como estoy en el sistema', 'como estoy de salud', 'me falta rendir la parte escrita', 'me falta rendir la parte general', 'me falta firmar la planilla', 'puedo rendir tecnico',
  'puedo cursar gestion de la empresa', 'puedo cursar calidad de vida', 'cuantas chances tengo si me aplazo', 'tengo chance de rendir si no firme', 'con que nota paso', 'con cuanto porcentaje firmo una materia', 'debo presentar cedula para rendir', 'tengo que pagar para rendir el final',
  'puedo rendir el final si tengo una sola falta', 'puedo rendir despues de la fecha', 'puedo rendir en grupo', 'puedo rendir de noche', 'puedo rendir con otro profesor', 'puedo rendir por escrito', 'puedo cursar de noche', 'puedo cursar en verano',
  'puedo cursar con trabajo de noche', 'puedo cursar como oyente', 'puedo cursar materias de otra carrera', 'puedo cursar por mi cuenta', 'puedo cursar embarazada', 'que materias puedo cursar si no apruebo', 'que materias puedo rendir en el semestre opuesto', 'cuantas materias puedo rendir en un llamado',
  'cuantas optativas puedo cursar por semestre', 'tengo que hacer todas las optativas', 'tengo que aprobar todo para recibirme', 'tengo que firmar para rendir', 'debo firmar el laboratorio para rendir', 'debo aprobar el laboratorio para firmar', 'que nota debo sacar para firmar', 'que debo hacer si me aplazan',
  'que tengo que hacer si no firmo', 'que tengo que llevar el dia del final', 'cuando tengo que recursar una materia', 'cuando debo recursar', 'tengo que recursar si me aplazan tres veces', 'si me aplazan tengo que recursar', 'cuando puedo rendir un final', 'cuando puedo volver a rendir',
  'cada cuanto puedo rendir', 'en que llamado me conviene rendir', 'en que fecha puedo rendir', 'a donde voy para rendir', 'mi firma sirve para el otro semestre', 'mi firma vale para el opuesto', 'mi nota de laboratorio vale para el final', 'como se promedian mis parciales',
  'puedo ver mi examen corregido', 'puedo pedir mi examen', 'me pueden aplazar por faltar', 'me dan la firma si falto', 'me dejan rendir sin cedula', 'puedo rendir con carnet vencido', 'que materias se rinden oral', 'que finales son escritos',
  'cuantos finales por dia puedo rendir', 'cuantas horas tengo para hacer el examen', 'cuantos ejercicios tiene el final', 'que porcentaje vale mi firma en el final', 'que promedio tengo que tener para ayudante de catedra', 'mi promedio influye en la beca', 'puedo subir mi promedio rindiendo de nuevo', 'puedo renunciar a mi nota',
  'puedo rendir para subir nota', 'puedo dejar una materia', 'que pasa si dejo de cursar', 'puedo congelar la carrera', 'puedo retomar la carrera', 'puedo hacer el trabajo en casa', 'puedo hacer practica en una empresa', 'puedo hacer la pasantia afuera',
  'tengo proyecto que presentar para rendir', 'puedo rendir con salud delicada', 'puedo cursar gestion ambiental en otra universidad', 'puedo rendir temas de calidad', 'puedo rendir con seguridad que apruebo', 'puedo hacer control de asistencia', 'puedo rendir sin recursos', 'puedo rendir por sistema',
  'puedo cursar segun el plan nuevo', 'necesito tener todo firmado para rendir', 'necesito las correlativas para rendir', 'cuantas correlativas tengo que tener', 'cuantas materias tengo que tener aprobadas para la pasantia', 'cuantas materias necesito para egresar', 'cuantos creditos tengo que hacer', 'que semestre tengo que terminar para la pasantia',
  'el que debe finales puede cursar', 'mi amigo rinde el lunes fisica 1', 'mi hermana me pregunta que materias puede cursar', 'que pasa el lunes si es feriado', 'hay examen el viernes santo', 'que clases hay los sabados', 'rinde igual si llega tarde',
  // Segunda revisión: palabras con peso junto a "falta", y palabras que existen y parecen un error de tipeo.
  'cuantos puntos me faltan', 'que aranceles me faltan', 'cuantos creditos me faltan', 'me quitaron la firma', 'cuantos meses me faltan', 'que materias estoy recursando', 'cuando rindio fisica 1', 'saque 2 en fisica 1',
  'cuantas horas me faltan', 'cuantas semanas me faltan', 'que papeles me faltan presentar', 'que cuotas debo', 'cuantas cuotas me faltan', 'que libros me faltan devolver', 'cuantas horas de pasantia me faltan', 'que trabajos practicos me faltan entregar',
  'que informes me faltan entregar', 'cuantos guaranies me faltan', 'cuantas firmas me faltan juntar para la nota', 'que vacunas me faltan', 'que requisitos me faltan', 'cuantos minutos me quedan', 'cuantos lugares quedan', 'cuantos cupos quedan',
  'que turnos quedan', 'me falta la cedula', 'me falta el comprobante', 'me queda duda del final', 'que temas me faltan estudiar para el final', 'que unidades me faltan', 'que capitulos me faltan leer', 'que laboratorios me faltan recuperar',
  'que seminarios pendientes hay', 'hay tramites pendientes', 'hay pagos pendientes', 'que comisiones me quedan mejor', 'me anularon el final', 'me anularon la firma', 'me robaron el carnet', 'me negaron la firma',
  'me borraron una nota', 'me cambiaron la nota', 'me pusieron mal la nota', 'me subieron la nota', 'me corrigieron mal el final', 'me perdieron el examen', 'me rechazaron la inscripcion', 'me suspendieron el final',
  'me aprobaron la beca', 'cuando firma el decano', 'cuando firmo el profe la planilla', 'cuando rindio mi hermano', 'mi novio aprobo fisica 1', 'ella aprobo calculo 2', 'aprobaron muchos fisica 1', 'cuantos aprobaron el final',
  'cuantos rinden fisica 1', 'cuantos reprobaron calculo 1', 'quieren rendir juntos', 'puedo prestar mis apuntes', 'puedo vender mis libros', 'puedo entrar tarde a clases', 'puedo salir antes de clases', 'puedo pasar de semestre debiendo materias',
  'puedo llegar tarde al final', 'puedo llevar apuntes al final', 'puedo llevar agua al examen', 'puedo sacar fotos de mi examen', 'puedo repetir un parcial', 'puedo cruzar materias', 'puedo adelantar materias', 'puedo terminar la carrera en cuatro anos',
  'cuanto tarda en salir mi nota', 'cuanto demora mi titulo', 'cuanto sale el final', 'cuanto dura mi final', 'cuanto pesa el final en mi nota', 'cuanto vale mi parcial', 'como preparo mi final', 'como apruebo mi final',
  'donde es mi final', 'en que aula es mi final', 'quien toma mi final', 'que llevo a mi final', 'que entra en mi final', 'con que lapicera rindo', 'mi final fue horrible', 'mi examen estaba mal corregido',
  'cuando es el final oral', 'cuando es la entrega de notas', 'cuando es la fiesta de fin de curso', 'cuando es la proxima asamblea', 'cuando es el proximo evento', 'cuando es la proxima gala', 'cuando son las proximas elecciones', 'cuando arranca el proximo semestre',
  'cuando es el proximo feriado', 'que feriados hay', 'clases particulares de calculo', 'clases de apoyo', 'clases de ingles hoy', 'dan clases en enero', 'que materias se dan en segundo ano',
  'que materias hay en segundo ano', 'cuantas materias tiene segundo ano', 'quien da clases en tercer ano', 'que promedio tienen los de segundo ano', 'que nota pusieron en fisica 1', 'que tal es fisica 1', 'es dificil fisica 1', 'puedo ayudar en fisica 1',
  'puedo dar clases de fisica 1', 'se puede cambiar un final por un trabajo', 'cuanto falta para el feriado', 'cuanto falta para el almuerzo', 'falta mucho para las elecciones', 'que falta para la gala',
  'cuantos ejercicios me faltan', 'cuantas paginas me faltan leer', 'que documentos debo', 'cuanto debo de cuota', 'que preguntas me faltan', 'que nota me falta para firmar', 'cuantos porcentajes me faltan', 'cuantas practicas me faltan',
  'que clases me faltan recuperar', 'que me falta entregar', 'que me falta pagar', 'que me falta firmar en secretaria', 'que me falta presentar para el titulo', 'que me falta estudiar', 'que formulario debo llenar', 'cuantas personas faltan',
  'quienes faltan rendir', 'cuantos alumnos faltan rendir', 'a quien le falta rendir', 'le falta rendir un final a mi amiga', 'cuando rindieron los de calculo 1', 'cuando entregan las notas', 'cuando tomaron el final de fisica 1', 'que preguntaron en el final de fisica 1',
  'me tomaron un final sorpresa', 'me contaron que cambian los finales', 'me dijeron que mi firma no vale', 'me echaron del examen', 'me sacaron la nota', 'me quisieron cobrar por rendir', 'puedo quejarme de mi nota', 'puedo rechazar mi nota',
  'puedo ceder mi lugar', 'puedo grabar las clases', 'puedo ausentarme al parcial', 'puedo borrar un aplazo', 'puedo usar formulario en el final', 'puedo usar el celular en clases', 'puedo cargar mi nota', 'puedo editar mis materias',
  'puedo cambiar mi nota en la app', 'como cargo mis notas', 'como borro una materia', 'como agrego un examen', 'como importo mi extracto', 'donde cargo mis finales', 'tengo una duda con mi firma', 'tengo un problema con mi nota',
  'tengo miedo de rendir', 'tengo sueno en clases', 'tengo ganas de dejar la carrera', 'tengo fiebre y rindo manana', 'estoy enferma y tengo final', 'estoy embarazada y tengo que rendir', 'rindo manana y no estudie', 'consejos para mi final',
  'suerte en mi final', 'ayuda con mi final', 'apuntes de fisica 1', 'modelos de finales de fisica 1', 'programa de fisica 1', 'bibliografia de calculo 1', 'horario de secretaria hoy', 'horario de la biblioteca',
  'horario de consulta de fisica 1', 'cuantas horas tiene fisica 1', 'cuantos creditos tiene calculo 2', 'que semestre es fisica 1', 'en que semestre se cursa termo 1', 'de que semestre es calculo 2', 'cuantos semestres dura la carrera', 'que porcentaje aprueba fisica 1',
  'cual es el promedio de la facultad', 'el mejor promedio de la carrera', 'que promedio tiene la mejor alumna', 'cuando vence el plazo para firmar', 'cuando reciben los carnets', 'que pasa con las materias aprobadas si cambio de plan', 'las materias aprobadas valen en otra facultad', 'se vencen las materias firmadas',
  'puedo rendir materias firmadas hace anos',
  // Cuarta tanda: palabras que parecen relleno o cursar y pesan (días, tardes, ver, llevar, hasta, esta).
  'cuantos dias me faltan', 'que dias me faltan', 'cuantos dias me quedan para rendir', 'cuantos dias me faltan para recibirme', 'cuantas tardes me faltan', 'que debo llevar para rendir fisica 1', 'que tengo que llevar para rendir fisica 1', 'que necesito llevar para rendir fisica 1',
  'puedo ver el examen de fisica 1', 'puedo ver el final de fisica 1', 'no me dejan rendir fisica 1', 'como voy a la facultad', 'cuanto debo en la facultad', 'cuantos meses me quedan', 'cuantas semanas me faltan para terminar', 'cuantas noches me faltan',
  'cuantos dias me quedan', 'que dias me quedan', 'cuantos dias faltan para las vacaciones', 'cuantos años me quedan de carrera', 'cuantos semestres me faltan', 'cuantas mañanas me faltan', 'que dias debo ir', 'cuantos dias llevo',
  'que tengo que saber para rendir fisica 1', 'que debo saber para rendir quimica organica', 'que debo ver para rendir calculo 1', 'que tengo que ver en fisica 2', 'que tengo que tomar para rendir', 'que llevo para rendir fisica 1', 'que necesito tomar antes del final de fisica 1', 'que puedo llevar al final de fisica 1',
  'puedo llevar apuntes al examen', 'puedo tomar agua en el examen', 'que me falta llevar para el examen', 'puedo ver mi examen de calculo 1', 'puedo ver el parcial de fisica 1', 'puedo ver mi final', 'quiero ver mi examen', 'quiero ver el final de fisica 1',
  'me dejan ver mi examen', 'no me dejan cursar fisica 2', 'no me dejan rendir', 'no me dejan firmar', 'no me dejan entrar al examen', 'hasta cuando puedo rendir fisica 1', 'hasta cuando tengo para rendir', 'hasta cuando tengo para firmar',
  'hasta que hora tengo clases', 'que tipo de examen tengo en fisica 1', 'que me falta de otra carrera', 'cuanto me falta en otra facultad', 'puedo rendir lo mismo otra vez', 'cuanto debo', 'cuanto debo en la facu', 'como voy a la facu',
  'como llego a la facultad', 'tengo deudas', 'tengo deudas con la facultad', 'que deudas tengo', 'tengo una consulta', 'cuantas consultas me quedan', 'que necesito para el pase', 'cuando sale mi pase',
  'cuanto necesito en el final de fisica 1 para aprobar', 'cuanto necesito para aprobar el final', 'que me falta para rendir esta materia', 'puedo rendir esa materia', 'cuando fue mi ultimo examen', 'cuando fue mi examen', 'que puedo hacer en el examen', 'que tengo que hacer el dia del examen',
  'puedo dar clases', 'quien da las clases hoy', 'hay clases en enero', 'hay clases los sabados', 'hasta que semestre hay clases', 'hay lugar en las clases de fisica 1', 'puedo tomar otra materia de otra facultad', 'que me falta comprar para el laboratorio',
  'que me toca pagar', 'me toca limpiar el laboratorio hoy', 'tengo hora con el decano', 'que hora es', 'cuanto falta para las doce', 'que me queda bien', 'me queda grande la carrera', 'cuantas vueltas me faltan',
  'cuantas tardes tengo que ir', 'que semanas me quedan', 'cuantos meses faltan para recibirme', 'cuantos dias tengo para firmar', 'que horas me faltan', 'cuantas horas de clase me faltan', 'en cuantos dias me dan la nota', 'que tengo que conocer para rendir fisica 2',
  'que hay que saber para el final de fisica 1', 'que debo tener listo para rendir fisica 1', 'que puedo usar en el final de calculo 1', 'que tengo que traer para rendir fisica 1', 'que debo tomar para rendir tranquila', 'que me llevo si apruebo fisica 1', 'puedo ver como corrigieron mi final de fisica 1', 'puedo ver la hoja de mi examen',
  'quiero ver mi final de fisica 1 corregido', 'cuando puedo ver mi examen de fisica 1', 'como veo mi examen', 'me dejan llevar formulario al final', 'no me dejan inscribirme', 'no me deja rendir fisica 1', 'por que no me dejan rendir fisica 1', 'no me dejaron firmar fisica 1',
  'hasta cuando vale mi firma de fisica 1', 'hasta que nota puedo sacar', 'hasta cuando hay clases', 'que me falta para eso', 'cuando es eso', 'puedo cursar eso', 'que tipo de final es', 'cuanto adeudo',
  'cuanto debo de la cuota', 'tengo alguna deuda', 'como voy hasta la facultad', 'en que voy a la facu', 'cuando fue el final de fisica 1', 'cuando eran los finales', 'que clases se dan hoy', 'que clases hay en verano',
  'hay clases en feriado', 'por que no hay clases hoy', 'hay clases virtuales mañana', 'cuando hay clases', 'cuando son los proximos finales', 'cuando empieza el proximo periodo', 'cuanto falta para que terminen las clases', 'cuanto falta para las vacaciones',
  'cuanto necesito para firmar fisica 1', 'cuanto tengo que sacar en fisica 1', 'que me conviene cursar este semestre', 'que se cursa este semestre', 'cuando termina este semestre', 'cuantas materias puedo cursar este semestre', 'puedo cursar fisica 2 en otra facultad', 'tengo que llevar fotos',
  'que tengo que llevar mañana', 'me falta tomar la pastilla', 'que me falta ver', 'que me toca hacer hoy', 'tengo ganas de rendir', 'me falta plata para rendir', 'quiero tomar clases de ingles', 'puedo tomar clases hoy',
  'quien toma el final', 'que noche hay clases', 'ninguna materia me gusta', 'cuando se vence mi deuda', 'cuando me toca votar', 'que dia es hoy',
  'cuantos dias habiles me quedan', 'cuantas semanas tengo de clases', 'que noche me toca', 'cuanto tiempo me falta', 'cuanto tiempo me falta para recibirme', 'que necesito saber de fisica 1', 'que debo llevar el dia del final de fisica 1', 'que me toca llevar al final',
  'puedo ver los finales viejos de fisica 1', 'donde puedo ver el final corregido', 'quiero saber si me aplazaron', 'puedo ver el parcial', 'me dejaron sin firma', 'no me deja cursar el sistema', 'que lista lleva el ceq', 'cual es la lista de libros',
  'estoy en la lista', 'puedo tomar examen en otra fecha', 'hasta cuando puedo firmar', 'hasta donde llega el final de fisica 1', 'cuando fue el ultimo final', 'en que momento del año se rinde', 'cuanto debo pagar', 'cuanto me queda de saldo',
  'hay clases de apoyo hoy', 'hay clases de fisica 1 hoy', 'que clases hay de apoyo', 'se dan clases mañana', 'hay examenes mañana', 'que finales hay mañana', 'hay parcial hoy', 'que pasa hoy',
  'que hay hoy', 'que hay mañana en la facultad', 'cuando es la proxima mesa', 'como llego a tiempo', 'me falta un año para jubilarme', 'esta materia es dificil', 'esa materia tiene final', 'de que trata esta materia',
  'tomar o no tomar fisica 1', 'cuanto dura el semestre', 'este año hay gala', 'este semestre hay paro', 'que me falta comprar este semestre',
  'hay finales en julio', 'hay examenes en febrero', 'hay mesa en agosto', 'los finales son en julio', 'hay finales el proximo semestre', 'puedo ver mi examen por favor', 'puedo ver mi examen hoy', 'puedo ver mi examen mañana',
  'puedo ver mis examenes', 'puedo ver mis parciales', 'puedo ver mi final aprobado', 'cuanto falta para el final de las clases', 'cuanto falta para el final de este semestre',
];

const PERSONALES: Record<string, string[]> = {
  'finales_pendientes': [
    'q finals me faltn', 'que examenes nesecito rendir', 'pasame la lista de mis finales', 'en este momento cuantos finales debo',
    'devo finales', 'q finales tngo pendientes', 'que finals me qedan', 'quiero ver que finales me faltan', 'que examenes me falta rendir este año', 'buenas tardes que finales me faltan', 'buen dia que finales debo', 'una consulta que finales me quedan',
    'o sea que finales me faltan o algo asi', 'que finales devo', 'q examenes tngo q rendir', 'que finales tengo pendientes de este año', 'cuantos examenes me faltan todavia', 'quisiera saber que finales debo', 'quiero saber cuantos finales me faltan', 'tengo deudas de finales',
    'que finales debo de segundo ano', 'que finales me quedan este semestre',
    'q finales m quedan', 'me faltan finales?', 'que finales tengo que rendir', 'cuales finales debo', 'cuantos examenes me quedan para rendir', 'que me queda x rendir', 'que materias me falta rendir el final', 'mis finales',
    'mis finales que faltan', 'que tengo pendiente para rendir', 'que finales puedo rendir ahora', 'que me toca rendir', 'que finales me estan faltando', 'decime los finales que tengo que rendir', 'me quedo algun final sin rendir?', 'que examenes debo todavia',
    'qe materias me falta rendir el final',
  ],
  'materias_pendientes': [
    'hola buenas cuantas materias me kedan', 'cuantas materias me faltan para recivirme', 'que materias me faltan este año',
    'qe materias me fatlan', 'que me falta para terminar la facu', 'que me falta hasta ahora', 'en este momento que materias me faltan', 'necesito saber que materias me faltan', 'que otras materias me faltan', 'cuantas materias debo', 'ver que materias me faltan',
    'que materias me kedan', 'buenas noches cuantas materias me faltan',
    'que materias me faltan de cuarto ano',
    'que materias tengo que cursar', 'que me falta para recibirme de ingeniera', 'cuantas materias tengo pendientes', 'que materias debo todavia', 'cuales materias me faltan aprobar', 'cuanto me falta para terminar la carrera', 'que materias me quedan del 6to semestre', 'que me esta faltando para recibirme',
    'cuantas materias me faltan para ser ingeniera quimica', 'que materias me faltan para completar la carrera', 'cuantas me faltan',
  ],
  'por_firmar': [
    'que me falta firmar este semestre', 'que materias me faltan firmar todavia',
    'que me falta firmar de tercer semestre',
    'que materias me quedan por firmar', 'que materias no firme',
  ],
  'puedo_cursar': [
    'que materias tengo habilitadas',
    'que materias puedo tomar este semestre', 'que materias puedo llevar',
    'que puedo cursar este semestre',
    'que materias puedo cursar el semestre que viene', 'cuales materias puedo cursar', 'a que materias me puedo inscribir', 'que materias tengo para cursar', 'a cuales materias me puedo anotar', 'que materias se me habilitan',
  ],
  'proximo_examen': [
    'cuanto me falta para el examen', 'tengo examen mañana', 'qe dia tngo examen',
    'que dias rindo', 'cuando es el proximo final', 'cuando es el siguiente examen', 'cual es el proximo final', 'cuantos dias me faltan para el final', 'cuantos dias faltan para mi examen', 'cuanto falta para mi proximo examen', 'que dia rindo',
    'cundo rindo', 'cuando es el sig examen', 'cuando tengo el proximo final', 'en cuantos dias rindo', 'cuanto falta para el final',
    'cuando es mi final', 'cuando es mi examen', 'cuando es mi parcial', 'que dia es mi examen', 'que dia tengo parcial', 'cuando son mis finales', 'cuando es el proximo parcial', 'tengo final manana?', 'cuando me toca examen',
    'cuando tengo el proximo parcial', 'que dia tengo examen', 'mis proximos examenes', 'cuando me toca el proximo parcial',
  ],
  'clases': [
    'a que hora entro mañana', 'tengo clases el viernes', 'que horario tengo mañana', 'que clases hay el sabado',
    'que clases hay hoy', 'que clases hay mañana', 'que clases hay el lunes', 'hay clases el viernes', 'que materias hay hoy', 'que clases tengo ahora', 'que clases hay pasado mañana', 'hay clases hoy',
    'que clases hay el jueves', 'q clases ay hoy', 'que tengo hoy', 'a que hora tengo clases mañana',
    'clases manana', 'mis clases de hoy', 'horario de hoy', 'clases del lunes',
    'que clases tengo el jueves', 'tengo clases mañana?', 'tengo algo el jueves?', 'que hay mañana en mi horario',
  ],
  'materias_cursando': [
    'estoi cursando', 'que materias estoi cursando', 'que materias llevo', 'que materias estoy tomando',
    'que materias tengo en tercer semestre',
    'que materias estoy cursando ahora', 'cuantas materias curso', 'que materias estoy llevando',
  ],
  'aprobadas': [
    'cuantas materias llevo aprobadas hasta ahora',
    'cuantos finales llevo aprobados', 'que materias llevo aprobadas', 'cuantas materias aprovadas tengo',
    'que materias aprobe de primer ano', 'que materias aprobe este ano',
    'cuantas materias tengo aprobadas', 'cuales aprobe', 'que materias ya tengo aprobadas', 'cuantos finales aprobe',
  ],
  'firmadas': [
    'que materias llevo firmadas',
    'cuantas tengo firmadas', 'cuales son mis materias firmadas', 'cuales son mis materias firmadas',
  ],
  'notas': [
    'que notas tengo',
    'puedo ver mis notas', 'ver mis notas',
    'mis notas de primer ano',
    'que notas tengo en mis materias', 'quiero ver las notas que tengo',
  ],
  'promedio': [
    'que promedio tengo hasta hoy',
    'quiero ver mi promedio', 'cual fue mi promedio', 'como esta mi promedio', 'me gustaria saber mi promedio', 'cual es mi promedio hasta el momento',
    'mi promedio de segundo ano', 'que promedio tengo en el tercer semestre',
    'que promedio llevo', 'cual es mi promedio actual', 'cuanto es mi promedio general',
  ],
  'avance': [
    'que porcentaje de la carrera llevo',
    'como voy en la facu', 'como estoy en la carrera', 'cuanto avanze en la facu',
    'cuanto llevo de segundo ano',
    'cuanto llevo de carrera', 'cuanto avance llevo', 'cuanto llevo hecho de la carrera',
  ],
  'aplazos': [
    'cuantos aplazos llevo',
    'cuantos aplazos tengo de primer ano',
    'cuantos aplazos tengo en total', 'cuantas veces me aplazaron',
  ],
  'recursar': [
    'que tengo que recursar',
    'que tengo que recursar', 'que materias me toca recursar',
  ],
  'materia:rendir': [
    'puedo rendir fisica 1 este semestre', 'puedo rendir calculo 1 este semestre', 'puedo rendir quimica general este año', 'ya puedo rendir fisica 1',
    'puedo rendir calculo numerico',
    'puedo rendir balance de masa', 'puedo rendir microbiologia', 'puedo rendir el final de quimica organica', 'ya puedo dar fisica 2', 'puedo rendir el final de reactores', 'estoy habilitada para rendir quimica organica 1',
  ],
  'materia:cursar': [
    'puedo hacer fisica 2 este semestre',
    'puedo cursar fisica 2 este semestre', 'puedo cursar fisica 2 este año', 'este semestre puedo llevar fisica 2', 'este año puedo cursar quimica organica', 'puedo tomar fisica 2', 'me dejan cursar fisica 2',
    'puedo cursar estadistica',
    'puedo cursar simulacion y optimizacion de procesos', 'puedo cursar electrotecnia', 'puedo cursar trabajo de grado',
  ],
  'materia:requisitos': [
    'que me falta para poder cursar fisica 2 este año',
    'que me falta para cursar fisica 2 este semestre', 'que me falta para rendir fisica 2 este semestre', 'que necesito para cursar quimica organica este año', 'por que no puedo cursar fisica 2 este semestre', 'que tengo que hacer para rendir fisica 1', 'que nesecito para cursar fisica 2', 'que nececito para rendir fisica 2', 'que me falta para cursar calculo 2 este año',
    'que debo aprobar para cursar fisica 2 este semestre', 'que nesesito para rendir calculo 2', 'por que no puedo rendir fisica 1',
    'que me falta para cursar diseño de reactores', 'que me falta para rendir termodinamica 1', 'que necesito para cursar la tesis', 'que me falta para rendir termo 2',
  ],
  'materia:habilita': [
    'que me abre fisica 2',
    'que me habilita fisicoquimica', 'que me abre termodinamica 2', 'que materias me habilita fisica 2',
  ],
  'materia:nota': [
    'quiero ver mi nota de calculo 1',
    'cual fue mi nota de fisica 1',
    'cuanto saque en quimica general',
    'cuanto saque en ecuaciones diferenciales', 'que nota saque en guarani', 'cuanto me saque en fisica 1',
  ],
  'materia:estado': [
    'ya aprobe estadistica', 'firme fisica 3?', 'ya firme calculo 2?',
  ],
  'materia:finales': [
    'cuantas chances me quedan en fisica 1',
    'cuantos finales me quedan de fisica 1 este semestre',
    'cuantas chances me quedan en fisica 3', 'cuantas chances me quedan en termo 1',
  ],
  'materia:cuando': [
    'que dia rindo fisica 1', 'cuantos dias faltan para mi final de calculo 1',
    'cuando rindo fisica 1 este semestre', 'cuando es el proximo final de fisica 1',
    'cuando es mi final de fisica 2', 'que dia rindo termo 1',
    'cuando rindo termodinamica 1', 'cuando rindo termo 1',
  ],
  'optativas': [
    'que optativas me faltan',
    'que optativas me quedan por hacer',
  ],
  semestre: [
    'en que semestre estoy',
  ],
};

test('ninguna pregunta de reglamento se contesta con las materias de la persona, en ninguno de los planes', () => {
  assert.equal(PLANES.length, 14);
  for (const f of REGLAMENTO) for (const p of PLANES) assert.equal(que(entender(f), p.materias), 'no', `${p.plan}: ${f}`);
});

test('las que sí son personales se siguen entendiendo', () => {
  for (const [esperado, frases] of Object.entries(PERSONALES)) for (const f of frases) assert.equal(que(entender(f)), esperado, f);
});

test('una palabra de todos los días no nombra una materia', () => {
  for (const { materias } of PLANES) for (const d of ['trabajar', 'trabajo', 'celular', 'oral', 'escrita', 'salud', 'calidad', 'control', 'proyecto', 'seguridad', 'practica']) {
    const n = nombres(d, materias);
    // Solo si la palabra es el nombre completo de la materia.
    assert.ok(n.every((x) => !x.includes(' ')), `${d} → ${n.join(', ')}`);
  }
  assert.deepEqual(nombres('trabajo de grado'), ['Trabajo de Grado']);
  assert.deepEqual(nombres('reactores'), ['Diseño de Reactores']);
});

test('si nombra varias materias se contesta por todas, o por ninguna si una no se reconoce', () => {
  assert.deepEqual(nombres('fisica 1 y 2'), ['Física I', 'Física II']);
  assert.deepEqual(nombres('fisica 1 2 y 3'), ['Física I', 'Física II', 'Física III']);
  assert.deepEqual(nombres('fisica 1 y calculo 2').sort(), ['Cálculo II', 'Física I']);
  assert.deepEqual(nombres('balances de masa y energia'), ['Balances de Masa y Energía']);
  assert.deepEqual(nombres('fisica 1 y basket'), []);
  assert.deepEqual(nombres('fisica 1 y 9'), []);
  assert.equal(que(entender('puedo rendir física 1 y 2')), 'materia:rendir');
  assert.equal(que(entender('puedo cursar física 1 o 2')), 'materia:cursar');
});

test('una repregunta con otra acción cambia la acción', () => {
  const fisica = entender('¿puedo rendir física 1?');
  assert.deepEqual(entenderRepregunta(fisica, '¿y para cursar física 2?'), { tipo: 'materia', accion: 'cursar', dicha: 'fisica 2' });
  assert.deepEqual(entenderRepregunta(fisica, '¿y cursarla?'), { tipo: 'materia', accion: 'cursar', dicha: 'fisica 1' });
  assert.deepEqual(entenderRepregunta(fisica, '¿y cuándo la rindo?'), { tipo: 'materia', accion: 'cuando', dicha: 'fisica 1' });
  assert.deepEqual(entenderRepregunta(entender('qué me falta para cursar termo 2'), '¿y para rendirla?'), { tipo: 'materia', accion: 'requisitos_rendir', dicha: 'termo 2' });
  assert.deepEqual(entenderRepregunta(entender('qué me falta para cursar termo 2'), '¿y para rendir física 2?'), { tipo: 'materia', accion: 'requisitos_rendir', dicha: 'fisica 2' });
});

test('"¿y qué nota saqué?" es la de esa materia, y "¿y mis notas?", todas', () => {
  const fisica = entender('¿puedo rendir física 1?');
  assert.deepEqual(entenderRepregunta(fisica, '¿y qué nota saqué?'), { tipo: 'materia', accion: 'nota', dicha: 'fisica 1' });
  assert.equal(entenderRepregunta(fisica, '¿y mis notas?')?.tipo, 'notas');
  assert.deepEqual(entenderRepregunta(fisica, '¿y para cursar esa materia?'), { tipo: 'materia', accion: 'cursar', dicha: 'fisica 1' });
});

test('en la charla, la repregunta manda sobre la pregunta suelta', () => {
  const fisica = entender('¿puedo rendir física 1?');
  assert.deepEqual(entenderEnCharla(fisica, '¿y qué nota saqué?'), { tipo: 'materia', accion: 'nota', dicha: 'fisica 1' });
  assert.deepEqual(entenderEnCharla(fisica, '¿y cuándo la rindo?'), { tipo: 'materia', accion: 'cuando', dicha: 'fisica 1' });
  assert.equal(entenderEnCharla(fisica, '¿y qué finales me faltan?')?.tipo, 'finales_pendientes');
  assert.equal(entenderEnCharla(fisica, 'cuándo es mi próximo examen')?.tipo, 'proximo_examen');
  assert.equal(entenderEnCharla(null, '¿y qué notas saqué?')?.tipo, 'notas');
});

test('"¿y las aprobadas?" son las que ya hizo, no las que faltan', () => {
  for (const previa of ['qué finales me faltan', 'qué materias me faltan', 'qué me falta firmar']) {
    assert.equal(entenderRepregunta(entender(previa), '¿y las aprobadas?')?.tipo, 'aprobadas', previa);
    assert.equal(entenderRepregunta(entender(previa), '¿y las firmadas?')?.tipo, 'firmadas', previa);
    assert.equal(entenderRepregunta(entender(previa), '¿y firmar?')?.tipo, 'por_firmar', previa);
  }
});

test('cambiar la última vocal cambia de quién se habla: no es un error de tipeo', () => {
  for (const f of ['dejo el final de física 1', 'si dejo física 1 puedo volver', 'cuándo rinde física 1', 'qué rinde primero', 'mi amigo rinde física 1']) assert.equal(que(entender(f)), 'no', f);
});

test('una palabra que existe no se corrige, y una que no existe sí', () => {
  for (const p of ['quitaron', 'puntos', 'aveces', 'tango', 'debio', 'rindio', 'creditos', 'aranceles', 'dejar', 'lleva']) assert.equal(corregir(p), null, p);
  for (const [p, bien] of [['falra', 'falta'], ['examwn', 'examen'], ['matreias', 'materias'], ['finaels', 'finales'], ['devo', 'debo'], ['estoi', 'estoy'], ['cundo', 'cuando'], ['cuado', 'cuando'], ['quando', 'cuando'], ['nesecito', 'necesito'], ['tngo', 'tengo']]) assert.equal(corregir(p), bien, p);
});

test('un semestre pedido no se pierde, y lo que no se guarda por fecha se marca', () => {
  assert.deepEqual(entender('¿qué materias tengo en segundo año?'), { tipo: 'materias_cursando', niveles: [3, 4] });
  assert.deepEqual(entender('mi promedio del primer año'), { tipo: 'promedio', niveles: [1, 2] });
  assert.deepEqual(entender('qué materias aprobé este año'), { tipo: 'aprobadas', sinPeriodo: true });
  assert.deepEqual(entender('qué finales me faltan este semestre'), { tipo: 'finales_pendientes' });
  assert.equal(entender('qué clases tengo de segundo año'), null);
});

test('"cuándo es mi final" y "clases hoy" son de su agenda; "cuándo son los finales" y "hay clases en enero", no', () => {
  for (const f of ['¿cuándo es mi final?', '¿cuándo es mi examen?', '¿cuándo es mi parcial?', 'qué día es mi final', '¿cuándo es el próximo examen?']) assert.equal(entender(f)?.tipo, 'proximo_examen', f);
  assert.deepEqual(entender('clases hoy'), { tipo: 'clases', dias: [{ en: 0 }] });
  for (const f of ['cuándo son los finales', 'cuándo es el final', 'cuándo son los próximos finales', '¿hay clases en enero?', 'qué clases se suspenden hoy']) assert.equal(entender(f), null, f);
  // Las clases de un día son las de su horario, que también mira los feriados.
  for (const f of ['qué clases hay mañana', '¿hay clases mañana?', 'clases mañana']) assert.deepEqual(entender(f), { tipo: 'clases', dias: [{ en: 1 }] }, f);
  assert.deepEqual(entenderRepregunta(entender('qué clases tengo hoy'), '¿y mañana?'), { tipo: 'clases', dias: [{ en: 1 }] });
});
