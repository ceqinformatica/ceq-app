/**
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
export const PALABRAS_REALES = new Set(`
abandona abandonada abandonado abandonan abandonara abandonas abandonase abandone abandonos aber abran abras abrazada abrazado abrazados abres abreu abria abrid abrigado abril abrio abrira abrire abrirme abris abro acaba
acaban acabara acabare acabas academia academica academicos acarrear acatar acciones aceptes acera acero aciertan aconsejo acopio acosa acosto acotar acre activadas actos actua actuacion actuan actuar actuas acuesta
acuestan acusacion adeudos administration administrativa administrativos adonde adscrita adscrito adulta advance aerea afanes afirma afirmado afirmar afirme afirmo agencias agiles agotar agrado agravada agravado agrega
agregada agregador agregados agregan agregando agregara agregaron agregas agri ahoga ahogarme ahorra ahre aidan aiden ajaja ajajaja alabar albino albo alcanzada alcanzado alda aldo alegando alegar alego alemanas
algoritmo algoritmos alimenta alimentada alimentado alimentados alimentamos alimentarias alimentarlos alimentarnos alimentaron alimente allanado allanaron altar altas alto alumna alumnas amago ambulatorio amigas amigos
amina amino anada anadan anado analitico analiticos analogica analogicas analogico analysis analytics anatolia anatomica anatomy anclado anclar andar andas anden andes andi anejo angina angular angulo angulos anhelado
anida anidan animals animarme annan anotan anotarse anses antecedente antel anteproyectos antro anula anulada anulados anulan anulando anularon anunciar aorta apagar apaleado aparecer aplanado aplastada aplastadas
aplastado aplausos aplaza aplazar aplicaba aplicadas aplicado aplicamos aplicar aplicara aplicaron aplicas apolitico aportada aportadas aportado aportados apoyar apoyarme apra aprecio apretado aprobaba aprobamos
aprobando aprobara aprobaria aprobarlo aprobaron aprobo aprox aproxima aproximo apruebas apruebe apuesta apuesto apunta apuntas apunte apunten arado arda ardia arena arepa ares arias arios armo arnes arrasada arrasadas
arrasado arrasando arrastra arrastre arrepentir arrepentira arrepentiras arrepentirse arrepentirte arribado artes articula articulacion articulado articular articulos artificio asher asier asignara asimilacion
asistencial asistenta asolo astronomia astronomica asuncion asunto atacadas atacados atea atendida atendidas atracado atraidas atraidos atrapada atrapadas atrapado atrapados atras atunes audiencia audiencias auditorio
aumente aurea ausento autorizaron avancen avances avante avanza avanzaba avanzadas avanzados avanzando avanzar avanzara avanzaron avanzas avanzo aveces aver aviacion aviles avisamos avisarme ayora ayudanos ayudantes
ayudarte ayudaste azahar azotar azulado baia bajan bajar bajas balancea balanceo bale banca banda bandas bando banjo barco barea bari barnes barrera basan bastaria bateria baterias bates batiendo bebas beben bebes becca
bejar bender benefica besa besas beses besis besos betas betica bianco bibliotecas bibliotheca biel biologa biologico biologo biologos bioquimico bioquimicos blancas blanco blandos blanes bocas bodas bola bora botanico
botas botica branco brasas brazas brindo buena burlas burn buscaria cabe cabras cabrera caca cachete caer cagan caida caiga caigan calculada calculado calculador calculadoras calculados calcule calculos calcuta caldas
calderas calendar calendarios calidas calificaron calla callando calmados calmando cambia cambiada cambiado cambian cambiara cambiare cambiarle cambiarse cambiarte cambias cambiase cambie cambien cambios cancela
cancelada cancelado cancelan cancelara cancelas cancele cancion canciones candelas canes cangas cannes canses cant canta cantaba cantado cantan cantando cantar cantaria cantas canten cantes canto cantos capitol capitulos
capsula captado captan captando captar carecer cares cargara cargas cargo caridad caries carla carles carlo carne carnets carpa carrara carrer carreras carrero carreta carretas carter cartera carteras cartes casa
casacion casan casaria casas cases casto casuales casualmente catedral categorias categorica category cautividad cavidad cebo ceda cedan cede cedulas celulas centraba centraban centrar centre cerditos cerra certifica
certificada certificadas certifican certificar certifico cerveceria cervecero cesacion cesta cestos chal changa change changes chango chanta chase chola chota cielos cientifico cientificos cierras cierre cierren cierro
cierta cierva cinica cintas cintura circos citacion civilidad clanes clarificacion clash clasificacion clasificaciones class clava clavel claver clavo clinical clinico clive close coca cociente coda codos cofres cogia
cogio coito cojas cojo colas colectivo colmo colo comando combo comentan comenzar comi comia comience comiencen comienzas comienzo comienzos comio comp comparacion compensa compensan compilacion completa completada
completado completan completara completas complete completo complicacion comportar comprobantes comunicaron concejo concejos concertacion concierne concluia concluida concluido concluira concluya concluye concluyo conde
conduces conducia conducira conductas conducto conductos conduzca conecta conejo confeccion confien confiere confiese confluir conformadas congreso conica consejera consejeria consejeros consejos conservaron conservation
constance constancio constanza constitucional consulta contamos contare contarme contento contentos contiene conto controla controle controlo convence convienen conviven coordinada coordinado coordinadora coordinados
coordinar copa copar copas copian copias copie copita copla copo copta coral cordel corderos coria corran corre correa correas correctiva correctivas corremos corren correr correra corres corresponda corresponden
corresponder corridos corrio corro corroe corsa corso corsos cortes cortos cosito cost costa costas costco coste costos cota cotas cotos couto creada creadas creando crearla crecimos crecio credito credulos creera
cremacion crie cromo crudas crudos cruenta crusoe cruzada cruzadas cruzando cruzar cualidad cualificacion cualificaciones cuan cuantia cuarta cuartas cuarto cuartos cuates cubo cuecen cuelga cuenca cuente cuentos cuerda
cuestas cueste cuidadas cuidarla cuidaron culinario culmina culminado culminan culminara culta cultas cultos cultural culture cumana cunado cunas cuneta cura curacion curada curan curar cure curia curiel curran currando
currar curriculo curro cursa cursaba cursado cursan curse cursi cursis cursor curve curvo curvos cuyos dada dadle dagas dais dales damos dando dane danger daran dardo daria darias dario darko darlas darle darles darlos
datacion dates deacon debas debeis deber debi debidas debio debora decana decanos decanta decantado decayo decente deciamos decide decidirme decidme decile decima decirme decision declarar decora decorado dedalo dede
dedicados deidad dejad dejar dejara dejare dejas dejes delano demandas demoran demorar demoras demore demoro demuestre demuestres denia dentro denuncia denuncian denunciar denunciara denuncias denuncie denuncio deportivo
deposicion derecha derechos derivada derivadas desacato desaprueba desarrolla desarrolle desarticular desbloqueado desbloquear desbloqueo descargo descriptivo descriptivos descrita descrito desden deseaban desearia
desecho desee desiste desistio desolacion deteccion deudos devaluacion devaluaciones devolucion devoluciones devora diaz diem diferenciado diferencian diferenciar diferenciarse diferencias digais digan digase dignas
dignifica dignificar dije dilacion dimas dimes dimite dira diran diras direction disciplinado disciplinar disciplinaria disciplinarios disculpad disculpan disculpar disculpas disculpe disculpes disculpo diseccion diselo
disena disene disenso disolucion disoluciones divas division docentes doctorado document documenta documental documents dolo domar dome domo donda donne dotacion drastica drasticas dresde drogan drogar dual duales ducha
duchas ducho dudan duelos duenas dueno duenos dunas durand durant durar duras durban duren echas eclectica economic economico economics economy ecos education efectiva efectivas egresada egresado egreso eleccion electivo
electivos electorado electrica electricas electrico electronic electronica electronicos electronics elevando elevar elevo elige eligen emana empenar empezada empezado empezara empezare empezas empeze empezo empiecen
empiezas emprendedora emprendedoras empresarias emulacion ender energica energy enero enfadado enfades enferman enfermar enfermas enferme enfermera enfermeras enfermos enlazada enlazadas enlazado enredado enredados
entendes enter entera enterar entere entero enterrar entes entra entraban entrad entran entrara entrare entras entregada entregado entregara entregas entrego entregue entren entrena entrenan entrenar entres entrever
entry enuncia epica epidemiologica eramos ereccion erica erige erigir escalar escalas escalo escama escano escapa escasa escola escriba escribo escritas escritor escritos escroto esencias espacial espaciales especia
especias especies especula estad estadio estadios estadistico estadisticos estano estar estaria ester estes estirar estiro estrategia estrategias estrategico estrategicos estresado estresados estuario estuco estudia
estudiada estudiado estudian estudiara estudias estudiaste estudie estudies estudiosa estudioso estupido estupidos etico etnia etnica evacuacion evacuaciones evoluciones examinada examinado examinados examinar examinaron
exencion exigia exigio exigira exile exime existencia existencias exonera exonerados experimenta experimente expresas expression exquisito exquisitos extendian extendio extensos extincion extraordinarias extraordinarios
fabre faccion facciones faces fach fachas facto factores faculta facultado falco falda faldas fallaba fallado fallan fallando fallar fallaste falle fallen falsas false falsificacion falsificaciones faltaban faltante
faltara faltaran faltaron faltes faltos fanta fantasia farfan farias farmaceuticos farmaco farmacos fender feria fermin ferran festa festin fichas fiero fiesta fijarte fijaste filiales filma filmada filmadas filmado
filmar filme filmo finale finas fines firmaba firmados firman firmando firmara firmaran firmaria firmarlo firmaron firmen firmes fisico fisiologica flechas flojo flotando foca foliar foral forero forjada forjado forjar
formada formadas formado formador formados formalizacion formara formaria format forme formo formulado formulados formular formularon forradas forros fortificado forzadas fosa fosas fraude fraudes frotando funcionan
funcionar funciono fundidas gago gale galgo garcas garcia garde garzas gasas gastando gastaria gastaste gastronomico gastronomicos gates gema gender gener genera generado generan generar generas generic generica genero
genes genetico genia genocida geometrica germinal germinar gestiona gestione gestiono gesto gestos gigas girado godo godos gola gomas gora gotas grabas grabo gracia gracian gracie graciosa graco grada gradas grade gradua
graduada graduado gradual graduan graduarse graduo grady grafia graficas grafico gramo gramos grano grapas graso grasos grass gratas grato gratuitas gustar gustara gustaran gustarian gustaron habemos haber haberla
haberlas habiendo habilidad habilitando habilitar habilitaron habilite habilito habitacion habitada habitadas habitado habitados habras habre haced haceis hacela haceme hacerle hacerles hacerlo hacerlos hacernos haceros
hacha hachas hacienda hackeado hacker hacks hades hagen halla haremos haren harias hasan hato haven haver hayes hechar hechos hector herder hide hidrologia hienas hnos hoces homofobo homologado homologos honra horacio
horaria horarias horas horca horda horta hospitalario hospitalarios hucha huevos humala humano hunos idas idiomas idiota iguala iguale igualo ilegal iluminar impacta impresas impuesta impuesto inacio indicio industrias
industry inexistencia inferiores informatico informaticos informativa informativas informativo informativos ingeniera ingeniero ingenieros ingenios ingentes ingenuos inglesa ingresa ingresada ingresado ingresan ingresara
ingrese ingresos inician iniciar inicias inicie inicios iniquidad innovation inocua inocuo inorganicos inscriba inscribe inscribi inscribio inscribirse inscribirte inscriptos inscrita inscrito insistencia instancia
instancias instigacion institucion integran integrar integro integros intenso intensos intenta intentas intente intentes intentona intercambia interesar intereso interior interiores intro introduction invalidar invento
inventos inverso investigaron jajaa jajajaa jajajaj jajajja jajjaja jama jaque jaua jauja jejej jingles jodas joder jodes jorobado jotas juran justifica justificaba justificadas justificado justificados justifican
justificaria justificaron karla katerina kenia kiera kira koko kurdos lactea lagar lago laguna lagunas lamentos landa lando laplace lara larga largan largar larios lasa laser lavamos lazos lecho lector leda legado letal
levar liando liber libere libios libra libras libres libri liebre ligas limit limita limited limiten limites limito limpian limpiar limpie limpio lindo linear lineas listo litros livre llamada llamadas llamalo llamamos
llamando llamanos llamar llamarlo llamarlos llamarnos llamaron llamas llantas llave llegaba llegadas llegado llegados llegando llegara llegaran llegaras llegare llegaria llegarle llegarse llegas llenando llenarla
llenarme lleva llevada llevadas llevado llevala llevamos llevan llevara llevaras llevare llevaria llevarias llevarle llevarles llevarlo llevarlos llevarnos llevaron llevarse llevarte llevas llevase llevate lleve llovia
llueva llueven lluvias lock locos lodo lodos logros lomas lomo losas lota lucha luchas lucho lunas maas maca macha machetes macho machos machote mada maior maira maja major makes malala males mall mallas mallo maltes
malva mames manco manda mandamiento mandan maneja maneje manes manojo manor mansa mansiones manto marciales marea mares marga marias martes masha masia mass massa mataria matas maten mateo mateos mater materna maternales
maternas mateu matos matriculado matriculados matricularse matriculas matriz maxim maximas maxime maximos mayer mayol mayorias maza meas meca mecano mecha mechas mediar medias medicamente medicos medidos medie medimos
medira medula megas mejor mejora mejorada mejorado mejoran mejorara mejoras mejore mella memes mensa mentiras meras mesias metas meteorologia meteria metido metidos metodologica metros meza mida miden mientas mientes
mientra migas migra milla minita minitas mirad miramos miran miras mirra mirta mirza misas miseria mises mita mitologia mitra mocha mocho modas modelo modulos moira moleculas momo monde monitorea monitores montoro mora
moral morbilidad morosos moses mosto mostramos mostrare mostrarme movilizar much muestran muestras musas mutacion nacar nacemos nacen nacer naces naciendo naciones nada nadan nado namas nando nantes nara nasa necesarias
necesarios necesidad necesitaba necesitada necesitado necesitais necesitar necesitara necesitare necesite necesiten necesites negocia negocie nenes netas netbook nigel ningunas ningunos nodos nodulo nomad nombramientos
nora noria normal norman normas norris notan notarios notebooks notes novel noya nude nues nuevas numerica numericas numerito numeritos numeroso numerosos obligaria obligaron obligatorios obras ocurra ocurren odias
odontologia oeste ofendida ogro olimpia olivia oltra operativa operativas optativo opuestas opuestos orale oramos oran orense organice organiza organizaron organization organizo orla orta orto oslo ostra ostras otero
otto ovarios paca pace paces pactos padecer padrastro pagara pagare pagaria pagas paisa pajar palace palcos palta panda pando paneles papales papeleo papelera papeleta parad paraguas paraguaya paraguayo paran parar
pararia paras parca parda parece parecen parecera pareces parecian parecio paria parias parker parla parma parque parra pars parta particula particular parva pasad pasada pasaje pasantes pasara pasare pasarian pasarla
pasarme pasas pasase pasate pasean paseo pases pasha pasta paste pata patan pausa pazos pecas peces pecho pedia pediatria pediatrico pedid pedido pedira pedire pedis pedo pegar pelan pelis pence pendon penes percibir
perdera perdere perdes perdia perdido perdiz perdona perdone perdono perecer perecio perfil perico permisos permita permitan permitas permites permiti permitia permitida permitidos permitio permitir permitira permitire
permitirlo permito peron perrin persistencia person pesame pesan pesos peste pesto petrificado pidan pides pied pierce pierda pierden pierdes piero pierre pies pietro pinguino pisan pise pisen pisto placa place plaga
plagados plain plana planas plane planeas planetas plano planos plant planta plantan plantar plante planteas plasmado plasmados plasta plastica plasticas platas plate platea platos platt playa plazas plomeros plus pobre
podar pode podeis podem podia podiamos podra podremos podriais podrian podrias podrida podridos poker polis political politicos politics pomar pondre pondria poner pones porcentajes porche porfin porosa porotos porqueria
porra porros porrua porta portador portavoz portia portuguesa posan poseia poses potes potro potros power practicaba practicada practicado practican practicar practice practico practicos prado precepto precie precinto
precios precision preciso premio premios prendi prendida prendidas presentada presentado presentara presentaran presentare presentarle presentarles presentarme presentaros presentarte presentas presentase presenten
presentes presiente presiento presta prestado prestame prestamos prestan prestara prestaria prestarse presunta presunto preventa prever previo prevision pride primera primeras privadas prix proactiva probadas probado
probados probar probarla proc procedio procesa procesar procese procesional process prod production productor products prof profes profesar profeso profesoras professional professor programada programado programan
programar programo progres progresa progrese progresos progress projimo prole prometido prometidos prometio promociona promocionado promocional promocionan promociono promovio prorrogar prorrogas pros protect protection
protector protesto provisional proximal proxy proyeccion proyecta proyectil proyector prudente prueban pruebe pruebes psicologa psicologica psicologo psicologos publicar publicas publico pucha pucho puchos pudiente
pudientes pudo pudren puedes puerco puesto pulmonar punos puntales puntapie pure qaeda quebrando quebraron quedaban quedada quedado quedar quedara quedaran quedaras quedarias quedarnos quedas quedes queens quehacer
quejan quejando quejaron queje quejen quejo quema queman quemando quemaron queme quemen quemo quepa quepan queramos querian querias querida quero querra querran querria querrian quesada queso quesos quiebre quiera
quieren quieres quiet quieto quimicas quimico quin quinn quisieran quisieras quiste quitas quiten racer raciales rajo ramas rambo rami ramis ramon rampa raptado raros rasos rasta ratos rayos reaccion reactor reagan
recalcar recarga recargos recaudacion recaudar recesion receso rechacen rechaza rechazada rechazado rechazara rechazas reciban recibas recibe recibi recibia recibida recibido recibio recibira recibiras recibire recibirse
recibirte recibis recio recita recitacion reclamada reclamado reclaman reclame reclutado reclutados recordando recordar recordarla recreacion recreando recrear recreo recreos recta rectal recto rectora rectores rectoria
rectos recuerdo recupera recuperada recuperado recuperan recuperara recuperaron recuperas recupere recupero recurro redactores reditos reduccion reemplaza reemplazada reemplazado reemplazan reemplazara reemplazo
refaccion referencial refutacion regal regalar regido reglamenta regresado regresar regrese regula regulada regulado regulan regulara regularidad regule reiterar rema remision remitido remos remota remplazar remuneracion
rencillas rencor rendia rendido rendidos rendija rendira rendiran rendirle rendirnos rendirse rendirte rengo renida renoir renta renuencia renunciado renuncian renunciara renuncias renuncie renuncies renuncio renzi
reparacion reportada reportadas reportado reportar reprobado reprobar reprobo reprochar reproche resaltado rescision reses resistia resistio resistir resistira rest restar restaura restos resultan resultando resultar
resultara resultaron resultas retan retira retirada retiran retirara retiras retire retiros retornar retro revisa revisada revisado revisan revisara revisas revise revisor revivir revocar revolucion revoluciones rias
riegos riendo riesgosa riesgoso rindio ringo risto roca roda rodas rodo rondo rosas rotas rotativa rotulo ruedan ruedas rumana runas sabed sabeis saben saber sabias sable sables sabra sabran sabre sabrias sacan sacara
sacare sacas saciar sacra sacyr sada safar sage sake salar saldo saleh salem sales salga salid salidas salio salle salmo salon salta saltaba saltado saltan saltando saltar saltas salto saluda salude saludo salut salve
salven samar sanacion sanar sanciona sancionar sancione sanciono sandino sane sangra sanidad sanson santas santo santos saquen saqueo saques sarlo saten save scala scale scar seas sebo secano secar secas secretarias
secretario secretarios sectaria sector sedan sedes seed seee segregar segui seguia seguid seguira seguire seguis segur selecciona seleccione selecciono selectiva selectivas sellar semanal semanario senorial sepia seque
sera serbia sere seri serial serian serias serif serio serna serpa serra servia servido servidos sesos sesto seta seto setos shale sicologia sienta sierra siesta sigas significan significar significas significo silo
simiente simultaneo simultaneos singles siria sirva sirven sirves sirvo situaron situation sobras sociologa sociologica sociologo sociologos soli solicita solicitar solicite solicito solos solto somo sono soplo sora
soria sorteo sorteos sosa studio studios subes subi subia subira subire subis suceda suceden suceder suecos suelas sueldos sueles suelta sueltos suenas sueno suenos suevos sumision supervisado supervisados supervisar
supervisora sura surcos suscrita suscrito suspenda suspendan suspendera suspendidas suspendido suspendidos suspendiera suspendio suspense suspenso sustente suyo syria system systems tacticas tacto talla talud tamar tamos
tampa tanda tango tania tant tanta tantas tanteo tantos tarda tarden tardes tardias tardio tardis tardo tarea tasacion team techo teclados tecnicos tecnologica tecnologo teens teja tejer telefonia telefonos teles teleton
teman temer temes temia tempo temprana tempranos tena tendentes tendia tendida tendidos tendiente tendientes tene tened teneis tenencia tenerla teng tenian tenias tenida tenis tenlo tenor tensa tenso tento tenues termina
terminada terminado terminal terminara terminaras terminare terminaria terminarlo terminaron terminas terminase terminen termines termino terminos terno tess testa tests tica tiempos tiende tienden tierra tinto tipicos
tires titula titulos tlcan tobar tocando tocarla tocarlas tocas toco today toldo toldos tomad tomado tomara tomare tomaria tomarle tomarlo tomarlos tomarnos tomos tonal toner tongo tonos tonto topan topar topica topics
topos tora toral torno toro toros torque tosca tovar toxicos trabado trabaja trabaje trabajos tracia tractores trade traes tragica traida trajiste trama tramita tramitado tramitan tramo tramos trampas transit transita
transitos transporta transportar transporto trapito traslada trasladada trasladado trasladan trasladara trasladarse traslade traslados trasmite traspasar traspaso trasporte trazadas trazados trazas tree trees trenes
tribuna tribunas tribuno tributan trompa tropicos trueba tunas tunes turbo turco turn turnos turro ulterior ulteriores unase unitarios universidade urbanizacion urnas vacias vacios vader vagar vagos valera valero valery
vales valet valgan valgo validar validas valla valle vals valses valuacion value valve valvula vanda vane vanidad vanos varas vargas varia varian variar vario vascular vasos vasto vatios vatos veamos vector vemos vencera
vencia vencidas vencido vencidos venda vende venden vendera vendes vendi vendida vendidas vendo vendre veneran venice venida venta vente vento verdi veria verias verificado verificados viale viales vicente vidente viena
vienes viese vigas vigentes vimos vince vine vinicio vinimos visito viste vistio vistos vivencia vivencias viviente vocacion vocaciones voces votas vuelas vuelos vuelta wanda yacen yago yates yema yenes yoda yodo yunque
zorros zurdos
`.trim().split(/\s+/));

/** Lo mismo, solo para corregir preguntas de reglamento (curie-tecleo.ts): palabras de nombres de materias, palabras con ñ, poco frecuentes y apellidos. */
export const PALABRAS_DEL_TECLEO = new Set(`
abandonad abandonare abnegado abrasada abrasado abrasados acelular acibar acicular acopiar actuantes acuñado acuñar adular afianzada afianzado afirmada afirmara afirmas agradado agravadas agravados agregale agregame
agregare agregarlo agrietado ahorca ajustaria albina albinos alegada allanada allegada allegar alojarme amaga amida amido anca andad anginas angulas anillado anodo anotara anotare anotarte anotes ansa antas anudado
anudar anulador anulara anularlo apalearon apilado aplaca aplacado aplanada aplanadas aplastaron aplazados aplazando aplazarlo aprobaran aprobarlas aprobarlos aprobas aprobase arandela arandelas ardan arrasados arrasamos
arrasara arrepentire arribada articule astrales atareada atareado atareados atener atengo atiene atienen atomizacion atracada atracador atracados atrapara atrasando atrasar ausenta ausentar auxilia auxiliada auxiliado
avale avalen avaluada avaluado avanzaran avanzaria avisadme avisale avisare avisto axilar ayudanta añada añadan añado añorar baga balla basaria beza bielas breñas cabes cabre cacen calcificacion calcificaciones calcina
calcinar calculadores calculara calculas calculen calmaria cambiad cambiame cambiaras cambiate cambra canicula cantame cantaste capsular captaste capten carca carecera cargare caria carso catacion categoriza cauciones
cauda cercadas cerritos certificador certificadora certificando certificara certificaron cesada cesando ceses chales chanca changas chante chora chorreo chotas cifran ciliar cintos cirros cisa clamado clarificaciones
cocas codireccion cofia comar completare computar conminar conscripcion conscripto consto contase contate contraje convalida convalidada convalidado convalido convicta convidar convocaria coordinaron copiara copiare
copito copra corneo corred correlativo correlativos correoso corriamos cortejos cortemos coses cosia cosos costeo coñas coño crecidos credula cruzarla cuadricular cuantias cucha cuesten cuidarlas cuitas cula culminada
culmine curadas curao curara curarla curarlas curricula curros cursados cursaron cursas curta curto curvada curvadas curvar cuticular cuña cuñado cuñas decantan decantar decanto decapado decapito declamar decoraba
decoraban decretara defeccion demostre dentaria desaprobado desaprobo desapruebe desarticulacion desarticulo desataba desataria desbloqueados desbloqueara desbloqueas desbloquee desbloqueen desgrana desisti desistida
desistido despides destrabar deten direcciona docilidad documente dragan dragar drusos dudarian dueñas dueño dueños eclecticas editen egresa egresadas egresan egresando egresaron electora electrolito elevarla elevarme
empezad empezase empeñar emplazar enfermes enlazaron enredarme entregare entregase entregate enunciar erigen escalan escalda escale escara escaño escenita escrotal escrutar españ españa espurios estaño estresar
estresarme estuarios estudiare esturion examinadora exclamar exiges exigi exigo eximia eximio eximira exonerada exoneran exonere extemporaneo extensor extrusion facticas facticidad facultada facultadas facultados
facultar fallaran fallaria faltare faltarte faltase farma fechar fecula ferula fetido fiarme fijare filia filias firmare firmase firpo foreros forjadas forjas formulamos formulara fortificados forzarla fulminar fura
gastarian germinan goda graduara graduarte graduas grafias grasas gravas gravis gravitar guanta gustaras gustativa habilitaba habilitador habilitamos habilitara habilitaran habilitarlo habiliten hachazos hacinado hila
homologa homologada homologas homologia horna ilicitud imite ingresas inscribase inscribia inscribira inscribiran intentad intentais intenteis invalidacion invalidan jorobada jorobadas jorobados juntaria justificara
justificarla justificas justificativa justificativos lavarlas lectiva lectivas legada legajos legar leste librea llagar llamador llamaras llegarias llegarles llegarme llegarte llenada llenarlas malgaste mapes matera
matricial matriculada matricularon matricularte matriculo mejorase mejorate mentoras meterias miera minimal minino miral mirna mites mochos modula montarme moruno mostrale mostrase motas motilidad muestral muestrale mura
musgos natas necesitase nivea nivela nomos normar novas nutacion oblacion ofendidas ogros oiras oirme olfativa olfativas orinales osaria padecera pagame palla palmado panificacion papeleos parka parrales particulado
pasale pasarias pasee pasma pastan pececito pecha perceptor perceptores perdiamos perentoria permico permitid permitis pesaria petrificados pisaria piñata plagia plagios plegada plegadas plegando plegar plego porca
porfia posas poser pota practicara preceptora precia precintar presentate presentia presentir prevenga prevengo proactivas procesara profa proferir profesada profesoral programe projimos prolijas prolijos promocionada
promocionara promocionas promocione promovian prorrata prorrogan prorrogo provisor proyecte proyectos pruebala puerro puntapies putativa puños quebraria quedarle quejaran quejaria quemaran quemaria quena quepo queseria
quiebro rabos ralla raptan raptar reafirme rebosar recaba recala recalo receptoria reces rechazase recibid recibiese recibirle recision reclamara reclamas reclames recojamos recordarlas recova rectoral rectoras recubrir
recuesto recuperare recuperase recusa recusado redime reemision reemplazas regañar reglamente regresados regresarme regulariza regularizada regularizado regularizo rehusar remora remplaza remunerar renacida rencilla
renda rendijas rendire rendiria rendirles rendis rentan renunciare renunciase reprobaba reprobados reprobando reprochada reprochado reprueban repruebas repruebe requisar resaltados resfria resistire resistor resorcion
restaban restamos restaron restas resultare resultase reticulo retirare retirase retirate retrae reunamos reusar revelamos revisacion revisare revisora reviva reñida reñidas reñir robarlas romas rotarios rotativas salan
saltaran saltaria saltarin saltaste sanaciones sancionen saquea secretora sedano segregado semina sergia serica serina signatura sodas solicitas soño subid sumacion sumir surcada surcando surcar suspendi suspendia
suspendian suspendo suspensiva suspensos tallando tanco tasaciones tector tejar tejia telefoneo tempano tendente tenderme tendidas terminarlas terminarlos termopar teñida tiente timar titule tiñe tiñen tocon tolda
tolerancias tomaras tomarias tomarles tomatela tonales topas tordo trajinar tramitada tramitara tramiten transite transmito transpiro trapa trasladare trasladarle trasladarte trasladas trasladase trasvasar trencito
trigonal tucan tuesta tuestan turna tutorizacion unios uñas vacar vada vados valuaciones valvular vamps vape varga varitas vater vejar velen venciera vendar vendere vibre videncia vigencias visio vitral vivencial
vivenciar viñales yacer yaciendo yesos ñora
`.trim().split(/\s+/));
