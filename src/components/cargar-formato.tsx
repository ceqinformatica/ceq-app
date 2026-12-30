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
import { colores, espacio } from '../tema';
import { ItemRevision } from './RecorteOcr';
import { Boton, Campo, Chip, Hoja, Mensaje, s, Tarjeta } from './ui';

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

function Paso({ n, titulo, children }: { n: number; titulo: string; children?: ReactNode }) {
  return (
    <View style={{ marginTop: espacio.m }}>
      <Text style={s.filaTitulo}>{n}. {titulo}</Text>
      {children}
    </View>
  );
}

/**
 * Ficha para cargar con el formato. Cerrada explica de qué se trata; abierta
 * muestra los tres pasos.
 */
export function TarjetaFormato({ tipo, abierta, leidoMal, sinPedido, materias, pedido, onAbrir, onVolver, onTexto, onError }: {
  tipo: TipoFormato;
  abierta: boolean;
  /** Ya se leyó un PDF: se ofrece como arreglo. */
  leidoMal?: boolean;
  /** Por qué todavía no se puede copiar el pedido ("Elegí la carrera"). */
  sinPedido: string | null;
  /** Cuántas materias lleva el pedido. */
  materias: number;
  pedido: () => string;
  onAbrir: () => void;
  onVolver?: () => void;
  /** Texto pegado, de un archivo, o null para escribirlo a mano. */
  onTexto: (t: string | null) => void;
  onError: (e: string | null) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState<null | 'copiar' | 'archivo'>(null);
  if (!abierta) {
    return (
      <Tarjeta variante="celeste">
        <Text style={s.filaTitulo}>{leidoMal ? '¿El PDF se leyó mal? Cargalo con una IA' : 'Cargar con ayuda de una IA'}</Text>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>
          Copiás un pedido, se lo pegás a Claude o ChatGPT junto con el PDF, y acá pegás lo que te conteste. La app lo revisa antes de cargarlo. También podés escribirlo a mano.
        </Text>
        <Boton texto="Empezar" icono="sparkles-outline" variante={leidoMal ? 'suave' : 'primario'} compacto onPress={onAbrir} estilo={{ marginTop: espacio.m, alignSelf: 'flex-start' }} />
      </Tarjeta>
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
      <Text style={s.filaTitulo}>Cargar con ayuda de una IA</Text>
      <Paso n={1} titulo="Copiá el pedido">
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>{sinPedido ?? `Lleva las instrucciones, el formato y las ${materias} materias de la carrera.`}</Text>
        <Boton texto={copiado ? 'Copiado. Copiar de nuevo' : 'Copiar el pedido para la IA'} icono={copiado ? 'checkmark' : 'copy-outline'} variante={copiado ? 'suave' : 'primario'} compacto onPress={copiar} cargando={ocupado === 'copiar'} deshabilitado={sinPedido != null} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Paso>
      <Paso n={2} titulo="Pegalo en Claude o ChatGPT">
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>En el mismo mensaje adjuntá el PDF o la foto del horario. La app no le manda nada a la IA: lo hacés vos.</Text>
      </Paso>
      <Paso n={3} titulo="Copiá la respuesta entera y volvé acá">
        <Boton texto="Pegar el resultado" icono="clipboard-outline" variante={copiado ? 'primario' : 'suave'} compacto onPress={async () => onTexto(await leerPortapapeles())} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Paso>
      <Text style={[s.etiqueta, { marginTop: espacio.l }]}>Sin IA</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
        <Boton texto="Escribirlo a mano" icono="create-outline" variante="suave" compacto onPress={() => onTexto(null)} />
        <Boton texto="Subir un archivo de texto" icono="document-text-outline" variante="suave" compacto onPress={archivo} cargando={ocupado === 'archivo'} />
        {onVolver ? <Boton texto="Que la app lea el PDF" icono="scan-outline" variante="fantasma" compacto onPress={onVolver} /> : null}
      </View>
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
    if (!t.trim()) return setAviso('No hay ningún texto copiado. Copiá la respuesta de la IA y volvé.');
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
      {L && !L.error && L.cortado ? <Mensaje texto="No está el renglón FIN: puede faltar una parte. Si la IA cortó la respuesta, escribile «seguí», y sumá lo que te conteste." /> : null}
      {total > 0 ? <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Todavía no se publica nada: lo ves antes en la pantalla.</Text> : null}
    </Hoja>
  );
}

export interface ItemARevisar {
  clave: string;
  motivo: string;
  /** Renglón tal como vino. */
  detalle?: string;
  contenido?: ReactNode;
  acciones?: { texto: string; onPress: () => void; icono?: 'checkmark' | 'add' | 'close' | 'search' | 'create-outline'; variante?: 'secundario' | 'suave' | 'fantasma' }[];
}

/** Las filas de la ficha "Para revisar" que salen del formato y de comparar con el PDF. */
export function ItemsARevisar({ items, cierra }: { items: ItemARevisar[]; /** No hay nada más abajo en la ficha. */ cierra: boolean }) {
  return (
    <>
      {items.map((it, i) => (
        <ItemRevision key={it.clave} motivo={it.motivo} ultima={cierra && i === items.length - 1}>
          {it.detalle ? <Text style={[s.filaDetalle, { fontSize: 12, marginTop: 2, marginLeft: espacio.xl }]}>{it.detalle}</Text> : null}
          {it.contenido}
          {it.acciones?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s, marginLeft: espacio.xl }}>
              {it.acciones.map((a) => <Boton key={a.texto} texto={a.texto} icono={a.icono} variante={a.variante ?? 'secundario'} compacto onPress={a.onPress} estilo={{ maxWidth: '100%' }} />)}
            </View>
          ) : null}
        </ItemRevision>
      ))}
    </>
  );
}

/** Una pregunta por cada nombre que no está en la malla, aunque se repita en varios renglones. */
export function itemsDeNombres<D>(nombres: NombreDesconocido<D>[], op: { onEs: (n: NombreDesconocido<D>, materia: string) => void; onElegir: (n: NombreDesconocido<D>) => void; onNoVa: (n: NombreDesconocido<D>) => void }): ItemARevisar[] {
  return nombres.map((n) => ({
    clave: `n-${n.escrito}`,
    motivo: `"${n.escrito}" no está en la malla${n.filas.length > 1 ? ` (${n.filas.length} renglones)` : ''}. ${n.sugerida ? `¿Es ${n.sugerida}?` : '¿Qué materia es?'}`,
    acciones: [
      ...(n.sugerida ? [{ texto: `Sí, es ${n.sugerida}`, icono: 'checkmark' as const, onPress: () => op.onEs(n, n.sugerida!) }] : []),
      { texto: n.sugerida ? 'Es otra' : 'Elegir la materia', icono: 'search' as const, onPress: () => op.onElegir(n) },
      { texto: 'Dejar el nombre así', variante: 'fantasma' as const, onPress: () => op.onEs(n, n.escrito) },
      { texto: 'No va', icono: 'close' as const, variante: 'fantasma' as const, onPress: () => op.onNoVa(n) },
    ],
  }));
}

export function itemsDePendientes<D extends { materia: string | null }>(pendientes: RenglonPendiente<D>[], op: { onCompletar: (p: RenglonPendiente<D>) => void; onNoVa: (p: RenglonPendiente<D>) => void }): ItemARevisar[] {
  return pendientes.map((p) => ({
    clave: `p-${p.renglon}-${p.texto}`,
    motivo: `${p.datos.materia ?? p.escrito ?? `Renglón ${p.renglon}`}: ${p.motivos.join(' ')}`,
    detalle: p.texto,
    acciones: [
      { texto: 'Completar', icono: 'create-outline', onPress: () => op.onCompletar(p) },
      { texto: 'No va', icono: 'close', variante: 'fantasma', onPress: () => op.onNoVa(p) },
    ],
  }));
}

/** Lo que no es de una fila sola: choques, materias que no aparecen, renglones que no se usaron. */
export function ParaMirar({ textos }: { textos: string[] }) {
  const [abierto, setAbierto] = useState(false);
  if (!textos.length) return null;
  return (
    <Tarjeta estilo={{ paddingVertical: espacio.m }}>
      <Text style={s.filaTitulo}>Fijate en el PDF</Text>
      <Text style={[s.filaDetalle, { marginTop: 2 }]}>Puede estar bien, pero conviene mirarlo antes de publicar.</Text>
      {(abierto ? textos : textos.slice(0, 1)).map((t) => <Text key={t} style={[s.filaDetalle, { color: colores.texto, marginTop: espacio.s }]} numberOfLines={abierto ? undefined : 3}>{t}</Text>)}
      <Boton texto={abierto ? 'Ver menos' : textos.length > 1 ? `Ver todo (${textos.length})` : 'Ver todo'} icono={abierto ? 'chevron-up' : 'chevron-down'} variante="suave" compacto expandido={abierto} onPress={() => setAbierto((v) => !v)} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
    </Tarjeta>
  );
}

/** Elegir la materia de un nombre que no está en la malla. */
export function HojaMateria({ escrito, materias, onElegir, onCerrar }: { escrito: string | null; materias: string[]; onElegir: (m: string) => void; onCerrar: () => void }) {
  const [busca, setBusca] = useState('');
  useEffect(() => { if (escrito) setBusca(''); }, [escrito]);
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
    </Hoja>
  );
}
