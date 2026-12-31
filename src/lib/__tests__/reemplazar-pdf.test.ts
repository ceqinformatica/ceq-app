/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reemplazarPdf } from '../reemplazar-pdf.ts';

/** Depósito y base de prueba: los estudiantes ven el PDF si la ruta de la base existe. */
function armar(op: { subir?: 'falla'; guardar?: 'rechaza' | 'se corta después' | 'se corta antes'; leer?: 'falla'; borrar?: 'falla' } = {}) {
  const e = { archivos: new Set(['viejo.pdf']), ruta: 'viejo.pdf' as string | null };
  const corte = () => { throw new TypeError('Network request failed'); };
  const correr = () => reemplazarPdf({
    nuevo: 'nuevo.pdf',
    anterior: e.ruta,
    subir: async () => { if (op.subir) corte(); e.archivos.add('nuevo.pdf'); },
    guardar: async () => {
      if (op.guardar === 'rechaza') throw Object.assign(new Error('permiso'), { code: '42501' });
      if (op.guardar === 'se corta antes') corte();
      e.ruta = 'nuevo.pdf';
      if (op.guardar === 'se corta después') corte();
    },
    leer: async () => { if (op.leer) corte(); return e.ruta; },
    borrar: async (r) => { if (op.borrar) corte(); e.archivos.delete(r); },
  });
  return { e, correr };
}

test('cambiar el PDF: queda el nuevo y se borra el anterior', async () => {
  const { e, correr } = armar();
  assert.equal(await correr(), 'nuevo.pdf');
  assert.deepEqual([[...e.archivos], e.ruta], [['nuevo.pdf'], 'nuevo.pdf']);
});

test('la red se corta después de guardar: vale el nuevo (H3)', async () => {
  const { e, correr } = armar({ guardar: 'se corta después' });
  assert.equal(await correr(), 'nuevo.pdf');
  assert.deepEqual([[...e.archivos], e.ruta], [['nuevo.pdf'], 'nuevo.pdf']);
});

test('pase lo que pase, la ruta de la base siempre existe', async () => {
  for (const op of [{ subir: 'falla' }, { guardar: 'rechaza' }, { guardar: 'se corta antes' }, { guardar: 'se corta antes', leer: 'falla' }, { guardar: 'se corta después', leer: 'falla' }, { guardar: 'rechaza', borrar: 'falla' }] as const) {
    const { e, correr } = armar(op);
    await assert.rejects(correr());
    assert.ok(e.archivos.has(e.ruta!), JSON.stringify(op));
  }
  // Rechazado por la base: el nuevo no queda suelto.
  const r = armar({ guardar: 'rechaza' });
  await assert.rejects(r.correr());
  assert.deepEqual([...r.e.archivos], ['viejo.pdf']);
  // Si falla solo el borrado del anterior, el cambio vale igual.
  assert.equal(await armar({ borrar: 'falla' }).correr(), 'nuevo.pdf');
});
