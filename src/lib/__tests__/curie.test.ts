/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AYUDA, destinoDe, esPestana, mostrarBotonCurie, pideVer, preguntaConContexto, respuestaBasica, una, VARIANTES_DESPEDIDA, VARIANTES_GRACIAS } from '../curie.ts';
import { diaPedido, textoClases, textoExamenesDelDia, textoProximoExamen } from '../curie-agenda.ts';
import { MAX_PREGUNTA } from '../asistente.ts';

test('lo básico se responde sin consultar y lo demás va a buscar', () => {
  for (const f of ['Hola!', 'buenas tardes', 'hola curie', 'hola pasteur', 'holaaa', 'qué tal', '¿Quién sos?', 'hola, cómo estás?']) assert.match(respuestaBasica(f) ?? '', /Curie|Todo bien/, f);
  for (const f of ['Muchas gracias', 'gracias!!', 'gracias curie', 'listo, gracias']) assert.match(respuestaBasica(f) ?? '', /De nada/, f);
  for (const f of ['chau', 'chau gracias', 'hasta luego']) assert.match(respuestaBasica(f) ?? '', /Hasta luego/, f);
  for (const f of ['¿Qué podés hacer?', 'ayuda', 'hola ayuda', 'qué sabés', 'cómo funciona esto']) assert.equal(respuestaBasica(f), AYUDA, f);
  for (const f of ['hola, cuántas veces puedo faltar a un parcial', '¿Cuántas veces puedo faltar?', 'muchas gracias, y el final?', 'muchas gracias cuando es el final', 'gracias por nada pero cuántas faltas hay', 'mil', 'hasta', 'dia', '   ']) assert.equal(respuestaBasica(f), null, f);
});

test('los saludos, gracias y despedidas varían pero siempre se reconocen', () => {
  const vistos = new Set<string>();
  for (let i = 0; i < 300; i++) vistos.add(respuestaBasica('hola') ?? '');
  assert.ok(vistos.size > 1, 'más de una variante');
  for (const v of vistos) assert.match(v, /Curie/);
  for (const v of VARIANTES_GRACIAS) assert.match(v, /De nada/);
  for (const v of VARIANTES_DESPEDIDA) assert.match(v, /Hasta luego/);
  assert.equal(una(['a', 'b', 'c'], () => 0.99), 'c');
  assert.equal(una(['a', 'b', 'c'], () => 0), 'a');
});

test('una repregunta corta hereda el tema; una pregunta nueva va sola', () => {
  const antes = '¿Cuántas veces puedo faltar a un parcial?';
  assert.equal(preguntaConContexto(null, '¿y si falto a dos?'), '¿y si falto a dos?');
  assert.equal(preguntaConContexto(antes, '¿y si falto a dos?'), `${antes} ¿y si falto a dos?`);
  assert.equal(preguntaConContexto(antes, 'y en el laboratorio'), `${antes} y en el laboratorio`);
  assert.equal(preguntaConContexto(antes, '¿y para el final de laboratorio de química?'), `${antes} ¿y para el final de laboratorio de química?`);
  assert.equal(preguntaConContexto(antes, 'esa materia se puede homologar con otra'), `${antes} esa materia se puede homologar con otra`);
  assert.equal(preguntaConContexto(antes, 'a dos'), `${antes} a dos`);
  for (const nueva of ['¿Cómo me desmatriculo?', 'homologar Física I', 'contacto CEQ', 'horario de secretaría', '¿Qué es firma?', 'becas', 'cuántas materias por semestre', '¿Puedo homologar Física General en Ingeniería Química?', 'si me cambio de plan qué pierdo', 'por qué', 'en qué momento es la matriculación']) assert.equal(preguntaConContexto(antes, nueva), nueva, nueva);
});

test('el contexto nunca pasa el máximo y lo nuevo se conserva', () => {
  const larga = 'palabra '.repeat(80).trim();
  const r = preguntaConContexto(larga, '¿y si falto a dos?');
  assert.ok(r.length <= MAX_PREGUNTA);
  assert.ok(r.endsWith('¿y si falto a dos?'));
  const casiLlena = 'y ' + 'a'.repeat(MAX_PREGUNTA - 5);
  assert.equal(preguntaConContexto('algo anterior', casiLlena), casiLlena);
});

test('el botón flotante se oculta en acceso, seguridad, panel, importar extracto y Mi carrera', () => {
  for (const r of ['/', '/ceq', '/agenda', '/tramites', '/homologaciones', '/estadisticas', '/finales-fechas']) assert.equal(mostrarBotonCurie(r), true, r);
  for (const r of ['/asistente', '/login', '/onboarding', '/pin', '/auth/callback', '/admin', '/admin/asistente', '/privacidad', '/terminos', '/verificar', '/carnet-validar', '/invitacion-admin', '/extracto', '/carrera']) assert.equal(mostrarBotonCurie(r), false, r);
  assert.equal(mostrarBotonCurie(''), false);
  assert.equal(mostrarBotonCurie('/asistentes-otros'), true);
  assert.equal(esPestana('/ceq'), true);
  assert.equal(esPestana('/tramites'), false);
});

test('"llevame a…" lleva a la pantalla; una pregunta de reglamento no', () => {
  assert.equal(destinoDe('llevame a trámites')?.ruta, '/tramites');
  assert.equal(destinoDe('Abrí el calendario')?.ruta, '/calendario');
  assert.equal(destinoDe('quiero ver las materias homologables')?.ruta, '/homologaciones');
  assert.equal(destinoDe('llevame al cambio de plan')?.ruta, '/cambio-plan');
  assert.equal(destinoDe('llevame a mi agenda')?.ruta, '/agenda');
  assert.equal(destinoDe('abrime el carnet')?.ruta, '/carnet');
  assert.equal(destinoDe('¿Qué trámites necesito para homologar?'), null);
  assert.equal(destinoDe('trámites'), null);
  assert.equal(destinoDe('curie llevame a trámites')?.ruta, '/tramites');
  assert.equal(destinoDe('llevame a trámites curie')?.ruta, '/tramites');
  assert.equal(destinoDe('llevame a trámites pasteur')?.ruta, '/tramites');
  assert.equal(destinoDe('llevame a la guía de trámites')?.ruta, '/tramites');
  assert.equal(destinoDe('hola curie, abrí el calendario')?.ruta, '/calendario');
  assert.equal(destinoDe('por favor llevame a firma')?.ruta, '/firma');
  assert.equal(destinoDe('me llevás al CEQ')?.ruta, '/ceq');
  assert.equal(destinoDe('llevame a la pestaña Más')?.ruta, '/ceq');
  for (const f of ['más', 'mostrame más', 'quiero ver más', 'quiero ver más trámites', 'llevame a más', 'abrí más opciones', 'llevame a la facultad']) assert.equal(destinoDe(f), null, f);
  assert.equal(destinoDe('abrí los contactos')?.ruta, '/contactos');
  assert.equal(destinoDe('llevame a los representantes')?.ruta, '/contactos');
  assert.equal(destinoDe('llevame a los contactos del CEQ')?.ruta, '/contactos?grupo=ceq');
  assert.equal(destinoDe('abrí contactos CEQ')?.ruta, '/contactos?grupo=ceq');
  assert.equal(destinoDe('llevame a trámites', (f) => f !== 'tramites'), null);
  for (const f of ['quiero ver cuántos finales puedo rendir', 'ir a finales sin firma se puede', 'abrir una mesa de finales extraordinaria', 'quiero ver si puedo homologar Física I', 'quiero ver qué necesito para homologar', 'mostrame los requisitos del trámite de título', 'quiero ver el horario de secretaría', 'mostrame el horario de atención', 'quiero ver las materias correlativas de Química', 'quiero ver en qué materias me puedo inscribir']) assert.equal(destinoDe(f), null, f);
  assert.equal(destinoDe('llevame a un lugar que no existe en la app'), null);
});

test('"mostrame" pide el dato; "llevame" pide la pantalla', () => {
  for (const f of ['mostrame mi promedio', 'quiero ver mis finales', 'me mostrame mis materias']) assert.equal(pideVer(f), true, f);
  for (const f of ['llevame a mis finales', 'abrí mi agenda', 'qué finales me faltan']) assert.equal(pideVer(f), false, f);
});

test('texto de clases de hoy y de próximo examen', () => {
  assert.match(textoClases([]), /no tenés clases/);
  const t = textoClases([
    { titulo: 'Química', hora_inicio: '10:00:00', hora_fin: '12:00:00', aula: null, dia_semana: 1 },
    { titulo: 'Física', hora_inicio: '08:00:00', hora_fin: '10:00:00', aula: 'B2', dia_semana: 1 },
  ]);
  assert.ok(t.indexOf('Física') < t.indexOf('Química'));
  assert.match(t, /2 clases/);
  assert.match(t, /08:00 a 10:00: Física \(B2\)/);
  assert.match(textoClases([], 'Mañana'), /^Mañana no tenés clases/);
  // 6 es sábado: pasado mañana es lunes.
  assert.deepEqual(diaPedido({ en: 2 }, 6), { dia: 1, en: 2, cuando: 'Pasado mañana' });
  assert.deepEqual(diaPedido({ en: 1 }, 7), { dia: 1, en: 1, cuando: 'Mañana' });
  assert.deepEqual(diaPedido({ semana: 7 }, 3), { dia: 7, en: 4, cuando: 'El domingo' });
  assert.deepEqual(diaPedido({ semana: 3 }, 3), { dia: 3, en: 0, cuando: 'Hoy' });
  const ahora = new Date(2026, 11, 22, 15, 0, 0);
  const ev = [
    { titulo: 'Parcial viejo', tipo: 'examen', fecha: new Date(2026, 11, 20, 9, 0, 0).toISOString() },
    { titulo: 'Clase extra', tipo: 'clase', fecha: new Date(2026, 11, 23, 9, 0, 0).toISOString() },
    { titulo: 'Final de Física', tipo: 'examen', fecha: new Date(2026, 11, 28, 8, 30, 0).toISOString() },
    { titulo: 'Final de Química', tipo: 'examen', fecha: new Date(2026, 11, 24, 12, 0, 1).toISOString() },
  ];
  const sinHora = (iso: string) => new Date(iso).getSeconds() === 1;
  assert.match(textoProximoExamen(ev, ahora, sinHora), /Final de Química: jueves 24 de diciembre \(en 2 días\)/);
  assert.doesNotMatch(textoProximoExamen([ev[3]], ahora, sinHora), /a las|Después/);
  assert.match(textoProximoExamen(ev, ahora, sinHora), /\n\nDespués tenés:\n- Final de Física: lunes 28 de diciembre a las 08:30 \(en 6 días\)$/);
  const muchos = Array.from({ length: 8 }, (_, i) => ({ titulo: `Final ${i}`, tipo: 'examen', fecha: new Date(2026, 11, 23 + i, 9).toISOString() }));
  assert.match(textoProximoExamen(muchos, ahora, sinHora), /- y 3 más en tu agenda$/);
  assert.match(textoProximoExamen([ev[2]], ahora, sinHora), /a las 08:30/);
  assert.match(textoProximoExamen([ev[0], ev[1]], ahora, sinHora), /No tenés exámenes/);
  const hoyTemprano = { titulo: 'Segundo parcial', tipo: 'examen', fecha: new Date(2026, 11, 22, 8, 0, 0).toISOString(), materia: 'Física' };
  assert.match(textoProximoExamen([hoyTemprano, ev[2]], ahora, sinHora), /Final de Física/);
  const hoyTarde = { ...hoyTemprano, fecha: new Date(2026, 11, 22, 18, 0, 0).toISOString() };
  assert.match(textoProximoExamen([hoyTarde, ev[2]], ahora, sinHora), /Segundo parcial de Física: martes 22 de diciembre a las 18:00 \(hoy\)/);
  const hoySinHora = { titulo: 'Final', tipo: 'examen', fecha: new Date(2026, 11, 22, 12, 0, 1).toISOString() };
  assert.match(textoProximoExamen([hoySinHora], ahora, sinHora), /\(hoy\)/);
});

test('aCurie cambia el nombre del asistente pero no los términos científicos', async () => {
  const { aCurie } = await import('../curie.ts');
  assert.equal(aCurie('Soy Pasteur, tu asistente.'), 'Soy Curie, tu asistente.');
  assert.equal(aCurie('Usá una pipeta Pasteur. Louis Pasteur. Instituto Pasteur.'), 'Usá una pipeta Pasteur. Louis Pasteur. Instituto Pasteur.');
});

test('el botón flotante no va donde tapa el "+" de las clases ni el texto (materia, parciales, perfil y un trámite)', () => {
  for (const r of ['/materia/abc', '/firma/abc', '/perfil', '/tramite/abc', '/tramite/clave:regularizacion']) assert.equal(mostrarBotonCurie(r), false, r);
  // La lista de trámites sí lo tiene: el nombre parecido no la esconde.
  assert.equal(mostrarBotonCurie('/tramites'), true);
});

test('un feriado manda sobre el horario, y los exámenes de ese día se suman a las clases', () => {
  const clase = { titulo: 'Física II', hora_inicio: '08:00', hora_fin: '10:00', aula: null, dia_semana: 5 };
  assert.match(textoClases([clase], 'El viernes', null, true), /^El viernes tendrías 1 clase:[\s\S]*no tengo los feriados de ese año/);
  assert.doesNotMatch(textoClases([], 'El viernes', null, true), /feriados/);
  assert.equal(textoClases([clase], 'El viernes', 'Feriado: Navidad'), 'El viernes no hay clases. Feriado: Navidad.');
  const sinHora = (iso: string) => new Date(iso).getSeconds() === 1;
  const ev = [
    { titulo: 'Parcial', tipo: 'examen', fecha: new Date(2026, 11, 25, 9, 0, 0).toISOString(), materia: 'Cálculo II' },
    { titulo: 'Final de Física II', tipo: 'examen', fecha: new Date(2026, 11, 25, 12, 0, 1).toISOString(), materia: 'Física II' },
    { titulo: 'Entrega', tipo: 'entrega', fecha: new Date(2026, 11, 25, 9, 0, 0).toISOString() },
    { titulo: 'Otro', tipo: 'examen', fecha: new Date(2026, 11, 26, 9, 0, 0).toISOString() },
  ];
  assert.equal(textoExamenesDelDia(ev, new Date(2026, 11, 25), sinHora), 'Ese día tenés 2 exámenes:\n- 09:00: Parcial de Cálculo II\n- Final de Física II');
  assert.equal(textoExamenesDelDia(ev, new Date(2026, 11, 27), sinHora), null);
});
