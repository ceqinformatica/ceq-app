import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { paletas } from '../tema';
import type { ClaseWidget, ExamenVisto, VistaWidget } from '../lib/widget-datos';

/** Nombre del widget: el mismo en app.json (plugin) y acá. */
export const NOMBRE_WIDGET = 'ProximasClases';

type Esquema = 'claro' | 'oscuro';
const color = (e: Esquema) => {
  const p = e === 'oscuro' ? paletas.oscuro : paletas.claro;
  return { fondo: p.superficieBlanca as `#${string}`, texto: p.texto as `#${string}`, suave: p.textoSuave as `#${string}`, marca: p.marino as `#${string}`, tinte: p.tarjeta as `#${string}`, linea: p.lineaSuave as `#${string}`, sobreMarca: (e === 'oscuro' ? '#0B2A3E' : '#FFFFFF') as `#${string}` };
};

/** Íconos (los mismos trazos que Ionicons), con el color puesto. */
const trazo = (c: string, d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONOS = {
  calendario: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  documento: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  lugar: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
};
const Icono = ({ nombre, c, t = 16 }: { nombre: keyof typeof ICONOS; c: string; t?: number }) => (
  <SvgWidget svg={trazo(c, ICONOS[nombre])} style={{ width: t, height: t }} />
);

const detalle = (c: ClaseWidget) => [c.tipo, c.aula].filter(Boolean).join(' · ');
const abrirAgenda = { clickAction: 'OPEN_URI' as const, clickActionData: { uri: 'ceqapp:///agenda' } };

/** Siempre dibuja algo: quien lo usa decide si hay examen (la librería no admite componentes que devuelvan null). */
function Examen({ x, e, chico }: { x: ExamenVisto; e: Esquema; chico: boolean }) {
  const k = color(e);
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', backgroundColor: k.tinte, borderRadius: 14, paddingVertical: 7, paddingHorizontal: 10, marginTop: 6 }}>
      <Icono nombre="documento" c={k.marca} />
      <FlexWidget style={{ flex: 1, marginLeft: 10 }}>
        <TextWidget text={x.titulo} maxLines={1} truncate="END" style={{ fontSize: chico ? 12 : 13, fontWeight: '600', color: k.texto }} />
        <TextWidget text={chico ? `${x.dia}${x.hora ? ` · ${x.hora}` : ''}` : `${x.cuenta} · ${x.dia}${x.hora ? ` · ${x.hora}` : ''}`} maxLines={1} style={{ fontSize: 11, color: k.suave }} />
      </FlexWidget>
    </FlexWidget>
  );
}

function Cuerpo({ v, e, ancho, alto }: { v: VistaWidget; e: Esquema; ancho: number; alto: number }) {
  const k = color(e);
  const chico = ancho < 250 || alto < 110;
  const raiz = { width: 'match_parent' as const, height: 'match_parent' as const, backgroundColor: k.fondo, borderRadius: 26, padding: 14 };
  const toque = { ...abrirAgenda, accessibilityLabel: 'Abrir la agenda del Portal CEQ' };

  if (v.vacio) {
    return (
      <FlexWidget style={{ ...raiz, justifyContent: 'center' }} {...toque}>
        <TextWidget text="Portal CEQ" style={{ fontSize: 12, fontWeight: '600', color: k.marca }} />
        <TextWidget text="Todavía no hay clases ni exámenes. Cargalos en la app para verlos acá" maxLines={3} style={{ fontSize: 14, fontWeight: '600', color: k.texto, marginTop: 4 }} />
      </FlexWidget>
    );
  }

  if (chico) {
    const c = v.hoy[0] ?? null;
    const titulo = c ? (c.enCurso ? 'Clase en curso' : 'Próxima clase') : 'Hoy';
    return (
      <FlexWidget style={raiz} {...toque}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icono nombre={c ? 'reloj' : 'calendario'} c={k.marca} />
          <TextWidget text={titulo} style={{ fontSize: 12, fontWeight: '600', color: k.marca, marginLeft: 6 }} />
        </FlexWidget>
        {c ? (
          <FlexWidget style={{ width: 'match_parent' }}>
            <TextWidget text={c.titulo} maxLines={2} truncate="END" style={{ fontSize: 15, fontWeight: '700', color: k.texto, marginTop: 3 }} />
            <TextWidget text={`Hoy ${c.inicio} – ${c.fin}`} style={{ fontSize: 11.5, color: k.suave }} />
            {c.aula ? <TextWidget text={c.aula} maxLines={1} style={{ fontSize: 11.5, color: k.suave }} /> : null}
          </FlexWidget>
        ) : (
          <FlexWidget style={{ width: 'match_parent' }}>
            <TextWidget text="Sin más clases hoy" style={{ fontSize: 15, fontWeight: '700', color: k.texto, marginTop: 3 }} />
            {v.siguiente ? <TextWidget text={`${v.siguiente.etiqueta}: ${v.siguiente.clase.titulo}, ${v.siguiente.clase.inicio}`} maxLines={2} truncate="END" style={{ fontSize: 11.5, color: k.suave }} /> : null}
          </FlexWidget>
        )}
        {v.examen ? <Examen x={v.examen} e={e} chico /> : null}
      </FlexWidget>
    );
  }

  // Cuántas clases entran: cada una ocupa unos 44 dp y el examen otros 56.
  const lugar = Math.max(1, Math.floor((alto - 28 - 24 - (v.examen ? 56 : 0)) / 44));
  const clases = v.hoy.slice(0, lugar);
  return (
    <FlexWidget style={raiz} {...toque}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <Icono nombre="calendario" c={k.marca} />
        <TextWidget text={`Hoy · ${v.fecha}`} style={{ fontSize: 12, fontWeight: '600', color: k.marca, marginLeft: 8 }} />
      </FlexWidget>
      {clases.length === 0 ? (
        <FlexWidget style={{ marginTop: 8 }}>
          <TextWidget text="Sin más clases hoy" style={{ fontSize: 14, fontWeight: '600', color: k.texto }} />
          {v.siguiente ? <TextWidget text={`${v.siguiente.etiqueta}: ${v.siguiente.clase.titulo}, ${v.siguiente.clase.inicio}`} maxLines={1} truncate="END" style={{ fontSize: 11.5, color: k.suave }} /> : null}
        </FlexWidget>
      ) : (
        clases.map((c, i) => (
          <FlexWidget key={`${c.inicio}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginTop: 8 }}>
            <FlexWidget style={{ width: 46 }}>
              <TextWidget text={c.inicio} style={{ fontSize: 13, fontWeight: '700', color: k.marca }} />
              <TextWidget text={c.fin} style={{ fontSize: 11, color: k.suave }} />
            </FlexWidget>
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget text={c.enCurso ? `${c.titulo}  ·  Ahora` : c.titulo} maxLines={1} truncate="END" style={{ fontSize: 14, fontWeight: '600', color: k.texto }} />
              {detalle(c) ? <TextWidget text={detalle(c)} maxLines={1} truncate="END" style={{ fontSize: 11.5, color: k.suave }} /> : null}
            </FlexWidget>
          </FlexWidget>
        ))
      )}
      {v.examen ? <Examen x={v.examen} e={e} chico={false} /> : null}
    </FlexWidget>
  );
}

/** Lo que se dibuja: una versión para el tema claro y otra para el oscuro (Android elige según el celular). */
export function dibujarProximas({ vista, ancho, alto }: { vista: VistaWidget; ancho: number; alto: number }) {
  return { light: <Cuerpo v={vista} e="claro" ancho={ancho} alto={alto} />, dark: <Cuerpo v={vista} e="oscuro" ancho={ancho} alto={alto} /> };
}
