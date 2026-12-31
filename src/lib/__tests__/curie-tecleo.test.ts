/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { limpiarRespuesta, leerRespuesta, MAX_PREGUNTA } from '../asistente.ts';
import { corregirPregunta, paraBuscar, prepararConsulta, sinRespuesta, temasDe } from '../curie-tecleo.ts';

const bien = (p: string) => corregirPregunta(p).texto;

test('corrige el tecleo de una pregunta de reglamento, con las teclas de al lado', () => {
  const casos: [string, string][] = [
    ['Que pasa si fañto a in ginal?', 'Que pasa si falto a un final?'],
    ['cuantas vecea puedo faltar a un parciak', 'cuantas veces puedo faltar a un parcial'],
    ['como pido revison de mi exanen', 'como pido revisión de mi examen'],
    ['cuando vemce mi firna', 'cuando vence mi firma'],
    ['que necesito para el recuperatprio', 'que necesito para el recuperatorio'],
    ['como me desmatriculp', 'como me desmatriculo'],
    ['puedo homologsr una materia', 'puedo homologar una materia'],
    ['como pido una becs', 'como pido una beca'],
  ];
  for (const [mal, ok] of casos) assert.equal(bien(mal), ok, mal);
});

test('no toca palabras que existen, nombres propios, códigos ni números', () => {
  for (const p of [
    'quiero pasarme a farmacia', 'que pasa si me copio en un examen', 'puedo rendir con la profe Benítez', 'el año que viene hay clases en la mañana',
    'puedo usar calculadora en el parcial', 'me enfermé el día del final', 'hay que pagar algo por el título', 'cuánto cuesta el carnet', 'tengo un hijo y no llego a la clase',
    'puedo llevar agua al examen', 'mi hermana puede retirar mi certificado', 'me mudé y cambié de número', 'necesito el RUC de la facultad', 'estoy embarazada, qué hago con los parciales',
  ]) assert.deepEqual(corregirPregunta(p), { texto: p, cambio: false }, p);
});

test('suma las palabras del reglamento, sin cifras ni palabras que cambian la búsqueda', () => {
  assert.match(paraBuscar('Que pasa si falto a un final?'), /^Que sucede si falto a un final\? \(Temas: .*inasistencia.*examen final/);
  assert.match(paraBuscar('cuanto dura la firma'), /vigencia/);
  assert.match(paraBuscar('puedo usar el celular en el examen'), /dispositivos electrónicos/);
  assert.equal(paraBuscar('quien es el rector'), 'quien es el rector');
  // Las que en la base disparan otra búsqueda (plan de estudios y contactos).
  const otra = /requisito|habilit|aprobar|aprobad|cursar(?!\w)|nivel|correlativ|secretar|contact|reclamo|queja|\bceq\b/i;
  for (const p of FRASES) for (const t of temasDe(p)) {
    assert.doesNotMatch(t.replace(/recursar/g, ''), otra, `${p}: ${t}`);
    assert.doesNotMatch(t, /\d/, t);
  }
});

test('una pregunta larga no pasa el tope por las palabras sumadas', () => {
  const larga = `que pasa si falto a un final ${'porque '.repeat(66)}`.trim();
  assert.ok(larga.length <= MAX_PREGUNTA);
  assert.equal(paraBuscar(larga), larga);
});

test('"Entendí" sale solo si se corrigió, con sus palabras y sin las sumadas', () => {
  const mal = prepararConsulta('Que pasa si fañto a in ginal?', 'Que pasa si fañto a in ginal?');
  assert.equal(mal.entendi, 'Entendí: "Que pasa si falto a un final?"\n\n');
  assert.match(mal.consulta, /inasistencia/);
  const ok = prepararConsulta('Que pasa si falto a un final?', 'Que pasa si falto a un final?');
  assert.equal(ok.entendi, '');
  // Repregunta: viaja con el tema anterior, pero "Entendí" repite solo lo que escribió ahora.
  assert.equal(prepararConsulta('y al recuperatprio?', 'puedo faltar a un final y al recuperatprio?').entendi, 'Entendí: "y al recuperatorio?"\n\n');
});

test('cuando no lo encuentra lo dice una sola vez, sin artículos de otra cosa', () => {
  const NO = 'No encontré eso en los reglamentos cargados. Consultalo en Secretaría Académica o escribile al CEQ.';
  const deJosie = 'No encontré información sobre exámenes finales en los reglamentos cargados. El reglamento solo menciona que hay una tolerancia de 15 minutos para el inicio de las clases [4]. En días de lluvia es de 30 minutos [4]. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.';
  assert.equal(limpiarRespuesta(deJosie), NO);
  assert.equal(limpiarRespuesta('Los textos cargados no mencionan el costo del carnet [2]. La biblioteca abre a las 8 [2].'), NO);
  const r = leerRespuesta({ estado: 'ok', modo: 'ia', respuesta: deJosie, fuentes: [{ n: 4, titulo: 'Reglamento', url: null, texto: 'Art. 32' }] });
  assert.deepEqual(r, { estado: 'ok', modo: 'ia', respuesta: NO, fuentes: [] });
});

test('una regla que empieza con "no" y una respuesta a medias se dejan como están', () => {
  for (const t of [
    'No hay justificativo de inasistencia válido para los exámenes finales [1]. Si no vas, perdés el derecho a ese examen [1].',
    'No podés rendir sin la firma, según el reglamento [2].',
    'No encontré el costo en los textos cargados, pero el trámite se hace en Secretaría Académica [2]. Llevá tu cédula [2].',
    'Pedilo en Secretaría Académica [2]. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.',
    'El reglamento no permite usar el celular en el examen [1].',
  ]) assert.equal(limpiarRespuesta(t), t);
  assert.equal(limpiarRespuesta('El título se pide al egresar [1]. Los textos cargados no mencionan cuánto tarda. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.'),
    'El título se pide al egresar [1]. Los textos cargados no mencionan cuánto tarda.');
});

test('lo que el reglamento niega es una respuesta, no un "no encontré"', () => {
  for (const t of [
    'En el reglamento no hay justificativo para faltar a un final [1]. Si no vas, perdés el derecho [1].',
    'El reglamento no incluye los sábados como días hábiles [1]. Se cuentan de lunes a viernes [1].',
    'El reglamento no indica un límite de veces para rendir [1]. Hay tres convocatorias por semestre [2].',
    'El reglamento no dice que haya que justificar la primera falta [1]. Podés faltar a un parcial [1].',
    'En los textos no hay un plazo fijo para pedir el título [1]. Se pide al egresar [1].',
    'En la guía no figura un costo para este trámite [1]. Llevá tu cédula [1].',
  ]) {
    assert.equal(limpiarRespuesta(t, 'una pregunta'), t);
    const r = leerRespuesta({ estado: 'ok', modo: 'ia', respuesta: t, fuentes: [{ n: 1, titulo: 'Reglamento', url: null, texto: 'x' }] });
    assert.ok(r && r.estado === 'ok' && r.respuesta === t && r.fuentes.length === 1);
  }
  // Dice que falta un dato, pero lo que sigue habla de lo que se preguntó: queda entera.
  const util = 'No encontré el costo del carnet en los textos cargados [2]. El carnet de biblioteca se pide con tu cédula [2].';
  assert.equal(limpiarRespuesta(util, 'cuanto cuesta el carnet'), util);
});

const linea = (l: string) => { const fin = l.indexOf('|', Math.max(0, l.indexOf(')'))); return l.slice(fin + 1).split('|'); };
const banco = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map(linea);

test('los nombres de todas las materias quedan como se escribieron, con tilde o sin tilde', () => {
  const carpeta = new URL('../../../supabase/datos-fcq/', import.meta.url);
  let n = 0;
  for (const f of readdirSync(carpeta).filter((x) => /^[A-Z]+-20\d\d\.json$/.test(x))) {
    const p = JSON.parse(readFileSync(new URL(f, carpeta), 'utf8')) as { materias: [unknown, string][]; optativas?: { materias?: [unknown, string][] } };
    for (const [, nombre] of [...p.materias, ...(p.optativas?.materias ?? [])]) {
      for (const t of [nombre.toLowerCase(), nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')]) { n++; assert.equal(bien(`que necesito para cursar ${t}`), `que necesito para cursar ${t}`); }
    }
  }
  assert.ok(n > 1000);
});

test('palabras con ñ, poco frecuentes y apellidos en minúscula no se tocan', () => {
  for (const p of ['me corté las uñas', 'el dueño de la cantina', 'mi cuñado estudia aca', 'puedo atrasar una materia', 'puedo rehusar la nota', 'soy promocionada', 'la profe varga', 'el profe firpo', 'como me matriculo', 'estoy matriculada', 'el laboratorio tiene computadoras']) assert.deepEqual(corregirPregunta(p), { texto: p, cambio: false }, p);
});

test('lo que se escribe así en un chat se entiende', () => {
  assert.equal(bien('ke pasa si falto'), 'que pasa si falto');
  assert.equal(bien('qe necesito pa rendir'), 'que necesito para rendir');
  assert.equal(bien('ai clases mañana'), 'hay clases mañana');
  assert.equal(bien('voy a in final'), 'voy a un final');
  for (const p of ['ya di el final', 'tp de fisica', 'tu ex me dijo', 'es de la una']) assert.equal(bien(p), p);
});

test('nunca viaja una pregunta más larga que lo que acepta el servidor, tampoco después de corregirla', () => {
  const larga = 'pa ke '.repeat(82).trim() + ' fnal';
  assert.ok(larga.length <= MAX_PREGUNTA && corregirPregunta(larga).texto.length > MAX_PREGUNTA);
  assert.deepEqual(prepararConsulta(larga, larga), { consulta: larga, entendi: '' });
  for (const [p] of [...banco('curie-preguntas.txt'), ...banco('curie-preguntas-mal.txt')]) for (const n of [1, 6, 12]) {
    const t = `${p} `.repeat(n).trim().slice(0, MAX_PREGUNTA);
    assert.ok(prepararConsulta(t, t).consulta.length <= MAX_PREGUNTA);
  }
});

test('las 220 preguntas de estudiantes no se cambian, y más de la mitad de las 188 mal escritas quedan idénticas a la original', () => {
  const bienes = banco('curie-preguntas.txt'), males = banco('curie-preguntas-mal.txt');
  assert.equal(bienes.length, 220);
  assert.equal(males.length, 188);
  for (const [p] of bienes) assert.equal(bien(p), p);
  const igual = (a: string, b: string) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '') === b.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const arregladas = males.filter(([mal, original]) => igual(bien(mal), original)).length;
  assert.ok(arregladas >= 110, `se arreglaron ${arregladas} de 188`);
});

test('una pregunta que no es de reglamento no suma temas ni dice que está en los reglamentos', () => {
  for (const p of ['el agua es gratis', 'hay wifi gratis en la facultad', 'perdi el celular en la mesa', 'me olvide la mochila en el examen', 'venden papel en la cantina', 'donde retiro mi recibo', 'vendo libros de quimica', 'tengo que firmar la lista', 'firmar el convenio de pasantia', 'llego tarde a la fiesta', 'quien juega la final']) {
    assert.deepEqual(temasDe(p), [], p);
    assert.equal(sinRespuesta(p, 'general'), 'general', p);
  }
  assert.match(temasDe('no llego a pagar la cuota antes del final')[0], /pago de aranceles/);
});

test('de un tema que sí está cargado no dice que no hay nada', () => {
  assert.match(sinRespuesta('que pasa si fañto a in ginal', 'general'), /^Ese tema está en los reglamentos/);
  assert.equal(sinRespuesta('quien gano el mundial', 'general'), 'general');
});

const FRASES = `
Que pasa si falto a un final?
puedo justificar mi falta a un final
cuantas veces puedo faltar a un parcial
que pasa si falto al recuperatorio
que pasa si falto a un laboratorio
cuanto de asistencia necesito
cuando se rinde la regularizacion
cuanto dura la firma
no saque la firma
que necesito para tener la firma
que pasa si me aplazo tres veces
cuantas veces puedo rendir un final
cuantos llamados hay por semestre
con que nota apruebo
como se calcula la nota final
hasta cuando puedo reclamar la nota del final
cuanto tardan en entregar las notas del parcial
cuando salen las notas del final
puedo usar el celular en el examen
que pasa si me copio en un examen
que pasa si llego tarde a clase
puedo mejorar mi promedio de parciales
puedo pedir otro profe
cuantos parciales hay por materia
como me anoto para un final
como me inscribo a las materias
como me doy de baja de una materia
quiero sumar una materia mas
me sirve una materia de otra carrera
vengo de otra universidad
como pido una mesa especial
como saco mi titulo
como retiro libros de la biblioteca
hay becas
como pido mi certificado de notas
necesito una constancia
como me cambio de carrera
como me paso al plan nuevo
puedo hacer dos carreras
como hago para ser ayudante
como justifico una falta a clases
me chocan dos finales el mismo dia
como consigo el correo de la facu
`.trim().split('\n');

test('palabras cortas que existen, latines y siglas quedan como se escribieron', () => {
  for (const p of ['soy gay y un profe me discrimina', 'la nota no es mía', 'la nota no es mia', 'mi tesis in vitro', 'un ensayo in situ', 'una prueba in vivo', 'la ña Ramona', 'soy de PA', 'sala PIR', 'la profa mirna', 'uso cofia en el laboratorio', 'la preceptora', 'que es un electrolito', 'la extrusion del ánodo', 'una amida y la serina', 'fecundación in-vitro', 'un ensayo "in vitro"', 'in utero', 'in absentia', 'in natura', 'hago el check in', 'el proveido del decano',
    'la visacion del titulo', 'uso toga', 'otrosi digo', 'una solucion de edta', 'uso ai para el tp', 'puedo usar ai', 'soy recursada', 'por que recursas', 'te inscribís mañana', 'inscribite ya', 'se matriculan', 'no aproben a nadie', 'firmala vos'])
    assert.deepEqual(corregirPregunta(p), { texto: p, cambio: false }, p);
  assert.equal(bien('voy a in final'), 'voy a un final');
  assert.equal(bien('KE PASA SI FALTO A IN FINAL'), 'QUE PASA SI FALTO A UN FINAL');
});

test('copiar un papel no es copiarse en un examen', () => {
  for (const p of ['la copia de mi cedula', 'se puede copiar el apunte', 'la fotocopia es gratis', 'donde saco copia', 'copia del analitico', 'quiero una copia del examen corregido', 'copia del examen corregido', 'la fotocopia es gratis para la carrera']) assert.doesNotMatch(temasDe(p).join(), /fraude|exoneraci/, p);
  for (const p of ['que pasa si me copio', 'que pasa si copio', 'que hacen si te agarran copiando', 'puedo copiar en el parcial', 'se copiaron en el final', 'me agarraron con machete', 'copie del apunte en el examen', 'la copia en un examen se sanciona']) assert.match(temasDe(p).join(), /fraude/, p);
});

test('si arranca con "no encontré", se queda lo que sirve aunque use otras palabras, y se va lo que es de otra cosa', () => {
  // Como llega de verdad: `leerRespuesta` recibe la consulta, que ya trae las palabras del reglamento. Conservar todo lo que trae cita
  // devolvería la respuesta que mandó Josie el 26 de diciembre (preguntó por un final y le contestó la tolerancia de las clases).
  const util: [string, string][] = [
    ['hasta cuando puedo reclamar mi nota', 'No encontré un plazo para reclamos en los reglamentos cargados [1]. La solicitud de revisión se presenta dentro de tres días hábiles [2].'],
    ['puedo ver mi examen corregido', 'No encontré información sobre ver el examen en los textos cargados. La solicitud de revisión se presenta dentro de tres días hábiles [2].'],
    ['me enferme el dia del final que hago', 'No encontré información sobre enfermedad en los reglamentos cargados. La inasistencia hace perder el derecho a ese examen [1].'],
    ['cuantas veces puedo aplazar', 'No encontré un límite de aplazos en los textos cargados. Quien sea reprobado tres veces debe recursar la asignatura [1].'],
    ['puedo llevar mi telefono al parcial', 'No encontré información sobre teléfonos en los textos cargados. No se permiten dispositivos electrónicos durante la prueba [3].'],
    ['que pasa si llego tarde a clase', 'No encontré información sobre llegar tarde en los reglamentos cargados. Hay una tolerancia de 15 minutos para el inicio [4].'],
    ['quien me toma el final', 'No encontré quién toma en los reglamentos cargados. El tribunal lo integran tres profesores [1].'],
    ['no quiero que me tome ese profe', 'No encontré información sobre cambiar de docente en los textos cargados. Se puede recusar a un miembro del tribunal por escrito [1].'],
    ['cuanto sale el carnet', 'No encontré el precio en los textos cargados. El carnet se pide en la biblioteca con la cédula [2].'],
    ['como dejo una materia', 'No encontré información sobre dejar materias en los textos cargados. La desmatriculación se pide en Secretaría hasta la semana 4 [1].'],
    ['puedo estudiar farmacia tambien', 'No encontré información sobre dos carreras en los textos cargados. La matriculación simultánea se autoriza con promedio 3 [1].'],
    ['me fui de viaje y perdi el parcial', 'No encontré información sobre viajes en los reglamentos cargados. Podés regularizar la evaluación teórica en el primer período [1].'],
    ['cuanto tiempo tengo para reclamar', 'No encontré un plazo para reclamar en los reglamentos cargados [1]. La solicitud de revisión se presenta dentro de tres días hábiles [2].'],
    ['cuanto tiempo tengo para reclamar', 'No encontré un plazo en los reglamentos cargados [1]. La solicitud de revisión se presenta dentro de tres días hábiles [2].'],
    ['como reclamo', 'No se encontró información en los textos cargados. La solicitud de revisión se presenta en Mesa de Entradas [2].'],
    ['cuando son los finales', 'No encontré las fechas en los textos cargados. Hay tres convocatorias de examen por semestre [1].'],
    ['cuantas materias por semestre', 'El reglamento no menciona un máximo. Las asignaturas se cursan según las correlatividades [1].'],
    ['cuantas faltas puedo tener', 'El reglamento no menciona un número fijo de ausencias [1]. La asistencia mínima es del 60% [2].'],
    ['como pido el diploma', 'No se menciona en los textos cargados. El título de grado se tramita al egresar [1].'],
  ];
  const ajena: [string, string][] = [
    ['Que pasa si fañto a in ginal?', 'No encontré información sobre exámenes finales en los reglamentos cargados. El reglamento solo menciona que hay una tolerancia de 15 minutos para el inicio de las clases [4]. Eso no figura en los textos cargados, confirmalo en Secretaría Académica.'],
    ['quien es el decano', 'En los reglamentos cargados no encontré información sobre el decano. La biblioteca abre a las 8 [2].'],
    ['hay wifi', 'No encontré información sobre wifi. La biblioteca abre a las 8 [2].'],
    ['quien es el rector', 'No se encontró información sobre el rector. La biblioteca abre a las 8 [2].'],
    ['donde estaciono', 'El reglamento no menciona estacionamiento. La biblioteca abre a las 8 [2].'],
    ['Que pasa si falto a un final?', 'No se encontró información sobre ese caso en los textos cargados. Hay una tolerancia de 15 minutos para el inicio de las clases [4].'],
    ['cuanto cuesta el carnet', 'Los textos cargados no mencionan ese costo [2]. La biblioteca abre a las 8 [2].'],
  ];
  for (const [p, r] of util) assert.equal(limpiarRespuesta(r, prepararConsulta(p, p).consulta), r, p);
  for (const [p, r] of ajena) assert.match(limpiarRespuesta(r, prepararConsulta(p, p).consulta), /^No encontré eso en los reglamentos cargados\. Consultalo/, p);
});

test('la pantalla le pasa la consulta al que limpia la respuesta, y muestra "Entendí" en todas las salidas', () => {
  const leer = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(leer('../../datos/asistente.ts'), /leerRespuesta\(data, pregunta\)/);
  const pantalla = leer('../../app/asistente.tsx');
  const desde = pantalla.indexOf('prepararConsulta(limpia, contextual)');
  const salidas = pantalla.slice(desde, pantalla.indexOf('catch (err)', desde));
  assert.match(salidas, /preguntarAlAsistente\(consulta, \{ perfil: perfilTxt, historial: historialParaIa\(previos\) \}\)/);
  // Lo que contestó el celular no viaja: es la única puerta del historial.
  assert.match(pantalla, /const previos = mensajesParaIa\(mensajes\.slice\(1\)\);/);
  assert.equal(pantalla.match(/preguntarAlAsistente\(/g)?.length, 1);
  assert.match(salidas, /const nada = .*entendi \+ sinRespuesta/);
  assert.match(salidas, /const texto = entendi \+/);
  assert.match(salidas, /texto: `\$\{entendi\}\$\{sinRespuesta/);
  assert.match(salidas, /texto: entendi \+ 'Por ahora no pude/);
});

test('leerRespuesta usa la consulta: conserva lo que contesta y tira lo ajeno con sus fuentes', () => {
  const cruda = (respuesta: string) => ({ estado: 'ok', modo: 'ia', respuesta, fuentes: [{ n: 2, titulo: 'Reglamento', url: null, texto: 'x' }] });
  const { consulta } = prepararConsulta('cuanto tiempo tengo para reclamar', 'cuanto tiempo tengo para reclamar');
  const sirve = 'No encontré un plazo en los reglamentos cargados. La solicitud de revisión se presenta dentro de tres días hábiles [2].';
  const con = leerRespuesta(cruda(sirve), consulta), sin = leerRespuesta(cruda(sirve));
  assert.ok(con?.estado === 'ok' && con.respuesta === sirve && con.fuentes.length === 1);
  assert.ok(sin?.estado === 'ok' && sin.respuesta !== sirve && sin.fuentes.length === 0, 'sin la consulta no hay con qué comparar');
});

test('una forma del verbo que no se corrige conserva su tema', () => {
  const casos: [string, RegExp][] = [
    ['si te reproban muchas veces', /reprobado tres veces/], ['si reprobas tres veces', /reprobado tres veces/], ['si aplazas tres veces', /reprobado tres veces/],
    ['que nota para aproba', /escala de calificaciones/], ['me reproba tres veces', /reprobado tres veces/], ['anotame al final', /inscripción a exámenes/], ['ya me inscribis al final', /inscripción a exámenes/],
    ['como homologame una materia', /homologación/], ['justificame una falta a clases', /formulario de justificación/], ['agregate otra materia', /agregar materias/],
  ];
  for (const [p, tema] of casos) assert.match(temasDe(corregirPregunta(p).texto).join(), tema, p);
});

test('reclamar a secas es por un examen; si dice por otra cosa, no', () => {
  for (const p of ['como reclamo', 'cuanto tiempo tengo para reclamar', 'puedo apelar', 'quiero reclamar mi nota', 'puedo reclamar un parcial']) assert.match(temasDe(p).join(), /revisión de exámenes/, p);
  for (const p of ['como reclamo la beca', 'reclamo el carnet', 'reclamo por el profe', 'reclamo por la limpieza', 'reclamo por un cobro de mas']) assert.doesNotMatch(temasDe(p).join(), /revisión de exámenes/, p);
  // Lo que le hicieron a la persona no lleva ningún tema, tampoco si nombra un examen.
  for (const p of ['como reclamo por acoso', 'reclamo por acoso en el examen', 'mi profe me acosa y me puso mala nota', 'me discriminan en el final', 'soy gay y un profe me discrimina', 'sufri maltrato en un parcial']) {
    assert.deepEqual(corregirPregunta(p), { texto: p, cambio: false }, p);
    assert.deepEqual(temasDe(p), [], p);
    assert.equal(sinRespuesta(p, 'general'), 'general', p);
  }
});

test('las señales no atrapan palabras ajenas que empiezan igual', () => {
  const REVISION = /revisión de exámenes/;
  for (const p of ['mi apellido esta mal en el acta del final', 'cambiar mi apellido en el certificado de notas', 'como cambio mi apellido', 'apelotonados en el examen']) assert.doesNotMatch(temasDe(p).join(), REVISION, p);
  assert.match(temasDe('con la profe Acosta hay tolerancia para llegar tarde a clase').join(), /tolerancia/);
  assert.match(temasDe('acostumbro a llegar tarde a clase').join(), /tolerancia/);
  assert.match(temasDe('me acoste tarde y falte al final').join(), /inasistencia/);
  for (const p of ['bochinche en clase tres veces', 'una bocha de veces', 'homologos quimicos', 'anotador para el examen', 'una anotacion en el final', 'aplacar la sed tres veces', 'aprobaron el pedido 3', 'mi novio aprobo fisica 1', 'los mejores promedios', 'las matriculas de los autos']) assert.deepEqual(temasDe(p), [], p);
});

test('cada forma de los verbos que son señal suma su tema', () => {
  const casos: [string, string[], RegExp][] = [
    ['X tres veces', ['aplazo', 'aplaces', 'aplazaron', 'bocharon', 'me bochan', 'bochazos', 'reprobas', 'repruebo', 'desaprobe', 'desaprueban'], /reprobado tres veces/],
    ['X mi nota', ['reclamo', 'reclamarle', 'reclamos de', 'apelar', 'apelo', 'apelacion de', 'impugnar', 'impugno'], /revisión de exámenes/],
    ['puedo X un parcial', ['recuperar', 'recuperame', 'recuperarlo', 'reponer'], /examen de regularización/],
    ['X mi promedio', ['renuncio a', 'renunciar a', 'mejoro', 'mejorame', 'mejorar'], /renunciar por escrito/],
    ['cuando X las notas del parcial', ['entregaran', 'entreguen', 'entregan'], /plazo máximo de entrega/],
    ['X en una materia', ['me matricule', 'matriculandome', 'quiero matricularme', 'anotandome', 'inscribite'], /matriculación/],
    ['X una materia', ['homologaron', 'homologue', 'homologame'], /homologación/],
    ['X la falta a clase', ['justifique', 'justificativo de', 'justificaste'], /formulario de justificación/],
  ];
  for (const [frase, formas, tema] of casos) for (const f of formas) assert.match(temasDe(frase.replace('X', f)).join(), tema, frase.replace('X', f));
});

test('un reclamo que no dice por qué es por un examen, y ninguna forma de lo delicado lleva tema', () => {
  for (const p of ['cual es el plazo para reclamar', 'a quien le reclamo', 'por donde reclamo', 'como inicio un reclamo', 'tengo derecho a reclamar', 'me corrigieron mal como reclamo', 'con quien reclamo', 'podemos apelar']) assert.match(temasDe(p).join(), /revisión de exámenes/, p);
  for (const f of ['fui abusada', 'abusado', 'son abusadores', 'son abusivos', 'esta abusando', 'hubo abuso', 'me acosa', 'me acosaron', 'un acosador', 'me hostigan', 'hostigamiento', 'me maltrata', 'maltrato', 'me discrimina', 'discriminacion', 'violencia', 'violencias', 'un violento', 'me amenazo', 'que no me amenace', 'amenazas', 'trato discriminatorio', 'me manosearon'])
    assert.deepEqual(temasDe(`${f} por un profe y falte al parcial`), [], f);
  // Cambiar de quién se habla sería peor que dejarlo mal escrito.
  assert.equal(corregirPregunta('me reproba siempre el profe').cambio, false);
});

test('lo delicado no lleva tema tampoco en otra forma ni con errores de tecleo', () => {
  for (const f of ['amenazante', 'amenazantes', 'hostigue', 'hostiguen', 'hostigen', 'ostigan', 'hostigamineto', 'discriminasion', 'descrimina', 'acosso', 'acoson', 'acozo', 'abuzo', 'avuso', 'amenasa', 'amenasan', 'manoceo', 'manosio', 'mal trato', 'malos tratos', 'biolencia', 'violensia', 'me violaron', 'fui violada', 'una violacion']) {
    const p = `${f} un profe me toma el final, falte al parcial`;
    assert.deepEqual(temasDe(p), [], p);
    assert.deepEqual(temasDe(corregirPregunta(p).texto), [], p);
    assert.equal(sinRespuesta(p, 'general'), 'general', p);
  }
  // Lo que se parece y no lo es sigue teniendo su tema.
  for (const f of ['la profe Acosta', 'me acoste tarde', 'acostumbro ir', 'me acosejan', 'clases amenas', 'me fue mal trato de recuperar', 'biologia', 'viole el reglamento', 'violo una norma'])
    assert.match(temasDe(`${f} y falte al parcial`).join(), /inasistencia/, f);
});

test('"violar": con una persona de por medio es delicado, con una regla es una duda de reglamento', () => {
  for (const f of ['me viola', 'me violan', 'me violaba', 'me violaban', 'me violo', 'me violaron', 'te violan', 'la viola', 'la violan', 'la violaba', 'la violaron', 'lo viola', 'lo violo', 'le violaron', 'nos violaron', 'las viola', 'me esta violando', 'me quiso violar', 'me intento violar', 'violandome', 'violarme', 'violo a mi companera', 'viola a una alumna', 'viola alumnas', 'violo normalmente', 'violaron a Norma', 'fui violada', 'hubo una violacion', 'la violacion de mi amiga', 'me violaron las normas y'])
    for (const p of [`un companero ${f} y falte al parcial`, `${f} un profe y falte al parcial`]) {
      assert.deepEqual(temasDe(corregirPregunta(p).texto), [], p);
      assert.equal(sinRespuesta(p, 'general'), 'general', p);
    }
  for (const f of ['violar normas', 'violar reglas', 'violar el reglamento', 'violar este reglamento', 'violar una de las normas', 'violacion al reglamento', 'violacion a las normas', 'violacion de normas', 'violaciones del reglamento', 'violando el reglamento', 'violando normas', 'violo esa regla', 'viola el reglamento', 'violan las normas', 'violaron ningun articulo', 'violar las leyes', 'violar varias normas'])
    assert.match(temasDe(corregirPregunta(`que sancion hay por ${f} en un examen, copie`).texto).join(), /fraude y plagio/, f);
  // Con las dos cosas a la vez, gana la persona.
  assert.deepEqual(temasDe('violar normas en un examen, copie, y un profe me viola'), []);
  for (const f of ['la profe Viola', 'el profe Viola me toma', 'toco la viola', 'tocando la viola', 'violeta', 'el violin', 'biologia', 'un biolaboratorio']) assert.match(temasDe(`${f} y falte al parcial`).join(), /inasistencia/, f);
});

test('"se considera aprobado" pregunta por la escala', () => {
  for (const p of ['con cuanto se considera aprobado', 'con que nota se considera aprobada una materia', 'que porcentaje se considera aprobado']) assert.match(temasDe(p).join(), /rendimiento mínimo/, p);
});

test('lo que hace otro no es lo que pregunta la persona', () => {
  for (const p of ['anotaron mal mi asistencia', 'me anotaron ausente en el lab', 'no me anotaron en la lista del laboratorio', 'la profe anota mal la asistencia', 'el profe me anoto ausente', 'no anotaron mi nota en la planilla', 'el profe no anoto mi nota', 'mi hermana es alumna matriculada', 'agregaron otra materia al plan'])
    assert.doesNotMatch(temasDe(p).join(), /matriculación|agregar materias/, p);
  for (const p of ['recuperaron la clase antes del parcial', 'recuperamos clases el sabado hay parcial', 'entregue en blanco el parcial que nota me ponen', 'si alguien entrega en blanco el parcial que nota lleva']) assert.deepEqual(temasDe(p), [], p);
});

test('reclamar es por un examen aunque diga cómo, y no si dice que reclama otra cosa', () => {
  for (const p of ['como reclamo un aplazo', 'quiero hacer un reclamo urgente', 'se puede reclamar por mail', 'reclamo por escrito', 'che como reclamo', 'necesito reclamar algo', 'puedo reclamar por algo mal sumado', 'vale la pena reclamar un 2']) assert.match(temasDe(p).join(), /revisión de exámenes/, p);
  for (const p of ['reclamo por la heladera rota', 'quiero reclamar que no hay agua', 'la comida es fea donde reclamo', 'apelo a su comprension']) assert.deepEqual(temasDe(p), [], p);
});

test('preguntas de estudiantes por tema: casi todas dan el suyo, y las ajenas no', () => {
  const temas: Record<string, RegExp> = {
    revis: /revisión de exámenes/, insc: /inscripción a exámenes/, matri: /matriculación, inscripción/, regul: /examen de regularización/, entre: /plazo máximo de entrega/,
    prom: /aumentar el promedio/, repro: /reprobado tres veces/, escala: /rendimiento mínimo/, homo: /homologación/, agre: /agregar materias/, just: /justificar una ausencia|asistir como/, falta: /inasistencia/,
  };
  const lineas = readFileSync(new URL('curie-temas.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
  const mal = lineas.filter((l) => {
    const [clave, p] = l.split('|'), no = clave.startsWith('-'), cual = clave.replace('-', ''), t = temasDe(corregirPregunta(p).texto);
    return cual === 'deli' ? (t.length > 0) !== no : temas[cual].test(t.join('|')) === no;
  });
  assert.equal(lineas.length, 236);
  assert.ok(mal.length <= 11, mal.join('\n'));
  // Lo delicado no tiene margen.
  assert.deepEqual(mal.filter((l) => l.startsWith('deli')), []);
});

test('una palabra repetida muchas veces no traba la pantalla', () => {
  const t = performance.now();
  for (const w of ['apela', 'reclama', 'reclame', 'anotame', 'recuperar']) temasDe(`${w} `.repeat(80).slice(0, 500));
  // Lo delicado se mira en cada pregunta, con las palabras repetidas o en una sola muy larga.
  for (const w of ['acos', 'mal trat', 'mal trato de ', 'viola ', 'violo la la ', 'viola a ', 'violar de la ', 'la viola ', 'toco la ', 'amenas ', 'discrimi', 'aabbzzc']) temasDe(w.repeat(500).slice(0, 500));
  assert.ok(performance.now() - t < 500);
});

test('"mañana" mal escrita y lo que se dice en jopara', () => {
  assert.equal(bien('mañna rindo y estoy enfermo'), 'mañana rindo y estoy enfermo');
  assert.equal(bien('hay clases mñana'), 'hay clases mañana');
  assert.equal(bien('jaha a rendir'), 'jaha a rendir');
});
