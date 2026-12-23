import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Boton, Campo, Insignia } from '../ui';
import { Interruptor } from '../admin-catalogo';
import { FUNCIONES, funcionesOrdenadas, MAX_REDES, moverFuncion, ORDENABLES, TEXTOS, validarRed, validarTextoApp, type AjustesApp, type IdFuncion, type IdTexto } from '../../lib/ajustes-app';
import { formaValida, ICONOS, MAX_PASOS, MAX_TEXTO, MAX_TITULO, moverPaso, normalizarPaso, PANTALLAS, pasoEnBlanco, type PasoEditable, type Resalta } from '../../lib/recorrido-editable';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../../tema';
import { useTema } from '../../context/TemaProvider';

type EnfoqueTexto = { id: string; n: number } | null;

/** Un grupo de botones de a uno (como "radio"): el elegido va relleno. */
function Opciones<T extends string | number | null>({ valor, opciones, onCambio }: { valor: T; opciones: { valor: T; texto: string }[]; onCambio: (v: T) => void }) {
  useTema();
  return (
    <View style={est.opciones}>
      {opciones.map((o) => {
        const elegida = o.valor === valor;
        return (
          <Pressable key={String(o.valor)} onPress={() => onCambio(o.valor)} accessibilityRole="button" accessibilityState={{ selected: elegida }} style={[est.opcion, elegida && est.opcionElegida]}>
            <Text style={[est.opcionTexto, elegida && { color: colores.blanco }]}>{o.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- Textos y títulos ---------------- */

export function PanelTextos({ ajustes, onCambio, enfoque }: { ajustes: AjustesApp; onCambio: (a: AjustesApp) => void; enfoque: EnfoqueTexto }) {
  useTema();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const posiciones = useRef<Record<string, { grupo: string; y: number }>>({});
  const gruposY = useRef<Record<string, number>>({});
  useEffect(() => {
    const p = enfoque ? posiciones.current[enfoque.id] : undefined;
    if (p) scroll.current?.scrollTo({ y: Math.max(0, (gruposY.current[p.grupo] ?? 0) + p.y - 20), animated: true });
  }, [enfoque]);

  const grupos = [...new Set(TEXTOS.map((t) => t.grupo))];
  const cambiar = (id: IdTexto, valor: string) => onCambio({ ...ajustes, textos: { ...ajustes.textos, [id]: valor } });
  const original = (id: IdTexto) => {
    const { [id]: _quitado, ...resto } = ajustes.textos;
    onCambio({ ...ajustes, textos: resto });
  };
  return (
    <ScrollView ref={scroll} contentContainerStyle={est.contenido} keyboardShouldPersistTaps="handled">
      <Text style={est.ayuda}>Tocá un texto en la vista previa (con “Tocar para editar” encendido) o escribilo acá. Lo que dejes igual al original no se guarda.</Text>
      {grupos.map((g) => (
        <View key={g} onLayout={(e) => { gruposY.current[g] = e.nativeEvent.layout.y; }}>
          <Text style={est.grupo}>{g}</Text>
          {TEXTOS.filter((t) => t.grupo === g).map((t) => {
            const crudo = ajustes.textos[t.id];
            const valor = crudo ?? t.defecto;
            const r = crudo == null ? null : validarTextoApp(t.id, crudo);
            const enfocado = enfoque?.id === t.id;
            return (
              <View key={`${t.id}-${enfocado ? enfoque.n : 0}`} onLayout={(e) => { posiciones.current[t.id] = { grupo: g, y: e.nativeEvent.layout.y }; }} style={[est.campoMarco, enfocado && est.campoEnfocado]}>
                <Campo
                  etiqueta={t.donde}
                  value={valor}
                  onChangeText={(v) => cambiar(t.id, v)}
                  autoFocus={enfocado}
                  maxLength={t.max + 20}
                  error={r && 'error' in r ? r.error : null}
                  ayuda={crudo != null && crudo !== t.defecto ? `Original: ${t.defecto}` : `Hasta ${t.max} letras`}
                  estilo={{ marginBottom: espacio.xs }}
                />
                {crudo != null && crudo !== t.defecto ? <Boton texto="Volver al original" variante="suave" compacto onPress={() => original(t.id)} /> : null}
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

/** Lo que no se puede escribir en textos: se ve acá para que quede claro qué no cambia. */
export function erroresTextos(a: AjustesApp): string[] {
  const errores: string[] = [];
  for (const [id, v] of Object.entries(a.textos)) {
    const r = validarTextoApp(id as IdTexto, v ?? '');
    if ('error' in r && v !== undefined && v !== TEXTOS.find((t) => t.id === id)?.defecto) errores.push(`${TEXTOS.find((t) => t.id === id)?.donde ?? id}: ${r.error}`);
  }
  return errores;
}

/* ---------------- Qué se muestra y en qué orden ---------------- */

export function PanelFunciones({ ajustes, onCambio }: { ajustes: AjustesApp; onCambio: (a: AjustesApp) => void }) {
  useTema();
  const orden = funcionesOrdenadas(ajustes.orden);
  const mover = (id: IdFuncion, delta: -1 | 1) => {
    const nuevo = moverFuncion(ajustes.orden, id, delta);
    if (nuevo) onCambio({ ...ajustes, orden: nuevo });
  };
  const ordenables = orden.filter((id) => (ORDENABLES as readonly string[]).includes(id));
  return (
    <ScrollView contentContainerStyle={est.contenido}>
      <Text style={est.ayuda}>Apagar una función solo oculta su acceso en la pestaña CEQ: no borra datos y se puede volver a prender.</Text>
      {orden.map((id) => {
        const f = FUNCIONES.find((x) => x.id === id)!;
        const i = ordenables.indexOf(id);
        return (
          <View key={id} style={est.fila}>
            <View style={{ flex: 1 }}>
              <Interruptor valor={!ajustes.apagadas.includes(id)} titulo={f.titulo} detalle={f.detalle} onCambio={(v) => onCambio({ ...ajustes, apagadas: v ? ajustes.apagadas.filter((x) => x !== id) : [...ajustes.apagadas, id] })} />
            </View>
            {i >= 0 ? (
              <View style={{ gap: 4 }}>
                <BotonFlecha icono="chevron-up" etiqueta={`Subir ${f.titulo}`} deshabilitado={i === 0} onPress={() => mover(id, -1)} />
                <BotonFlecha icono="chevron-down" etiqueta={`Bajar ${f.titulo}`} deshabilitado={i === ordenables.length - 1} onPress={() => mover(id, 1)} />
              </View>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

function BotonFlecha({ icono, etiqueta, deshabilitado, onPress }: { icono: 'chevron-up' | 'chevron-down' | 'trash-outline'; etiqueta: string; deshabilitado?: boolean; onPress: () => void }) {
  useTema();
  return (
    <Pressable onPress={onPress} disabled={deshabilitado} accessibilityRole="button" accessibilityLabel={etiqueta} style={[est.flecha, deshabilitado && { opacity: 0.35 }]}>
      <Ionicons name={icono} size={16} color={colores.marino} />
    </Pressable>
  );
}

/* ---------------- Redes ---------------- */

export function PanelRedes({ ajustes, onCambio }: { ajustes: AjustesApp; onCambio: (a: AjustesApp) => void }) {
  useTema();
  const cambiar = (i: number, campo: 'etiqueta' | 'enlace', v: string) => onCambio({ ...ajustes, redes: ajustes.redes.map((r, k) => (k === i ? { ...r, [campo]: v } : r)) });
  return (
    <ScrollView contentContainerStyle={est.contenido} keyboardShouldPersistTaps="handled">
      <Text style={est.ayuda}>Redes y enlaces que se ven en el bloque de contacto de la pestaña CEQ. Solo enlaces que empiecen con https://</Text>
      {ajustes.redes.map((r, i) => {
        const v = validarRed(r);
        return (
          <View key={i} style={est.tarjeta}>
            <Campo etiqueta="Nombre (por ejemplo, Instagram)" value={r.etiqueta} onChangeText={(t) => cambiar(i, 'etiqueta', t)} maxLength={50} />
            <Campo etiqueta="Enlace" value={r.enlace} onChangeText={(t) => cambiar(i, 'enlace', t)} autoCapitalize="none" error={'error' in v ? v.error : null} />
            <Boton texto="Quitar" icono="trash-outline" variante="suave" compacto onPress={() => onCambio({ ...ajustes, redes: ajustes.redes.filter((_, k) => k !== i) })} />
          </View>
        );
      })}
      {ajustes.redes.length < MAX_REDES ? <Boton texto="Agregar una red" icono="add" variante="secundario" onPress={() => onCambio({ ...ajustes, redes: [...ajustes.redes, { etiqueta: '', enlace: 'https://' }] })} /> : <Insignia texto={`Hasta ${MAX_REDES} redes`} />}
    </ScrollView>
  );
}

export function erroresRedes(a: AjustesApp): string[] {
  return a.redes.flatMap((r, i) => {
    const v = validarRed(r);
    return 'error' in v ? [`Red ${i + 1}: ${v.error}`] : [];
  });
}

/* ---------------- Recorrido de bienvenida ---------------- */

export function PanelRecorrido({
  pasos, elegido, onElegir, onCambio, verDeNuevo, onVerDeNuevo, hayPropio, onOriginal,
}: {
  pasos: PasoEditable[]; elegido: number; onElegir: (i: number) => void; onCambio: (p: PasoEditable[]) => void;
  verDeNuevo: boolean; onVerDeNuevo: (v: boolean) => void; hayPropio: boolean; onOriginal: () => void;
}) {
  useTema();
  const p = pasos[elegido];
  const poner = (cambios: Partial<PasoEditable>) =>
    onCambio(
      pasos.map((x, i) => {
        if (i !== elegido) return x;
        // Al pasar a encerrar un ícono de arriba, se propone el círculo.
        const aIcono = (cambios.resalta === 'curie' || cambios.resalta === 'perfil') && x.resalta !== 'curie' && x.resalta !== 'perfil';
        return normalizarPaso({ ...x, ...cambios, ...(aIcono ? { forma: 'circulo' as const } : {}) });
      }),
    );
  const mover = (delta: -1 | 1) => {
    const nuevo = moverPaso(pasos, elegido, delta);
    if (nuevo) {
      onCambio(nuevo);
      onElegir(elegido + delta);
    }
  };
  const quitar = () => {
    if (pasos.length <= 1) return;
    onCambio(pasos.filter((_, i) => i !== elegido));
    onElegir(Math.max(0, elegido - 1));
  };
  const agregar = () => {
    const nuevo = pasoEnBlanco(pasos.map((x) => x.id));
    const lista = [...pasos.slice(0, elegido + 1), nuevo, ...pasos.slice(elegido + 1)];
    onCambio(lista);
    onElegir(elegido + 1);
  };
  const forma = p ? formaValida(p.resalta, p.forma) : 'redondeado';
  return (
    <ScrollView contentContainerStyle={est.contenido} keyboardShouldPersistTaps="handled">
      <Text style={est.ayuda}>Son las ventanitas que ve cada persona la primera vez que entra. Elegí un paso para verlo en la vista previa.</Text>
      <View style={est.lista}>
        {pasos.map((x, i) => (
          <Pressable key={x.id} onPress={() => onElegir(i)} accessibilityRole="button" accessibilityState={{ selected: i === elegido }} style={[est.paso, i === elegido && est.pasoElegido]}>
            <Text style={est.pasoNumero}>{i + 1}</Text>
            <Ionicons name={x.icono} size={16} color={colores.marino} />
            <Text style={est.pasoTitulo} numberOfLines={1}>{x.titulo}</Text>
          </Pressable>
        ))}
      </View>
      <View style={est.barraPaso}>
        <Boton texto="Agregar paso" icono="add" variante="secundario" compacto onPress={agregar} deshabilitado={pasos.length >= MAX_PASOS} />
        <BotonFlecha icono="chevron-up" etiqueta="Subir el paso" deshabilitado={elegido === 0} onPress={() => mover(-1)} />
        <BotonFlecha icono="chevron-down" etiqueta="Bajar el paso" deshabilitado={elegido >= pasos.length - 1} onPress={() => mover(1)} />
        <BotonFlecha icono="trash-outline" etiqueta="Quitar el paso" deshabilitado={pasos.length <= 1} onPress={quitar} />
      </View>
      {p ? (
        <View style={est.tarjeta}>
          <Campo etiqueta="Título" value={p.titulo} onChangeText={(v) => poner({ titulo: v })} maxLength={MAX_TITULO + 20} error={!p.titulo.trim() ? 'Escribí un título.' : p.titulo.length > MAX_TITULO ? `Hasta ${MAX_TITULO} letras.` : null} />
          <Campo etiqueta="Texto" value={p.texto} onChangeText={(v) => poner({ texto: v })} multiline maxLength={MAX_TEXTO + 50} error={!p.texto.trim() ? 'Escribí el texto.' : p.texto.length > MAX_TEXTO ? `Hasta ${MAX_TEXTO} letras.` : null} ayuda={`${p.texto.length}/${MAX_TEXTO}`} />
          <Text style={est.etiqueta}>Ícono</Text>
          <View style={est.iconos}>
            {ICONOS.map((ic) => (
              <Pressable key={ic} onPress={() => poner({ icono: ic })} accessibilityRole="button" accessibilityLabel={`Ícono ${ic}`} accessibilityState={{ selected: ic === p.icono }} style={[est.iconoBoton, ic === p.icono && est.opcionElegida]}>
                <Ionicons name={ic} size={18} color={ic === p.icono ? colores.blanco : colores.marino} />
              </Pressable>
            ))}
          </View>
          <Text style={est.etiqueta}>Pantalla que se abre</Text>
          <Opciones<number | null> valor={p.pantalla} onCambio={(v) => poner({ pantalla: v })} opciones={[{ valor: null, texto: 'La misma' }, ...PANTALLAS.map((x, i) => ({ valor: i as number | null, texto: x.nombre }))]} />
          <Text style={est.etiqueta}>Qué se encierra</Text>
          <Opciones<Resalta> valor={p.resalta} onCambio={(v) => poner({ resalta: v })} opciones={[{ valor: 'nada', texto: 'Nada' }, { valor: 'pestana', texto: 'Pestaña de abajo' }, { valor: 'curie', texto: 'Ícono de Curie' }, { valor: 'perfil', texto: 'Ícono del perfil' }]} />
          {p.resalta === 'pestana' ? <Text style={est.ayuda}>Se encierra la pestaña de la pantalla elegida.</Text> : null}
          {p.resalta === 'pestana' && p.pantalla == null ? <Text style={est.aviso}>Elegí una pantalla para poder encerrar su pestaña.</Text> : null}
          {p.resalta === 'curie' || p.resalta === 'perfil' ? (
            <>
              <Text style={est.etiqueta}>Forma</Text>
              <Opciones valor={forma} onCambio={(v) => poner({ forma: v })} opciones={[{ valor: 'circulo', texto: 'Círculo' }, { valor: 'redondeado', texto: 'Redondeado' }]} />
            </>
          ) : null}
        </View>
      ) : null}
      <Interruptor valor={verDeNuevo} onCambio={onVerDeNuevo} titulo="Que todos lo vean de nuevo" detalle="Al publicar, el recorrido vuelve a aparecer una vez para quienes ya lo vieron." />
      {hayPropio ? <Boton texto="Volver al recorrido original" icono="refresh" variante="suave" onPress={onOriginal} /> : null}
    </ScrollView>
  );
}

const est = crearEstilos(() => ({
  contenido: { padding: espacio.l, gap: espacio.s, paddingBottom: espacio.xxxl },
  ayuda: { fontFamily: fuentes.regular, fontSize: 13, lineHeight: 18, color: colores.textoSuave, marginBottom: espacio.s },
  aviso: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.rojo },
  grupo: { fontFamily: fuentes.bold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colores.textoSuave, marginTop: espacio.l, marginBottom: espacio.s },
  campoMarco: { borderRadius: radio.m, padding: 6, marginBottom: espacio.xs, borderWidth: 2, borderColor: 'transparent' },
  campoEnfocado: { borderColor: colores.celesteVivo, backgroundColor: fondos.cielo },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  flecha: { width: 32, height: 32, borderRadius: 16, backgroundColor: fondos.cielo, alignItems: 'center', justifyContent: 'center' },
  tarjeta: { backgroundColor: fondos.tarjeta, borderRadius: radio.l, padding: espacio.l, gap: espacio.s },
  lista: { gap: 6 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: 10, paddingHorizontal: espacio.m, borderRadius: radio.m, backgroundColor: fondos.tarjeta, borderWidth: 2, borderColor: 'transparent' },
  pasoElegido: { borderColor: colores.celesteVivo },
  pasoNumero: { fontFamily: fuentes.bold, fontSize: 12.5, color: colores.textoSuave, width: 18 },
  pasoTitulo: { flex: 1, fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  barraPaso: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, flexWrap: 'wrap' },
  etiqueta: { fontFamily: fuentes.semibold, fontSize: 13, color: colores.textoSuave, marginTop: espacio.s },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opcion: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radio.pill, backgroundColor: fondos.cielo },
  opcionElegida: { backgroundColor: fondos.marino },
  opcionTexto: { fontFamily: fuentes.semibold, fontSize: 13.5, color: colores.marino },
  iconos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  iconoBoton: { width: 36, height: 36, borderRadius: 18, backgroundColor: fondos.cielo, alignItems: 'center', justifyContent: 'center' },
}));
