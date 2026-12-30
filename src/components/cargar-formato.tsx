/**
 * Piezas del panel para cargar horarios con el formato de la app
 * (`lib/formato-horarios.ts`): copiar el pedido para la IA, pegar o subir el
 * resultado, y la lista de lo que hay que revisar. Las usan las pantallas de
 * horarios de clases y de finales. La app no le manda nada a ninguna IA: el
 * admin copia y pega.
 */
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { strFromU8 } from 'fflate';
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { bytesDeArchivo } from '../datos/finales-oficiales';
import { textoError } from '../lib/errores';
import { MAX_TEXTO, resumenLectura, type LecturaFormato, type NombreDesconocido, type RenglonPendiente, type TipoFormato } from '../lib/formato-horarios';
import { normalizar } from '../lib/horario-finales';
import { conSelectorPropio } from '../lib/selector-propio';
import { espacio } from '../tema';
import { ItemRevision } from './RecorteOcr';
import { Boton, Campo, Chip, Fila, Hoja, Mensaje, s, Tarjeta } from './ui';
import { Despliega } from './cambio';

const cosas = (tipo: TipoFormato, n: number) => (tipo === 'finales' ? `${n} ${n === 1 ? 'fecha' : 'fechas'}` : `${n} ${n === 1 ? 'clase' : 'clases'}`);

/** Texto del portapapeles. En la web el navegador puede no dar permiso. */
export async function leerPortapapeles(): Promise<string> {
  try {
    return await Clipboard.getStringAsync();
  } catch {
    return '';
  }
}

/** Elige un archivo de texto (.txt, .csv, .md) y devuelve lo que dice, o null si se arrepintió. */
export async function elegirArchivoDeTexto(): Promise<string | null> {
  const r = await conSelectorPropio(() => DocumentPicker.getDocumentAsync({ type: ['text/*', 'application/csv', 'application/octet-stream'], copyToCacheDirectory: true, multiple: false }));
  const a = r.assets?.[0];
  if (r.canceled || !a) return null;
  if (a.size && a.size > MAX_TEXTO * 2) throw new Error('El archivo es demasiado grande para ser un horario en texto.');
  const bytes = await bytesDeArchivo(a as { uri: string; file?: File });
  // PDF, Word, Excel, imágenes.
  const inicio = strFromU8(bytes.subarray(0, 4), true);
  if (/^(%PDF|PK|\x89PNG|\xFF\xD8|\xD0\xCF)/.test(inicio)) throw new Error('Ese archivo no es de texto. Tiene que ser .txt o .csv, con el formato de la app.');
  if (inicio.startsWith('\xFF\xFE')) return new Array(Math.floor(bytes.length / 2) - 1).fill(0).map((_, i) => String.fromCharCode(bytes[2 + i * 2] | (bytes[3 + i * 2] << 8))).join('');
  const t = strFromU8(bytes);
  // Los .txt y .csv de Windows en español no siempre son UTF-8.
  return t.includes('\uFFFD') ? strFromU8(bytes, true) : t;
}

function Paso({ n, titulo, detalle, children }: { n: number; titulo: string; detalle?: string | null; children?: ReactNode }) {
  return (
    <View style={{ marginTop: n === 1 ? 0 : espacio.l }}>
      <Text style={s.filaTitulo}>{n}. {titulo}</Text>
      {detalle ? <Text style={[s.filaDetalle, { marginTop: 2 }]}>{detalle}</Text> : null}
      {children}
    </View>
  );
}

/**
 * Ficha para cargar con el formato: los tres pasos con sus dos botones, y lo
 * demás adentro de "Otra forma de cargar". Con el texto ya cargado queda en
 * un renglón.
 */
export function TarjetaFormato({ abierta, cargado, sinPedido, pedido, onAbrir, onLeerPdf, onTexto, onError }: {
  abierta: boolean;
  /** Ya se cargó un texto. */
  cargado: boolean;
  /** Por qué todavía no se puede copiar el pedido ("Elegí la carrera"). */
  sinPedido: string | null;
  pedido: () => string;
  onAbrir: () => void;
  /** Que la app lea el PDF con su lector. */
  onLeerPdf?: () => void;
  /** Texto pegado, de un archivo, o null para escribirlo a mano. */
  onTexto: (t: string | null) => void;
  onError: (e: string | null) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState<null | 'copiar' | 'archivo'>(null);
  const [otras, setOtras] = useState(false);
  const [pasos, setPasos] = useState(false);
  useEffect(() => { if (cargado) setPasos(false); }, [cargado]);
  const pegar = async () => onTexto(await leerPortapapeles());
  if (!abierta) {
    return (
      <Tarjeta variante="celeste">
        <Text style={s.filaTitulo}>¿Se leyó mal? Cargalo con una IA</Text>
        <Boton texto="Ver los pasos" icono="sparkles-outline" variante="suave" compacto onPress={onAbrir} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Tarjeta>
    );
  }
  if (cargado && !pasos) {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        <Boton texto="Pegar otra parte" icono="clipboard-outline" variante="suave" compacto onPress={pegar} />
        <Boton texto="Ver los pasos" variante="fantasma" compacto onPress={() => setPasos(true)} />
      </View>
    );
  }
  const copiar = async () => {
    onError(null);
    setOcupado('copiar');
    try {
      if (!(await Clipboard.setStringAsync(pedido()))) throw new Error('No se pudo copiar.');
      setCopiado(true);
    } catch (e) {
      onError(textoError(e, 'No se pudo copiar el pedido. Probá de nuevo.'));
    } finally {
      setOcupado(null);
    }
  };
  const archivo = async () => {
    onError(null);
    setOcupado('archivo');
    try {
      const t = await elegirArchivoDeTexto();
      if (t != null) onTexto(t);
    } catch (e) {
      onError(textoError(e, 'No se pudo leer el archivo.'));
    } finally {
      setOcupado(null);
    }
  };
  return (
    <Tarjeta variante="celeste">
      <Paso n={1} titulo="Copiá el pedido" detalle={sinPedido}>
        <Boton texto={copiado ? 'Copiado' : 'Copiar el pedido'} icono={copiado ? 'checkmark' : 'copy-outline'} variante={copiado ? 'suave' : 'primario'} compacto onPress={copiar} cargando={ocupado === 'copiar'} deshabilitado={sinPedido != null} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Paso>
      <Paso n={2} titulo="Mandalo a Claude o ChatGPT" detalle="Junto con el PDF o la foto del horario." />
      <Paso n={3} titulo="Copiá la respuesta y pegala acá">
        <Boton texto="Pegar el resultado" icono="clipboard-outline" variante={copiado ? 'primario' : 'suave'} compacto onPress={pegar} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Paso>
      <Boton texto="Otra forma de cargar" icono={otras ? 'chevron-up' : 'chevron-down'} variante="fantasma" compacto expandido={otras} onPress={() => setOtras((v) => !v)} estilo={{ marginTop: espacio.m, alignSelf: 'flex-start' }} />
      <Despliega abierto={otras}>{otras ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s }}>
          <Boton texto="Escribir a mano" icono="create-outline" variante="suave" compacto onPress={() => onTexto(null)} />
          <Boton texto="Subir un texto" icono="document-text-outline" variante="suave" compacto onPress={archivo} cargando={ocupado === 'archivo'} />
          {onLeerPdf ? <Boton texto="Que la app lea el PDF" icono="scan-outline" variante="suave" compacto onPress={onLeerPdf} /> : null}
        </View>
      ) : null}</Despliega>
    </Tarjeta>
  );
}

/** Hoja con el texto pegado, lo que la app entendió y el botón para cargarlo. */
export function HojaFormato<D>({ visible, tipo, inicial, plantilla, leer, hay, esperando, onReintentar, onCargar, onCerrar, children }: {
  visible: boolean;
  tipo: TipoFormato;
  inicial: string;
  plantilla: string;
  leer: (texto: string) => LecturaFormato<D>;
  /** Cuántas filas ya hay cargadas. */
  hay: number;
  /** Falta algo para poder leer (elegir la carrera, las materias): qué. */
  esperando: string | null;
  onReintentar?: () => void;
  onCargar: (l: LecturaFormato<D>, modo: 'reemplazar' | 'sumar') => void;
  onCerrar: () => void;
  /** Elegir la carrera acá mismo, si el texto no la dice. */
  children?: ReactNode;
}) {
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setTexto(inicial);
    setAviso(null);
  }, [visible, inicial]);
  // Con un texto largo, escribir no espera a que se lea todo de nuevo.
  const paraLeer = useDeferredValue(texto);
  const L = useMemo(() => (visible && !esperando && paraLeer.trim() ? leer(paraLeer) : null), [visible, esperando, paraLeer, leer]);
  const revisar = L ? L.pendientes.length + L.nombres.reduce((t, n) => t + n.filas.length, 0) : 0;
  const total = L && !L.error ? L.filas.length + revisar : 0;
  const pegar = async () => {
    const t = await leerPortapapeles();
    if (!t.trim()) return setAviso('No hay ningún texto copiado.');
    setAviso(null);
    setTexto(t);
  };
  return (
    <Hoja
      visible={visible}
      titulo={tipo === 'finales' ? 'Fechas de finales' : 'Clases'}
      onCerrar={onCerrar}
      pie={
        total > 0 && L ? (
          hay > 0 ? (
            <View style={{ gap: espacio.s }}>
              <Boton texto={`Reemplazar las ${hay} que hay`} icono="swap-horizontal-outline" onPress={() => onCargar(L, 'reemplazar')} />
              <Boton texto="Sumar a las que hay" icono="add" variante="secundario" onPress={() => onCargar(L, 'sumar')} />
            </View>
          ) : (
            <Boton texto={revisar ? `Cargar ${cosas(tipo, L.filas.length)} y revisar ${revisar}` : `Cargar ${cosas(tipo, L.filas.length)}`} icono="checkmark" onPress={() => onCargar(L, 'reemplazar')} />
          )
        ) : undefined
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        <Boton texto="Pegar" icono="clipboard-outline" variante="secundario" compacto onPress={pegar} />
        {!texto.trim() ? <Boton texto="Usar la plantilla" icono="list-outline" variante="secundario" compacto onPress={() => { setAviso(null); setTexto(plantilla); }} /> : <Boton texto="Vaciar" icono="close" variante="fantasma" compacto onPress={() => setTexto('')} />}
      </View>
      <Campo
        etiqueta="Texto con el formato"
        value={texto}
        onChangeText={setTexto}
        multiline
        scrollEnabled
        animar={false}
        autoCorrect={false}
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Pegá acá la respuesta de la IA."
        style={[s.campo, { minHeight: 150, maxHeight: 220, paddingTop: espacio.m, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 13, letterSpacing: 0 }]}
      />
      {children}
      <Mensaje texto={aviso} />
      {esperando && texto.trim() ? <Mensaje tipo="info" texto={esperando} /> : null}
      {esperando && onReintentar ? <Boton texto="Reintentar" icono="refresh" variante="secundario" compacto onPress={onReintentar} estilo={{ alignSelf: 'flex-start', marginBottom: espacio.m }} /> : null}
      {L?.error ? <Mensaje texto={L.error} /> : null}
      {L && !L.error ? <Mensaje tipo={revisar ? 'info' : 'exito'} texto={resumenLectura(tipo, L)} /> : null}
      {L && !L.error && L.cortado ? <Mensaje texto="Puede faltar una parte: no termina en FIN. Escribile «seguí» a la IA y sumá lo que conteste." /> : null}
      {L && !L.error ? L.avisos.slice(L.cortado ? 1 : 0).map((t) => <Mensaje key={t} texto={t} />) : null}
      {total > 0 ? <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Todavía no se publica nada.</Text> : null}
    </Hoja>
  );
}

export interface ItemARevisar {
  clave: string;
  motivo: string;
  /** Renglón tal como vino. */
  detalle?: string;
  acciones?: { texto: string; /** Para el lector de pantalla, si el texto solo no alcanza. */ lector?: string; onPress: () => void; icono?: 'checkmark' | 'add' | 'close' | 'search' | 'create-outline'; variante?: 'secundario' | 'suave' | 'fantasma' }[];
}

/** Las filas de una ficha para revisar. */
export function ItemsARevisar({ items, cierra, suave }: { items: ItemARevisar[]; /** No hay nada más abajo en la ficha. */ cierra: boolean; suave?: boolean }) {
  return (
    <>
      {items.map((it, i) => (
        <ItemRevision key={it.clave} motivo={it.motivo} ultima={cierra && i === items.length - 1} suave={suave}>
          {it.detalle ? <Text style={[s.filaDetalle, { fontSize: 12, marginTop: 2, marginLeft: espacio.xl }]}>{it.detalle}</Text> : null}
          {it.acciones?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s, marginLeft: espacio.xl }}>
              {it.acciones.map((a) => <Boton key={a.texto} texto={a.texto} etiquetaLector={a.lector} icono={a.icono} variante={a.variante ?? 'secundario'} compacto onPress={a.onPress} estilo={{ maxWidth: '100%' }} />)}
            </View>
          ) : null}
        </ItemRevision>
      ))}
    </>
  );
}

/** Los nombres que no están en la malla: una pregunta por cada uno que se parece a otro, y una sola para el resto. */
export function itemsDeNombres<D>(nombres: NombreDesconocido<D>[], op: { onEs: (n: NombreDesconocido<D>, materia: string) => void; onElegir: (n: NombreDesconocido<D>) => void }): ItemARevisar[] {
  const con = nombres.filter((n) => n.sugerida);
  // Lo normal acá son optativas, que no están en la malla: se preguntan juntas.
  const sin = nombres.filter((n) => !n.sugerida && !n.incompleto);
  return [
    ...con.map((n): ItemARevisar => ({
      clave: `n-${n.escrito}`,
      motivo: `¿"${n.escrito}" es ${n.sugerida}?`,
      acciones: [
        { texto: 'Sí', lector: `Sí, es ${n.sugerida}`, icono: 'checkmark', onPress: () => op.onEs(n, n.sugerida!) },
        { texto: 'No', lector: `No, "${n.escrito}" es otra`, onPress: () => op.onElegir(n) },
      ],
    })),
    // "Física" no es una optativa: es una de la malla a la que le falta el número.
    ...nombres.filter((n) => !n.sugerida && n.incompleto).map((n): ItemARevisar => ({
      clave: `n-${n.escrito}`,
      motivo: `"${n.escrito}" está incompleto. ¿Cuál es?`,
      acciones: [{ texto: 'Elegir', lector: `Elegir qué materia es "${n.escrito}"`, icono: 'search', onPress: () => op.onElegir(n) }],
    })),
    ...(sin.length ? [{
      clave: 'n-sin-malla',
      motivo: `No ${sin.length === 1 ? 'está' : 'están'} en la malla: ${sin.map((n) => n.escrito).join('; ')}. ¿${sin.length === 1 ? 'Es optativa' : 'Son optativas'}?`,
      acciones: [
        { texto: 'Sí, dejarlas', icono: 'checkmark' as const, onPress: () => sin.forEach((n) => op.onEs(n, n.escrito)) },
        { texto: 'Ver de a una', variante: 'fantasma' as const, onPress: () => op.onElegir(sin[0]) },
      ].map((a) => (sin.length === 1 ? { ...a, texto: a.icono ? 'Sí, dejarla' : 'Elegir otra' } : a)),
    }] : []),
  ];
}

/** Renglones con algo que falta, de a uno por materia: al resolverlo aparece el siguiente. */
export function itemsDePendientes<D extends { materia: string | null }>(pendientes: RenglonPendiente<D>[], op: { onCompletar: (p: RenglonPendiente<D>) => void; onNoVa: (p: RenglonPendiente<D>) => void }): ItemARevisar[] {
  const porMateria = new Map<string, RenglonPendiente<D>[]>();
  for (const p of pendientes) {
    const nombre = p.datos.materia ?? p.escrito;
    const k = nombre ? normalizar(nombre) : `renglon-${p.renglon}-${p.texto}`;
    porMateria.set(k, [...(porMateria.get(k) ?? []), p]);
  }
  return [...porMateria.values()].map(([p, ...mas], i) => {
    const nombre = p.datos.materia ?? p.escrito;
    const que = p.motivos.join(' ');
    return {
      clave: `p-${i}-${p.renglon}`,
      motivo: `${nombre ?? `Renglón ${p.renglon}`}: ${que[0].toLowerCase()}${que.slice(1)}${mas.length ? ` (y ${mas.length} más de esta materia)` : ''}`,
      // Con el nombre alcanza; sin él hace falta ver el renglón.
      detalle: nombre ? undefined : p.texto,
      acciones: [
        { texto: 'Completar', lector: nombre ? `Completar ${nombre}` : undefined, icono: 'create-outline', onPress: () => op.onCompletar(p) },
        { texto: 'No va', icono: 'close', variante: 'fantasma', onPress: () => op.onNoVa(p) },
      ],
    };
  });
}

/** Lo que no impide publicar, junto y plegado: rarezas, diferencias con el PDF y lo que no aparece. */
export function Avisos({ items, textos, delPdf, numerados }: { items: ItemARevisar[]; textos: string[]; /** Cuántos son diferencias con el PDF. */ delPdf: number; /** La app puso los números de llamado. */ numerados?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const n = items.length + textos.length;
  if (!n) return null;
  return (
    <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
      <Fila icono="information-circle-outline" titulo={`Avisos (${n})`} detalle={delPdf ? `${delPdf} no ${delPdf === 1 ? 'coincide' : 'coinciden'} con el PDF.` : numerados ? 'Los llamados los numeró la app.' : 'Miralos antes de publicar.'} abierta={abierto} onPress={() => setAbierto((v) => !v)} ultima />
      <Despliega abierto={abierto}>{abierto ? (
        <>
          <ItemsARevisar items={items} cierra={!textos.length} suave />
          {textos.map((t, i) => <ItemRevision key={t} motivo={t} ultima={i === textos.length - 1} suave>{null}</ItemRevision>)}
        </>
      ) : null}</Despliega>
    </Tarjeta>
  );
}

/** Elegir la materia de un nombre que no está en la malla. */
export function HojaMateria({ escrito, materias, onElegir, onNoVa, onCerrar }: { escrito: string | null; materias: string[]; onElegir: (m: string) => void; /** Sacar los renglones con ese nombre. */ onNoVa: () => void; onCerrar: () => void }) {
  const [busca, setBusca] = useState('');
  // Si lo escrito es el comienzo de alguna ("Física"), arranca con esas a la vista.
  useEffect(() => { if (escrito) setBusca(materias.some((m) => normalizar(m).includes(normalizar(escrito))) ? escrito : ''); }, [escrito, materias]);
  const opciones = useMemo(() => {
    const q = normalizar(busca);
    return q ? materias.filter((m) => normalizar(m).includes(q)) : materias;
  }, [busca, materias]);
  return (
    <Hoja visible={escrito != null} titulo="¿Qué materia es?" onCerrar={onCerrar}>
      <Mensaje tipo="info" texto={`En el texto dice "${escrito ?? ''}".`} />
      <Campo etiqueta="Buscar materia" value={busca} onChangeText={setBusca} placeholder="Ej.: orgánica" autoCapitalize="none" limpiable />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {opciones.slice(0, 30).map((m) => <Chip key={m} texto={m} onPress={() => onElegir(m)} />)}
        {!opciones.length && <Text style={s.filaDetalle}>No hay materias con ese nombre en la carrera.</Text>}
      </View>
      <Boton texto={`Dejar "${escrito ?? ''}"`} variante="secundario" compacto onPress={() => escrito && onElegir(escrito)} estilo={{ alignSelf: 'flex-start', maxWidth: '100%', marginBottom: espacio.s }} />
      <Boton texto="No cargarla" icono="close" variante="fantasma" compacto onPress={onNoVa} estilo={{ alignSelf: 'flex-start' }} />
    </Hoja>
  );
}
