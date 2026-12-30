import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { pct } from '../../components/academico';
import { BarraProgreso } from '../../components/graficos';
import { Boton, CabeceraMarca, Cargando, EstadoVacio, Fila, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { useSesion } from '../../context/SesionProvider';
import { aAsistencia, cargarFirmas, cargarMalla, REGLA_POR_DEFECTO, reglaDe, usaLaboratorio, leerFirma } from '../../datos/academico';
import { usarDatos } from '../../datos/usarDatos';
import { evaluarFirma, requisitosFirma, type RequisitoFirma } from '../../lib/firma';
import { lecturaEnTexto } from '../../lib/lectura-firma';
import { esSeminario } from '../../lib/progreso';
import { colores, coloresEstado, coloresSemaforo, espacio, fondos, fuentes, radio } from '../../tema';
import { finalNecesario } from '../../lib/reglamento-fcq';
import { periodoDe } from '../../lib/finales';
import { useTema } from '../../context/TemaProvider';
import { Grilla, useDisposicion } from '../../components/disposicion';
import { EnlaceGlosario } from '../../components/Glosario';
import { abrirPantalla } from '../../components/Transformacion';
import { Nombre } from '../../components/toque';
import { Despliega } from '../../components/cambio';

async function cargar(planId: string, carreraId?: string | null) {
  if (!planId) return { actuales: [], anteriores: [] };
  const malla = await cargarMalla(planId, carreraId);
  // Las mismas materias que Mi carrera muestra "Cursando" o "Firma": las que cursa
  // y las firmadas que todavía no aprobó. Las de este semestre (o sin semestre
  // guardado) van con el detalle de sus parciales; las de semestres anteriores,
  // en una lista corta al final. Los seminarios no tienen firma.
  const estadoDe = (id: string) => malla.estados.get(id)?.estado;
  const firmadaAntes = (id: string) => {
    const periodo = malla.estados.get(id)?.periodo;
    return estadoDe(id) === 'firmada' && periodo != null && periodo !== periodoDe();
  };
  const conFirma = malla.materiasDb.filter((m) => (estadoDe(m.id) === 'cursando' || estadoDe(m.id) === 'firmada') && !esSeminario(m.nombre));
  const materias = conFirma.filter((m) => !firmadaAntes(m.id));
  const anteriores = conFirma
    .filter((m) => firmadaAntes(m.id))
    .map((m) => ({ materia: m, promedioFirma: malla.estados.get(m.id)?.promedioFirma ?? null, periodo: malla.estados.get(m.id)?.periodo ?? null }))
    .sort((a, b) => (b.periodo ?? '').localeCompare(a.periodo ?? '') || a.materia.nombre.localeCompare(b.materia.nombre));
  const firmas = await cargarFirmas(materias.map((m) => m.id), { materias: malla.materiasDb, reglas: malla.reglas });
  const actuales = materias.flatMap((m) => {
    const f = firmas.get(m.id);
    if (!f) return [];
    const regla = reglaDe(malla.reglas, m.id);
    const resultado = evaluarFirma({
      regla: regla ?? REGLA_POR_DEFECTO,
      recuperado: f.recuperado, soloLaboratorio: f.soloLaboratorio,
      tieneLaboratorio: usaLaboratorio(f.evaluacionesDb, m.tiene_laboratorio),
      evaluaciones: f.evaluaciones,
      asistencia: aAsistencia(f.asistencia),
      asistenciaLab: aAsistencia(f.asistenciaLab),
    });
    // Lo que se dice de la firma sale de la misma lectura que la ficha; las barras muestran la asistencia como está cargada.
    const lectura = leerFirma(f, regla ?? REGLA_POR_DEFECTO, { tieneLaboratorio: m.tiene_laboratorio, estado: estadoDe(m.id), semestreOpuesto: malla.estados.get(m.id)?.semestreOpuesto });
    const firmada = estadoDe(m.id) === 'firmada';
    const sinRespaldo = malla.estados.get(m.id)?.avisoFirmaSinRespaldo ?? null;
    return [{ materia: m, resultado, semaforo: lectura.semaforo, faltaLab: lectura.faltaLab, llega: lectura.llega, texto: lecturaEnTexto(lectura), cargadas: f.evaluaciones.length, firmada, promedioFirma: malla.estados.get(m.id)?.promedioFirma ?? null, sinRespaldo }];
  });
  return { actuales, anteriores };
}

/** "2025-2" → "2.º semestre 2025". */
const nombrePeriodo = (p: string | null) => {
  const [anio, sem] = (p ?? '').split('-');
  return anio && sem ? `${sem}.º semestre ${anio}` : '';
};

export default function Parciales() {
  useTema();
  const [verReglas, setVerReglas] = useState(false);
  const { perfil } = useSesion();
  const planId = perfil?.plan_id ?? '';
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(() => cargar(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `firmas:${planId}` });


  return (
    <Pantalla
      cabecera={
        <CabeceraMarca titulo="Firma" sub={datos ? datos.actuales.length + (datos.actuales.length === 1 ? ' materia en seguimiento' : ' materias en seguimiento') : 'Evaluaciones y asistencia'} sinConexion={sinConexion && datos ? error : null} />
      }
      refrescando={refrescando}
      onRefrescar={recargar}
    >
      <View style={{ marginTop: -espacio.xl }}>
        <View style={{flexDirection:'row',gap:10,marginBottom:10}}>
          <Boton compacto icono="calculator-outline" variante="suave" texto="Calcular" estilo={{flex:1}} onPress={()=>abrirPantalla('/calculadora-firma')}/>
          <Boton compacto icono={verReglas?'chevron-up':'book-outline'} variante="suave" texto="Requisitos" estilo={{flex:1}} onPress={()=>setVerReglas(v=>!v)}/>
        </View>
        <Despliega abierto={verReglas}>{verReglas && <Requisitos/>}</Despliega>
        {cargando && !datos ? (
          <Tarjeta><Cargando /></Tarjeta>
        ) : error && !datos ? (
          <Tarjeta><EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tus materias" texto={error} accion={{ texto: 'Reintentar', onPress: recargar }} /></Tarjeta>
        ) : datos && datos.actuales.length === 0 && datos.anteriores.length === 0 ? (
          <Tarjeta>
            <EstadoVacio
              icono="calculator-outline"
              titulo="Ninguna materia en curso"
              texto='Marcá las materias que estás cursando y acá vas a ver cuánto te falta para firmar.'
              accion={{ texto: 'Marcar las que curso', onPress: () => router.navigate('/carrera?marcar=cursando') }}
            />
          </Tarjeta>
        ) : (
          <>{grupos(datos?.actuales ?? []).map((g) => (
            <View key={g.clave}>
              <Seccion icono={g.icono}>{g.titulo}</Seccion>
              {g.detalle ? <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>{g.detalle}</Text> : null}
              <Grilla>{g.items.map(({ materia, resultado, semaforo, faltaLab, llega, texto, cargadas, firmada, promedioFirma, sinRespaldo }) => {
            const c = coloresSemaforo[semaforo];
            // Una copia sin conexión de una versión anterior no trae `llega` ni `texto`.
            const necesario = firmada && promedioFirma != null ? finalNecesario(promedioFirma) : null;
            const estado = estadoFicha({ firmada, firmaOk: llega ?? resultado.firma, semaforo, faltaLab, cargadas, promedioFirma, necesario, resumen: texto ?? '' });
            return (
              <Tarjeta key={materia.id} onPress={() => abrirPantalla(`/materia/${materia.id}`)} etiqueta={`${materia.nombre}: ${firmada ? 'con firma' : faltaLab ? 'falta el laboratorio' : c.nombre}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
                  <Nombre style={[s.filaTitulo, { flex: 1, fontSize: 18, color: colores.texto }]}>{materia.nombre}</Nombre>
                  <Ionicons name="chevron-forward" size={18} color={colores.textoTenue} />
                </View>
                <View style={{flexDirection:'row',alignItems:'center',gap:6,marginTop:8}}>
                  <Ionicons name={estado.icono} size={17} color={estado.color}/>
                  <Text style={{fontFamily:fuentes.bold,fontSize:14,color:estado.color}}>{estado.titulo}</Text>
                </View>
                <Text style={[s.filaDetalle,{marginTop:3}]}>{estado.detalle}</Text>
                {sinRespaldo ? (
                  <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.s }}>
                    <Ionicons name="alert-circle-outline" size={16} color={colores.amarillo} />
                    <Text style={[s.filaDetalle, { flex: 1 }]}>{sinRespaldo}</Text>
                  </View>
                ) : null}
                {cargadas > 0 || !firmada ? (
                  <View style={{ gap: espacio.s, marginTop: espacio.m }}>
                    {!resultado.teoria.noAplica && <Medidor titulo="Teoría" valor={resultado.teoria.actual} minimo={resultado.teoria.minimo} marca={resultado.teoria.minimoReglamento} />}
                    {resultado.laboratorio && <Medidor titulo="Laboratorio" valor={resultado.laboratorio.actual} minimo={resultado.laboratorio.minimo} />}
                    {!resultado.asistencia.noAplica && <Medidor titulo="Asistencia a teoría" valor={resultado.asistencia.porcentaje} minimo={resultado.asistencia.minimo} vacio="Sin dato" />}
                    {resultado.asistenciaLab && <Medidor titulo="Asistencia a laboratorio" valor={resultado.asistenciaLab.porcentaje} minimo={resultado.asistenciaLab.minimo} vacio="Sin dato" />}
                  </View>
                ) : null}
              </Tarjeta>
            );
          })}</Grilla>
            </View>
          ))}</>
        )}
      </View>

      {datos && datos.anteriores.length > 0 && (
        <>
          <Seccion icono={coloresEstado.firmada.icono}>Con firma de semestres anteriores</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {datos.anteriores.map(({ materia, promedioFirma, periodo }, i) => {
              const necesario = promedioFirma != null ? finalNecesario(promedioFirma) : null;
              return (
                <Fila
                  key={materia.id}
                  icono={coloresEstado.firmada.icono}
                  colorIcono={coloresEstado.firmada.texto}
                  fondoIcono={fondos.cielo}
                  titulo={materia.nombre}
                  detalle={[
                    nombrePeriodo(periodo),
                    promedioFirma == null ? 'Falta el final' : `Firma ${pct(promedioFirma)}${necesario != null ? ` - necesitás ${pct(necesario)} en el final` : ''}`,
                  ].filter(Boolean).join(' - ')}
                  onPress={() => abrirPantalla(`/materia/${materia.id}`)}
                  ultima={i === datos.anteriores.length - 1}
                />
              );
            })}
          </Tarjeta>
        </>
      )}

      {datos && datos.actuales.length > 0 && (
        <>
          <Seccion icono="information-circle-outline">Cómo se calcula</Seccion>
          <Tarjeta variante="celeste">
            <View style={{ flexDirection: 'row', gap: espacio.s }}>
              <Ionicons name="information-circle" size={20} color={colores.marino} />
              <Text style={[s.cuerpo, { flex: 1, fontSize: 14 }]}>
                Promediamos tus parciales (todos pesan lo mismo) y tu laboratorio, y lo comparamos con el mínimo de tu plan. Si tu materia no tiene una regla propia, usamos el reglamento general de la FCQ: 50 % en teoría, 60 % en laboratorio, 60 % de asistencia a teoría y 100 % de asistencia a laboratorio.
              </Text>
            </View>
          </Tarjeta>
        </>
      )}
    </Pantalla>
  );
}

type Item = NonNullable<Awaited<ReturnType<typeof cargar>>>['actuales'][number];

/** Orden de prioridad: primero lo más urgente, al final lo que ya está firmado. */
function grupos(items: Item[]) {
  const nivel = (i: Item) => (i.firmada || (i.llega ?? i.resultado.firma) ? 3 : i.semaforo === 'rojo' ? 0 : i.semaforo === 'amarillo' ? 1 : 2);
  const orden = [...items].sort((a, b) => nivel(a) - nivel(b) || a.materia.nombre.localeCompare(b.materia.nombre));
  const defs = [
    { clave: 'atencion', titulo: 'Necesitan atención', detalle: '', icono: 'alert-circle-outline' as const, ok: (n: number) => n <= 1 },
    { clave: 'camino', titulo: 'En camino', detalle: '', icono: 'trending-up-outline' as const, ok: (n: number) => n === 2 },
    { clave: 'firma', titulo: 'Al día', detalle: '', icono: 'ribbon-outline' as const, ok: (n: number) => n === 3 },
  ];
  return defs.map((d) => ({ ...d, items: orden.filter((i) => d.ok(nivel(i))) })).filter((g) => g.items.length > 0);
}

/** Qué pide la firma, un cuadro por requisito (reglamento general de la FCQ). */
const ICONO_REQUISITO: Record<RequisitoFirma, 'document-text-outline' | 'flask-outline' | 'people-outline'> = {
  teoria: 'document-text-outline',
  laboratorio: 'flask-outline',
  asistencia: 'people-outline',
  asistenciaLab: 'people-outline',
};

function Requisitos() {
  const filas = requisitosFirma(REGLA_POR_DEFECTO);
  // En el celular, de a 2 por fila (4 no entran cómodos); en tablet, todos en una fila.
  const porFila = useDisposicion().dosColumnas ? filas.length : 2;
  const grupos: (typeof filas)[] = [];
  filas.forEach((f, i) => (i % porFila === 0 ? grupos.push([f]) : grupos[grupos.length - 1].push(f)));
  return (
    <Tarjeta estilo={{ marginBottom: espacio.m }}>
      <Text style={[s.filaTitulo, { fontSize: 17, color: colores.texto }]}>La firma te habilita para rendir el final</Text>
      <Text style={[s.filaDetalle, { marginTop: 2 }]}>Para conseguirla pide:</Text>
      <View style={{ gap: espacio.s, marginTop: espacio.m }}>
        {grupos.map((g, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: espacio.s }}>
            {g.map((f) => (
              <View key={f.clave} style={{ flex: 1, backgroundColor: fondos.tarjeta, borderRadius: radio.l, padding: espacio.m, alignItems: 'center', gap: 2 }}>
                <Ionicons name={ICONO_REQUISITO[f.clave]} size={22} color={colores.marino} />
                <Text style={{ fontFamily: fuentes.bold, fontSize: 20, color: colores.marino }}>{f.minimo} %</Text>
                <Text style={{ fontFamily: fuentes.semibold, fontSize: 13, color: colores.texto, textAlign: 'center' }}>{f.titulo}</Text>
                <Text style={{ fontFamily: fuentes.regular, fontSize: 11.5, color: colores.textoSuave, textAlign: 'center' }}>{f.detalle}</Text>
              </View>
            ))}
            {Array.from({ length: porFila - g.length }, (_, k) => <View key={`v${k}`} style={{ flex: 1 }} />)}
          </View>
        ))}
      </View>
      <EnlaceGlosario texto="¿Qué significa Regu, Recu o firma?" />
    </Tarjeta>
  );
}

type EstadoFicha = { titulo: string; detalle: string; color: string; circulo: string; fondo: string; icono: 'checkmark-circle' | 'create' | 'warning' | 'close-circle' | 'ellipsis-horizontal-circle' };

/** Cartel grande de la ficha: una frase clara y un color, sin siglas. */
function estadoFicha(a: { firmada: boolean; firmaOk: boolean; semaforo: keyof typeof coloresSemaforo; faltaLab?: boolean; cargadas: number; promedioFirma: number | null; necesario: number | null; resumen: string }): EstadoFicha {
  if (a.firmada) {
    return {
      titulo: 'Ya tenés firma',
      detalle: a.promedioFirma == null ? 'Falta el final.' : `Tu firma es ${pct(a.promedioFirma)}.${a.necesario != null ? ` Para aprobar necesitás ${pct(a.necesario)} en el final.` : ''}`,
      color: colores.marino, circulo: fondos.marino, fondo: fondos.tarjeta, icono: 'create',
    };
  }
  if (a.firmaOk) return { titulo: '¡Llegás a la firma!', detalle: a.resumen, color: colores.marino, circulo: fondos.marino, fondo: fondos.tarjeta, icono: 'checkmark-circle' };
  if (!a.cargadas || a.semaforo === 'sin_datos') return { titulo: a.faltaLab ? 'Falta el laboratorio' : 'Sin datos todavía', detalle: a.resumen, color: colores.gris, circulo: fondos.gris, fondo: fondos.grisFondo, icono: 'ellipsis-horizontal-circle' };
  if (a.semaforo === 'rojo') return { titulo: 'No alcanza', detalle: a.resumen, color: colores.rojo, circulo: fondos.rojo, fondo: fondos.rojoFondo, icono: 'close-circle' };
  if (a.semaforo === 'amarillo') return { titulo: 'En riesgo', detalle: a.resumen, color: colores.rojo, circulo: fondos.rojo, fondo: fondos.rojoFondo, icono: 'warning' };
  return { titulo: 'Vas bien', detalle: a.resumen, color: colores.marino, circulo: fondos.marino, fondo: fondos.tarjeta, icono: 'checkmark-circle' };
}

function Medidor({ titulo, valor, minimo, marca, vacio = 'Sin cargar' }: { titulo: string; valor: number | null; minimo: number; marca?: number; vacio?: string }) {
  const ok = valor != null && valor >= minimo;
  const color = valor == null ? colores.linea : ok ? colores.marino : colores.alerta;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto }}>{titulo}</Text>
        <Text style={{ fontFamily: fuentes.regular, fontSize: 13, color: colores.textoSuave }}>
          <Text style={{ fontFamily: fuentes.bold, color: valor == null ? colores.textoSuave : color }}>{valor == null ? vacio : pct(valor)}</Text>
          {` - pide ${pct(minimo)}`}
        </Text>
      </View>
      <BarraProgreso valor={valor} marca={marca ?? minimo} color={color} fondo={fondos.relleno} alto={9} />
    </View>
  );
}
