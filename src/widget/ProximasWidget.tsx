import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { paletas } from '../tema';
import { medirLibre, medirWidget, repartir, type MedidasLibre, type MedidasWidget } from '../lib/widget-medidas';
import type { ClaseVista, ClaseWidget, ExamenVisto, VistaWidget } from '../lib/widget-datos';

/** Nombre del widget: el mismo en app.json (plugin) y acá. */
export const NOMBRE_WIDGET = 'ProximasClases';

type Esquema = 'claro' | 'oscuro';
type Hex = `#${string}`;
type Pantalla = { ancho?: number; alto?: number };
const color = (e: Esquema) => {
  const p = e === 'oscuro' ? paletas.oscuro : paletas.claro;
  return {
    fondo: p.superficieBlanca as Hex,
    texto: p.texto as Hex,
    suave: p.textoSuave as Hex,
    marca: p.marino as Hex,
    tinte: p.tarjeta as Hex,
    sobreMarca: (e === 'oscuro' ? '#0B2A3E' : '#FFFFFF') as Hex,
  };
};
type Colores = ReturnType<typeof color>;

/**
 * Lo que necesita cada parte para dibujarse: colores y medidas ya escaladas.
 * `d` pasa una medida del diseño base (widget de 2x2 de celular) a dp reales
 * y `t` hace lo mismo con el tamaño de una letra.
 */
interface Pincel {
  k: Colores;
  d: (dp: number) => number;
  t: (dp: number) => number;
}

function pincel(e: Esquema, m: MedidasWidget): Pincel {
  return {
    k: color(e),
    d: (dp) => Math.round(dp * m.escala),
    t: (dp) => Math.round(dp * m.escalaLetra * 10) / 10,
  };
}

/** Íconos (los mismos trazos que Ionicons), con el color puesto. */
const trazo = (c: string, d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONOS = {
  calendario: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  documento: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
};
const Icono = ({ nombre, c, t }: { nombre: keyof typeof ICONOS; c: string; t: number }) => (
  <SvgWidget svg={trazo(c, ICONOS[nombre])} style={{ width: t, height: t }} />
);

/** Separador de los textos del widget: guion, nunca punto centrado. */
const unir = (partes: (string | false | null | undefined)[]) => partes.filter(Boolean).join(' - ');
const detalle = (c: ClaseWidget) => unir([c.tipo, c.aula]);
const toque = { clickAction: 'OPEN_URI' as const, clickActionData: { uri: 'ceqapp:///agenda' }, accessibilityLabel: 'Abrir la agenda del Portal FCQ' };

/** Un texto con el tamaño ya escalado: ignora la letra del sistema porque ya va incluida (con tope) en la escala. */
function Texto({ p, texto, tam, peso, c, lineas = 1, arriba = 0 }: { p: Pincel; texto: string; tam: number; peso?: '600' | '700'; c: Hex; lineas?: number; arriba?: number }) {
  return (
    <TextWidget
      text={texto}
      maxLines={lineas}
      truncate="END"
      allowFontScaling={false}
      style={{ fontSize: p.t(tam), ...(peso ? { fontWeight: peso } : {}), color: c, marginTop: p.d(arriba) }}
    />
  );
}

function Encabezado({ p, icono, texto }: { p: Pincel; icono: keyof typeof ICONOS; texto: string }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
      <Icono nombre={icono} c={p.k.marca} t={p.d(16)} />
      <FlexWidget style={{ flex: 1, marginLeft: p.d(7) }}>
        <Texto p={p} texto={texto} tam={12} peso="600" c={p.k.marca} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** Pastilla "Ahora" para la clase que se está dando. */
function Ahora({ p }: { p: Pincel }) {
  return (
    <FlexWidget style={{ backgroundColor: p.k.marca, borderRadius: p.d(8), paddingHorizontal: p.d(6), paddingVertical: p.d(1), marginLeft: p.d(6) }}>
      <TextWidget text="Ahora" allowFontScaling={false} style={{ fontSize: p.t(10), fontWeight: '700', color: p.k.sobreMarca }} />
    </FlexWidget>
  );
}

function FilaClase({ p, c }: { p: Pincel; c: ClaseVista }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginTop: p.d(8) }}>
      <FlexWidget style={{ width: p.d(48) }}>
        <Texto p={p} texto={c.inicio} tam={13} peso="700" c={p.k.marca} />
        <Texto p={p} texto={c.fin} tam={11} c={p.k.suave} />
      </FlexWidget>
      <FlexWidget style={{ flex: 1 }}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <FlexWidget style={{ flex: 1 }}>
            <Texto p={p} texto={c.titulo} tam={14} peso="600" c={p.k.texto} />
          </FlexWidget>
          {c.enCurso ? <Ahora p={p} /> : null}
        </FlexWidget>
        {detalle(c) ? <Texto p={p} texto={detalle(c)} tam={11.5} c={p.k.suave} /> : null}
      </FlexWidget>
    </FlexWidget>
  );
}

/** "Lun: Cálculo II, 07:30". */
const textoSiguiente = (s: NonNullable<VistaWidget['siguiente']>) => `${s.etiqueta}: ${s.clase.titulo}, ${s.clase.inicio}`;

/** Cuando ya no quedan clases hoy. */
function SinClases({ p, v, lineas, conSiguiente = true }: { p: Pincel; v: VistaWidget; lineas: number; conSiguiente?: boolean }) {
  return (
    <FlexWidget style={{ width: 'match_parent', marginTop: p.d(6) }}>
      <Texto p={p} texto="Sin más clases hoy" tam={15} peso="700" c={p.k.texto} />
      {v.siguiente && conSiguiente ? (
        <Texto p={p} texto={textoSiguiente(v.siguiente)} tam={11.5} c={p.k.suave} lineas={lineas} arriba={2} />
      ) : null}
    </FlexWidget>
  );
}

/** Feriado o asueto: qué día es y que no hay clases, con las palabras de Inicio, y cuándo es la próxima. */
function DiaLibre({ p, v, ml, conSiguiente = true }: { p: Pincel; v: VistaWidget; ml: MedidasLibre; conSiguiente?: boolean }) {
  return (
    <FlexWidget style={{ width: 'match_parent', marginTop: p.d(ml.conEncabezado ? 6 : 0) }}>
      <Texto p={p} texto={(ml.corto ? v.libre?.split(':')[0] : v.libre) ?? ''} tam={15} peso="700" c={p.k.texto} lineas={ml.lineasTitulo} />
      {ml.conDetalle ? <Texto p={p} texto="Hoy no hay clases" tam={11.5} c={p.k.suave} arriba={2} /> : null}
      {v.siguiente && conSiguiente && ml.lineasSiguiente > 0 ? (
        <Texto p={p} texto={textoSiguiente(v.siguiente)} tam={11.5} c={p.k.suave} lineas={ml.lineasSiguiente} arriba={2} />
      ) : null}
    </FlexWidget>
  );
}

/** El próximo examen en una fila (debajo de las clases). */
function ExamenFila({ p, x, corto }: { p: Pincel; x: ExamenVisto; corto: boolean }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', backgroundColor: p.k.tinte, borderRadius: p.d(14), paddingVertical: p.d(7), paddingHorizontal: p.d(10), marginTop: p.d(6) }}>
      <Icono nombre="documento" c={p.k.marca} t={p.d(16)} />
      <FlexWidget style={{ flex: 1, marginLeft: p.d(10) }}>
        <Texto p={p} texto={x.titulo} tam={corto ? 12 : 13} peso="600" c={p.k.texto} />
        <Texto p={p} texto={corto ? unir([x.dia, x.hora]) : unir([x.cuenta, x.dia, x.hora])} tam={11} c={p.k.suave} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** El próximo examen como columna (modo ancho), con la cuenta regresiva grande. */
function ExamenColumna({ p, x }: { p: Pincel; x: ExamenVisto }) {
  return (
    <FlexWidget style={{ width: 'match_parent', height: 'match_parent', backgroundColor: p.k.tinte, borderRadius: p.d(18), padding: p.d(12), justifyContent: 'space-between' }}>
      <Encabezado p={p} icono="documento" texto="Próximo examen" />
      <FlexWidget style={{ width: 'match_parent' }}>
        <Texto p={p} texto={x.cuenta} tam={22} peso="700" c={p.k.marca} />
        <Texto p={p} texto={x.titulo} tam={14} peso="600" c={p.k.texto} lineas={2} arriba={2} />
        <Texto p={p} texto={unir([x.dia, x.hora])} tam={11.5} c={p.k.suave} arriba={2} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** Lo que va a la derecha en el modo ancho cuando no hay examen cerca. */
function ColumnaSinExamen({ p, v }: { p: Pincel; v: VistaWidget }) {
  const sig = v.hoy.length > 0 ? null : v.siguiente;
  return (
    <FlexWidget style={{ width: 'match_parent', height: 'match_parent', backgroundColor: p.k.tinte, borderRadius: p.d(18), padding: p.d(12), justifyContent: 'space-between' }}>
      <Encabezado p={p} icono={sig ? 'reloj' : 'documento'} texto={sig ? `Próxima clase - ${sig.etiqueta}` : 'Exámenes'} />
      <FlexWidget style={{ width: 'match_parent' }}>
        <Texto p={p} texto={sig ? sig.clase.titulo : 'Sin exámenes por delante'} tam={15} peso="700" c={p.k.texto} lineas={2} />
        <Texto p={p} texto={sig ? unir([`${sig.clase.inicio} - ${sig.clase.fin}`, sig.clase.aula]) : 'Los que cargues en la agenda aparecen acá'} tam={11.5} c={p.k.suave} lineas={2} arriba={2} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** Relleno que empuja lo que viene después hacia abajo. */
const Relleno = () => <FlexWidget style={{ flex: 1, width: 'match_parent' }} />;

function Cuerpo({ v, e, ancho, alto, letra, pantalla }: { v: VistaWidget; e: Esquema; ancho: number; alto: number; letra: number; pantalla?: Pantalla }) {
  const m = medirWidget(ancho, alto, { tamañoLetra: letra, conExamen: !!v.examen, pantalla });
  const p = pincel(e, m);
  const { k, d } = p;
  const raiz = { width: 'match_parent' as const, height: 'match_parent' as const, backgroundColor: k.fondo, borderRadius: d(26), padding: d(14) };

  if (v.vacio) {
    return (
      <FlexWidget style={{ ...raiz, justifyContent: 'center' }} {...toque}>
        <Texto p={p} texto="Portal FCQ" tam={12} peso="600" c={k.marca} />
        <Texto p={p} texto="Todavía no hay clases ni exámenes. Cargalos en la app para verlos acá" tam={14} peso="600" c={k.texto} lineas={3} arriba={4} />
      </FlexWidget>
    );
  }

  const ml = v.libre ? medirLibre(m, v.libre, !!v.examen) : null;

  if (m.modo === 'chico') {
    const c = v.hoy[0] ?? null;
    // Si el widget es alto (por ejemplo 2x4), las clases que siguen entran en una línea cada una.
    const reparto = c ? repartir(v.hoy.length - 1, m.lineasChico) : { mostrar: 0, resto: 0 };
    const despues = v.hoy.slice(1, 1 + reparto.mostrar);
    return (
      <FlexWidget style={raiz} {...toque}>
        {!ml || ml.conEncabezado ? <Encabezado p={p} icono={c ? 'reloj' : 'calendario'} texto={c ? (c.enCurso ? 'Clase en curso' : 'Próxima clase') : 'Hoy'} /> : null}
        {ml ? (
          <DiaLibre p={p} v={v} ml={ml} />
        ) : c ? (
          <FlexWidget style={{ width: 'match_parent' }}>
            <Texto p={p} texto={c.titulo} tam={15} peso="700" c={k.texto} lineas={2} arriba={3} />
            <Texto p={p} texto={`Hoy ${c.inicio} - ${c.fin}`} tam={11.5} c={k.suave} />
            {c.aula ? <Texto p={p} texto={c.aula} tam={11.5} c={k.suave} /> : null}
          </FlexWidget>
        ) : (
          <SinClases p={p} v={v} lineas={2} />
        )}
        {despues.map((x, i) => (
          <FlexWidget key={`${x.inicio}-${i}`} style={{ flexDirection: 'row', width: 'match_parent', marginTop: d(i === 0 ? 8 : 4) }}>
            <FlexWidget style={{ width: d(44) }}>
              <Texto p={p} texto={x.inicio} tam={12} peso="700" c={k.marca} />
            </FlexWidget>
            <FlexWidget style={{ flex: 1 }}>
              <Texto p={p} texto={x.titulo} tam={12} c={k.texto} />
            </FlexWidget>
          </FlexWidget>
        ))}
        {reparto.resto > 0 ? <Texto p={p} texto={`Y ${reparto.resto} más hoy`} tam={11} c={k.suave} arriba={6} /> : null}
        <Relleno />
        {v.examen ? <ExamenFila p={p} x={v.examen} corto /> : null}
      </FlexWidget>
    );
  }

  // Si no entran todas, la última fila se cambia por un "Y 2 más hoy".
  const reparto = repartir(v.hoy.length, m.filas);
  const clases = v.hoy.slice(0, reparto.mostrar);
  // En el modo ancho sin examen, la próxima clase ya va en la columna de la derecha.
  const siguienteALaDerecha = m.modo === 'ancho' && !v.examen;
  const lista = (
    <FlexWidget style={{ flex: 1, width: 'match_parent' }}>
      <Encabezado p={p} icono="calendario" texto={`Hoy - ${v.fecha}`} />
      {ml ? (
        <DiaLibre p={p} v={v} ml={ml} conSiguiente={!siguienteALaDerecha} />
      ) : clases.length === 0 ? (
        <SinClases p={p} v={v} lineas={1} conSiguiente={!siguienteALaDerecha} />
      ) : (
        clases.map((c, i) => (
          <FlexWidget key={`${c.inicio}-${i}`} style={{ width: 'match_parent' }}>
            <FilaClase p={p} c={c} />
          </FlexWidget>
        ))
      )}
      {reparto.resto > 0 ? <Texto p={p} texto={`Y ${reparto.resto} más hoy`} tam={11} c={k.suave} arriba={6} /> : null}
    </FlexWidget>
  );

  if (m.modo === 'ancho') {
    return (
      <FlexWidget style={{ ...raiz, flexDirection: 'row' }} {...toque}>
        <FlexWidget style={{ flex: 3, width: 0, height: 'match_parent' }}>{lista}</FlexWidget>
        <FlexWidget style={{ flex: 2, width: 0, height: 'match_parent', marginLeft: d(14) }}>
          {v.examen ? <ExamenColumna p={p} x={v.examen} /> : <ColumnaSinExamen p={p} v={v} />}
        </FlexWidget>
      </FlexWidget>
    );
  }

  return (
    <FlexWidget style={raiz} {...toque}>
      {lista}
      {v.examen ? <ExamenFila p={p} x={v.examen} corto={false} /> : null}
    </FlexWidget>
  );
}

/**
 * Lo que se dibuja: una versión para el tema claro y otra para el oscuro (Android elige según el celular).
 * `letra` es el tamaño de letra elegido en el sistema (1 = normal) y `pantalla` el tamaño de la
 * pantalla en dp, que decide si es tablet (solo ahí se agranda).
 */
export function dibujarProximas({ vista, ancho, alto, letra = 1, pantalla }: { vista: VistaWidget; ancho: number; alto: number; letra?: number; pantalla?: Pantalla }) {
  return {
    light: <Cuerpo v={vista} e="claro" ancho={ancho} alto={alto} letra={letra} pantalla={pantalla} />,
    dark: <Cuerpo v={vista} e="oscuro" ancho={ancho} alto={alto} letra={letra} pantalla={pantalla} />,
  };
}
