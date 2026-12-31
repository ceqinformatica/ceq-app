import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { pct } from '../components/academico';
import { BarraProgreso } from '../components/graficos';
import { BarraSuperior, Campo, Enlace, EvitaTeclado, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta, Titulo } from '../components/ui';
import { useTema } from '../context/TemaProvider';
import { REGLA_POR_DEFECTO } from '../datos/academico';
import { pareceNota1a5 } from '../lib/firma-carga';
import { evaluarFirma, promedioFirma, requisitosIncumplidos, type Evaluacion, type RequisitoFirma } from '../lib/firma';
import { TarjetaNotaNecesaria } from '../components/finales';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { volverA } from '../components/Transformacion';
import { Despliega } from '../components/cambio';

const volver = () => volverA('/firma');

/** "78,5" o "78.5" → 78.5; vacío o fuera de 0 a 100 → null. */
function leer(t: string): number | null {
  const n = Number(t.trim().replace(',', '.'));
  return t.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/** Escrito pero no es un porcentaje válido (ej. "120" o "8,5,"): no se cuenta y se avisa. */
const invalido = (t: string) => t.trim() !== '' && leer(t) == null;

export default function CalculadoraFirma() {
  useTema();
  // Arranca con 2 casilleros; se agregan hasta 4. Los vacíos no cuentan: se calcula con los parciales que escribas.
  const [casilleros, setCasilleros] = useState(2);
  const [parcialesTodos, setParciales] = useState(['', '', '', '']);
  const parciales = parcialesTodos.slice(0, casilleros).filter((t) => leer(t) != null);
  const [conLab, setConLab] = useState<'si' | 'no'>('no');
  // La calculadora no ofrece "solo laboratorio" (no hay materias así para quien la usa): siempre lleva parciales de teoría.
  const soloLab = false;
  const [lab, setLab] = useState('');
  const [asistencia, setAsistencia] = useState('');
  const [asistenciaLab, setAsistenciaLab] = useState('');
  // Notas del 1 al 5 que ya confirmó que son porcentajes (si cambia alguna, se vuelve a preguntar).
  const [confirmadas, setConfirmadas] = useState('');

  const r = useMemo(() => {
    const evaluaciones: Evaluacion[] = soloLab ? [] : parciales.map((t, i) => {
      const p = leer(t);
      return { nombre: `Parcial ${i + 1}`, componente: 'teoria', ponderacion: 100 / parciales.length, porcentaje: p, rendida: p != null };
    });
    const tieneLab = conLab !== 'no';
    if (tieneLab) {
      const p = leer(lab);
      evaluaciones.push({ nombre: 'Laboratorio', componente: 'laboratorio', ponderacion: 100, porcentaje: p, rendida: p != null });
    }
    const asis = leer(asistencia);
    const asisLab = leer(asistenciaLab);
    const resultado = evaluarFirma({
      regla: REGLA_POR_DEFECTO,
      tieneLaboratorio: tieneLab,
      soloLaboratorio: soloLab,
      evaluaciones,
      // Solo para evaluar las notas: si no escribió la asistencia, el resultado queda "a confirmar" (faltaAsis).
      asistencia: { clasesDictadas: 100, clasesAsistidas: asis ?? 100 },
      asistenciaLab: tieneLab && REGLA_POR_DEFECTO.minimoAsistenciaLab != null ? { clasesDictadas: 100, clasesAsistidas: asisLab ?? 100 } : null,
    });
    const todasCargadas = (soloLab || parciales.length > 0) && evaluaciones.length > 0 && evaluaciones.every((e) => e.rendida);
    const prom = todasCargadas ? promedioFirma(resultado, { pesoLabPromedio: REGLA_POR_DEFECTO.pesoLabPromedio }) : null;
    const hayDatos = evaluaciones.some((e) => e.rendida);
    return { resultado, prom, hayDatos, todasCargadas };
  }, [parcialesTodos, casilleros, conLab, soloLab, lab, asistencia, asistenciaLab]);

  const { resultado, prom, hayDatos } = r;
  const faltaAsis = (!soloLab && leer(asistencia) == null) || (conLab !== 'no' && REGLA_POR_DEFECTO.minimoAsistenciaLab != null && leer(asistenciaLab) == null);
  // Un 4 o un 3 suele ser la nota, no el porcentaje: se pregunta antes de decir que no llega.
  const de1a5 = [
    ...(soloLab ? [] : parcialesTodos.slice(0, casilleros).map((t, i) => ({ nombre: `Parcial ${i + 1}`, valor: leer(t) }))),
    ...(conLab !== 'no' ? [{ nombre: 'Laboratorio', valor: leer(lab) }] : []),
  ].filter((x) => pareceNota1a5(x.valor));
  const claveDe1a5 = de1a5.map((x) => `${x.nombre}=${x.valor}`).join('|');
  const dudosas = claveDe1a5 !== confirmadas ? de1a5 : [];
  const llegaPorNotas = resultado.firma && prom != null;
  const llega = llegaPorNotas && !faltaAsis && dudosas.length === 0;
  const sinLlegar = hayDatos && r.todasCargadas && !resultado.firma && dudosas.length === 0;
  // Qué requisito falla, para no aconsejar "agregá un parcial" cuando lo que falta es asistencia.
  const incumplidos = sinLlegar ? requisitosIncumplidos(resultado) : [];
  const NOMBRE_REQUISITO: Record<RequisitoFirma, string> = {
    teoria: `teoría (pide ${pct(resultado.teoria.minimo)})`,
    laboratorio: `laboratorio (pide ${pct(resultado.laboratorio?.minimo ?? null)})`,
    asistencia: `asistencia a teoría (pide ${pct(resultado.asistencia.minimo)})`,
    asistenciaLab: `asistencia a laboratorio (pide ${pct(resultado.asistenciaLab?.minimo ?? null)})`,
  };
  const textoSinLlegar = incumplidos.length
    ? `No llegás en ${incumplidos.map((k) => NOMBRE_REQUISITO[k]).join(' y ')}.${incumplidos.includes('teoria') && !soloLab ? ' Si todavía te queda algún parcial, agregalo y se recalcula.' : ''}`
    : soloLab ? 'Con ese porcentaje no llegás al mínimo del laboratorio.' : 'Con estos datos no llegás al mínimo. Si todavía te queda algún parcial, agregalo y se recalcula.';
  // Lo escrito que no es un porcentaje no se cuenta: se avisa en vez de tratarlo como "Sin rendir".
  const malEscritos = [
    ...(soloLab ? [] : parcialesTodos.slice(0, casilleros).map((t, i) => (invalido(t) ? `Parcial ${i + 1}` : null))),
    !soloLab && invalido(asistencia) ? 'Asistencia a teoría' : null,
    conLab !== 'no' && invalido(lab) ? 'Laboratorio' : null,
    conLab !== 'no' && REGLA_POR_DEFECTO.minimoAsistenciaLab != null && invalido(asistenciaLab) ? 'Asistencia a laboratorio' : null,
  ].filter((x): x is string => x != null);
  // Con un dato mal escrito el resultado es provisional: no se dice "¡Llegás a la firma!" como si fuera seguro.
  const provisional = hayDatos && (malEscritos.length > 0 || dudosas.length > 0);
  const color = provisional ? colores.gris : llega ? colores.marino : sinLlegar ? colores.rojo : colores.gris;
  const fondo = provisional ? fondos.grisFondo : llega ? fondos.tarjeta : sinLlegar ? fondos.rojoFondo : fondos.grisFondo;
  const titulo = !hayDatos ? 'Cargá lo que ya rendiste' : provisional ? 'Resultado provisional: revisá los datos' : llegaPorNotas && faltaAsis ? 'Llegás con tus porcentajes: falta tu asistencia' : llega ? '¡Llegás a la firma!' : sinLlegar ? 'No alcanzás la firma' : 'Todavía falta cargar';
  const detalle = !hayDatos
    ? 'Escribí cuánto sacaste en porcentaje (0 a 100). Alcanza con los parciales que ya rendiste: los casilleros vacíos no cuentan.'
    : dudosas.length > 0
      ? 'Acá va el porcentaje, de 0 a 100, no un número del 1 al 5. Corregilo o confirmalo para ver si llegás.'
    : llegaPorNotas && faltaAsis
      ? soloLab
        ? `Con ese porcentaje firmarías con ${pct(prom)}, pero falta confirmar la asistencia: necesitás al menos ${REGLA_POR_DEFECTO.minimoAsistenciaLab} % de asistencia a laboratorio.`
        : `Con esos parciales firmarías con ${pct(prom)}, pero falta confirmar la asistencia: necesitás al menos ${REGLA_POR_DEFECTO.minimoAsistencia} %${conLab === 'si' && REGLA_POR_DEFECTO.minimoAsistenciaLab != null ? ` en teoría y ${REGLA_POR_DEFECTO.minimoAsistenciaLab} % en laboratorio` : ''}.`
    : llega
      ? provisional
        ? `Sin contar lo que está mal escrito, firmarías con ${pct(prom)}. Corregilo para ver el resultado real.`
        : `Con lo que cargaste firmás con ${pct(prom)}. Abajo ves cuánto necesitás en el final para cada nota.`
      : (sinLlegar
        ? textoSinLlegar
        : soloLab ? 'Escribí el porcentaje de tu laboratorio para ver el promedio.' : 'Escribí al menos un parcial y completá el laboratorio, si tiene, para ver el promedio.');


  const setParcial = (i: number, t: string) => setParciales((p) => p.map((x, j) => (j === i ? t : x)));

  return (
    <EvitaTeclado>
      <Pantalla>
        <BarraSuperior titulo="Calculadora" onVolver={volver} />
        <Titulo sub="Probá cualquier materia, la tuya o la de otra persona. No se guarda nada. Usa el reglamento general de la FCQ.">Calculá una firma</Titulo>

        {!soloLab && (<>
        <Seccion icono="document-text-outline">Parciales de teoría</Seccion>
        <Tarjeta>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Escribí solo los parciales que ya rendiste. No hace falta completar todos.</Text>
          <View style={est.fila}>
            {parcialesTodos.slice(0, casilleros).map((t, i) => (
              <Campo key={i} etiqueta={`Parcial ${i + 1} (%)`} value={t} onChangeText={(x) => setParcial(i, x)} keyboardType="decimal-pad" placeholder="Sin rendir" estilo={{ flex: 1 }} maxLength={5} />
            ))}
          </View>
          {casilleros < 4 && (
            <Enlace texto="+ Agregar otro parcial" onPress={() => setCasilleros((c) => Math.min(4, c + 1))} />
          )}
          <Campo etiqueta="Asistencia a teoría (%)" ayuda="Si no la escribís, el resultado queda a confirmar con tu asistencia." value={asistencia} onChangeText={setAsistencia} keyboardType="decimal-pad" placeholder="Ej. 85" maxLength={5} />
        </Tarjeta>
        </>)}

        <Seccion icono="flask-outline">Laboratorio</Seccion>
        <Tarjeta>
          <Segmentado opciones={[{ valor: 'no', texto: 'No tiene' }, { valor: 'si', texto: 'Tiene' }]} valor={conLab} onCambio={setConLab} />
          <Despliega abierto={conLab !== 'no'}>{conLab !== 'no' && (
            <View style={{ marginTop: espacio.m }}>
              <Campo etiqueta="Laboratorio (%)" value={lab} onChangeText={setLab} keyboardType="decimal-pad" placeholder="Sin rendir" maxLength={5} />
              {REGLA_POR_DEFECTO.minimoAsistenciaLab != null && (
                <Campo etiqueta="Asistencia a laboratorio (%)" ayuda="Si no la escribís, queda a confirmar." value={asistenciaLab} onChangeText={setAsistenciaLab} keyboardType="decimal-pad" placeholder="Ej. 100" maxLength={5} />
              )}
            </View>
          )}</Despliega>
        </Tarjeta>

        <Seccion icono="ribbon-outline">Resultado</Seccion>
        {malEscritos.length > 0 && (
          <Mensaje texto={`Revisá ${malEscritos.join(', ')}: ${malEscritos.every((m) => m.startsWith('Asistencia')) ? 'la asistencia va' : malEscritos.some((m) => m.startsWith('Asistencia')) ? 'los porcentajes y la asistencia van' : malEscritos.length === 1 ? 'el porcentaje va' : 'los porcentajes van'} de 0 a 100. Mientras tanto ${malEscritos.length === 1 ? 'no se cuenta' : 'no se cuentan'}.`} />
        )}
        {dudosas.length > 0 && (
          <>
            <Mensaje tipo="info" texto={dudosas.map((x) => `${x.nombre}: ¿sacaste ${pct(x.valor)} o es un número del 1 al 5?`).join(' ')} />
            <Enlace texto={dudosas.length === 1 ? 'Sí, es el porcentaje' : 'Sí, son porcentajes'} onPress={() => setConfirmadas(claveDe1a5)} />
          </>
        )}
        <View style={[est.resultado, { backgroundColor: fondo }]}>
          <View style={[est.icono, { backgroundColor: llega ? fondos.marino : sinLlegar ? fondos.rojo : fondos.gris }]}>
            <Ionicons name={llega ? 'checkmark-circle' : sinLlegar ? 'close-circle' : 'ellipsis-horizontal-circle'} size={24} color={colores.blanco} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fuentes.bold, fontSize: 17, color }}>{titulo}</Text>
            <Text style={[s.filaDetalle, { color: colores.texto, marginTop: 2 }]}>{detalle}</Text>
          </View>
        </View>
        {hayDatos && (
          <Tarjeta estilo={{ marginTop: espacio.m, gap: espacio.m }}>
            {!soloLab && <Barra titulo="Teoría" valor={resultado.teoria.actual} minimo={resultado.teoria.minimo} />}
            {resultado.laboratorio && <Barra titulo="Laboratorio" valor={resultado.laboratorio.actual} minimo={resultado.laboratorio.minimo} />}
            {!soloLab && <Barra titulo="Asistencia a teoría" valor={leer(asistencia)} minimo={resultado.asistencia.minimo} />}
            {resultado.asistenciaLab && <Barra titulo="Asistencia a laboratorio" valor={leer(asistenciaLab)} minimo={resultado.asistenciaLab.minimo} />}
          </Tarjeta>
        )}
        {llegaPorNotas && prom != null && (
          <>
            <Seccion icono="school-outline">Qué necesitás en el final</Seccion>
            <TarjetaNotaNecesaria firma={prom} />
          </>
        )}
      </Pantalla>
    </EvitaTeclado>
  );
}

function Barra({ titulo, valor, minimo }: { titulo: string; valor: number | null; minimo: number }) {
  const ok = valor != null && valor >= minimo;
  const color = valor == null ? colores.linea : ok ? colores.marino : colores.alerta;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: colores.texto }}>{titulo}</Text>
        <Text style={{ fontFamily: fuentes.regular, fontSize: 13, color: colores.textoSuave }}>
          <Text style={{ fontFamily: fuentes.bold, color: valor == null ? colores.textoSuave : color }}>{valor == null ? 'Sin dato' : pct(valor)}</Text>
          {` - pide ${pct(minimo)}`}
        </Text>
      </View>
      <BarraProgreso valor={valor} marca={minimo} color={color} fondo={fondos.relleno} alto={9} />
    </View>
  );
}

const est = crearEstilos(() => ({
  fila: { flexDirection: 'row', gap: espacio.s },
  resultado: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, borderRadius: radio.l, padding: espacio.m },
  icono: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
}));
