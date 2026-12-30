import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  agregarMateria, buscarTutorias, enlaceWhatsApp, estadoMiTutoria, materiaBuscada, materiasOfrecidas, mensajeWhatsApp, normalizar, telefonoLegible, textoCompartir, validarTutoria,
  type TutoriaPublica,
} from '../tutorias.ts';

const t = (o: Partial<TutoriaPublica>): TutoriaPublica => ({
  id: 'x', nombre: 'Lía Gómez', materias: ['Química General I'], modalidad: 'presencial', descripcion: '', created_at: '2026-12-30T00:00:00Z', es_mia: false, ...o,
});

test('el mensaje de WhatsApp lleva tutor, estudiante y materia con la ortografía corregida', () => {
  assert.equal(
    mensajeWhatsApp('Lía', 'Ana', 'Física I'),
    'Hola, Lía. Te escribe Ana. Encontré tu número en Portal FCQ y me interesan tus clases particulares de Física I.',
  );
  assert.match(mensajeWhatsApp('Lía', '  ', 'Física I'), /Te escribe un estudiante\./);
  assert.match(mensajeWhatsApp('Lía', null, 'Física I'), /Te escribe un estudiante\./);
});

test('el enlace de wa.me codifica el mensaje y usa la materia buscada si la ofrece', () => {
  const x = { ...t({ materias: ['Física I', 'Cálculo II'] }), whatsapp: '595981123456' };
  const url = enlaceWhatsApp(x, 'Ana', 'cálculo II');
  assert.ok(url.startsWith('https://wa.me/595981123456?text='));
  assert.equal(decodeURIComponent(url.split('text=')[1]), mensajeWhatsApp('Lía Gómez', 'Ana', 'Cálculo II'));
  // Una materia que no ofrece cae a la primera.
  assert.match(decodeURIComponent(enlaceWhatsApp(x, 'Ana', 'Biología').split('text=')[1]), /de Física I\.$/);
  assert.ok(!url.includes(' '));
});

test('validar: celular de Paraguay, materias y largos', () => {
  const base = { nombre: ' Lía  Gómez ', materias: ['Física I'], modalidad: 'virtual' as const, telefono: '0981 123 456', descripcion: ' Doy clases ' };
  const ok = validarTutoria(base);
  assert.ok('valor' in ok);
  if ('valor' in ok) assert.deepEqual(ok.valor, { nombre: 'Lía Gómez', materias: ['Física I'], modalidad: 'virtual', whatsapp: '595981123456', descripcion: 'Doy clases' });
  assert.ok('error' in validarTutoria({ ...base, telefono: '021 123 456' }));
  assert.ok('error' in validarTutoria({ ...base, telefono: '' }));
  assert.ok('error' in validarTutoria({ ...base, materias: [] }));
  assert.ok('error' in validarTutoria({ ...base, nombre: 'L' }));
  assert.ok('error' in validarTutoria({ ...base, descripcion: 'x'.repeat(301) }));
});

test('agregar materia: sin repetidas (ni con otra tilde), con tope', () => {
  let r = agregarMateria([], '  Cálculo   I ');
  assert.deepEqual(r, { lista: ['Cálculo I'] });
  assert.ok('error' in agregarMateria(['Cálculo I'], 'calculo i'));
  assert.ok('error' in agregarMateria([], 'a'));
  assert.ok('error' in agregarMateria(['1', '2', '3', '4', '5', '6', '7', '8'].map((n) => `Materia ${n}`), 'Otra'));
  r = agregarMateria(['A1'], 'B2');
  assert.deepEqual(r, { lista: ['A1', 'B2'] });
});

test('buscar ignora tildes y mayúsculas y respeta la modalidad', () => {
  const lista = [
    t({ id: '1', materias: ['Fisicoquímica I'], modalidad: 'virtual' }),
    t({ id: '2', nombre: 'Beto', materias: ['Cálculo'], modalidad: 'ambas' }),
    t({ id: '3', materias: ['Química Orgánica'], modalidad: 'presencial', descripcion: 'Con ejercicios resueltos' }),
  ];
  assert.deepEqual(buscarTutorias(lista, 'fisicoquimica').map((x) => x.id), ['1']);
  assert.deepEqual(buscarTutorias(lista, 'CALCULO').map((x) => x.id), ['2']);
  assert.deepEqual(buscarTutorias(lista, 'resueltos').map((x) => x.id), ['3']);
  assert.deepEqual(buscarTutorias(lista, '', 'presencial').map((x) => x.id), ['2', '3']);
  assert.deepEqual(buscarTutorias(lista, '', 'virtual').map((x) => x.id), ['1', '2']);
  assert.equal(buscarTutorias(lista, 'zzz').length, 0);
  assert.equal(materiaBuscada(lista[0], 'fisico'), 'Fisicoquímica I');
  assert.equal(materiaBuscada(lista[0], ''), undefined);
});

test('buscar: 1, 2 y 3 son I, II y III, y las palabras van en cualquier orden (auditoría del 30/12, M7)', () => {
  const lista = [
    t({ id: 'c1', nombre: 'Lía', materias: ['Cálculo I'] }),
    t({ id: 'c2', nombre: 'Beto', materias: ['Cálculo II', 'Física I'] }),
    t({ id: 'qg', nombre: 'Ana', materias: ['Química General 1'] }),
  ];
  const ids = (q: string) => buscarTutorias(lista, q).map((x) => x.id);
  assert.deepEqual(ids('calculo 1'), ['c1']);
  assert.deepEqual(ids('Cálculo I'), ['c1']);
  assert.deepEqual(ids('calculo 2'), ['c2']);
  assert.deepEqual(ids('calculo'), ['c1', 'c2']);
  assert.deepEqual(ids('general quimica'), ['qg']);
  assert.deepEqual(ids('quimica general I'), ['qg']);
  assert.deepEqual(ids('beto calculo'), ['c2']);
  assert.deepEqual(ids('fisica 1'), ['c2']);
  assert.deepEqual(ids('  '), ['c1', 'c2', 'qg']);
  assert.equal(materiaBuscada(lista[1], 'fisica 1'), 'Física I');
  assert.equal(materiaBuscada(lista[1], 'beto'), undefined);
  assert.ok('error' in agregarMateria(['Cálculo I'], 'calculo 1'));
  assert.ok('lista' in agregarMateria(['Cálculo I'], 'Cálculo II'));
  assert.deepEqual(materiasOfrecidas([t({ materias: ['Cálculo I'] }), t({ materias: ['calculo 1'] })]), ['Cálculo I']);
});

test('una publicación sacada dice adónde escribir', () => {
  assert.match(estadoMiTutoria({ pausada: false, moderacion: 'quitada' }).detalle, /informatica@ceq-una\.com/);
});

test('materias ofrecidas: sin repetir y de la más ofrecida a la menos', () => {
  const lista = [t({ materias: ['Física I', 'Cálculo'] }), t({ materias: ['fisica i'] }), t({ materias: ['Biología'] })];
  assert.deepEqual(materiasOfrecidas(lista), ['Física I', 'Biología', 'Cálculo']);
  assert.equal(materiasOfrecidas(lista, 1).length, 1);
});

test('texto para compartir, teléfono legible y estados', () => {
  const x = { ...t({ materias: ['Física I', 'Cálculo'], modalidad: 'ambas', descripcion: 'Clases a la tarde' }), whatsapp: '595981123456' };
  const c = textoCompartir(x);
  assert.match(c, /Materias: Física I, Cálculo/);
  assert.match(c, /Virtual y presencial/);
  assert.match(c, /https:\/\/wa\.me\/595981123456$/);
  assert.equal(telefonoLegible('595981123456'), '0981 123 456');
  assert.equal(estadoMiTutoria({ pausada: false, moderacion: 'aprobada' }).tono, 'ok');
  assert.equal(estadoMiTutoria({ pausada: true, moderacion: 'aprobada' }).texto, 'En pausa');
  assert.equal(estadoMiTutoria({ pausada: false, moderacion: 'pendiente' }).texto, 'En revisión del CEQ');
  assert.equal(estadoMiTutoria({ pausada: true, moderacion: 'quitada' }).tono, 'error');
  assert.equal(normalizar('  ÁÉÍ  o '), 'aei o');
});
