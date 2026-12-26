/**
 * Palabras del español que están a un error de tipeo de una palabra que Curie conoce, o del nombre de una materia, y son
 * otra cosa: "quitaron" (quedaron), "meses" (mesas), "puntos". Una palabra que existe no se corrige.
 * Lista generada con las palabras frecuentes de wordfreq (Robyn Speer, CC BY-SA 4.0), sin tildes. No se edita a mano: para
 * sumar una palabra que Curie no tiene que corregir, usar COMUNES en curie-entender.ts.
 */
export const PALABRAS_REALES = new Set(`
aber abran abrazada abrazado abrazados abres abreu acaba acaban acabara acabare acabas acarrear acatar aceptes acotar actos actuacion actuan adeudos administration adulta advance aerea afanes afirma afirmado afirmar
afirme afirmo agiles agora agotar agrado agravada agravado ahogarme ahre alabar albo alcanzada alcanzado aldo alegando algoritmos alimentados alimentarias alimentarlos alimentarnos alimentaron allanado allanaron alto
ambulatorio anado analitico analiticos analogica analogicas analysis anatolia anatomica andi anejo animals animarme anotan anotarse antro apaleado aplanado aplastada aplastadas aplastado aplausos aplaza aplicaba
aplicadas aplicado aplicamos aplicara aportada aportadas aportado aportados apoyar apoyarme apra aprobaba aprobamos aprobando aprobara aprobaria aprobarlo aprox aproxima aproximo apruebas apruebe arado arda arena arepa
ares armo arnes arrasada arrasadas arrasado arrasando arribado articular asher asier asimilacion astronomia astronomica asunto atea atendida atendidas atracado atrapada atrapadas atrapado atrapados atunes auditorio aurea
avancen avances avante avanza avanzaba avanzadas avanzados avanzando avanzara avanzaron avanzo aveces aviles ayora azotar balancea balanceo banca bandas bando banjo barco barea barnes barrera basta bateria baterias bates
batiendo bein benefica betica bianco biel biologa biologico biologos bioquimico bioquimicos blancas blanco blandos bodas bola bora botanico botas branco brasas brazas brindo burn cabrera calcule calidas calla callando
calmados calmando canes cannes canta cantaba cantan cantando cantaria cantas canten canto cantos captan captando cares caridad caries carla carles carlo carnets carrara carrer carreras carrero carreta carretas cartera
carteras cartes cases cavidad cebo cedan celulas centraba centraban cerveceria cervecero cesacion chal changa change changes chango chanta chase cientifico cientificos cinica cintura clanes clarificacion clash
clasificacion clasificaciones class clinical clinico close coda codos cojo colectivo colmo combo comi comio comp comparacion compilacion completa completada completado completan completara completas complete complicacion
comportar concluia concluida concluido concluira concluye confluir conformadas conservation contarme contento contentos controla controle controlo coral correra corso cotas cotos cremacion cromo crudas cruzada cruzadas
cruzando cruzar cuado cualidad cualificacion cualificaciones cuan cuantia cuarta cuartas cuarto cuartos cuates cuentos cuidadas cuidando cuidarla culinario culmina culminado culminan culminara cultural culture cumana
cunado cundo curada curar currando currar curro cursa cursaba cursan cursi curvo dais damos dando dane danger dardo daria dario darko darlas darle darles darlos debi debidas debio decidirme dedicados deidad dejad dejar
dejas demuestre demuestres dentro deportivo derivadas desarollo desarrolla desarrolle desbloqueado desbloquear desbloqueo descriptivo descriptivos descrita deseaban desearia deudos devaluacion devaluaciones devo diaz
diem diferenciado diferencian diferenciar diferenciarse diferencias dije direction diseccion diselo disena disene disenso divas dolo domar dome domo drogan drogar dual duales duelos duenos echas eclectica economic
economico economics education efectiva efectivas egresada egresado egreso eleccion electivo electivos electrica electricas elevando elevar elevo emana emprendedora emprendedoras energica enero enfadado enfades enlazada
enlazadas enlazado entero epica epidemiologica eramos erica escriba espaciales essa esso estad estadios estadistico estadisticos estano estar estaria estas esten estoi estrategia estrategias estrategico estrategicos
estudies estudiosa estudioso estupidos etico etnica evacuacion evacuaciones experimenta experimente expresas expression fabre fach faculta facultado falda fallaba fallan fallando falle fallen false falsificacion
falsificaciones faltaban faltaran fanta fantasia farmaceuticos farmacos festa filiales filma filmada filmadas filmado filmar filme filmo finale finas fines firmaba firmados firman firmando firmara firmaran firmaria
firmarlo firmen fisico fisiologica flojo flotando foca foral forjada forjado forjar formada formadas formado formador formados formalizacion formando formara formaria format forme formo forradas forzadas fosa fosas
fraude frotando funcionan funcionar fundidas galgo garzas gasas gastando gastaria gastronomico gastronomicos gates gema generan generar generas generica genetico geometrica germinar gesta gestiona gestione gestiono
girado godo godos gola gora gotas grabas grabo gracie graco grada gradas grade gradua graduada graduado gradual graduan graduarse graduo grady grafia grafico gramo gramos grano grapas graso grasos grass gratas grato
haber haberla haberlas habiendo habilitando habilitar habilitaron habilite habilito habre hacela hacerle hacerles hacerlo hacerlos hacernos hacha hachas hackeado hacker halla haver hechar hechos hide hidrologia hnos
honra horacio horaria horarias horas horca horda horta hospitalario hospitalarios hucha huevos humala humano idas ilegal iluminar impacta impresas industrias informatico informaticos informativa informativas informativo
informativos ingeniera ingenieros ingenios ingentes ingenuos inglesa innovation inorganicos inscribirse inscribirte integran integrar integros intenso intensos intenta intentas intente intentes intentona intercambia
intro introduction invento inventos jama jaque jaua jingles jodas jorobado jotas karla katerina kira koko lago laguna lagunas lando laplace lara laser lecho leda letal levar liando limpian limpiar limpie limpio lindo
linear lineas llamada llamadas llamalo llamamos llamando llamanos llamarlo llamarlos llamarnos llamaron llantas llegando llegaras llegaria llenando llenarla lleva llevadas llevado llevala llevan llevara llevaras llevaria
llevarias llevarles llevarlo llevarlos llevarnos llevaron llevas lock lodo lodos lomas lomo lota maas mada maior maja major makes malala males mallas mallo maltes malva mames manco mandamiento maneja maneje manes manojo
manor mansa marciales marea mares martes masha masia mass massa mataria maten mateo mateos mater materna maternales maternas mateu matriculado matricularse mayer mayol mayorias maza meas mecha mechas medias medicamente
medicos medidos medimos megas mella mensa meras meses mesias metas meteorologia meteria metes metidos metodologica meza mida milla mita mitologia modas moleculas momo monitorea monitores mora moral morosos nacer naciendo
nado nando nara netas nigel nodos nomad nora notan notarios notes novel noya nues nuevas numerica numericas numerito numeritos odontologia ofendida ogro olimpia operativa operativas optativo orale oramos oran orense
organice organiza organization organizo orla orta orto oslo otto padrastro palace pando parad paraguas paraguaya paraguayo paran parar paras parca parda parecian paria parla parma parra pars parta particular parva pasaje
paseo pases paste pata peces pecho pediatria pediatrico pelan percibir persistencia person pesas pies place plagados plain plana planas plane planeas planetas plano plant plantan plantar planteas plasmado plasmados
platas plus pobre podia podiamos podra podriais podrian podrias podrida political politicos politics pomar pondre pondria porcentajes porotos porra porrua porta portia portuguesa poseia practican practicar practice
practico prado prendi prendida prendidas presta prestan prestaria primeras privadas prix probadas probado probados probar probarla proc procedio procesional process prod production productor products professional progres
progresa progrese progresos progress projimo prometido prometidos prometio pros protection provisional proximal proxy proyeccion proyecta proyector prueban pruebe pruebes psicologa psicologica psicologos publicar publico
pulmonar puntales puntapie qaeda quando quebrando quebraron quedado quedar quedara quedaran quedaras quedarias quedarnos quedas quedes quejan quejando quejaron queje quejen quejo quema queman quemando quemaron queme
quemen quemo quepa quepan quere quero querrian queso quieto quimicas quimico racer raciales rajo ramas rambo rami ramis ramon raros rasos rasta rayos reaccion reagan reciban recibas recibe recibi recibia recibida
recibido recibio recibira recibiras recibire recibirse recibirte recibis recita recordar recordarla recta rectores redactores reduccion refaccion referencial regal regresar regrese rema remos rencillas rencor rendido
rendidos rendija rendira rendiran rendirle rendirnos rendirse rendirte rengo renida renoir renta renzi reparacion reportada reportadas reprobado reproche restar reste resto retan revivir rias riegos riendo riesgosa
riesgoso rindio ringo roca roda rodas rodo rondo rotas rotativa ruedan ruedas rumana sabed sabre sage saldo salid salio salmo salta saltaba saltan saltando salto saluda salude saludo salut samana sangra saquen saqueo
saques sarlo save saver seas sebo sedan selecciona seleccione selecciono selectiva selectivas semanal semanario semanas senorial seque seta seto setos sicologia sigas silo singles situation sociologa sociologica
sociologos soli sono studios suecos suelas sueldos sueles sueltos suenos suevos supervisado supervisados supervisora talla talud tamar tamos tango tarea team techo tecnicos tecnologica teja teman temia tendida tendidos
tendiente tendientes tenerla tenlo tenso tento terminada terminado terminara terminaras terminare terminaria terminarlo terminaron terminase termines termino terminos testa tica tilo tino tipicos tlcan tobar tocas toco
today todxs toldo toldos tomad tomara tomare tomos tongo tonos topan topar topics topo topos toral tosca tovar toxicos trabado trabaja trabaje tractores tragica tramo tramos transporta transportar transporto trasporte
trazadas trazados trazas tropicos trueba unitarios universidade urbanizacion valgan valgo validar validas valla valses valuacion vanidad vendi vendidas vendo veneran vento vesta viales vien viena vienes viese voces votas
vuelos yates yema yoda yodo
`.trim().split(/\s+/));
