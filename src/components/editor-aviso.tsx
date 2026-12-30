/**
 * Editor de avisos del panel: se arma el aviso por partes (título, texto, foto, lista…),
 * sin códigos. Cada parte se puede mover, borrar y, según el tipo, poner en negrita,
 * cursiva, color o centrar. Abajo se ve cómo lo van a ver los estudiantes.
 */
import * as DocumentPicker from 'expo-document-picker';
import { useRef, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { alternarNegrita, COLORES_AVISO, MAX_BLOQUES, MAX_FOTO_ORIGINAL, MAX_IMAGENES, MAX_TEXTO_BLOQUE, moverBloque, PALETA_AVISO, type BloqueAviso, type ColorAviso } from '../lib/aviso-formato';
import { subirImagenAviso } from '../datos/ventanas';
import { prepararFotoAviso } from '../datos/foto-aviso';
import { conSelectorPropio } from '../lib/selector-propio';
import { textoError } from '../lib/errores';
import { colores, crearEstilos, esquemaActual, espacio, fondos, fuentes, radio, texto } from '../tema';
import { useTema } from '../context/TemaProvider';
import { AvisoContenido } from './AvisoContenido';
import { BotonIcono, Chip, Seccion, Tarjeta, s, type NombreIcono } from './ui';
import { useCuenta } from './useCuenta';

const MAX_FOTO = 3 * 1024 * 1024;

const TIPOS: { t: BloqueAviso['t']; nombre: string; icono: NombreIcono; ayuda: string }[] = [
  { t: 'titulo', nombre: 'Título', icono: 'text', ayuda: 'Un título grande' },
  { t: 'subtitulo', nombre: 'Subtítulo', icono: 'text-outline', ayuda: 'Un título más chico' },
  { t: 'texto', nombre: 'Texto', icono: 'reorder-three-outline', ayuda: 'Un párrafo' },
  { t: 'imagen', nombre: 'Foto', icono: 'image-outline', ayuda: 'Una foto del teléfono' },
  { t: 'lista', nombre: 'Lista', icono: 'list-outline', ayuda: 'Puntos o pasos' },
  { t: 'destacado', nombre: 'Recuadro', icono: 'alert-circle-outline', ayuda: 'Resalta algo importante' },
  { t: 'boton', nombre: 'Botón', icono: 'link-outline', ayuda: 'Un botón que abre un enlace' },
  { t: 'separador', nombre: 'Línea', icono: 'remove-outline', ayuda: 'Una línea que separa' },
];
const info = (t: BloqueAviso['t']) => TIPOS.find((x) => x.t === t)!;

function Colores({ valor, onCambio, obligatorio }: { valor?: ColorAviso; onCambio: (c: ColorAviso | undefined) => void; obligatorio?: boolean }) {
  const e = estilos;
  const tema = esquemaActual();
  return (
    <View style={e.filaColores} accessibilityRole="radiogroup">
      {!obligatorio && (
        <Pressable onPress={() => onCambio(undefined)} accessibilityRole="radio" hitSlop={4} accessibilityState={{ checked: !valor }} accessibilityLabel="Color normal" style={[e.punto, { backgroundColor: fondos.relleno, borderColor: !valor ? colores.marino : 'transparent' }]}>
          <Text style={{ color: colores.texto, fontFamily: fuentes.semibold, fontSize: 12 }}>Aa</Text>
        </Pressable>
      )}
      {COLORES_AVISO.map((c) => (
        <Pressable
          key={c}
          onPress={() => onCambio(c)}
          accessibilityRole="radio"
          hitSlop={4}
          accessibilityState={{ checked: valor === c }}
          accessibilityLabel={PALETA_AVISO[c].nombre}
          style={[e.punto, { backgroundColor: PALETA_AVISO[c][tema].texto, borderColor: valor === c ? colores.texto : 'transparent' }]}
        />
      ))}
    </View>
  );
}

export function EditorAviso({ bloques, onCambio, onError, onOcupado }: { bloques: BloqueAviso[]; onCambio: (b: BloqueAviso[]) => void; onError: (m: string | null) => void; /** Avisa si se está subiendo una foto (para no guardar a medias). */ onOcupado?: (ocupado: boolean) => void }) {
  const miCuenta = useCuenta();
  useTema();
  const e = estilos;
  const [subiendo, setSubiendoEstado] = useState(false);
  const setSubiendo = (v: boolean) => { setSubiendoEstado(v); onOcupado?.(v); };
  const seleccion = useRef<Record<number, { start: number; end: number }>>({});
  const fotos = bloques.filter((b) => b.t === 'imagen').length;

  // La selección guardada es por posición: se descarta ante cualquier cambio de la lista o del texto.
  const cambiar = (i: number, parche: Partial<BloqueAviso>) => { if ('texto' in parche) delete seleccion.current[i]; onCambio(bloques.map((b, k) => (k === i ? ({ ...b, ...parche } as BloqueAviso) : b))); };
  const quitar = (i: number) => { seleccion.current = {}; onCambio(bloques.filter((_, k) => k !== i)); };
  const mover = (i: number, d: -1 | 1) => { seleccion.current = {}; onCambio(moverBloque(bloques, i, d)); };

  const subirFoto = async (): Promise<string | null> => {
    const r = await conSelectorPropio(() => DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true, multiple: false }));
    if (r.canceled || !r.assets?.[0]) return null;
    const a = r.assets[0];
    if (a.size && a.size > MAX_FOTO_ORIGINAL) {
      onError('Esa foto es demasiado pesada (más de 40 MB). Elegí otra.');
      return null;
    }
    // Se achica en el teléfono (hasta 1600 px y menos de 3 MB): no hace falta que la persona la prepare.
    const f = await prepararFotoAviso(a.uri, a.mimeType ?? undefined, MAX_FOTO);
    return subirImagenAviso(miCuenta, f.uri, f.tipo);
  };

  const agregar = async (t: BloqueAviso['t']) => {
    onError(null);
    if (bloques.length >= MAX_BLOQUES) return onError(`El aviso puede tener hasta ${MAX_BLOQUES} partes.`);
    if (t === 'imagen') {
      if (fotos >= MAX_IMAGENES) return onError(`Podés poner hasta ${MAX_IMAGENES} fotos por aviso.`);
      setSubiendo(true);
      try {
        const url = await subirFoto();
        if (url) onCambio([...bloques, { t: 'imagen', url }]);
      } catch (err) {
        onError(textoError(err, 'No se pudo subir la foto.'));
      } finally {
        setSubiendo(false);
      }
      return;
    }
    const nuevo: BloqueAviso =
      t === 'destacado' ? { t, texto: '', color: 'celeste' } : t === 'boton' ? { t, texto: '', url: 'https://' } : t === 'separador' ? { t } : ({ t, texto: '' } as BloqueAviso);
    onCambio([...bloques, nuevo]);
  };

  const cambiarFoto = async (i: number) => {
    onError(null);
    setSubiendo(true);
    try {
      const url = await subirFoto();
      if (url) cambiar(i, { url } as Partial<BloqueAviso>);
    } catch (err) {
      onError(textoError(err, 'No se pudo subir la foto.'));
    } finally {
      setSubiendo(false);
    }
  };

  const entrada = (i: number, valor: string, onTexto: (t: string) => void, opc: { placeholder: string; etiqueta: string; multilinea?: boolean; max?: number }) => (
    <TextInput
      value={valor}
      onChangeText={onTexto}
      onSelectionChange={(ev) => { seleccion.current[i] = ev.nativeEvent.selection; }}
      placeholder={opc.placeholder}
      placeholderTextColor={colores.textoTenue}
      accessibilityLabel={opc.etiqueta}
      multiline={opc.multilinea}
      editable={!subiendo}
      maxLength={opc.max ?? MAX_TEXTO_BLOQUE}
      style={[s.campo, opc.multilinea && { minHeight: 96, paddingTop: espacio.m, textAlignVertical: 'top' }]}
    />
  );

  return (
    <View>
      <Seccion icono="create-outline">Contenido del aviso</Seccion>
      {bloques.length === 0 && <Text style={[texto.chico, { color: colores.textoSuave, marginBottom: espacio.m }]}>Armalo por partes: tocá abajo lo que quieras agregar (un título, un texto, una foto…).</Text>}

      <View pointerEvents={subiendo ? 'none' : 'auto'}>
      {bloques.map((b, i) => (
        <Tarjeta key={i} estilo={{ marginBottom: espacio.m, opacity: subiendo ? 0.5 : 1 }}>
          <View style={e.cabecera}>
            <Text style={e.tipo}>{info(b.t).nombre}</Text>
            <View style={{ flexDirection: 'row', gap: espacio.s }}>
              <BotonIcono icono="chevron-up" etiqueta={`Subir la parte ${i + 1} (${info(b.t).nombre})`} onPress={() => mover(i, -1)} />
              <BotonIcono icono="chevron-down" etiqueta={`Bajar la parte ${i + 1} (${info(b.t).nombre})`} onPress={() => mover(i, 1)} />
              <BotonIcono icono="trash-outline" etiqueta={`Borrar la parte ${i + 1} (${info(b.t).nombre})`} onPress={() => quitar(i)} />
            </View>
          </View>

          {(b.t === 'titulo' || b.t === 'subtitulo') && (
            <>
              {entrada(i, b.texto, (t) => cambiar(i, { texto: t }), { placeholder: b.t === 'titulo' ? 'Ej.: Asamblea general' : 'Ej.: Cuándo y dónde', etiqueta: info(b.t).nombre })}
              <Text style={e.sub}>Color</Text>
              <Colores valor={b.color} onCambio={(c) => cambiar(i, { color: c })} />
              <View style={e.fila}>
                <Chip texto="Centrado" icono="menu-outline" elegido={b.alinear === 'centro'} onPress={() => cambiar(i, { alinear: b.alinear === 'centro' ? 'izquierda' : 'centro' })} />
              </View>
            </>
          )}

          {b.t === 'texto' && (
            <>
              {entrada(i, b.texto, (t) => cambiar(i, { texto: t }), { placeholder: 'Escribí acá…', etiqueta: 'Texto', multilinea: true })}
              <View style={e.fila}>
                <Chip texto="Todo en negrita" icono="text" elegido={b.negrita} onPress={() => cambiar(i, { negrita: !b.negrita })} />
                <Chip texto="Cursiva" icono="text-outline" elegido={b.cursiva} onPress={() => cambiar(i, { cursiva: !b.cursiva })} />
                <Chip texto="Centrado" icono="menu-outline" elegido={b.alinear === 'centro'} onPress={() => cambiar(i, { alinear: b.alinear === 'centro' ? 'izquierda' : 'centro' })} />
                <Chip
                  texto="Negrita en lo elegido"
                  icono="color-wand-outline"
                  onPress={() => {
                    const sel = seleccion.current[i] ?? { start: 0, end: 0 };
                    if (sel.start === sel.end) return onError('Primero elegí (mantené apretado) las palabras que querés poner en negrita.');
                    onError(null);
                    cambiar(i, { texto: alternarNegrita(b.texto, sel.start, sel.end).texto });
                  }}
                />
              </View>
              <Text style={e.sub}>Color</Text>
              <Colores valor={b.color} onCambio={(c) => cambiar(i, { color: c })} />
              <Text style={e.nota}>Las palabras entre ** ** salen en negrita. Los enlaces que empiezan con https:// se pueden tocar.</Text>
            </>
          )}

          {b.t === 'lista' && (
            <>
              {entrada(i, b.texto, (t) => cambiar(i, { texto: t }), { placeholder: 'Un punto por línea', etiqueta: 'Lista', multilinea: true })}
              <View style={e.fila}>
                <Chip texto="Numerada" icono="list-outline" elegido={b.numerada} onPress={() => cambiar(i, { numerada: !b.numerada })} />
              </View>
            </>
          )}

          {b.t === 'destacado' && (
            <>
              {entrada(i, b.texto, (t) => cambiar(i, { texto: t }), { placeholder: 'Lo importante, bien visible', etiqueta: 'Recuadro', multilinea: true })}
              <Text style={e.sub}>Color del recuadro</Text>
              <Colores valor={b.color} obligatorio onCambio={(c) => c && cambiar(i, { color: c })} />
            </>
          )}

          {b.t === 'boton' && (
            <>
              {entrada(i, b.texto, (t) => cambiar(i, { texto: t }), { placeholder: 'Texto del botón. Ej.: Inscribirme', etiqueta: 'Texto del botón', max: 60 })}
              <View style={{ height: espacio.s }} />
              <TextInput
                value={b.url}
                onChangeText={(t) => cambiar(i, { url: t.trim() })}
                placeholder="https://…"
                placeholderTextColor={colores.textoTenue}
                accessibilityLabel="Enlace del botón"
                editable={!subiendo}
                autoCapitalize="none"
                keyboardType="url"
                style={s.campo}
              />
            </>
          )}

          {b.t === 'imagen' && (
            <>
              <Image source={{ uri: b.url }} style={e.miniatura} resizeMode="contain" accessibilityIgnoresInvertColors accessibilityLabel="Foto del aviso" />
              {entrada(i, b.pie ?? '', (t) => cambiar(i, { pie: t.slice(0, 200) }), { placeholder: 'Texto debajo de la foto (opcional)', etiqueta: 'Texto debajo de la foto' })}
              <View style={e.fila}>
                <Chip texto={subiendo ? 'Subiendo…' : 'Cambiar foto'} icono="image-outline" onPress={subiendo ? undefined : () => void cambiarFoto(i)} />
              </View>
            </>
          )}

          {b.t === 'separador' && <View style={{ height: 1, backgroundColor: colores.linea, marginVertical: espacio.s }} />}
        </Tarjeta>
      ))}
      </View>

      <Text style={e.sub}>Agregar</Text>
      <View style={e.fila}>
        {TIPOS.map((t) => (
          <Chip key={t.t} texto={t.t === 'imagen' && subiendo ? 'Subiendo…' : t.nombre} icono={t.icono} etiqueta={`Agregar ${t.nombre}: ${t.ayuda}`} onPress={subiendo ? undefined : () => void agregar(t.t)} />
        ))}
      </View>
      <Text style={e.nota}>Elegí la foto tal cual está en el teléfono: la app la achica sola antes de subirla.</Text>

      {bloques.length > 0 && (
        <>
          <Seccion icono="eye-outline">Así lo van a ver</Seccion>
          <Tarjeta><AvisoContenido contenido={{ v: 1, bloques }} /></Tarjeta>
        </>
      )}
    </View>
  );
}

const estilos = crearEstilos(() => ({
  cabecera: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginBottom: espacio.s },
  tipo: { fontFamily: fuentes.semibold, fontSize: 12, color: colores.marino, textTransform: 'uppercase' as const, letterSpacing: 0.5 },
  sub: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.textoSuave, marginTop: espacio.m, marginBottom: espacio.s },
  nota: { ...texto.chico, color: colores.textoSuave, marginTop: espacio.s },
  fila: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: espacio.s, marginTop: espacio.s },
  filaColores: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: espacio.m },
  punto: { width: 40, height: 40, borderRadius: radio.pill, borderWidth: 3, alignItems: 'center' as const, justifyContent: 'center' as const },
  miniatura: { width: '100%' as const, aspectRatio: 4 / 3, borderRadius: radio.m, marginBottom: espacio.s, backgroundColor: fondos.tarjeta },
}));
