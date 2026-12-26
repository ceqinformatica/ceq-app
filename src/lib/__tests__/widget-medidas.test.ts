import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTO_LINEA, altoEncabezado, altoExamen, altoFila, altoNota, ESCALA_MAXIMA, esTablet, lineasDe, medirLibre, medirWidget, repartir } from '../widget-medidas.ts';

const celular = { ancho: 360, alto: 780 };
const tablet = { ancho: 1280, alto: 800 };

test('un 2x2 de celular queda con el diseño base', () => {
  const m = medirWidget(180, 186, { pantalla: celular });
  assert.equal(m.escala, 1);
  assert.equal(m.escalaLetra, 1);
  assert.equal(m.modo, 'chico');
});

test('un 4x2 de celular sigue con la lista', () => {
  const m = medirWidget(370, 186, { conExamen: true, pantalla: celular });
  assert.equal(m.escala, 1);
  assert.equal(m.modo, 'normal');
  assert.ok(m.filas >= 1);
});

test('en un celular los widgets grandes no se agrandan y muestran la lista', () => {
  // 4x4 en un celular de 360 dp, uno chico y uno más grande.
  for (const [a, h, minimo] of [[344, 370, 5], [300, 300, 4], [380, 400, 6]]) {
    const m = medirWidget(a, h, { pantalla: celular });
    assert.equal(m.escala, 1, `${a}x${h}`);
    assert.equal(m.modo, 'normal', `${a}x${h}`);
    assert.ok(m.filas >= minimo, `${a}x${h}: filas ${m.filas}`);
  }
});

test('sin dato de pantalla se toma como celular', () => {
  assert.equal(medirWidget(400, 400).escala, 1);
  assert.equal(esTablet(undefined), false);
  assert.equal(esTablet({ ancho: 1280, alto: 0 }), false);
  assert.equal(esTablet({ ancho: 600, alto: 960 }), true);
  // Tablet de 800x1280 a densidad 1,33 en horizontal: el alto llega sin las barras del sistema.
  assert.equal(esTablet({ ancho: 960, alto: 528 }), true);
  // Celulares en vertical y en horizontal (incluido uno con el tamaño de pantalla achicado).
  assert.equal(esTablet({ ancho: 412, alto: 915 }), false);
  assert.equal(esTablet({ ancho: 915, alto: 380 }), false);
  assert.equal(esTablet({ ancho: 480, alto: 900 }), false);
  // Celular grande con el tamaño de pantalla al mínimo: lado menor de 500 a 530, pero alargado.
  assert.equal(esTablet({ ancho: 530, alto: 1150 }), false);
  assert.equal(esTablet({ ancho: 1150, alto: 505 }), false);
  // Tablets de 10 a 11,5 pulgadas en horizontal y vertical.
  assert.equal(esTablet({ ancho: 1280, alto: 752 }), true);
  assert.equal(esTablet({ ancho: 528, alto: 960 }), true);
});

test('el modo ancho nunca se activa en celulares (horizontal y con la pantalla achicada)', () => {
  for (const [a, h, pantalla] of [
    [460, 220, { ancho: 411, alto: 731 }],
    [640, 170, { ancho: 780, alto: 360 }],
    [720, 150, { ancho: 800, alto: 360 }],
    [470, 220, { ancho: 480, alto: 900 }],
  ] as const) {
    assert.notEqual(medirWidget(a, h, { conExamen: true, pantalla }).modo, 'ancho', `${a}x${h}`);
  }
});

test('un 2x2 de tablet se agranda y muestra la lista', () => {
  const m = medirWidget(380, 380, { conExamen: true, pantalla: tablet });
  assert.ok(m.escala >= 1.5, `escala ${m.escala}`);
  assert.equal(m.modo, 'normal');
  assert.ok(m.filas >= 2, `filas ${m.filas}`);
});

test('un 4x2 de tablet usa dos columnas', () => {
  const m = medirWidget(780, 360, { conExamen: true, pantalla: tablet });
  assert.equal(m.modo, 'ancho');
  assert.ok(m.filas >= 2, `filas ${m.filas}`);
});

test('el modo ancho pide un alto mínimo para que no se corte el examen', () => {
  // 4x1 de tablet: muy ancho pero bajo.
  assert.notEqual(medirWidget(780, 170, { conExamen: true, pantalla: tablet }).modo, 'ancho');
});

test('la escala tiene tope y nunca achica', () => {
  assert.equal(medirWidget(1600, 1400, { pantalla: tablet }).escala, ESCALA_MAXIMA);
  assert.equal(medirWidget(110, 110, { pantalla: tablet }).escala, 1);
});

test('las filas que se cuentan entran de verdad con líneas de 1,33 veces la letra', () => {
  assert.equal(ALTO_LINEA, 1.33);
  // Alto real de cada parte con 1,33 por línea (mismas letras y márgenes que el widget).
  const real = {
    // Margen de 8, dos líneas y 2 dp de redondeo a píxeles (hasta 2 px por texto en densidad 1,33).
    fila: (l: number) => 8 + 2 + (14 + 11.5) * 1.33 * l,
    encabezado: (l: number) => 12 * 1.33 * l,
    examen: (l: number) => 6 + 14 + (13 + 11) * 1.33 * l,
    nota: (l: number) => 6 + 11 * 1.33 * l,
  };
  for (const l of [1, 1.1, 1.2]) {
    assert.ok(altoFila(l) >= real.fila(l), `fila ${l}`);
    assert.ok(altoExamen(l) >= real.examen(l), `examen ${l}`);
    assert.ok(altoNota(l) >= real.nota(l), `nota ${l}`);
    assert.ok(altoNota(l) <= altoFila(l), 'la nota entra en el lugar de una fila');
    assert.ok(altoEncabezado(l) >= real.encabezado(l), `encabezado ${l}`);
  }
  // Barrido de tamaños: borde + encabezado + filas (+ examen) nunca pasa el alto del widget.
  for (const pantalla of [celular, tablet]) {
    for (let a = 250; a <= 900; a += 37) {
      for (let h = 150; h <= 800; h += 23) {
        for (const l of [1, 1.2]) {
          for (const conExamen of [false, true]) {
            const m = medirWidget(a, h, { conExamen, tamañoLetra: l, pantalla });
            if (m.modo === 'chico') continue;
            const usado = 28 + real.encabezado(m.letra) + m.filas * real.fila(m.letra) + (conExamen && m.modo === 'normal' ? real.examen(m.letra) : 0);
            assert.ok(usado <= m.altoBase, `${a}x${h} letra ${l} examen ${conExamen}: ${usado.toFixed(1)} > ${m.altoBase.toFixed(1)}`);
          }
        }
      }
    }
  }
});

test('si no entra ni una fila pasa al modo chico', () => {
  const m = medirWidget(400, 150, { conExamen: true, tamañoLetra: 1.2, pantalla: celular });
  assert.equal(m.modo, 'chico');
});

test('la letra grande del sistema se respeta con tope y deja menos filas', () => {
  const normal = medirWidget(370, 380, { conExamen: true, pantalla: tablet });
  const grande = medirWidget(370, 380, { conExamen: true, tamañoLetra: 1.6, pantalla: tablet });
  assert.equal(grande.letra, 1.2);
  assert.equal(grande.escalaLetra, Math.round(grande.escala * 1.2 * 100) / 100);
  assert.ok(grande.filas <= normal.filas);
  assert.equal(medirWidget(180, 186, { tamañoLetra: 0.85 }).escalaLetra, 1);
});

test('en el modo chico alto entran clases cortas', () => {
  assert.equal(medirWidget(180, 186, { conExamen: true, pantalla: celular }).lineasChico, 0);
  assert.ok(medirWidget(180, 380, { conExamen: true, pantalla: celular }).lineasChico >= 2);
});

test('repartir deja lugar para "Y N más" solo si entran al menos dos', () => {
  assert.deepEqual(repartir(3, 5), { mostrar: 3, resto: 0 });
  assert.deepEqual(repartir(5, 3), { mostrar: 2, resto: 3 });
  assert.deepEqual(repartir(5, 1), { mostrar: 1, resto: 0 });
  assert.deepEqual(repartir(5, 0), { mostrar: 0, resto: 0 });
  assert.deepEqual(repartir(0, 4), { mostrar: 0, resto: 0 });
});

test('si Android manda un tamaño roto se usa el base', () => {
  const m = medirWidget(0, Number.NaN, { pantalla: tablet });
  assert.equal(m.escala, 1);
  assert.ok(m.filas >= 1);
});

test('lineasDe corta entre palabras', () => {
  assert.equal(lineasDe('Feriado: Navidad', 16), 1);
  assert.equal(lineasDe('Feriado: Navidad', 15), 2);
  assert.equal(lineasDe('Feriado: Jura de la Constitución Nacional', 16), 3);
  assert.equal(lineasDe('Otorrinolaringología', 8), 3);
  assert.equal(lineasDe('', 10), 1);
});

test('el aviso de feriado entra en todos los tamaños del widget', () => {
  const titulos = ['Feriado: Navidad', 'Feriado: Año Nuevo', 'Feriado: Jura de la Constitución Nacional', 'Feriado: Virgen de Caacupé (Inmaculada Concepción)', 'Asueto: Fundación de San Lorenzo (sede central)'];
  for (const pantalla of [celular, tablet]) {
    for (let a = 110; a <= 900; a += 23) {
      for (let h = 110; h <= 700; h += 7) {
        for (const l of [1, 1.1, 1.2]) {
          for (const conExamen of [false, true]) {
            for (const titulo of titulos) {
              const m = medirWidget(a, h, { conExamen, tamañoLetra: l, pantalla });
              const x = medirLibre(m, titulo, conExamen);
              const usado = 28 + (x.conEncabezado ? 12 * 1.33 * m.letra + 6 : 0) + x.lineasTitulo * 15 * 1.33 * m.letra
                + (x.conDetalle ? 2 + 11.5 * 1.33 * m.letra : 0) + (x.lineasSiguiente ? 2 + x.lineasSiguiente * 11.5 * 1.33 * m.letra : 0)
                + (conExamen && m.modo !== 'ancho' ? 20 + 24 * 1.33 * m.letra : 0);
              // Medio dp de más (solo en 110x110 con la letra grande y examen) se lo come el borde de abajo.
              assert.ok(usado <= m.altoBase + 0.5, `${a}x${h} letra ${l} examen ${conExamen} "${titulo}": ${usado.toFixed(1)} > ${m.altoBase.toFixed(1)}`);
              assert.ok(x.lineasTitulo >= 1);
            }
          }
        }
      }
    }
  }
});

test('en un 2x2 de celular con examen entran el feriado y "Hoy no hay clases"', () => {
  const m = medirWidget(180, 186, { conExamen: true, pantalla: celular });
  for (const t of ['Feriado: Año Nuevo', 'Feriado: Independencia Nacional']) {
    const x = medirLibre(m, t, true);
    assert.ok(x.conEncabezado && x.conDetalle && x.lineasTitulo >= 2, t);
  }
});

test('en el widget más chico, con examen, va "Feriado" a secas; con lugar va el nombre', () => {
  const x = (a: number, h: number, conExamen: boolean) => medirLibre(medirWidget(a, h, { conExamen, tamañoLetra: 1.2, pantalla: celular }), 'Feriado: Año Nuevo', conExamen).corto;
  assert.equal(x(110, 110, true), true);
  assert.equal(x(180, 186, true), false);
  assert.equal(x(350, 110, true), false);
});
