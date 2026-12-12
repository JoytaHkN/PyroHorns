/**
 * Más escenas de inglés (pedido del 2026-12-11: «todas las escenas posibles»). Mismas reglas que `escenas.ts`: texto propio, escrito y
 * revisado a mano, con pronunciación escrita al estilo del español de Chile y flecha de entonación (↗ sube, ↘ baja). Una palabra entre
 * [corchetes] es libre. `tests/escenas.test.ts` revisa todas con reglas (a/an, entonación, concordancia, palabras de la pronunciación).
 */
import type { Line, Scene, Step, Topic } from './escenas';

export type L = [text: string, es: string, say: string];
export const line = ([text, es, say]: L): Line => ({ text, es, say });
export const step = (npc: L, answers: [L, L, L]): Step => ({ npc: line(npc), answers: answers.map(line) });
export const scene = (
  id: string,
  title: string,
  emoji: string,
  who: string,
  topics: Topic[],
  level: 1 | 2,
  mission: string,
  words: [string, string, string][],
  steps: Step[],
  closing: [string, string],
): Scene => ({ id, title, emoji, who, topics, level, mission, words: words.map(([en, es, say]) => ({ en, es, say })), steps, closing: { text: closing[0], es: closing[1] } });

export const MORE_SCENES: Scene[] = [
  scene('restaurante', 'En un restaurante', '🍽️', 'el mesero', ['comida'], 1, 'Pide una mesa, elige un plato y pide la cuenta.',
    [['table', 'mesa', 'téibl'], ['menu', 'menú, carta', 'mé-niu'], ['bill', 'cuenta', 'bil'], ['water', 'agua', 'uó-ter']],
    [
      step(['Good evening. Do you have a reservation?', 'Buenas noches. ¿Tiene una reserva?', 'gud ívning. du iu jav e re-ser-véi-shon ↗'], [
        ['No, a table for two, please.', 'No, una mesa para dos, por favor.', 'nóu, e téibl for tuu, plíiz ↘'],
        ['No, but I would like a table for one.', 'No, pero quisiera una mesa para uno.', 'nóu, bat ai uud láik e téibl for uan ↘'],
        ['Yes, it is under the name [Alex].', 'Sí, está a nombre de [Alex]. (Di tu nombre.)', 'iés, it is ánder dhe néim [Álex] ↘'],
      ]),
      step(['Here is the menu. What would you like to eat?', 'Aquí está el menú. ¿Qué quieres comer?', 'jíir is dhe mé-niu. uát uud iu láik tu iit ↘'], [
        ['I would like the chicken with rice, please.', 'Quisiera el pollo con arroz, por favor.', 'ai uud láik dhe chí-ken uídh rais, plíiz ↘'],
        ['I will have the pasta, please.', 'Voy a comer la pasta, por favor.', 'ai uil jav dhe pás-ta, plíiz ↘'],
        ['Can I have a salad and a glass of water?', '¿Me trae una ensalada y un vaso de agua?', 'kan ai jav e sá-lad and e glas ov uó-ter ↗'],
      ]),
      step(['Was everything good? Would you like anything else?', '¿Estuvo todo bien? ¿Desea algo más?', 'uos évri-thing gud. uud iu láik énithing els ↗'], [
        ['Everything was great. The bill, please.', 'Todo estuvo excelente. La cuenta, por favor.', 'évri-thing uos gréit. dhe bil, plíiz ↘'],
        ['No, thank you. Can I have the bill?', 'No, gracias. ¿Me trae la cuenta?', 'nóu, thénk iu. kan ai jav dhe bil ↗'],
        ['It was delicious. Could we pay, please?', 'Estuvo delicioso. ¿Podemos pagar, por favor?', 'it uos di-lí-shes. kud ui péi, plíiz ↗'],
      ]),
    ], ['Of course. I will bring it right away.', 'Por supuesto. Se la traigo de inmediato.']),

  scene('hotel', 'En el hotel', '🏨', 'la recepcionista', ['viajes'], 1, 'Haz el check-in, pregunta por el wifi y escucha el horario del desayuno.',
    [['reservation', 'reserva', 're-ser-véi-shon'], ['key', 'llave', 'kii'], ['Wi-Fi', 'wifi', 'uái-fai'], ['breakfast', 'desayuno', 'brék-fast']],
    [
      step(['Welcome to our hotel. Do you have a reservation?', 'Bienvenido a nuestro hotel. ¿Tiene una reserva?', 'uélkam tu auer jotél. du iu jav e re-ser-véi-shon ↗'], [
        ['Yes, I have a reservation for two nights.', 'Sí, tengo una reserva por dos noches.', 'iés, ai jav e re-ser-véi-shon for tuu náits ↘'],
        ['Yes, my name is [Alex].', 'Sí, me llamo [Alex]. (Di tu nombre.)', 'iés, mai néim is [Álex] ↘'],
        ['Yes, I booked a room online.', 'Sí, reservé una habitación por internet.', 'iés, ai bukt e rum on-láin ↘'],
      ]),
      step(['Here is your key. Your room is on the third floor.', 'Aquí está tu llave. Tu habitación está en el tercer piso.', 'jíir is yor kii. yor rum is on dhe therd flor ↘'], [
        ['Thank you. Is there Wi-Fi in the room?', 'Gracias. ¿Hay wifi en la habitación?', 'thénk iu. is dher uái-fai in dhe rum ↗'],
        ['Thanks. Do you have free Wi-Fi?', 'Gracias. ¿Tienen wifi gratis?', 'thénks. du iu jav frii uái-fai ↗'],
        ['Great. What is the Wi-Fi password?', 'Muy bien. ¿Cuál es la contraseña del wifi?', 'gréit. uát is dhe uái-fai pás-uerd ↘'],
      ]),
      step(['The Wi-Fi is free. Breakfast is from seven to ten.', 'El wifi es gratis. El desayuno es de siete a diez.', 'dhe uái-fai is frii. brék-fast is frem sé-ven tu ten ↘'], [
        ['Perfect. Where is the restaurant?', 'Perfecto. ¿Dónde está el restaurante?', 'pér-fekt. uér is dhe rés-to-rant ↘'],
        ['Thank you. Where is the elevator?', 'Gracias. ¿Dónde está el ascensor?', 'thénk iu. uér is dhe é-le-vei-ter ↘'],
        ['Great, thank you very much.', 'Muy bien, muchas gracias.', 'gréit, thénk iu véri mach ↘'],
      ]),
    ], ['You are welcome. Enjoy your stay!', 'De nada. ¡Disfruta tu estadía!']),

  scene('taxi', 'En un taxi', '🚕', 'el conductor', ['viajes', 'ciudad'], 1, 'Pide un taxi al aeropuerto y pregunta cuánto tarda y cuánto cuesta.',
    [['airport', 'aeropuerto', 'ér-port'], ['how long', 'cuánto tiempo', 'jáu long'], ['fare', 'tarifa', 'fer'], ['carefully', 'con cuidado', 'kér-fu-li']],
    [
      step(['Hello! Where would you like to go?', '¡Hola! ¿A dónde quiere ir?', 'jelóu! uér uud iu láik tu gou ↘'], [
        ['To the airport, please.', 'Al aeropuerto, por favor.', 'tu dhi ér-port, plíiz ↘'],
        ['I need to go to the airport.', 'Necesito ir al aeropuerto.', 'ai niid tu gou tu dhi ér-port ↘'],
        ['Can you take me to the airport?', '¿Me puede llevar al aeropuerto?', 'kan iu teik mi tu dhi ér-port ↗'],
      ]),
      step(['Sure. Get in, please.', 'Claro. Suba, por favor.', 'shur. guét in, plíiz ↘'], [
        ['How long does it take?', '¿Cuánto tarda?', 'jáu long das it teik ↘'],
        ['How long will it take to get there?', '¿Cuánto tardará en llegar?', 'jáu long uil it teik tu guét dher ↘'],
        ['Is it far from here?', '¿Está lejos de aquí?', 'is it far frem jíir ↗'],
      ]),
      step(['About twenty minutes. The fare is thirty dollars.', 'Unos veinte minutos. La tarifa es de treinta dólares.', 'ebáut tuén-ti mí-nits. dhe fer is thír-ti dólars ↘'], [
        ['That is fine. Thank you.', 'Está bien. Gracias.', 'dhat is fáin. thénk iu ↘'],
        ['Okay. Can I pay by card?', 'Está bien. ¿Puedo pagar con tarjeta?', 'oukéi. kan ai péi bai kard ↗'],
        ['Okay, please drive carefully.', 'Está bien, conduzca con cuidado, por favor.', 'oukéi, plíiz draiv kér-fu-li ↘'],
      ]),
    ], ['Here we are. Have a nice trip!', 'Ya llegamos. ¡Buen viaje!']),

  scene('medico', 'En el médico', '🩺', 'el médico', ['salud'], 2, 'Cuéntale al médico qué te duele y desde cuándo, y pregunta qué debes hacer.',
    [['headache', 'dolor de cabeza', 'jéd-eik'], ['fever', 'fiebre', 'fí-ver'], ['medicine', 'medicamento', 'mé-di-sin'], ['rest', 'descansar', 'rest']],
    [
      step(['Hello. What seems to be the problem?', 'Hola. ¿Cuál es el problema?', 'jelóu. uát siims tu bi dhe próblem ↘'], [
        ['I have a headache and a fever.', 'Tengo dolor de cabeza y fiebre.', 'ai jav e jéd-eik and e fí-ver ↘'],
        ['My stomach hurts.', 'Me duele el estómago.', 'mai stó-mak jerts ↘'],
        ['I feel very tired and I have a cough.', 'Me siento muy cansado y tengo tos.', 'ai fiil véri taierd and ai jav e kof ↘'],
      ]),
      step(['I see. How long have you felt like this?', 'Ya veo. ¿Desde cuándo te sientes así?', 'ai sii. jáu long jav iu felt láik dhis ↘'], [
        ['Since yesterday.', 'Desde ayer.', 'sins yés-ter-dei ↘'],
        ['For three days.', 'Hace tres días.', 'for thrii deis ↘'],
        ['I have felt sick since Monday.', 'Me siento mal desde el lunes.', 'ai jav felt sik sins mán-dei ↘'],
      ]),
      step(['You should rest and drink a lot of water. Take this medicine twice a day.', 'Debes descansar y tomar mucha agua. Toma este medicamento dos veces al día.', 'iu shud rest and drink e lot ov uó-ter. teik dhis mé-di-sin tuáis e dei ↘'], [
        ['Thank you, doctor. Do I need to come back?', 'Gracias, doctor. ¿Necesito volver?', 'thénk iu, dók-ter. du ai niid tu kam bak ↗'],
        ['Okay. Can I go to work tomorrow?', 'Está bien. ¿Puedo ir a trabajar mañana?', 'oukéi. kan ai gou tu uérk tu-mó-rou ↗'],
        ['Thank you. I will rest today.', 'Gracias. Hoy descansaré.', 'thénk iu. ai uil rest tu-déi ↘'],
      ]),
    ], ['Get well soon.', 'Que te mejores pronto.']),

  scene('farmacia', 'En la farmacia', '💊', 'el farmacéutico', ['salud'], 1, 'Pide algo para el dolor de cabeza y pregunta cómo tomarlo.',
    [['pharmacy', 'farmacia', 'fár-ma-si'], ['pills', 'pastillas', 'pils'], ['headache', 'dolor de cabeza', 'jéd-eik'], ['safe', 'seguro', 'seif']],
    [
      step(['Good afternoon. How can I help you?', 'Buenas tardes. ¿En qué te puedo ayudar?', 'gud af-ter-núun. jáu kan ai jelp iu ↘'], [
        ['I need something for a headache.', 'Necesito algo para el dolor de cabeza.', 'ai niid sam-thing for e jéd-eik ↘'],
        ['Do you have pills for a headache?', '¿Tiene pastillas para el dolor de cabeza?', 'du iu jav pils for e jéd-eik ↗'],
        ['I have a bad headache. Can you help me?', 'Tengo un fuerte dolor de cabeza. ¿Me puede ayudar?', 'ai jav e bad jéd-eik. kan iu jelp mi ↗'],
      ]),
      step(['Take one pill every six hours, with water.', 'Toma una pastilla cada seis horas, con agua.', 'teik uan pil évri siks auers, uídh uó-ter ↘'], [
        ['Can I take it with food?', '¿Puedo tomarla con comida?', 'kan ai teik it uídh fuud ↗'],
        ['How many pills can I take in a day?', '¿Cuántas pastillas puedo tomar al día?', 'jáu mé-ni pils kan ai teik in e dei ↘'],
        ['Is it safe for children?', '¿Es seguro para niños?', 'is it seif for chíl-dren ↗'],
      ]),
      step(['If the pain does not stop, please see a doctor. That is six dollars.', 'Si el dolor no pasa, consulta a un médico. Son seis dólares.', 'if dhe pein das not stop, plíiz sii e dók-ter. dhat is siks dólars ↘'], [
        ['Thank you. Here is the money.', 'Gracias. Aquí está el dinero.', 'thénk iu. jíir is dhe má-ni ↘'],
        ['Okay. I will pay by card.', 'Está bien. Pagaré con tarjeta.', 'oukéi. ai uil péi bai kard ↘'],
        ['Okay, thank you for your help.', 'Está bien, gracias por tu ayuda.', 'oukéi, thénk iu for yor jelp ↘'],
      ]),
    ], ['Take care!', '¡Cuídate!']),

  scene('supermercado', 'En el supermercado', '🛒', 'el empleado', ['comida', 'compras'], 1, 'Pregunta dónde está la leche, pide una bolsa y paga.',
    [['milk', 'leche', 'milk'], ['aisle', 'pasillo', 'ail'], ['bread', 'pan', 'bred'], ['eggs', 'huevos', 'egs']],
    [
      step(['Hi! Can I help you find something?', '¡Hola! ¿Te ayudo a encontrar algo?', 'jái! kan ai jelp iu faind sam-thing ↗'], [
        ['Yes, where is the milk, please?', 'Sí, ¿dónde está la leche, por favor?', 'iés, uér is dhe milk, plíiz ↘'],
        ['Yes, I am looking for milk.', 'Sí, busco leche.', 'iés, ai am lúking for milk ↘'],
        ['Yes, do you have milk?', 'Sí, ¿tienen leche?', 'iés, du iu jav milk ↗'],
      ]),
      step(['The milk is in aisle four, next to the eggs.', 'La leche está en el pasillo cuatro, junto a los huevos.', 'dhe milk is in ail for, nekst tu dhi egs ↘'], [
        ['Thank you. Do you sell bread too?', 'Gracias. ¿También venden pan?', 'thénk iu. du iu sel bred tuu ↗'],
        ['Great. Where can I find the bread?', 'Muy bien. ¿Dónde encuentro el pan?', 'gréit. uér kan ai faind dhe bred ↘'],
        ['Thank you very much.', 'Muchas gracias.', 'thénk iu véri mach ↘'],
      ]),
      step(['Hello. Do you need a bag?', 'Hola. ¿Necesitas una bolsa?', 'jelóu. du iu niid e bag ↗'], [
        ['Yes, one bag, please.', 'Sí, una bolsa, por favor.', 'iés, uan bag, plíiz ↘'],
        ['No, thank you. I have my own bag.', 'No, gracias. Traigo mi propia bolsa.', 'nóu, thénk iu. ai jav mai oun bag ↘'],
        ['Yes, please. How much is it?', 'Sí, por favor. ¿Cuánto es?', 'iés, plíiz. jáu mach is it ↘'],
      ]),
    ], ['Thank you for shopping with us.', 'Gracias por comprar con nosotros.']),

  scene('ropa', 'En una tienda de ropa', '👕', 'la vendedora', ['compras'], 1, 'Pide una polera en talla M, pregunta por otro color y dónde probártela.',
    [['size', 'talla', 'sáiz'], ['medium', 'mediana (M)', 'mí-di-em'], ['fitting room', 'probador', 'fí-ting rum'], ['discount', 'descuento', 'dís-kaunt']],
    [
      step(['Welcome! Can I help you?', '¡Bienvenido! ¿Puedo ayudarte?', 'uélkam! kan ai jelp iu ↗'], [
        ['Yes, I am looking for a T-shirt.', 'Sí, busco una polera.', 'iés, ai am lúking for e tí-shert ↘'],
        ['Yes, do you have this shirt in medium?', 'Sí, ¿tienen esta camisa en talla M?', 'iés, du iu jav dhis shert in mí-di-em ↗'],
        ['Yes, I need a medium size.', 'Sí, necesito la talla M.', 'iés, ai niid e mí-di-em sáiz ↘'],
      ]),
      step(['Here you are. It comes in blue, black, and white.', 'Aquí tienes. Viene en azul, negro y blanco.', 'jíir iu ar. it kams in blu, blak, and uáit ↘'], [
        ['I would like the black one, please.', 'Quisiera la negra, por favor.', 'ai uud láik dhe blak uan, plíiz ↘'],
        ['Do you have it in red?', '¿La tienen en rojo?', 'du iu jav it in red ↗'],
        ['Can I try the blue one?', '¿Puedo probarme la azul?', 'kan ai trai dhe blu uan ↗'],
      ]),
      step(['The fitting room is over there, next to the mirror.', 'El probador está allá, junto al espejo.', 'dhe fí-ting rum is ó-ver dher, nekst tu dhe mí-ror ↘'], [
        ['Thank you. How much is it?', 'Gracias. ¿Cuánto cuesta?', 'thénk iu. jáu mach is it ↘'],
        ['Thanks. Is there a discount?', 'Gracias. ¿Hay descuento?', 'thénks. is dher e dís-kaunt ↗'],
        ['Great. I will try it on.', 'Muy bien. Me lo voy a probar.', 'gréit. ai uil trai it on ↘'],
      ]),
    ], ['Let me know if you need another size.', 'Avísame si necesitas otra talla.']),

  scene('direcciones', 'Preguntar cómo llegar', '🗺️', 'una persona de la calle', ['ciudad', 'viajes'], 1, 'Pregunta cómo llegar a la estación y entiende las indicaciones.',
    [['station', 'estación', 'stéi-shon'], ['straight', 'recto', 'streit'], ['turn left', 'doblar a la izquierda', 'tern left'], ['block', 'cuadra', 'blok']],
    [
      step(['Hi! Do you need help?', '¡Hola! ¿Necesitas ayuda?', 'jái! du iu niid jelp ↗'], [
        ['Yes, please. Where is the train station?', 'Sí, por favor. ¿Dónde está la estación de trenes?', 'iés, plíiz. uér is dhe trein stéi-shon ↘'],
        ['Yes. Excuse me, how do I get to the station?', 'Sí. Disculpe, ¿cómo llego a la estación?', 'iés. iks-kiúus mi, jáu du ai guét tu dhe stéi-shon ↘'],
        ['Yes. Could you tell me where the station is?', 'Sí. ¿Podría decirme dónde está la estación?', 'iés. kud iu tel mi uér dhe stéi-shon is ↗'],
      ]),
      step(['Go straight for two blocks. Then turn left at the bank.', 'Siga recto dos cuadras. Luego doble a la izquierda en el banco.', 'gou streit for tuu bloks. dhen tern left at dhe bank ↘'], [
        ['Is it far from here?', '¿Está lejos de aquí?', 'is it far frem jíir ↗'],
        ['How long does it take to walk?', '¿Cuánto se demora caminando?', 'jáu long das it teik tu uok ↘'],
        ['Straight, then left at the bank. Got it.', 'Recto y luego a la izquierda en el banco. Entendido.', 'streit, dhen left at dhe bank. got it ↘'],
      ]),
      step(['It is about ten minutes on foot. You cannot miss it.', 'Son unos diez minutos a pie. No tiene pérdida.', 'it is ebáut ten mí-nits on fut. iu kán-not mis it ↘'], [
        ['Thank you so much for your help.', 'Muchas gracias por tu ayuda.', 'thénk iu sou mach for yor jelp ↘'],
        ['Perfect. Thanks!', 'Perfecto. ¡Gracias!', 'pér-fekt. thénks ↘'],
        ['Great, I will walk there.', 'Muy bien, iré caminando.', 'gréit, ai uil uok dher ↘'],
      ]),
    ], ['You are welcome. Have a nice day!', 'De nada. ¡Que tengas un buen día!']),

  scene('metro', 'En el metro', '🚇', 'la persona de la boletería', ['ciudad'], 1, 'Compra un boleto de metro y pregunta por tu tren.',
    [['ticket', 'boleto', 'tí-ket'], ['one-way', 'solo ida', 'uan-uei'], ['round trip', 'ida y vuelta', 'raund trip'], ['platform', 'andén', 'plát-form']],
    [
      step(['Hello. How can I help you?', 'Hola. ¿En qué te puedo ayudar?', 'jelóu. jáu kan ai jelp iu ↘'], [
        ['I would like a ticket to the city center.', 'Quisiera un boleto al centro de la ciudad.', 'ai uud láik e tí-ket tu dhe sí-ti sén-ter ↘'],
        ['One ticket to the center, please.', 'Un boleto al centro, por favor.', 'uan tí-ket tu dhe sén-ter, plíiz ↘'],
        ['Can I buy a ticket here?', '¿Puedo comprar un boleto aquí?', 'kan ai bai e tí-ket jíir ↗'],
      ]),
      step(['That is two dollars. Is a one-way ticket fine?', 'Son dos dólares. ¿Te sirve un boleto de ida?', 'dhat is tuu dólars. is e uan-uei tí-ket fáin ↗'], [
        ['Yes, that is fine. Here you are.', 'Sí, está bien. Aquí tiene.', 'iés, dhat is fáin. jíir iu ar ↘'],
        ['No, I need a round trip, please.', 'No, necesito uno de ida y vuelta, por favor.', 'nóu, ai niid e raund trip, plíiz ↘'],
        ['Yes, one way is fine.', 'Sí, de ida está bien.', 'iés, uan uei is fáin ↘'],
      ]),
      step(['Take line two. Your train leaves from platform three.', 'Toma la línea dos. Tu tren sale del andén tres.', 'teik láin tuu. yor trein liivs frem plát-form thrii ↘'], [
        ['Thank you. Where is platform three?', 'Gracias. ¿Dónde está el andén tres?', 'thénk iu. uér is plát-form thrii ↘'],
        ['Thanks. What time is the next train?', 'Gracias. ¿A qué hora es el próximo tren?', 'thénks. uát táim is dhe nekst trein ↘'],
        ['Great. Does this train stop at the center?', 'Muy bien. ¿Este tren para en el centro?', 'gréit. das dhis trein stop at dhe sén-ter ↗'],
      ]),
    ], ['Have a safe trip!', '¡Buen viaje!']),

  scene('soporte', 'Soporte técnico', '🛠️', 'la persona de soporte', ['tecnologia'], 2, 'Explica el problema de tu teléfono, di cuándo empezó y cuenta si ya funciona.',
    [['support', 'soporte', 'sa-pórt'], ['charge', 'cargar', 'charch'], ['restart', 'reiniciar', 'ri-stárt'], ['technician', 'técnico', 'tek-ní-shan']],
    [
      step(['Tech support. How can I help you today?', 'Soporte técnico. ¿En qué puedo ayudarte hoy?', 'tek sa-pórt. jáu kan ai jelp iu tudéi ↘'], [
        ['My phone does not turn on.', 'Mi teléfono no enciende.', 'mai foun das not tern on ↘'],
        ['My phone does not charge.', 'Mi teléfono no carga.', 'mai foun das not charch ↘'],
        ['I have a problem with my laptop.', 'Tengo un problema con mi computador.', 'ai jav e próblem uídh mai láp-top ↘'],
      ]),
      step(['I am sorry to hear that. When did the problem start?', 'Lamento oírlo. ¿Cuándo empezó el problema?', 'ai am só-ri tu jíir dhat. uén did dhe próblem start ↘'], [
        ['It started this morning.', 'Empezó esta mañana.', 'it stár-ted dhis mór-ning ↘'],
        ['It started yesterday after an update.', 'Empezó ayer después de una actualización.', 'it stár-ted yés-ter-dei áf-ter an ap-déit ↘'],
        ['I do not know. It just stopped.', 'No sé. Simplemente se detuvo.', 'ai du not nou. it yast stopt ↘'],
      ]),
      step(['Please restart it and wait two minutes. Is it working now?', 'Reinícialo y espera dos minutos. ¿Funciona ahora?', 'plíiz ri-stárt it and ueit tuu mí-nits. is it uér-king nau ↗'], [
        ['Yes, it is working now. Thank you!', 'Sí, ya funciona. ¡Gracias!', 'iés, it is uér-king nau. thénk iu ↘'],
        ['No, it is still not working.', 'No, todavía no funciona.', 'nóu, it is stil not uér-king ↘'],
        ['Not yet. Can you send a technician?', 'Todavía no. ¿Pueden enviar un técnico?', 'not yet. kan iu send e tek-ní-shan ↗'],
      ]),
    ], ['Thank you for calling. Have a great day!', 'Gracias por llamar. ¡Que tengas un gran día!']),

  scene('cine', 'En el cine', '🎬', 'la persona de la boletería', ['ocio', 'musica'], 1, 'Compra dos entradas, elige asientos y pide palomitas.',
    [['ticket', 'entrada', 'tí-ket'], ['movie', 'película', 'mú-vi'], ['popcorn', 'palomitas', 'póp-korn'], ['screen', 'pantalla', 'skriin']],
    [
      step(['Hello! Which movie would you like to see?', '¡Hola! ¿Qué película quieres ver?', 'jelóu! uích mú-vi uud iu láik tu sii ↘'], [
        ['I would like two tickets for the seven pm show, please.', 'Quisiera dos entradas para la función de las siete de la tarde, por favor.', 'ai uud láik tuu tí-kets for dhe sé-ven pi-ém shou, plíiz ↘'],
        ['Two tickets for the new action movie, please.', 'Dos entradas para la nueva película de acción, por favor.', 'tuu tí-kets for dhe niu ák-shon mú-vi, plíiz ↘'],
        ['Can I have two tickets for the comedy?', '¿Me da dos entradas para la comedia?', 'kan ai jav tuu tí-kets for dhe kó-me-di ↗'],
      ]),
      step(['Sure. Where would you like to sit?', 'Claro. ¿Dónde quieres sentarte?', 'shur. uér uud iu láik tu sit ↘'], [
        ['In the middle, please.', 'En el medio, por favor.', 'in dhe mí-dl, plíiz ↘'],
        ['In the back, please.', 'Atrás, por favor.', 'in dhe bak, plíiz ↘'],
        ['Near the screen, if possible.', 'Cerca de la pantalla, si es posible.', 'nir dhe skriin, if pó-si-bl ↘'],
      ]),
      step(['That is sixteen dollars. Would you like popcorn?', 'Son dieciséis dólares. ¿Quieres palomitas?', 'dhat is six-tíin dólars. uud iu láik póp-korn ↗'], [
        ['Yes, a small popcorn, please.', 'Sí, unas palomitas pequeñas, por favor.', 'iés, e smol póp-korn, plíiz ↘'],
        ['No, thank you. Just the tickets.', 'No, gracias. Solo las entradas.', 'nóu, thénk iu. yast dhe tí-kets ↘'],
        ['Yes, and a large soda, please.', 'Sí, y una gaseosa grande, por favor.', 'iés, and e larch sóu-da, plíiz ↘'],
      ]),
    ], ['Enjoy the movie!', '¡Disfruta la película!']),

  scene('reservar', 'Reservar una mesa por teléfono', '📞', 'la persona del restaurante', ['comida', 'trabajo'], 2, 'Llama a un restaurante y reserva una mesa para cuatro personas el sábado.',
    [['reservation', 'reserva', 're-ser-véi-shon'], ['Saturday', 'sábado', 'sá-ter-dei'], ['people', 'personas', 'pí-pol'], ['evening', 'noche (temprano)', 'ív-ning']],
    [
      step(['Good evening, Bella Pizza. How can I help you?', 'Buenas noches, Bella Pizza. ¿En qué puedo ayudarte?', 'gud ívning, bé-la pít-sa. jáu kan ai jelp iu ↘'], [
        ['I would like to book a table, please.', 'Quisiera reservar una mesa, por favor.', 'ai uud láik tu buk e téibl, plíiz ↘'],
        ['Hello. Can I make a reservation?', 'Hola. ¿Puedo hacer una reserva?', 'jelóu. kan ai meik e re-ser-véi-shon ↗'],
        ['Hi. I need a table for four people.', 'Hola. Necesito una mesa para cuatro personas.', 'jái. ai niid e téibl for for pí-pol ↘'],
      ]),
      step(['Of course. For how many people, and what day?', 'Claro. ¿Para cuántas personas y qué día?', 'ov kors. for jáu mé-ni pí-pol, and uát dei ↘'], [
        ['A table for four on Saturday, please.', 'Una mesa para cuatro el sábado, por favor.', 'e téibl for for on sá-ter-dei, plíiz ↘'],
        ['Four people on Saturday night.', 'Cuatro personas el sábado en la noche.', 'for pí-pol on sá-ter-dei náit ↘'],
        ['We are four people. Saturday, please.', 'Somos cuatro personas. El sábado, por favor.', 'ui ar for pí-pol. sá-ter-dei, plíiz ↘'],
      ]),
      step(['What time would you like to come?', '¿A qué hora quieres venir?', 'uát táim uud iu láik tu kam ↘'], [
        ['At seven thirty, please.', 'A las siete y media, por favor.', 'at sé-ven thír-ti, plíiz ↘'],
        ['At eight in the evening.', 'A las ocho de la noche.', 'at éit in dhi ív-ning ↘'],
        ['At six, if you have a table.', 'A las seis, si tienen mesa.', 'at siks, if iu jav e téibl ↘'],
      ]),
    ], ['Perfect. See you on Saturday!', 'Perfecto. ¡Nos vemos el sábado!']),

  scene('emergencia', 'Llamar a emergencias', '🚨', 'la operadora de emergencias', ['salud'], 2, 'Llama a emergencias, di qué pasó y dónde estás.',
    [['emergency', 'emergencia', 'i-mér-yen-si'], ['ambulance', 'ambulancia', 'ám-biu-lans'], ['address', 'dirección', 'e-drés'], ['accident', 'accidente', 'ák-si-dent']],
    [
      step(['Emergency services. What is your emergency?', 'Servicio de emergencias. ¿Cuál es su emergencia?', 'i-mér-yen-si sér-vi-ses. uát is yor i-mér-yen-si ↘'], [
        ['There is a fire in my building.', 'Hay un incendio en mi edificio.', 'dher is e fáir in mai bíl-ding ↘'],
        ['My friend is hurt. We need an ambulance.', 'Mi amigo está herido. Necesitamos una ambulancia.', 'mai frend is jert. ui niid an ám-biu-lans ↘'],
        ['There was a car accident.', 'Hubo un accidente de auto.', 'dher uos e kar ák-si-dent ↘'],
      ]),
      step(['Where are you now? Tell me the address.', '¿Dónde está ahora? Dígame la dirección.', 'uér ar iu nau? tel mi dhi e-drés ↘'], [
        ['I am at ten Main Street.', 'Estoy en Main Street número diez.', 'ai am at ten méin strit ↘'],
        ['I am near the central park.', 'Estoy cerca del parque central.', 'ai am nir dhe sén-tral park ↘'],
        ['I am at the shopping mall.', 'Estoy en el centro comercial.', 'ai am at dhe shó-ping mol ↘'],
      ]),
      step(['Stay calm. Help is on the way. Can you tell me your name?', 'Mantén la calma. La ayuda va en camino. ¿Puedes decirme tu nombre?', 'stei kalm. jelp is on dhe uei. kan iu tel mi yor néim ↗'], [
        ['My name is [Alex]. Please hurry.', 'Me llamo [Alex]. Por favor, apúrense. (Di tu nombre.)', 'mai néim is [Álex]. plíiz jári ↘'],
        ['Yes, I am [Alex]. Thank you.', 'Sí, soy [Alex]. Gracias. (Di tu nombre.)', 'iés, ai am [Álex]. thénk iu ↘'],
        ['I am [Alex]. I am staying here.', 'Soy [Alex]. Me quedo aquí. (Di tu nombre.)', 'ai am [Álex]. ai am stéi-ing jíir ↘'],
      ]),
    ], ['Stay on the line. They will arrive in five minutes.', 'No cortes. Llegarán en cinco minutos.']),

  scene('codigo', 'Pedir ayuda con tu código', '🧑‍💻', 'un compañero de trabajo', ['tecnologia', 'trabajo'], 2, 'Pide ayuda a un compañero con un error de tu programa y agradece.',
    [['bug', 'error de programa', 'bag'], ['error message', 'mensaje de error', 'é-rer mé-sich'], ['file', 'archivo', 'fail'], ['run', 'ejecutar', 'ran']],
    [
      step(['Hey! You look worried. What is wrong?', '¡Hola! Te ves preocupado. ¿Qué pasa?', 'jei! iu luk uó-rid. uát is rong ↘'], [
        ['My program has a bug.', 'Mi programa tiene un error.', 'mai próu-gram jas e bag ↘'],
        ['I have an error in my code.', 'Tengo un error en mi código.', 'ai jav an é-rer in mai koud ↘'],
        ['My app crashes every time.', 'Mi aplicación se cierra cada vez.', 'mai ap krá-shes évri táim ↘'],
      ]),
      step(['Can you show me the error message?', '¿Puedes mostrarme el mensaje de error?', 'kan iu shou mi dhi é-rer mé-sich ↗'], [
        ['Yes, it says file not found.', 'Sí, dice que no se encontró el archivo.', 'iés, it ses fail not faund ↘'],
        ['Yes, look at the screen.', 'Sí, mira la pantalla.', 'iés, luk at dhe skriin ↘'],
        ['Sure. The error is on line ten.', 'Claro. El error está en la línea diez.', 'shur. dhi é-rer is on láin ten ↘'],
      ]),
      step(['I think the file name is wrong. Try to fix it and run it again.', 'Creo que el nombre del archivo está mal. Intenta corregirlo y ejecútalo otra vez.', 'ai think dhe fail néim is rong. trai tu fiks it and ran it e-guén ↘'], [
        ['It works now. Thank you so much!', 'Ya funciona. ¡Muchas gracias!', 'it uérks nau. thénk iu sou mach ↘'],
        ['Thanks for your help. I will try it.', 'Gracias por tu ayuda. Lo voy a intentar.', 'thénks for yor jelp. ai uil trai it ↘'],
        ['Good idea. Let me try again.', 'Buena idea. Déjame intentar otra vez.', 'gud ai-dí-a. let mi trai e-guén ↘'],
      ]),
    ], ['No problem. Call me if you need more help.', 'No hay problema. Llámame si necesitas más ayuda.']),

  scene('reunion', 'Reunión de equipo', '📊', 'tu jefe', ['trabajo', 'tecnologia'], 2, 'Cuenta qué hiciste ayer, qué harás hoy y si tienes algún problema.',
    [['yesterday', 'ayer', 'yés-ter-dei'], ['report', 'informe', 'ri-pórt'], ['feature', 'función', 'fí-cher'], ['meeting', 'reunión', 'mí-ting']],
    [
      step(['Good morning, team. What did you do yesterday?', 'Buenos días, equipo. ¿Qué hiciste ayer?', 'gud mór-ning, tiim. uát did iu du yés-ter-dei ↘'], [
        ['Yesterday I finished the report.', 'Ayer terminé el informe.', 'yés-ter-dei ai fí-nisht dhe ri-pórt ↘'],
        ['I fixed two bugs yesterday.', 'Ayer corregí dos errores.', 'ai fikst tuu bags yés-ter-dei ↘'],
        ['I worked on the new website.', 'Trabajé en el nuevo sitio web.', 'ai uérkt on dhe niu uéb-sait ↘'],
      ]),
      step(['Great. And what will you do today?', 'Muy bien. ¿Y qué harás hoy?', 'gréit. and uát uil iu du tudéi ↘'], [
        ['Today I will test the new feature.', 'Hoy probaré la nueva función.', 'tudéi ai uil test dhe niu fí-cher ↘'],
        ['I will write the documentation today.', 'Hoy escribiré la documentación.', 'ai uil rait dhe do-kiu-men-téi-shon tudéi ↘'],
        ['I will have a meeting with the client.', 'Tendré una reunión con el cliente.', 'ai uil jav e mí-ting uídh dhe klái-ent ↘'],
      ]),
      step(['Do you have any problems or questions?', '¿Tienes algún problema o pregunta?', 'du iu jav éni próblems or kuéschens ↗'], [
        ['No problems. Everything is going well.', 'Sin problemas. Todo va bien.', 'nou próblems. évri-thing is gó-ing uél ↘'],
        ['Yes, I need help with the server.', 'Sí, necesito ayuda con el servidor.', 'iés, ai niid jelp uídh dhe sér-ver ↘'],
        ['Yes, can we talk after the meeting?', 'Sí, ¿podemos hablar después de la reunión?', 'iés, kan ui tok áf-ter dhe mí-ting ↗'],
      ]),
    ], ['Thanks, everyone. Let us get to work.', 'Gracias a todos. Manos a la obra.']),

  scene('universidad', 'Hablar con tu profesor', '📚', 'tu profesor', ['estudio'], 2, 'Pide más plazo para una tarea y confirma la nueva fecha.',
    [['assignment', 'tarea, trabajo', 'e-sáin-ment'], ['homework', 'tarea para la casa', 'jóum-uerk'], ['exam', 'examen', 'ig-zám'], ['enough', 'suficiente', 'i-náf']],
    [
      step(['Hi. Come in. What do you need?', 'Hola. Pasa. ¿Qué necesitas?', 'jái. kam in. uát du iu niid ↘'], [
        ['I need more time for the assignment.', 'Necesito más tiempo para la tarea.', 'ai niid mor táim for dhi e-sáin-ment ↘'],
        ['Can I turn in my homework later?', '¿Puedo entregar mi tarea más tarde?', 'kan ai tern in mai jóum-uerk léi-ter ↗'],
        ['I am sorry. I did not finish my project.', 'Lo siento. No terminé mi proyecto.', 'ai am só-ri. ai did not fí-nish mai pró-yekt ↘'],
      ]),
      step(['I understand. Why do you need more time?', 'Entiendo. ¿Por qué necesitas más tiempo?', 'ai an-der-stánd. uái du iu niid mor táim ↘'], [
        ['I was sick last week.', 'Estuve enfermo la semana pasada.', 'ai uos sik last uiik ↘'],
        ['I had many exams this week.', 'Tuve muchos exámenes esta semana.', 'ai jad mé-ni ig-zámz dhis uiik ↘'],
        ['I had a problem with my computer.', 'Tuve un problema con mi computador.', 'ai jad e próblem uídh mai kom-piú-ter ↘'],
      ]),
      step(['Okay. You can turn it in on Friday. Is that enough time?', 'Está bien. Puedes entregarla el viernes. ¿Es suficiente tiempo?', 'oukéi. iu kan tern it in on frái-dei. is dhat i-náf táim ↗'], [
        ['Yes, that is enough. Thank you very much.', 'Sí, es suficiente. Muchas gracias.', 'iés, dhat is i-náf. thénk iu véri mach ↘'],
        ['Yes, I will turn it in on Friday.', 'Sí, la entregaré el viernes.', 'iés, ai uil tern it in on frái-dei ↘'],
        ['Perfect. I promise it will be ready.', 'Perfecto. Prometo que estará lista.', 'pér-fekt. ai pró-mis it uil bi ré-di ↘'],
      ]),
    ], ['Good. See you on Friday.', 'Bien. Nos vemos el viernes.']),

  scene('clima', 'Conversar con un vecino', '☀️', 'tu vecino', ['ocio'], 1, 'Saluda a tu vecino, habla del clima y despídete.',
    [['weather', 'clima', 'uédh-er'], ['sunny', 'soleado', 'sá-ni'], ['rain', 'lluvia', 'rein'], ['umbrella', 'paraguas', 'am-bré-la']],
    [
      step(['Good morning! How are you today?', '¡Buenos días! ¿Cómo estás hoy?', 'gud mór-ning! jáu ar iu tudéi ↘'], [
        ['I am fine, thank you. How are you?', 'Estoy bien, gracias. ¿Y tú cómo estás?', 'ai am fáin, thénk iu. jáu ar iu ↘'],
        ['I am great, thanks. It is a beautiful day.', 'Estoy muy bien, gracias. Es un día hermoso.', 'ai am gréit, thénks. it is e biú-ti-ful dei ↘'],
        ['Not bad, thank you.', 'No está mal, gracias.', 'not bad, thénk iu ↘'],
      ]),
      step(['It is sunny today, but it will rain tomorrow.', 'Hoy hay sol, pero mañana va a llover.', 'it is sá-ni tudéi, bat it uil rein tu-mó-rou ↘'], [
        ['Really? I like the rain.', '¿De verdad? Me gusta la lluvia.', 'ríli? ai láik dhe rein ↘'],
        ['I know. I need an umbrella.', 'Lo sé. Necesito un paraguas.', 'ai nou. ai niid an am-bré-la ↘'],
        ['That is too bad. I wanted to go out.', 'Qué lástima. Quería salir.', 'dhat is tuu bad. ai uán-ted tu gou aut ↘'],
      ]),
      step(['Well, I have to go. Have a nice day!', 'Bueno, me tengo que ir. ¡Que tengas un buen día!', 'uel, ai jav tu gou. jav e náis dei ↘'], [
        ['You too. See you soon!', 'Igualmente. ¡Hasta pronto!', 'iu tuu. sii iu suun ↘'],
        ['Thank you. Goodbye!', 'Gracias. ¡Adiós!', 'thénk iu. gud-bái ↘'],
        ['Have a great day. Bye!', 'Que tengas un gran día. ¡Chao!', 'jav e gréit dei. bai ↘'],
      ]),
    ], ['Bye! See you around.', '¡Chao! Nos vemos por ahí.']),

  scene('equipaje', 'Equipaje perdido', '🧳', 'la persona del mostrador', ['viajes'], 2, 'Avisa que tu maleta no llegó, descríbela y da tus datos.',
    [['luggage', 'equipaje', 'lá-gich'], ['missing', 'perdido', 'mí-sing'], ['suitcase', 'maleta', 'sút-keis'], ['tag', 'etiqueta', 'tag']],
    [
      step(['Good afternoon. How can I help you?', 'Buenas tardes. ¿En qué puedo ayudarle?', 'gud af-ter-núun. jáu kan ai jelp iu ↘'], [
        ['My suitcase did not arrive.', 'Mi maleta no llegó.', 'mai sút-keis did not e-ráiv ↘'],
        ['I cannot find my luggage.', 'No encuentro mi equipaje.', 'ai kán-not faind mai lá-gich ↘'],
        ['My bag is missing. Can you help me?', 'Mi bolso se perdió. ¿Me puede ayudar?', 'mai bag is mí-sing. kan iu jelp mi ↗'],
      ]),
      step(['I am sorry about that. What does your suitcase look like?', 'Lamento eso. ¿Cómo es tu maleta?', 'ai am só-ri e-báut dhat. uát das yor sút-keis luk láik ↘'], [
        ['It is big and black.', 'Es grande y negra.', 'it is big and blak ↘'],
        ['It is a small blue suitcase.', 'Es una maleta azul pequeña.', 'it is e smol blu sút-keis ↘'],
        ['It is red, with a yellow tag.', 'Es roja, con una etiqueta amarilla.', 'it is red, uídh e yé-lou tag ↘'],
      ]),
      step(['Please give me your phone number and your hotel address.', 'Por favor, dame tu número de teléfono y la dirección de tu hotel.', 'plíiz guiv mi yor foun nám-ber and yor jotél e-drés ↘'], [
        ['Here is my phone number and my hotel card.', 'Aquí está mi teléfono y la tarjeta de mi hotel.', 'jíir is mai foun nám-ber and mai jotél kard ↘'],
        ['Sure. I am staying at the Grand Hotel.', 'Claro. Estoy en el Grand Hotel.', 'shur. ai am stéi-ing at dhe grand jotél ↘'],
        ['Yes. Please call me when you find it.', 'Sí. Llámeme cuando la encuentre.', 'iés. plíiz kol mi uén iu faind it ↘'],
      ]),
    ], ['We will find it. We will deliver it to your hotel.', 'La encontraremos. La llevaremos a tu hotel.']),

  scene('alquiler', 'Alquilar un auto', '🚗', 'la persona de la agencia', ['viajes'], 2, 'Alquila un auto por tres días y decide sobre el seguro.',
    [['car', 'auto', 'kar'], ['insurance', 'seguro', 'in-shú-rans'], ['driver license', 'licencia de conducir', 'dráiver lái-sens'], ['sign', 'firmar', 'sain']],
    [
      step(['Welcome. What kind of car would you like?', 'Bienvenido. ¿Qué tipo de auto quieres?', 'uélkam. uát káind ov kar uud iu láik ↘'], [
        ['I would like a small car, please.', 'Quisiera un auto pequeño, por favor.', 'ai uud láik e smol kar, plíiz ↘'],
        ['A cheap car for three days, please.', 'Un auto económico por tres días, por favor.', 'e chiip kar for thrii deis, plíiz ↘'],
        ['I need an automatic car.', 'Necesito un auto automático.', 'ai niid an o-to-má-tik kar ↘'],
      ]),
      step(['Okay. It is forty dollars a day. Do you want insurance?', 'Bien. Son cuarenta dólares al día. ¿Quieres seguro?', 'oukéi. it is fór-ti dólars e dei. du iu uánt in-shú-rans ↗'], [
        ['Yes, I want full insurance, please.', 'Sí, quiero seguro completo, por favor.', 'iés, ai uánt ful in-shú-rans, plíiz ↘'],
        ['Yes, please. How much is the insurance?', 'Sí, por favor. ¿Cuánto cuesta el seguro?', 'iés, plíiz. jáu mach is dhi in-shú-rans ↘'],
        ['No, thank you. I have my own insurance.', 'No, gracias. Tengo mi propio seguro.', 'nóu, thénk iu. ai jav mai oun in-shú-rans ↘'],
      ]),
      step(['Please sign here. Do you have a driver license?', 'Firma aquí, por favor. ¿Tienes licencia de conducir?', 'plíiz sain jíir. du iu jav e dráiver lái-sens ↗'], [
        ['Yes, here is my driver license.', 'Sí, aquí está mi licencia de conducir.', 'iés, jíir is mai dráiver lái-sens ↘'],
        ['Yes, I have an international license.', 'Sí, tengo licencia internacional.', 'iés, ai jav an in-ter-ná-sho-nal lái-sens ↘'],
        ['Of course. Here you are.', 'Por supuesto. Aquí tiene.', 'ov kors. jíir iu ar ↘'],
      ]),
    ], ['Here are your keys. Drive safely!', 'Aquí están tus llaves. ¡Conduce con cuidado!']),

  scene('correo', 'En el correo', '📮', 'la persona del correo', ['ciudad'], 1, 'Envía una carta al extranjero y pregunta cuánto tarda.',
    [['letter', 'carta', 'lé-ter'], ['package', 'paquete', 'pá-kich'], ['express', 'exprés', 'iks-prés'], ['weeks', 'semanas', 'uiiks']],
    [
      step(['Next, please. What can I do for you?', 'El siguiente, por favor. ¿Qué puedo hacer por ti?', 'nekst, plíiz. uát kan ai du for iu ↘'], [
        ['I want to send this letter to Chile.', 'Quiero enviar esta carta a Chile.', 'ai uánt tu send dhis lé-ter tu Chíli ↘'],
        ['I need to send a package to Chile.', 'Necesito enviar un paquete a Chile.', 'ai niid tu send e pá-kich tu Chíli ↘'],
        ['Can I send this letter abroad?', '¿Puedo enviar esta carta al extranjero?', 'kan ai send dhis lé-ter e-bród ↗'],
      ]),
      step(['Sure. It will cost five dollars. Do you want it express?', 'Claro. Costará cinco dólares. ¿La quieres exprés?', 'shur. it uil kost faiv dólars. du iu uánt it iks-prés ↗'], [
        ['No, regular mail is fine.', 'No, el correo normal está bien.', 'nóu, ré-gu-ler meil is fáin ↘'],
        ['Yes, express, please.', 'Sí, exprés, por favor.', 'iés, iks-prés, plíiz ↘'],
        ['How long does regular mail take?', '¿Cuánto tarda el correo normal?', 'jáu long das ré-gu-ler meil teik ↘'],
      ]),
      step(['Regular mail takes about two weeks. Express takes three days.', 'El correo normal tarda unas dos semanas. El exprés, tres días.', 'ré-gu-ler meil teiks ebáut tuu uiiks. iks-prés teiks thrii deis ↘'], [
        ['Express, please. Here is the address.', 'Exprés, por favor. Aquí está la dirección.', 'iks-prés, plíiz. jíir is dhi e-drés ↘'],
        ['Regular mail is fine. Thank you.', 'El correo normal está bien. Gracias.', 'ré-gu-ler meil is fáin. thénk iu ↘'],
        ['Two weeks is okay for me.', 'Dos semanas me sirve.', 'tuu uiiks is oukéi for mi ↘'],
      ]),
    ], ['All done. Have a nice day!', 'Listo. ¡Que tengas un buen día!']),

  scene('peluqueria', 'En la peluquería', '✂️', 'el peluquero', ['ocio'], 1, 'Pide un corte de pelo corto y paga.',
    [['haircut', 'corte de pelo', 'jér-kat'], ['short', 'corto', 'short'], ['sides', 'lados', 'saids'], ['change', 'vuelto', 'chéinch']],
    [
      step(['Hi! What would you like today?', '¡Hola! ¿Qué te gustaría hoy?', 'jái! uát uud iu láik tudéi ↘'], [
        ['I would like a haircut, please.', 'Quisiera un corte de pelo, por favor.', 'ai uud láik e jér-kat, plíiz ↘'],
        ['A short haircut, please.', 'Un corte corto, por favor.', 'e short jér-kat, plíiz ↘'],
        ['Can you cut my hair short?', '¿Puede cortarme el pelo corto?', 'kan iu kat mai jer short ↗'],
      ]),
      step(['Of course. Do you want it shorter on the sides?', 'Claro. ¿Lo quieres más corto a los lados?', 'ov kors. du iu uánt it shór-ter on dhe saids ↗'], [
        ['Yes, shorter on the sides, please.', 'Sí, más corto a los lados, por favor.', 'iés, shór-ter on dhe saids, plíiz ↘'],
        ['No, only a little off the top.', 'No, solo un poco arriba.', 'nóu, ón-li e lítl of dhe top ↘'],
        ['Yes, and a little off the top.', 'Sí, y un poco arriba.', 'iés, and e lítl of dhe top ↘'],
      ]),
      step(['All done. It is fifteen dollars.', 'Listo. Son quince dólares.', 'ol dan. it is fif-tíin dólars ↘'], [
        ['It looks great. Thank you!', 'Se ve muy bien. ¡Gracias!', 'it luks gréit. thénk iu ↘'],
        ['Here you are. Keep the change.', 'Aquí tiene. Quédese con el vuelto.', 'jíir iu ar. kiip dhe chéinch ↘'],
        ['Thank you. Can I pay by card?', 'Gracias. ¿Puedo pagar con tarjeta?', 'thénk iu. kan ai péi bai kard ↗'],
      ]),
    ], ['See you next month!', '¡Nos vemos el próximo mes!']),

  scene('banco', 'En el banco', '🏦', 'la ejecutiva del banco', ['ciudad', 'trabajo'], 2, 'Abre una cuenta de ahorro, muestra tu identificación y da las gracias.',
    [['account', 'cuenta', 'e-káunt'], ['savings', 'ahorros', 'séi-vings'], ['identification', 'identificación', 'ai-den-ti-fi-kéi-shon'], ['fee', 'comisión', 'fii']],
    [
      step(['Welcome to the bank. How can I help you?', 'Bienvenido al banco. ¿En qué puedo ayudarte?', 'uélkam tu dhe bank. jáu kan ai jelp iu ↘'], [
        ['I would like to open a savings account.', 'Quisiera abrir una cuenta de ahorro.', 'ai uud láik tu óu-pen e séi-vings e-káunt ↘'],
        ['I want to open an account.', 'Quiero abrir una cuenta.', 'ai uánt tu óu-pen an e-káunt ↘'],
        ['Can I open an account here?', '¿Puedo abrir una cuenta aquí?', 'kan ai óu-pen an e-káunt jíir ↗'],
      ]),
      step(['Of course. Please show me your identification.', 'Por supuesto. Muéstreme su identificación, por favor.', 'ov kors. plíiz shou mi yor ai-den-ti-fi-kéi-shon ↘'], [
        ['Here is my passport.', 'Aquí está mi pasaporte.', 'jíir is mai pás-port ↘'],
        ['Here is my identification card.', 'Aquí está mi cédula de identidad.', 'jíir is mai ai-den-ti-fi-kéi-shon kard ↘'],
        ['Sure. Here you are.', 'Claro. Aquí tiene.', 'shur. jíir iu ar ↘'],
      ]),
      step(['Thank you. Your account is open. There is no monthly fee.', 'Gracias. Tu cuenta ya está abierta. No hay comisión mensual.', 'thénk iu. yor e-káunt is óu-pen. dher is nou mán-thli fii ↘'], [
        ['Great. Thank you for your help.', 'Muy bien. Gracias por su ayuda.', 'gréit. thénk iu for yor jelp ↘'],
        ['Perfect. Can I have a debit card?', 'Perfecto. ¿Puedo tener una tarjeta de débito?', 'pér-fekt. kan ai jav e dé-bit kard ↗'],
        ['That is good news. Thank you.', 'Qué buena noticia. Gracias.', 'dhat is gud niuz. thénk iu ↘'],
      ]),
    ], ['You are all set. Have a nice day!', 'Todo listo. ¡Que tengas un buen día!']),
];
