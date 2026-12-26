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
aber abran abrazada abrazado abrazados abres abreu acaba acaban acabara acabare acabas acarrear acatar aceptes acera acero acotar acre actos actuacion actuan adeudos administration adulta advance aerea afanes afirma
afirmado afirmar afirme afirmo agiles agotar agrado agravada agravado ahogarme ahre alabar albo alcanzada alcanzado aldo alegando alemanas algoritmo algoritmos alimenta alimentada alimentado alimentados alimentamos
alimentarias alimentarlos alimentarnos alimentaron alimente allanado allanaron alto ambulatorio anado analitico analiticos analogica analogicas analysis analytics anatolia anatomica anatomy andi anejo animals animarme
anotan anotarse antro apaleado aplanado aplastada aplastadas aplastado aplausos aplaza aplazar aplicaba aplicadas aplicado aplicamos aplicar aplicara aplicaron aplicas aportada aportadas aportado aportados apoyar
apoyarme apra aprobaba aprobamos aprobando aprobara aprobaria aprobarlo aprox aproxima aproximo apruebas apruebe arado arda arena arepa ares armo arnes arrasada arrasadas arrasado arrasando arribado articular artificio
asher asier asignara asimilacion astronomia astronomica asunto atacadas atacados atea atendida atendidas atracado atraidas atraidos atrapada atrapadas atrapado atrapados atunes auditorio aurea avancen avances avante
avanza avanzaba avanzadas avanzados avanzando avanzar avanzara avanzaron avanzas avanzo aveces aver aviles ayora azahar azotar balancea balanceo banca bandas bando banjo barco barea barnes barrera bateria baterias bates
batiendo benefica beses besos betica bianco biel biologa biologico biologo biologos bioquimico bioquimicos blancas blanco blandos blanes bodas bola bora botanico botas botica branco brasas brazas brindo burn cabe cabras
cabrera caer calcule caldas calidas calificaron calla callando calmados calmando canes cangas cannes canses cant canta cantaba cantan cantando cantaria cantas canten canto cantos captan captando cares caridad caries
carla carles carlo carnets carrara carrer carreras carrero carreta carretas carter cartera carteras cartes cases cavidad cebo ceda cedan celulas centraba centraban cerveceria cervecero cesacion cestos chal changa change
changes chango chanta chase cielos cientifico cientificos cinica cintas cintura citacion clanes clarificacion clash clasificacion clasificaciones class clinical clinico close coca coda codos cojo colectivo colmo colo
comando combo comi comio comp comparacion compilacion completa completada completado completan completara completas complete completo complicacion comportar comunicaron concertacion concluia concluida concluido concluira
concluya concluye concluyo confluir conformadas conica conservaron conservation contarme contento contentos controla controle controlo coral correra corso cotas cotos creada creadas creando crearla creera cremacion crie
cromo crudas cruzada cruzadas cruzando cruzar cualidad cualificacion cualificaciones cuan cuantia cuarta cuartas cuarto cuartos cuates cuecen cuenca cuentos cuidadas cuidarla cuidaron culinario culmina culminado culminan
culminara cultas cultos cultural culture cumana cunado curada curar cure currando currar curro cursa cursaba cursan cursi curvo dais damos dando dane danger dardo daria dario darko darlas darle darles darlos debi debidas
debio decidirme dedicados deidad dejad dejar dejas demandas demuestre demuestres dentro deportivo derivada derivadas desarrolla desarrolle desbloqueado desbloquear desbloqueo descriptivo descriptivos descrita deseaban
desearia deudos devaluacion devaluaciones diaz diem diferenciado diferencian diferenciar diferenciarse diferencias dije dimas diras direction diseccion diselo disena disene disenso divas dolo domar dome domo drogan
drogar dual duales duelos duenos echas eclectica economic economico economics economy ecos education efectiva efectivas egresada egresado egreso eleccion electivo electivos electrica electricas elevando elevar elevo
emana emprendedora emprendedoras empresarias emulacion energica energy enero enfadado enfades enlazada enlazadas enlazado entero epica epidemiologica eramos ereccion erica escriba espaciales estadios estadistico
estadisticos estano estaria ester estes estrategia estrategias estrategico estrategicos estudies estudiosa estudioso estupidos etico etnica evacuacion evacuaciones evoluciones experimenta experimente expresas expression
fabre fach factores faculta facultado falda fallaba fallan fallando falle fallen false falsificacion falsificaciones faltaban faltara faltaran faltaron fanta fantasia farmaceuticos farmaco farmacos fermin festa festin
filiales filma filmada filmadas filmado filmar filme filmo finale finas fines firmaba firmados firman firmando firmara firmaran firmaria firmarlo firmen fisico fisiologica flojo flotando foca foral forjada forjado forjar
formada formadas formado formador formados formalizacion formara formaria format forme formo forradas forzadas fosa fosas fraude frotando funcionan funcionar funciono fundidas galgo garcas garzas gasas gastando gastaria
gastronomico gastronomicos gates gema generan generar generas generic generica genero genetico geometrica germinar gestiona gestione gestiono gesto gestos girado godo godos gola gora gotas grabas grabo gracie graco grada
gradas grade gradua graduada graduado gradual graduan graduarse graduo grady grafia grafico gramo gramos grano grapas graso grasos grass gratas grato gustara haber haberla haberlas habiendo habilitando habilitar
habilitaron habilite habilito habitada habitadas habitado habitados habre hacela hacerle hacerles hacerlo hacerlos hacernos hacha hachas hackeado hacker halla haver hechar hechos hide hidrologia hnos honra horacio
horaria horarias horas horca horda horta hospitalario hospitalarios hucha huevos humala humano idas ilegal iluminar impacta impresas industrias industry informatico informaticos informativa informativas informativo
informativos ingeniera ingeniero ingenieros ingenios ingentes ingenuos inglesa iniquidad innovation inorganicos inscribirse inscribirte instigacion integran integrar integro integros intenso intensos intenta intentas
intente intentes intentona intercambia intro introduction invento inventos investigaron jama jaque jaua jingles jodas jorobado jotas karla katerina kira koko lactea lago laguna lagunas lamentos lando laplace lara laser
lecho leda letal levar liando limpian limpiar limpie limpio lindo linear lineas llamada llamadas llamalo llamamos llamando llamanos llamar llamarlo llamarlos llamarnos llamaron llamas llantas llegando llegaras llegaria
llenando llenarla lleva llevadas llevado llevala llevan llevara llevaras llevaria llevarias llevarles llevarlo llevarlos llevarnos llevaron llevas lock lodo lodos lomas lomo lota maas maca mada maior maja major makes
malala males mall mallas mallo maltes malva mames manco mandamiento maneja maneje manes manojo manor mansa marciales marea mares martes masha masia mass massa mataria maten mateo mateos mater materna maternales maternas
mateu matriculado matricularse matriz mayer mayol mayorias maza meas meca mecha mechas medias medicamente medicos medidos medimos megas mella memes mensa meras mesias metas meteorologia meteria metidos metodologica
metros meza mida milla mises mita mitologia modas moleculas momo monitorea monitores montoro mora moral morosos moses much nacer naciendo nado nando nara negocia negocie netas nigel ningunas ningunos nodos nomad nora
notan notarios notes novel noya nues nuevas numerica numericas numerito numeritos numeroso numerosos odias odontologia oeste ofendida ogro olimpia operativa operativas optativo orale oramos oran orense organice organiza
organizaron organization organizo orla orta orto oslo otto pace pactos padrastro palace pando parad paraguas paraguaya paraguayo paran parar paras parca parda parecian paria parla parma parra pars parta particular parva
pasaje paseo pases paste pata peces pecho pediatria pediatrico pedo pelan percibir persistencia person pesos peste pesto pies pinguino place plagados plain plana planas plane planeas planetas plano plant plantan plantar
plante planteas plasmado plasmados platas plomeros plus pobre podia podiamos podra podremos podriais podrian podrias podrida podridos political politicos politics pomar pondre pondria porcentajes porosa porotos porra
porrua porta portia portuguesa poseia practican practicar practice practico prado prendi prendida prendidas presta prestan prestara prestaria primera primeras privadas prix probadas probado probados probar probarla proc
procedio procesa procese procesional process prod production productor products professional progres progresa progrese progresos progress projimo prometido prometidos prometio pros protect protection protesto provisional
proximal proxy proyeccion proyecta proyector prueban pruebe pruebes psicologa psicologica psicologo psicologos publicar publico pudiente pudientes pudo pulmonar puntales puntapie qaeda quebrando quebraron quedaban
quedada quedado quedar quedara quedaran quedaras quedarias quedarnos quedas quedes quejan quejando quejaron queje quejen quejo quema queman quemando quemaron queme quemen quemo quepa quepan querria querrian quesada queso
quieto quimicas quimico racer raciales rajo ramas rambo rami ramis ramon raros rasos rasta rayos reaccion reagan reciban recibas recibe recibi recibia recibida recibido recibio recibira recibiras recibire recibirse
recibirte recibis recita recordar recordarla recrear recreos recta rectal rectores rectoria redactores reduccion refaccion referencial regal regresar regrese rema remos rencillas rencor rendido rendidos rendija rendira
rendiran rendirle rendirnos rendirse rendirte rengo renida renoir renta renzi reparacion reportada reportadas reprobado reprobar reproche reses rest restar restaura restos retan revivir rias riegos riendo riesgosa
riesgoso rindio ringo roca roda rodas rodo rondo rotas rotativa ruedan ruedas rumana sabed sabre sage saldo salid salidas salio salmo salta saltaba saltan saltando salto saluda salude saludo salut sangra sanidad santas
santos saquen saqueo saques sarlo save seas sebo sectaria sedan selecciona seleccione selecciono selectiva selectivas sellar semanario senorial seque sera seri servido servidos sesos sesto seta seto setos sicologia sigas
silo simiente singles situaron situation sociologa sociologica sociologo sociologos soli somo sono sora sosa studios suecos suelas sueldos sueles sueltos suenos suevos supervisado supervisados supervisar supervisora
system systems talla talud tamar tamos tango tant tarea team techo tecnicos tecnologica tecnologo teja teman temia tendentes tendida tendidos tendiente tendientes tenerla teng tenlo tenso tento terminada terminado
terminara terminaras terminare terminaria terminarlo terminaron terminase termines termino terminos testa tica tipicos tlcan tobar tocando tocarla tocarlas tocas toco today toldo toldos tomad tomado tomara tomare tomaria
tomarle tomarlo tomarlos tomarnos tomos tongo tonos topan topar topica topics topos toral tosca tovar toxicos trabado trabaja trabaje tractores tragica tramo tramos transporta transportar transporto trasporte trazadas
trazados trazas tropicos trueba unitarios universidade urbanizacion valgan valgo validar validas valla valses valuacion vanidad vencia vendi vendidas vendo veneran vento viales viena vienes viese vine voces votas vuelos
yates yema yoda yodo
`.trim().split(/\s+/));
