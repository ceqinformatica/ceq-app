import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nombreArchivoPdf } from '../abrir-pdf-nombre.ts';

test('limpia tildes, espacios y símbolos', () => {
  assert.equal(nombreArchivoPdf('Horario 1.er semestre 2027 (Ing. Química)'), 'Horario-1-er-semestre-2027-Ing-Quimica.pdf');
});
test('usa un nombre por defecto si queda vacío', () => {
  assert.equal(nombreArchivoPdf('***'), 'documento.pdf');
});
