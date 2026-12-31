/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_CHARLAS, MAX_MENSAJES_GUARDADOS } from '../historial-curie.ts';
import { CORREO_CONTACTO, DOMICILIO_CEQ, PRIVACIDAD, TERMINOS, encabezadoArticulo, letraInciso, numerosDeApartados, textosDe, textosDeSeccion } from '../legal.ts';

const DOCUMENTOS = [PRIVACIDAD, TERMINOS];

test('los textos no usan punto centrado ni viñeta de punto como separador', () => {
  for (const d of DOCUMENTOS) for (const t of textosDe(d)) assert.ok(!/[·•]/.test(t), `${d.titulo}: ${t}`);
});

test('se leen dentro de la app: ningún texto manda a una página web', () => {
  for (const d of DOCUMENTOS) for (const t of textosDe(d)) assert.ok(!/https?:\/\/|www\.|\.html/i.test(t), `${d.titulo}: ${t}`);
});

test('cada documento tiene fecha, introducción y secciones con contenido', () => {
  for (const d of DOCUMENTOS) {
    assert.match(d.actualizado, /^\d{1,2} de [a-z]+ de \d{4}$/);
    assert.ok(d.intro.length > 40);
    assert.ok(d.secciones.length >= 4);
    const titulos = d.secciones.map((s) => s.titulo);
    assert.equal(new Set(titulos).size, titulos.length, `${d.titulo}: secciones repetidas`);
    for (const s of d.secciones) assert.ok(s.bloques.length > 0 && textosDeSeccion(s).length > 1, `${d.titulo}: ${s.titulo} vacía`);
  }
});

test('los dos terminan con el contacto de la Secretaría de Informática', () => {
  for (const d of DOCUMENTOS) {
    const ultima = d.secciones[d.secciones.length - 1];
    assert.equal(ultima.titulo, 'Contacto');
    assert.ok(textosDeSeccion(ultima).some((p) => p.includes(CORREO_CONTACTO)));
  }
});

test('la política cuenta qué se borra y qué se conserva al eliminar la cuenta', () => {
  const borrar = PRIVACIDAD.secciones.find((s) => s.titulo === 'Eliminación de la cuenta y de los datos');
  assert.ok(borrar);
  const texto = textosDeSeccion(borrar).join(' ');
  assert.match(texto, /Eliminar mi cuenta/);
  assert.match(texto, /fotos de carnet/);
  assert.match(texto, /la cuenta no se elimina y la App lo informa/);
  assert.match(texto, /padrón de socios/);
});

test('la política nombra los servicios externos y a quién valida carnets', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  for (const palabra of ['Supabase', 'Expo', 'Google', 'Apple', 'Microsoft', 'Brevo', 'fuera de Paraguay', 'comercios', 'cédula', 'queda registrada']) {
    assert.ok(texto.includes(palabra), palabra);
  }
  assert.ok(!/al instante/i.test(texto), 'el borrado de fotos depende del celular: no prometer "al instante"');
  assert.ok(!/ningún dato que te identifique/i.test(texto), 'la administración ve quién manda cada sugerencia mientras hay cuenta');
  assert.match(texto, /quién envió cada una/);
  for (const frase of ['cambiarle el rol', 'si tiene cuenta en la App', 'recuperación del PIN', 'fecha de pago', 'registro de las verificaciones', 'dos (2) días', 'No ven sus notas', 'treinta (30) días', 'no se envían a ningún servidor']) {
    assert.ok(texto.includes(frase), frase);
  }
  assert.ok(!/se borra al cerrar sesión\./i.test(texto), 'el identificador queda hasta 2 días en el registro de envíos');
});

test('los términos dicen que se aceptan al crear la cuenta y qué ley se aplica', () => {
  const texto = textosDe(TERMINOS).join(' ');
  assert.match(texto, /Al crear su cuenta, el Usuario acepta estos Términos/);
  assert.match(texto, /República del Paraguay/);
});

test('las secciones se arman con apartados, incisos y listas, como en la página de reservas', () => {
  for (const d of DOCUMENTOS) {
    const tipos = new Set(d.secciones.flatMap((s) => s.bloques.map((b) => b.tipo)));
    for (const t of ['apartado', 'incisos', 'lista', 'nota'] as const) assert.ok(tipos.has(t), `${d.titulo}: sin ${t}`);
  }
  const tiposPrivacidad = new Set(PRIVACIDAD.secciones.flatMap((s) => s.bloques.map((b) => b.tipo)));
  assert.ok(tiposPrivacidad.has('pasos'));
});

test('redacción formal e impersonal: sin voseo ni primera persona', () => {
  const voseo = /\b(vos|tenés|podés|cargás|mandás|pedís|importás|activás|votás|usá|cuidá|tocá|entrá|bajá|escribí|escribinos|avisanos|consultá|confirmá|aceptás|tus?|nosotros|guardamos|vendemos|usamos|borramos|avisamos|cambiamos|accedemos|mostramos)\b/i;
  for (const d of DOCUMENTOS) for (const t of textosDe(d)) assert.ok(!voseo.test(t), `${d.titulo}: ${t}`);
});

test('los artículos se numeran como en reservas: "Artículo N.", apartados N.M. e incisos a)', () => {
  assert.equal(encabezadoArticulo(5, PRIVACIDAD.secciones[4]), 'Artículo 5. Destinatarios y acceso');
  const eliminar = PRIVACIDAD.secciones.findIndex((s) => s.titulo === 'Eliminación de la cuenta y de los datos');
  const numeros = numerosDeApartados(eliminar + 1, PRIVACIDAD.secciones[eliminar]);
  assert.deepEqual(numeros.filter(Boolean).slice(0, 2), [`${eliminar + 1}.1.`, `${eliminar + 1}.2.`]);
  // Los pasos y la nota no llevan número ni corren la numeración.
  assert.equal(numeros[1], null);
  assert.deepEqual([0, 1, 2].map(letraInciso), ['a)', 'b)', 'c)']);
});

test('la remisión entre documentos lleva a una pantalla de la app', () => {
  for (const d of DOCUMENTOS) for (const s of d.secciones) for (const b of s.bloques) {
    if (b.tipo !== 'remision') continue;
    assert.ok(b.nombre.length > 3);
    assert.ok(['/privacidad', '/terminos'].includes(b.destino));
  }
  assert.ok(TERMINOS.secciones.some((s) => s.bloques.some((b) => b.tipo === 'remision' && b.destino === '/privacidad')));
});

test('Brevo figura con ejemplos de correos, no como lista cerrada', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  assert.match(texto, /correos de la App, como la confirmación de la cuenta/);
});

test('las remisiones a otros artículos apuntan al artículo correcto', () => {
  const n = (titulo: string) => PRIVACIDAD.secciones.findIndex((s) => s.titulo === titulo) + 1;
  const texto = textosDe(PRIVACIDAD).join(' ');
  assert.ok(texto.includes(`artículos ${n('Destinatarios y acceso')} y ${n('Almacenamiento y proveedores de servicios')}`));
  assert.ok(texto.includes(`se realiza en el plazo indicado en el artículo ${n('Eliminación de la cuenta y de los datos')}.`));
  assert.ok(texto.includes(`como se indica en el artículo ${n('Eliminación de la cuenta y de los datos')}`));
});

test('las partes sumadas de reservas: leyes, responsable, derechos, seguridad, menores, jurisdicción y versión', () => {
  const p = textosDe(PRIVACIDAD).join(' ');
  for (const frase of ['Ley N° 1682/2001', 'Ley N° 7593/2025', 'habeas data', 'San Lorenzo', 'quince (15) días hábiles', 'menores de dieciocho (18) años', 'Medidas de seguridad', 'número de versión']) {
    assert.ok(p.includes(frase), frase);
  }
  const t = textosDe(TERMINOS).join(' ');
  for (const frase of ['contar con la autorización de su padre, madre o tutor', 'juzgados y tribunales de la República del Paraguay', 'número de versión']) assert.ok(t.includes(frase), frase);
  for (const d of DOCUMENTOS) {
    assert.match(d.version, /^\d+\.\d+$/);
    assert.ok(textosDeSeccion(d.secciones[d.secciones.length - 1]).includes(DOMICILIO_CEQ));
  }
});

test('las copias de seguridad: qué guardan, cuánto duran y para qué se usan', () => {
  // Los números tienen que coincidir con .github/workflows/respaldo-semanal.yml.
  const flujo = readFileSync(new URL('../../../.github/workflows/respaldo-semanal.yml', import.meta.url), 'utf8');
  assert.match(flujo, /^\s+COPIAS_A_GUARDAR: "26"/m);
  assert.match(flujo, /^\s+schedule:\s*\n\s+- cron: "\d+ \d+ \* \* 0"/m);
  assert.match(flujo, /^\s+\| gpg .*--symmetric --cipher-algo AES256/m);
  const seccion = (titulo: string) => {
    const s = PRIVACIDAD.secciones.find((x) => x.titulo === titulo);
    assert.ok(s, titulo);
    return textosDeSeccion(s).join(' ');
  };
  const borrar = seccion('Eliminación de la cuenta y de los datos');
  for (const frase of ['copias de seguridad cifradas', 'una copia por semana', 'veintiséis (26)', 'normalmente unos seis (6) meses', 'la contraseña protegida con hash', 'No incluyen los archivos', 'volverá a eliminar las cuentas']) {
    assert.ok(borrar.includes(frase), frase);
  }
  assert.ok(!/sin posibilidad de recuperación/i.test(borrar), 'lo eliminado sigue un tiempo en las copias');
  assert.match(seccion('Almacenamiento y proveedores de servicios'), /GitHub/);
  assert.match(seccion('Medidas de seguridad'), /copias de seguridad semanales/);
});

test('correcciones del auditor: hash, foto de perfil, cédula y Comisión Directiva', () => {
  const p = textosDe(PRIVACIDAD).join(' ');
  assert.ok(p.includes('protegidas con hash') && !/contraseñas[^;]*cifrad/.test(p));
  assert.ok(p.includes('la foto de perfil, la cédula'));
  assert.ok(p.includes('cédula, carrera y plan'));
  assert.ok(p.includes('«De Protección de Datos Personales en la República del Paraguay»'));
  for (const d of DOCUMENTOS) assert.ok(!/\bcomisión del CEQ/.test(textosDe(d).join(' ')));
});

test('reportar una respuesta de Curie: la política dice qué se envía, quién lo lee y que las notas no', () => {
  const p = textosDe(PRIVACIDAD).join(' ');
  for (const frase of ['si el Usuario reporta una respuesta del asistente Curie', 'el texto de esa respuesta no se envía', 'salvo lo que envíe al reportar una respuesta', 'no debe incluir en ellos sus notas', 'incluidos los reportes de respuestas de Curie', 'las sugerencias y los reportes enviados', 'No ven sus notas']) {
    assert.ok(p.includes(frase), frase);
  }
  assert.ok(!/ni la pregunta ni el resumen en sus servidores;/.test(p), 'lo reportado sí se guarda');
});

test('lo que la política dice del historial de Curie es lo que hace la app', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  assert.ok(texto.includes(`hasta las últimas treinta (${MAX_CHARLAS}), con los últimos cuarenta (${MAX_MENSAJES_GUARDADOS}) mensajes de cada una`));
  assert.ok(!/papelera del chat/.test(texto));
});

test('Curie y las notas: la política dice que no se envían, y la app no las manda', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  for (const frase of ['no se envían sus materias, sus notas ni su avance', 'No se envían sus materias, sus notas ni su avance', 'ni las materias del Usuario, a los servicios de inteligencia artificial', 'se ajustan algunas palabras para buscar mejor', 'lo demás se envía tal como el Usuario lo escribió']) assert.ok(texto.includes(frase), frase);
  assert.ok(!/resumen de su carrera|resumen de carrera/.test(texto));
  assert.equal(texto.split('las preguntas que ya respondió la inteligencia artificial y sus respuestas').length, 3);
  // La función no lee el resumen que mandan las apps viejas.
  const funcion = readFileSync(new URL('../../../supabase/functions/preguntar-reglamento/index.ts', import.meta.url), 'utf8');
  assert.ok(!/contexto\?|\.contexto|Tus datos en la app/.test(funcion));
  // Lo único que sale hacia la función: si se suma un campo, hay que mirar esta política.
  const envio = readFileSync(new URL('../../datos/asistente.ts', import.meta.url), 'utf8').match(/invoke\('preguntar-reglamento', \{ body: (.*?) \}\), 45000/)?.[1] ?? '';
  assert.equal(envio, '{ pregunta, ...(charla?.perfil ? { perfil: charla.perfil } : {}), ...(charla?.historial?.length ? { historial: charla.historial } : {}) }');
});

test('la política dice que se guardan los datos de cada carrera, si lleva más de una', () => {
  assert.ok(textosDe(PRIVACIDAD).join(' ').includes('los de cada carrera, si lleva más de una'));
});

test('usar la app desde un navegador: qué queda ahí, y que cerrar la pestaña no alcanza', () => {
  const texto = textosDe(PRIVACIDAD).join(' ');
  for (const frase of ['se guardan en ese navegador, y se borran de él al cerrar sesión', 'en una computadora compartida el Usuario debe cerrar sesión al terminar', 'publicación de la versión de la App para navegador']) assert.ok(texto.includes(frase), frase);
  assert.equal(texto.split('(o en el navegador, si utiliza la App desde uno)').length, 3);
});
