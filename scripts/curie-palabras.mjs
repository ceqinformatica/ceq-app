/**
 * Genera src/lib/curie-palabras.ts: las palabras del español que existen y están a un error de tipeo de algo que Curie
 * conoce. Hay que volver a correrlo si cambia el LEXICO, `corregir` o los nombres de las materias, o el vocabulario de
 * curie-tecleo.ts.
 *
 *   python3 -m pip install wordfreq==3.1.1
 *   node scripts/curie-palabras.mjs
 *
 * Los datos de frecuencia son de wordfreq (ver TERCEROS.md).
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { corregir, errores, IDEAS, sinTildes, topeNombre } from '../src/lib/curie-entender.ts';
import { corregirPregunta } from '../src/lib/curie-tecleo.ts';
import { PALABRAS_DEL_TECLEO, PALABRAS_REALES } from '../src/lib/curie-palabras.ts';

/** Frecuencia mínima (escala Zipf de wordfreq). Más bajo suma palabras raras y también errores de tipeo. */
const MINIMO = 2.5;
/** Errores de tipeo tan comunes que wordfreq los cuenta como palabras: se tienen que corregir. Revisadas a mano una por una. */
const SON_ERRORES = new Set('agora alquien bein conciente cuado cundo depues desarollo devo empeza empieze empiezen entoces entonce essa esso estoi firm guien hize jajaj jajja norm ocaciones pasao poque present program qual quando quen quier samana special teni tien tine tinen todxs vien'.split(' '));

/** Palabras que existen pero son poco frecuentes: debajo de MINIMO hay tantas como errores de tipeo ("tanbien"), así que se eligieron a mano. */
const POCO_FRECUENTES = `
abandonare acopiar acuñar aclamado adular afianzada afianzado afirmada afirmara afirmas agradado agravadas agravados agregale agregame agregarlo agrietado alegada allanada allegada allegar alojarme amaga anillado anotara anotarte anotes antas anudado
anulara anularlo aplaca aplacado aplanada aplazados aplazando apilado aprobaran aprobarlas aprobarlos aprobase aprobas arrasados arrepentire atareada atareado atenerse atener atiene atienen atracado atrapara atrasando atrasar ausenta auxiliado auxilia auxiliares avale avalen avisale avisare avisto axilar
bajarla cabes cabre cambiaras cambiate cambiame cambiad calcificacion calculadores calculara calculas calculen canicula cantaste cantame categoriza certificando certificaron cerritos ceses cesando cesada clamado clausula computar contase contate convalida convidar convicta copito coordinaron copra corneo corred correlativo correlativos corriamos cortejos coses costeo crecidos culmine culminada
curadas curara curarla curarlas curricula cursados cursaron cursas curvada curvadas cuidarlas cosos decantar decoraban defeccion desaprobado desaprobo desarticulacion desbloquee desbloqueados desistido desisti destrabar despides digas docilidad documente elevarla emplazar empezad empezase enfermes entregare entregase entregate enunciar egresa egresadas egresan egresaron erigen
escale escrutar estresar estudiare estuarios exclamar exigi exiges eximia eximio exonerada extemporaneo extensor facultar facultados faltarte faltase fechar fiarme firmare firmase firmante foreros forjadas formulamos formulara fortificados germinan gravas homologa homologada homologas homologia
ilicitud imite ingresas inscribira inscribiran invalidan invalidacion inscriban intentad intentais jorobada justificara justificarla justificas justificativa justificativos lavarlas lectivas legada legajos legar llamador llamaras llegarias llegarme llegarte llenada llenarlas mapes marinos matricial matriculada matricularon matriculo matera mejorate minimal modula montarme
mostrase mostrale motas motilidad muestral muestreo necesitase normar notar obligado ofendidas olfativa pagame panificacion papeleos pasale pasarias pasee pasma pastan perceptor perceptores perentoria permitis permitid perdiamos petrificados plagios plegada plegar posas practicara precia presentate presentir prevenga procesara proferir profesorado programe promocionada promocionado promocione promocionara prorrogo pruebala provisor proyecte
queseria quejaria quemaran quepo quiebro raptar reafirme rebosar recaba reces recibiese recibirle reclamas reclamara reclames recordarlas recubrir recuperare recuperase redime reglamente regresados regresarme regularizada regularizado regulariza rehusar remora remplaza remunerar rencilla rendijas rendire rendiria rendis renunciare reprobados reprobando reprochado reprueban requisar resaltados restaban restaron restas resultare resultase retirare retirase retirate retrae reusar revelamos revisara revisare revisora rotativas
saltaria saltaste sancionen segregado signatura solicitas subid suspendi suspendia suspendo suspensos surcar tallando tasaciones telefoneo tendente terminarlas terminarlos timar titule tolerancias tomaras tomarias tomarles tomatela tramitada tramitara tramiten transmito trasladarte trencito tuesta vados vendar vendere venciera vibre videncia vigencias vivencial yacer yesos computo computadora computadoras impresora impresoras fotocopiadora cantina kiosco mochila casillero casilleros guardapolvo guardapolvos
agregare aplastaron demostre dragan musgos anca carso chotas cocas mura oiras topas vater ardan cucha ferula minino nivea rabos reticulo varitas cifran librea saquea albina chales tordo parka leste sodas promovian astrales grafias oirme quena rentan anginas surcando tejar tucan ogros presentia puerro conscripcion conscripto
decanto chorreo graduarte vender vendera uniros unios ansa exige novas resistire balla facultada cuantias escalan deten habiliten tempano curros decapito plegadas pota reviva albinos atracador cortemos extrusion forzarla miera velen atomizacion baga caria caries cuesten saltarin sedano serina fetido jorobadas cruzarla credula
espurios hachazos hila vitral vada ahorca ralla rectoras anodo bielas nivela puntapies quemaria tocon vape palla curto pecha dentaria farma fura goda habilitara rectoral renacida reunamos serica abnegado arandelas arandela drusos moruno avanzaran convocaria prolijos prolijas valvular fallaria cula decantan filias fecula mochos
natas sumir electora poser carca electrolito electrolitos electrolitico curta quedarle tendidas tiente cercadas desgrana guanta chora particulado atareados articule amida amidas beza editen fallaran intenteis muestrale nomos tonales basaria desataria escenita esturion surcada actuantes pesaria permico restamos cauda desarticulo
recalo aplanadas capten curao vejar cuitas filial filia forjas projimos arrasara avanzaria cosia gravis atengo chanca ciliar saltaran trasladase cambra changas desataba dragar avisadme malgaste padecera plego anudar cauciones cisa carecera recala atracada atracados cintos correoso facultadas proactivas porfia trapa tuestan visio
escalda yaciendo consto profa preceptora preceptoras ayudanta cofia cofias arrasamos convalido desbloqueen habilitaba olfativas reemplazas trasladas rechace recusa rendirles renunciase quejaran trasladarle abrasado abrasada abrasados andad porca prevengo recova transite alinado inscribase rechazase recibid recojamos convalidado
decoraba habilitaran osaria raptan receptoria romas rotarios calcificaciones horna acreditada facticas orinales miral mites direcciona prorrata recuesto tejia vamps cacen chante comar jorobados escrotal escrutado analoga palmado parrales renda palmada tolda avaluado avaluada breñas eclecticas examinadora examinadoras fulminar
quebraria tanco angulas enlazaron arribada gastarian llagar plegando salan certificara enredarme fijare mejorase pececito capsular cirros resfria repruebas suspendian transpiro turna valuaciones abandonad auxiliada desbloqueas egresando habilitarlo llegarles recusado revisacion calcina curvar decretara dudarian estresarme
juntaria regularizo robarlas costura cargare copiare ajustaria apalearon calmaria contraje declamar desapruebe exonere gravitar inscribia matricularte meterias anotare exoneran graduara hojuelas aplazarlo copiara gustativa profesoral ausentar oblacion prorrogan resistor alinar habilitador lectiva captaste desbloqueara reprobaba
resorcion eximira pisaria profesada promocionas repruebe trasladare habilitamos plagia elevarme escara vivenciar completare exigo faltare haran tenderme trajinar venceria secretora graduas gustaras calcinar calcinado hacinado trasvasar termopar certificador certificadora decapado precintar acicular acelular cuticular aditivo
amido tector trigonal putativa cuadricular recision semina catacion acibar sumacion conminar anulador suspensiva clarificaciones reemision reprochada desistida convalidada codireccion nutacion vacar tutorizacion facticidad mentoras sanaciones casco barbijo
cursarlo cursabas cursare cursaras cursara cursaran cursaria cursarias curses cursala cursarlos recursas recursa recursan recursado recursada recursadas recurse recursaron recursare recursaras recursara recursaria recursarias recursalo recursala recursate recursarlo recursarlos recursame firmabas firmaras firmarias firmalo firmala
firmarlos faltada faltados faltabas faltaras faltarias faltalo faltala faltate faltarlo faltarla aproban aprobabas aprobare aprobaras aprobarias aprobes aproben aprobalo aprobala aprobate aprobame reproba reprobas jaha ohecha reproban reprobabas reprobare reprobaras reprobara reprobaran reprobaria reprobarias reprobes reproben
reprobalo reprobala reprobate reprobarlo reprobarla reprobarlas reprobame desaproba desaprobas desaproban desaprobada desaprobare desaprobara desaprobes desaproben desaprobate desaprobame aplazas aplazaba aplazabas aplazare aplazaras aplazara aplazaran aplazaria aplazarias aplazarian aplaces aplacen aplazalo aplazala aplazarla
aplazarlas anotaras anotame matriculan matriculando matricule matriculare matricularas matriculara matricularan matricules matriculalo matriculate matricularlo matriculame desmatriculas desmatricula desmatriculan desmatriculado desmatriculada desmatricule desmatriculaste desmatricularon desmatriculare desmatricularas
desmatriculara desmatricularan desmatriculate desmatriculame homologue homologaron homologare homologara homologalo homologala homologate homologame convalidas convalide convalidaron convalidare convalidara convaliden convalidalo convalidala convalidate convalidame regularizas regularizan regularizaron regularizare regularizara
regularizate regularizame presentaras presentalo presentala presentame justificare justificaras justificaran justificala justificate justificame abandonate abandoname entregalo entregala entregame necesitalo necesitala necesitate necesitame habilitas habilitabas habilitare habilitaras habilitaria habilitarias habilites
habilitalo habilitala habilitate habilitarla habilitarlos habilitarlas habilitame cancelare cancelate cancelame retirame recuperate recuperame reclamare reclamate reclamame apeles publicalo publicala agregalo agregate renunciada renunciate renunciame mejorare mejorame pararamos parame rendias rendiras rendirias rendilo rendila
inscribis inscribias inscribire inscribiras inscribite permitilo exigis exigire recibite proveido proveidos visacion visaciones toga togas otrosi edta fallarian sacala apilar
`.trim().split(/\s+/);
/** Apellidos y nombres comunes en Paraguay: en minúscula no se distinguen de una palabra mal escrita ("varga" no es "carga"). */
const APELLIDOS = `
mirna myrna mirta sergia renda celia delia elida lida lara livia nilda nelida
acosta acuna aguero aguilar aguilera aguirre alarcon alcaraz alfonso almada almeida alonso alvarenga alvarez amarilla aranda arce arevalo argana arguello armoa arrua avalos ayala baez balbuena barboza barreto barrios barua bareiro benitez bernal bobadilla bogado bogarin britez britos brizuela burgos caballero cabanas cabral cabrera caceres cano cantero cardozo carballo cardenas carrillo casco castillo castro centurion cespedes chamorro chavez colman
coronel correa cristaldo cuevas davalos delgado delvalle diaz dominguez duarte dure echeverria encina enciso escobar escurra espinola espinoza esquivel estigarribia fariña fernandez ferreira ferreiro figueredo firpo fleitas flores florentin franco frutos galeano gamarra garay garcete garcia gauto gaona genes gimenez godoy gomez gonzalez gonzaga guerrero gutierrez haedo hermosa hermosilla ibarra insaurralde insfran irala jara jimenez larrea ledesma leguizamon leiva lezcano
lopez lovera lugo maciel maidana marecos martinez medina melgarejo mendez mendieta mendoza mereles meza miranda molas molinas monges montiel mora morales moreira morel moreno morinigo nunez ocampo ocampos ojeda olmedo orrego ortega ortellado ortigoza ortiz osorio ovelar oviedo paez paiva palacios paniagua paredes patino pavon pedrozo penayo peralta pereira perez pineda portillo prieto quintana quiñonez ramirez ramos recalde riquelme rios rivarola rivas riveros rodas rodriguez rojas roman romero rolon ruiz ruiz diaz
sanabria sanchez sandoval santacruz santander sarubbi servin silguero silva silvero sosa sotelo soto suarez talavera torres trinidad troche valdez vallejos vargas varga vazquez vega velazquez velazco vera verdun villalba villamayor villasboa villar yegros zarate zarza zayas zorrilla
`.trim().split(/\s+/);

const PYTHON = `
import json, re, wordfreq
print(json.dumps([[w, wordfreq.zipf_frequency(w, 'es')] for w in wordfreq.top_n_list('es', 300000) if re.fullmatch('[a-záéíóúüñ]{4,16}', w)]))
`;
const frecuencia = new Map();
/** Las que tienen ñ, con su ñ: "uñas" no es "unas". */
const conEnie = new Set();
for (const [w, f] of JSON.parse(execFileSync('python3', ['-c', PYTHON], { maxBuffer: 1 << 28 }).toString())) {
  const s = sinTildes(w);
  if (w.includes('ñ') && f >= 2) conEnie.add(w.replace(/[áéíóúü]/g, sinTildes));
  frecuencia.set(s, Math.max(frecuencia.get(s) ?? 0, f));
}

const carpeta = new URL('../supabase/datos-fcq/', import.meta.url);
const nombres = new Set();
for (const f of readdirSync(carpeta).filter((x) => /^[A-Z]+-20\d\d\.json$/.test(x))) {
  const p = JSON.parse(readFileSync(new URL(f, carpeta), 'utf8'));
  for (const [, nombre] of [...p.materias, ...(p.optativas?.materias ?? [])]) for (const w of sinTildes(nombre).split(/[^a-z]+/)) if (w.length > 3) nombres.add(w);
}

// La lista anterior no puede influir en la nueva.
PALABRAS_REALES.clear();
PALABRAS_DEL_TECLEO.clear();
const seParece = (w) => {
  const c = corregir(w);
  if (c && c !== w && !IDEAS.get(c).has('general')) return true;
  // Lo mismo para las preguntas de reglamento: "pasarme" no es "pásame" ni "copio", "copia".
  if (corregirPregunta(w).cambio) return true;
  const tope = topeNombre(w.length);
  return [...nombres].some((n) => w !== `${n}s` && w !== `${n}es` && !n.startsWith(w) && errores(w, n, tope) <= tope);
};
const elegidas = [...frecuencia].filter(([w, f]) => f >= MINIMO && !SON_ERRORES.has(w) && !IDEAS.has(w) && !nombres.has(w) && seParece(w)).map(([w]) => w).sort();

// Las que solo cambiaría la corrección de las preguntas de reglamento: nombres de materias, con ñ, poco frecuentes y apellidos.
for (const w of elegidas) PALABRAS_REALES.add(w);
const delTecleo = [...new Set([...nombres, ...conEnie, ...POCO_FRECUENTES, ...APELLIDOS])].filter((w) => w.length > 3 && !SON_ERRORES.has(w) && corregirPregunta(w).cambio).sort();

const enRenglones = (palabras) => {
  const renglones = [''];
  for (const w of palabras) {
    const ultimo = renglones[renglones.length - 1];
    if (ultimo.length + w.length + 1 > 220) renglones.push(w); else renglones[renglones.length - 1] = ultimo ? `${ultimo} ${w}` : w;
  }
  return renglones.join('\n');
};
writeFileSync(new URL('../src/lib/curie-palabras.ts', import.meta.url), `/**
 * Palabras del español que están a un error de tipeo de una palabra que Curie conoce, o del nombre de una materia, y son
 * otra cosa: "quitaron" (quedaron), "meses" (mesas), "puntos". Una palabra que existe no se corrige.
 *
 * Generada por scripts/curie-palabras.mjs: no se edita a mano. Para sumar una palabra que Curie no tiene que corregir, usar
 * COMUNES en curie-entender.ts; para sacar un error de tipeo, SON_ERRORES en el script.
 *
 * Este archivo, a diferencia del resto del repositorio, está bajo CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).
 * Es una selección modificada de los datos de wordfreq, de Robyn Speer (https://github.com/rspeer/wordfreq): se filtraron por
 * frecuencia y por parecido, y se les sacaron las tildes y la frecuencia. Créditos completos en TERCEROS.md.
 */
export const PALABRAS_REALES = new Set(\`
${enRenglones(elegidas)}
\`.trim().split(/\\s+/));

/** Lo mismo, solo para corregir preguntas de reglamento (curie-tecleo.ts): palabras de nombres de materias, palabras con ñ, poco frecuentes y apellidos. */
export const PALABRAS_DEL_TECLEO = new Set(\`
${enRenglones(delTecleo)}
\`.trim().split(/\\s+/));
`);
console.log(`${elegidas.length} palabras y ${delTecleo.length} para el tecleo`);
