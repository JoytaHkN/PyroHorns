/**
 * Tercer lote de escenas de inglés (pedido del 2026-12-12: «incluye todas las escenas que puedas»). Mismas reglas que `escenas.ts`:
 * texto propio, revisado a mano; `tests/escenas.test.ts` lo revisa con reglas (a/an, entonación, concordancia, pronunciación escrita).
 */
import { scene, step } from './escenas-mas';
import type { Scene } from './escenas';

export const EXTRA_SCENES: Scene[] = [
  scene('dentista', 'En el dentista', '🦷', 'el dentista', ['salud'], 2, 'Cuéntale al dentista que te duele una muela y agenda una próxima cita.',
    [['tooth', 'diente, muela', 'tuuth'], ['pain', 'dolor', 'pein'], ['filling', 'empaste', 'fí-ling'], ['appointment', 'cita', 'e-póint-ment']],
    [
      step(['Hello. What brings you here today?', 'Hola. ¿Qué te trae por aquí hoy?', 'jelóu. uát brings iu jíir tudéi ↘'], [
        ['I have a pain in my tooth.', 'Tengo dolor en una muela.', 'ai jav e pein in mai tuuth ↘'],
        ['My tooth hurts when I eat.', 'Me duele la muela cuando como.', 'mai tuuth jerts uén ai iit ↘'],
        ['I think I have a cavity.', 'Creo que tengo una caries.', 'ai think ai jav e ká-vi-ti ↘'],
      ]),
      step(['Open your mouth, please. I see the problem. How long has it hurt?', 'Abre la boca, por favor. Veo el problema. ¿Hace cuánto te duele?', 'óu-pen yor mauth, plíiz. ai sii dhe próblem. jáu long jas it jert ↘'], [
        ['It has hurt for a week.', 'Me duele hace una semana.', 'it jas jert for e uiik ↘'],
        ['Since last Monday.', 'Desde el lunes pasado.', 'sins last mán-dei ↘'],
        ['For two days, and it hurts at night.', 'Hace dos días, y duele en la noche.', 'for tuu deis, and it jerts at náit ↘'],
      ]),
      step(['You need a small filling. Can you come back on Thursday?', 'Necesitas un empaste pequeño. ¿Puedes volver el jueves?', 'iu niid e smol fí-ling. kan iu kam bak on thérs-dei ↗'], [
        ['Yes, Thursday is fine. What time?', 'Sí, el jueves está bien. ¿A qué hora?', 'iés, thérs-dei is fáin. uát táim ↘'],
        ['Yes, I can come on Thursday.', 'Sí, puedo venir el jueves.', 'iés, ai kan kam on thérs-dei ↘'],
        ['Can we do Friday instead?', '¿Podemos hacerlo el viernes mejor?', 'kan ui du frái-dei ins-téd ↗'],
      ]),
    ], ['Good. See you then. Please brush your teeth well.', 'Bien. Nos vemos entonces. Cepíllate bien los dientes.']),

  scene('delivery', 'Pedir una pizza por teléfono', '🍕', 'la persona de la pizzería', ['comida'], 1, 'Pide una pizza por teléfono y da tu dirección.',
    [['pizza', 'pizza', 'pít-sa'], ['delivery', 'entrega a domicilio', 'di-lí-ve-ri'], ['address', 'dirección', 'e-drés'], ['large', 'grande', 'larch']],
    [
      step(['Pizza Corner, hello. What would you like to order?', 'Pizza Corner, hola. ¿Qué desea pedir?', 'pít-sa kór-ner, jelóu. uát uud iu láik tu ór-der ↘'], [
        ['I would like a large pizza, please.', 'Quisiera una pizza grande, por favor.', 'ai uud láik e larch pít-sa, plíiz ↘'],
        ['One cheese pizza, please.', 'Una pizza de queso, por favor.', 'uan chiis pít-sa, plíiz ↘'],
        ['Can I order a pepperoni pizza?', '¿Puedo pedir una pizza de pepperoni?', 'kan ai ór-der e pe-pe-ró-ni pít-sa ↗'],
      ]),
      step(['Okay. Do you want it for delivery or pickup?', 'Bien. ¿La quieres con entrega a domicilio o para retirar?', 'oukéi. du iu uánt it for di-lí-ve-ri or pík-ap ↗'], [
        ['Delivery, please.', 'A domicilio, por favor.', 'di-lí-ve-ri, plíiz ↘'],
        ['I would like delivery, please.', 'Quisiera entrega a domicilio, por favor.', 'ai uud láik di-lí-ve-ri, plíiz ↘'],
        ['Delivery, please. How long will it take?', 'A domicilio, por favor. ¿Cuánto demorará?', 'di-lí-ve-ri, plíiz. jáu long uil it teik ↘'],
      ]),
      step(['It will be thirty minutes. What is your address?', 'Demorará treinta minutos. ¿Cuál es su dirección?', 'it uil bi thír-ti mí-nits. uát is yor e-drés ↘'], [
        ['It is twenty Oak Street, apartment five.', 'Es Oak Street número veinte, departamento cinco.', 'it is tuén-ti ouk strit, e-pártment faiv ↘'],
        ['My address is ten Pine Avenue.', 'Mi dirección es Pine Avenue número diez.', 'mai e-drés is ten pain á-ve-niu ↘'],
        ['I live at fifteen Main Street.', 'Vivo en Main Street número quince.', 'ai liv at fif-tíin méin strit ↘'],
      ]),
    ], ['Thank you. Your pizza will be there soon.', 'Gracias. Su pizza llegará pronto.']),

  scene('biblioteca', 'En la biblioteca', '📖', 'la bibliotecaria', ['estudio'], 1, 'Pide un libro prestado y pregunta cuándo debes devolverlo.',
    [['library', 'biblioteca', 'lái-bre-ri'], ['borrow', 'pedir prestado', 'bó-rou'], ['return', 'devolver', 'ri-tern'], ['card', 'credencial', 'kard']],
    [
      step(['Hello. Can I help you?', 'Hola. ¿Puedo ayudarte?', 'jelóu. kan ai jelp iu ↗'], [
        ['Yes, I would like to borrow this book.', 'Sí, quisiera pedir prestado este libro.', 'iés, ai uud láik tu bó-rou dhis buk ↘'],
        ['Yes, can I borrow this book?', 'Sí, ¿puedo llevarme este libro?', 'iés, kan ai bó-rou dhis buk ↗'],
        ['Yes, I am looking for a book about history.', 'Sí, busco un libro de historia.', 'iés, ai am lúking for e buk ebáut jís-to-ri ↘'],
      ]),
      step(['Do you have a library card?', '¿Tienes una credencial de la biblioteca?', 'du iu jav e lái-bre-ri kard ↗'], [
        ['Yes, here is my card.', 'Sí, aquí está mi credencial.', 'iés, jíir is mai kard ↘'],
        ['No, I do not have one.', 'No, no tengo una.', 'nóu, ai du not jav uan ↘'],
        ['No. Can I get one today?', 'No. ¿Puedo sacar una hoy?', 'nóu. kan ai guét uan tudéi ↗'],
      ]),
      step(['You can keep the book for two weeks. Please return it by the twentieth.', 'Puedes quedarte el libro dos semanas. Devuélvelo antes del veinte.', 'iu kan kiip dhe buk for tuu uiiks. plíiz ri-tern it bai dhe tuén-ti-eth ↘'], [
        ['Thank you. What time do you close?', 'Gracias. ¿A qué hora cierran?', 'thénk iu. uát táim du iu klouz ↘'],
        ['Okay. Can I renew it online?', 'Está bien. ¿Puedo renovarlo por internet?', 'oukéi. kan ai ri-niú it on-láin ↗'],
        ['Perfect. I will return it on time.', 'Perfecto. Lo devolveré a tiempo.', 'pér-fekt. ai uil ri-tern it on táim ↘'],
      ]),
    ], ['Enjoy your book!', '¡Disfruta tu libro!']),

  scene('gasolinera', 'En la gasolinera', '⛽', 'el encargado', ['viajes', 'ciudad'], 1, 'Pide combustible, pregunta por el baño y paga.',
    [['gas', 'bencina', 'gas'], ['tank', 'estanque', 'tank'], ['restroom', 'baño', 'rést-rum'], ['change', 'vuelto', 'chéinch']],
    [
      step(['Hi! How much gas do you need?', '¡Hola! ¿Cuánta bencina necesitas?', 'jái! jáu mach gas du iu niid ↘'], [
        ['Fill the tank, please.', 'Llene el estanque, por favor.', 'fil dhe tank, plíiz ↘'],
        ['Twenty dollars, please.', 'Veinte dólares, por favor.', 'tuén-ti dólars, plíiz ↘'],
        ['Can you fill it up, please?', '¿Puede llenarlo, por favor?', 'kan iu fil it ap, plíiz ↗'],
      ]),
      step(['Sure. It will take a minute. Do you need anything else?', 'Claro. Tomará un minuto. ¿Necesitas algo más?', 'shur. it uil teik e mí-nit. du iu niid énithing els ↗'], [
        ['Yes, where is the restroom?', 'Sí, ¿dónde está el baño?', 'iés, uér is dhe rést-rum ↘'],
        ['Yes, do you have water?', 'Sí, ¿tienen agua?', 'iés, du iu jav uó-ter ↗'],
        ['No, thank you. Just the gas.', 'No, gracias. Solo la bencina.', 'nóu, thénk iu. yast dhe gas ↘'],
      ]),
      step(['That is forty dollars. How do you want to pay?', 'Son cuarenta dólares. ¿Cómo quieres pagar?', 'dhat is fór-ti dólars. jáu du iu uánt tu péi ↘'], [
        ['I will pay with cash.', 'Pagaré en efectivo.', 'ai uil péi uídh kash ↘'],
        ['By card, please.', 'Con tarjeta, por favor.', 'bai kard, plíiz ↘'],
        ['Here you are. Keep the change.', 'Aquí tiene. Quédese con el vuelto.', 'jíir iu ar. kiip dhe chéinch ↘'],
      ]),
    ], ['Thank you. Drive safely!', 'Gracias. ¡Maneje con cuidado!']),

  scene('invitar', 'Invitar a un amigo', '🎟️', 'tu amigo', ['ocio', 'musica'], 1, 'Invita a un amigo a un concierto y acuerda hora y lugar.',
    [['weekend', 'fin de semana', 'uík-end'], ['tickets', 'entradas', 'tí-kets'], ['meet', 'encontrarse', 'miit'], ['entrance', 'entrada', 'én-trans']],
    [
      step(['Hey! What are you doing this weekend?', '¡Hola! ¿Qué haces este fin de semana?', 'jei! uát ar iu dú-ing dhis uík-end ↘'], [
        ['I am going to a concert. Do you want to come?', 'Voy a un concierto. ¿Quieres venir?', 'ai am gó-ing tu e kón-sert. du iu uánt tu kam ↗'],
        ['Nothing special. Do you want to see a concert?', 'Nada especial. ¿Quieres ir a un concierto?', 'náthing spé-shal. du iu uánt tu sii e kón-sert ↗'],
        ['I have two tickets for a concert. Can you come?', 'Tengo dos entradas para un concierto. ¿Puedes venir?', 'ai jav tuu tí-kets for e kón-sert. kan iu kam ↗'],
      ]),
      step(['That sounds fun! What time does it start?', '¡Suena divertido! ¿A qué hora empieza?', 'dhat saunds fan! uát táim das it start ↘'], [
        ['It starts at eight.', 'Empieza a las ocho.', 'it starts at éit ↘'],
        ['At eight in the evening, downtown.', 'A las ocho de la noche, en el centro.', 'at éit in dhi ív-ning, daun-táun ↘'],
        ['The concert starts at seven thirty.', 'El concierto empieza a las siete y media.', 'dhe kón-sert starts at sé-ven thír-ti ↘'],
      ]),
      step(['Great! Where should we meet?', '¡Genial! ¿Dónde nos juntamos?', 'gréit! uér shud ui miit ↘'], [
        ['Let us meet at the main entrance.', 'Juntémonos en la entrada principal.', 'let as miit at dhe méin én-trans ↘'],
        ['Let us meet at the subway station.', 'Juntémonos en la estación del metro.', 'let as miit at dhe sáb-uei stéi-shon ↘'],
        ['I can pick you up at seven.', 'Puedo pasar a buscarte a las siete.', 'ai kan pik iu ap at sé-ven ↘'],
      ]),
    ], ['Awesome. It is a plan!', 'Genial. ¡Quedamos así!']),

  scene('vuelos', 'Reservar un vuelo', '🛫', 'la agente de viajes', ['viajes'], 2, 'Reserva un vuelo de ida y vuelta para la próxima semana.',
    [['flight', 'vuelo', 'flait'], ['round trip', 'ida y vuelta', 'raund trip'], ['expensive', 'caro', 'iks-pén-siv'], ['cheaper', 'más barato', 'chí-per']],
    [
      step(['Good morning. Where would you like to fly?', 'Buenos días. ¿A dónde quieres volar?', 'gud mór-ning. uér uud iu láik tu flai ↘'], [
        ['I would like to fly to Miami.', 'Quisiera volar a Miami.', 'ai uud láik tu flai tu Maiámi ↘'],
        ['A flight to Miami, please.', 'Un vuelo a Miami, por favor.', 'e flait tu Maiámi, plíiz ↘'],
        ['I need a round trip to Miami.', 'Necesito un pasaje de ida y vuelta a Miami.', 'ai niid e raund trip tu Maiámi ↘'],
      ]),
      step(['When do you want to leave?', '¿Cuándo quieres salir?', 'uén du iu uánt tu liiv ↘'], [
        ['Next Monday, and return on Friday.', 'El próximo lunes, y volver el viernes.', 'nekst mán-dei, and ri-tern on frái-dei ↘'],
        ['Next week, for five days.', 'La próxima semana, por cinco días.', 'nekst uiik, for faiv deis ↘'],
        ['I want to leave on Tuesday.', 'Quiero salir el martes.', 'ai uánt tu liiv on tiús-dei ↘'],
      ]),
      step(['I have a flight at nine in the morning. It costs six hundred dollars. Do you want it?', 'Tengo un vuelo a las nueve de la mañana. Cuesta seiscientos dólares. ¿Lo quieres?', 'ai jav e flait at náin in dhe mór-ning. it kosts siks jan-dred dólars. du iu uánt it ↗'], [
        ['Yes, I will take it.', 'Sí, lo tomo.', 'iés, ai uil teik it ↘'],
        ['That is expensive. Do you have a cheaper flight?', 'Es caro. ¿Tiene un vuelo más barato?', 'dhat is iks-pén-siv. du iu jav e chí-per flait ↗'],
        ['Yes, please book it for me.', 'Sí, resérvelo por favor.', 'iés, plíiz buk it for mi ↘'],
      ]),
    ], ['Done. I will send you the tickets by email.', 'Listo. Le enviaré los pasajes por correo.']),

  scene('lavanderia', 'En la lavandería', '🧺', 'la encargada', ['ciudad'], 1, 'Deja ropa para lavar y pregunta cuándo estará lista.',
    [['laundry', 'lavandería, ropa sucia', 'lón-dri'], ['wash', 'lavar', 'uosh'], ['shirts', 'camisas', 'sherts'], ['ready', 'lista', 'ré-di']],
    [
      step(['Hello. How can I help you?', 'Hola. ¿En qué puedo ayudarte?', 'jelóu. jáu kan ai jelp iu ↘'], [
        ['I would like to wash these clothes.', 'Quisiera lavar esta ropa.', 'ai uud láik tu uosh dhiis klouz ↘'],
        ['I need to wash five shirts.', 'Necesito lavar cinco camisas.', 'ai niid tu uosh faiv sherts ↘'],
        ['Can you wash and iron these shirts?', '¿Puede lavar y planchar estas camisas?', 'kan iu uosh and ái-ern dhiis sherts ↗'],
      ]),
      step(['Of course. Do you have any stains on them?', 'Claro. ¿Tienen alguna mancha?', 'ov kors. du iu jav éni steins on dhem ↗'], [
        ['Yes, there is a stain on this one.', 'Sí, hay una mancha en esta.', 'iés, dher is e stein on dhis uan ↘'],
        ['No, there are no stains.', 'No, no hay manchas.', 'nóu, dher ar nou steins ↘'],
        ['Yes, coffee on the white shirt.', 'Sí, café en la camisa blanca.', 'iés, kó-fi on dhe uáit shert ↘'],
      ]),
      step(['It will be ready on Wednesday. It is twelve dollars.', 'Estará lista el miércoles. Son doce dólares.', 'it uil bi ré-di on uénz-dei. it is tuelv dólars ↘'], [
        ['Wednesday is fine. Thank you.', 'El miércoles está bien. Gracias.', 'uénz-dei is fáin. thénk iu ↘'],
        ['Can I pick it up on Tuesday?', '¿Puedo retirarla el martes?', 'kan ai pik it ap on tiús-dei ↗'],
        ['What time do you open?', '¿A qué hora abren?', 'uát táim du iu óu-pen ↘'],
      ]),
    ], ['See you on Wednesday!', '¡Hasta el miércoles!']),

  scene('celulares', 'Comprar un teléfono', '📱', 'el vendedor', ['tecnologia', 'compras'], 2, 'Compra un teléfono nuevo: pregunta por la cámara, la batería y el precio.',
    [['camera', 'cámara', 'ká-me-ra'], ['battery', 'batería', 'bá-te-ri'], ['storage', 'almacenamiento', 'stó-rich'], ['warranty', 'garantía', 'uó-ran-ti']],
    [
      step(['Welcome! Are you looking for a new phone?', '¡Bienvenido! ¿Buscas un teléfono nuevo?', 'uélkam! ar iu lúking for e niu foun ↗'], [
        ['Yes, I need a phone with a good camera.', 'Sí, necesito un teléfono con buena cámara.', 'iés, ai niid e foun uídh e gud ká-me-ra ↘'],
        ['Yes, I want a phone with a long battery life.', 'Sí, quiero un teléfono con batería de larga duración.', 'iés, ai uánt e foun uídh e long bá-te-ri laif ↘'],
        ['Yes, do you have a cheap phone?', 'Sí, ¿tiene algún teléfono económico?', 'iés, du iu jav e chiip foun ↗'],
      ]),
      step(['This one has a great camera and a big battery.', 'Este tiene una gran cámara y una batería grande.', 'dhis uan jas e gréit ká-me-ra and e big bá-te-ri ↘'], [
        ['How much storage does it have?', '¿Cuánto almacenamiento tiene?', 'jáu mach stó-rich das it jav ↘'],
        ['How long does the battery last?', '¿Cuánto dura la batería?', 'jáu long das dhe bá-te-ri last ↘'],
        ['Can I see it, please?', '¿Puedo verlo, por favor?', 'kan ai sii it, plíiz ↗'],
      ]),
      step(['It is four hundred dollars. It comes with a one year warranty.', 'Cuesta cuatrocientos dólares. Viene con un año de garantía.', 'it is for jan-dred dólars. it kams uídh e uan yir uó-ran-ti ↘'], [
        ['That is a good price. I will buy it.', 'Es un buen precio. Lo voy a comprar.', 'dhat is e gud práis. ai uil bai it ↘'],
        ['That is too expensive for me.', 'Es muy caro para mí.', 'dhat is tuu iks-pén-siv for mi ↘'],
        ['Can I pay in three installments?', '¿Puedo pagar en tres cuotas?', 'kan ai péi in thrii ins-tól-ments ↗'],
      ]),
    ], ['Thank you for choosing us!', '¡Gracias por elegirnos!']),

  scene('museo', 'En el museo', '🏛️', 'la persona de la entrada', ['viajes', 'ocio'], 2, 'Compra entradas para el museo y pregunta por la visita guiada.',
    [['museum', 'museo', 'miu-zí-em'], ['guided tour', 'visita guiada', 'gái-ded tur'], ['student', 'estudiante', 'stiú-dent'], ['photos', 'fotos', 'fóu-tous']],
    [
      step(['Welcome to the museum. How many tickets do you need?', 'Bienvenido al museo. ¿Cuántas entradas necesitas?', 'uélkam tu dhe miu-zí-em. jáu mé-ni tí-kets du iu niid ↘'], [
        ['Two tickets, please.', 'Dos entradas, por favor.', 'tuu tí-kets, plíiz ↘'],
        ['I need one ticket for an adult.', 'Necesito una entrada de adulto.', 'ai niid uan tí-ket for an e-dalt ↘'],
        ['One student ticket, please.', 'Una entrada de estudiante, por favor.', 'uan stiú-dent tí-ket, plíiz ↘'],
      ]),
      step(['That is twenty dollars. Would you like a guided tour?', 'Son veinte dólares. ¿Quieres una visita guiada?', 'dhat is tuén-ti dólars. uud iu láik e gái-ded tur ↗'], [
        ['Yes, what time is the tour?', 'Sí, ¿a qué hora es la visita?', 'iés, uát táim is dhe tur ↘'],
        ['Yes, how long is the tour?', 'Sí, ¿cuánto dura la visita?', 'iés, jáu long is dhe tur ↘'],
        ['No, thank you. I prefer to walk alone.', 'No, gracias. Prefiero caminar solo.', 'nóu, thénk iu. ai pri-fér tu uok e-lóun ↘'],
      ]),
      step(['The tour starts at eleven. Please wait near the main hall.', 'La visita empieza a las once. Espera cerca del salón principal.', 'dhe tur starts at i-lé-ven. plíiz ueit nir dhe méin jol ↘'], [
        ['Thank you. Where is the main hall?', 'Gracias. ¿Dónde está el salón principal?', 'thénk iu. uér is dhe méin jol ↘'],
        ['Great. Can I take photos inside?', 'Muy bien. ¿Puedo sacar fotos adentro?', 'gréit. kan ai teik fóu-tous in-sáid ↗'],
        ['Perfect. I will wait there.', 'Perfecto. Esperaré ahí.', 'pér-fekt. ai uil ueit dher ↘'],
      ]),
    ], ['Enjoy the tour!', '¡Disfruta la visita!']),

  scene('depto', 'Arrendar un departamento', '🏠', 'el corredor de propiedades', ['ciudad'], 2, 'Pregunta por un departamento en arriendo: dormitorios, precio y visita.',
    [['apartment', 'departamento', 'e-pártment'], ['rent', 'arriendo', 'rent'], ['bedroom', 'dormitorio', 'béd-rum'], ['deposit', 'garantía', 'di-pó-sit']],
    [
      step(['Hello. Are you interested in the apartment?', 'Hola. ¿Te interesa el departamento?', 'jelóu. ar iu ín-tres-ted in dhi e-pártment ↗'], [
        ['Yes, how many bedrooms does it have?', 'Sí, ¿cuántos dormitorios tiene?', 'iés, jáu mé-ni béd-rums das it jav ↘'],
        ['Yes, how much is the rent?', 'Sí, ¿cuánto es el arriendo?', 'iés, jáu mach is dhe rent ↘'],
        ['Yes, I would like to see it.', 'Sí, quisiera verlo.', 'iés, ai uud láik tu sii it ↘'],
      ]),
      step(['It has two bedrooms. The rent is eight hundred dollars a month.', 'Tiene dos dormitorios. El arriendo es de ochocientos dólares al mes.', 'it jas tuu béd-rums. dhe rent is éit jan-dred dólars e manth ↘'], [
        ['That is fine. Is there a deposit?', 'Está bien. ¿Hay que dejar garantía?', 'dhat is fáin. is dher e di-pó-sit ↗'],
        ['That is a little expensive.', 'Es un poco caro.', 'dhat is e lítl iks-pén-siv ↘'],
        ['Are pets allowed?', '¿Se permiten mascotas?', 'ar pets e-láud ↗'],
      ]),
      step(['You can visit it tomorrow at five. Does that work for you?', 'Puedes visitarlo mañana a las cinco. ¿Te sirve?', 'iu kan ví-sit it tu-mó-rou at faiv. das dhat uérk for iu ↗'], [
        ['Yes, tomorrow at five is perfect.', 'Sí, mañana a las cinco es perfecto.', 'iés, tu-mó-rou at faiv is pér-fekt ↘'],
        ['Yes, I will be there.', 'Sí, ahí estaré.', 'iés, ai uil bi dher ↘'],
        ['Can we do six instead?', '¿Podemos hacerlo a las seis mejor?', 'kan ui du siks ins-téd ↗'],
      ]),
    ], ['Great. See you tomorrow.', 'Muy bien. Nos vemos mañana.']),

  scene('feria', 'En la feria', '🍎', 'el vendedor de fruta', ['comida', 'compras'], 1, 'Compra fruta en la feria: pregunta el precio y pide un mejor precio.',
    [['apples', 'manzanas', 'á-pols'], ['kilo', 'kilo', 'kí-lou'], ['fresh', 'fresco', 'fresh'], ['deal', 'trato', 'diil']],
    [
      step(['Fresh fruit! What would you like?', '¡Fruta fresca! ¿Qué te gustaría?', 'fresh frut! uát uud iu láik ↘'], [
        ['I would like some apples, please.', 'Quisiera unas manzanas, por favor.', 'ai uud láik sam á-pols, plíiz ↘'],
        ['How much are the apples?', '¿Cuánto cuestan las manzanas?', 'jáu mach ar dhi á-pols ↘'],
        ['Are the strawberries fresh?', '¿Están frescas las frutillas?', 'ar dhe stró-be-ris fresh ↗'],
      ]),
      step(['The apples are three dollars a kilo.', 'Las manzanas cuestan tres dólares el kilo.', 'dhi á-pols ar thrii dólars e kí-lou ↘'], [
        ['I will take two kilos, please.', 'Llevaré dos kilos, por favor.', 'ai uil teik tuu kí-lous, plíiz ↘'],
        ['Can I have one kilo?', '¿Me da un kilo?', 'kan ai jav uan kí-lou ↗'],
        ['That is a little expensive. Can you make it cheaper?', 'Es un poco caro. ¿Puede dejarlo más barato?', 'dhat is e lítl iks-pén-siv. kan iu meik it chí-per ↗'],
      ]),
      step(['Okay, for you, five dollars for two kilos. Is that good?', 'Está bien, para ti, cinco dólares los dos kilos. ¿Te parece bien?', 'oukéi, for iu, faiv dólars for tuu kí-lous. is dhat gud ↗'], [
        ['Yes, that is a good deal. Thank you!', 'Sí, es un buen trato. ¡Gracias!', 'iés, dhat is e gud diil. thénk iu ↘'],
        ['Perfect. Here is the money.', 'Perfecto. Aquí está el dinero.', 'pér-fekt. jíir is dhe má-ni ↘'],
        ['Deal. I will take them.', 'Trato hecho. Me los llevo.', 'diil. ai uil teik dhem ↘'],
      ]),
    ], ['Thank you! Come back soon.', '¡Gracias! Vuelve pronto.']),

  scene('futbol', 'Unirte a un partido de fútbol', '⚽', 'un jugador del equipo', ['deporte'], 1, 'Pide unirte a un partido, di en qué posición juegas y acuerda la hora.',
    [['team', 'equipo', 'tiim'], ['defender', 'defensa', 'di-fén-der'], ['goalkeeper', 'arquero', 'gól-kii-per'], ['field', 'cancha', 'fiild']],
    [
      step(['Hey! Do you want to play with us?', '¡Hola! ¿Quieres jugar con nosotros?', 'jei! du iu uánt tu plei uídh as ↗'], [
        ['Yes, I would love to play.', 'Sí, me encantaría jugar.', 'iés, ai uud lav tu plei ↘'],
        ['Sure! Can I join your team?', '¡Claro! ¿Puedo unirme a tu equipo?', 'shur! kan ai yoin yor tiim ↗'],
        ['Yes, thank you. I like soccer.', 'Sí, gracias. Me gusta el fútbol.', 'iés, thénk iu. ai láik só-ker ↘'],
      ]),
      step(['Great! What position do you play?', '¡Genial! ¿En qué posición juegas?', 'gréit! uát po-sí-shon du iu plei ↘'], [
        ['I play defender.', 'Juego de defensa.', 'ai plei di-fén-der ↘'],
        ['I am a goalkeeper.', 'Soy arquero.', 'ai am e gól-kii-per ↘'],
        ['I like to play in the middle.', 'Me gusta jugar en el medio.', 'ai láik tu plei in dhe mí-dl ↘'],
      ]),
      step(['We play every Saturday at ten. Can you come this week?', 'Jugamos todos los sábados a las diez. ¿Puedes venir esta semana?', 'ui plei évri sá-ter-dei at ten. kan iu kam dhis uiik ↗'], [
        ['Yes, I will be there at ten.', 'Sí, estaré ahí a las diez.', 'iés, ai uil bi dher at ten ↘'],
        ['Yes, where is the field?', 'Sí, ¿dónde está la cancha?', 'iés, uér is dhe fiild ↘'],
        ['Yes. Should I bring anything?', 'Sí. ¿Debo llevar algo?', 'iés. shud ai bring énithing ↗'],
      ]),
    ], ['Perfect. Welcome to the team!', 'Perfecto. ¡Bienvenido al equipo!']),

  scene('billetera', 'Billetera perdida', '🪪', 'el carabinero de turno', ['ciudad'], 2, 'Avisa que perdiste tu billetera y describe qué llevaba.',
    [['wallet', 'billetera', 'uó-let'], ['lost', 'perdí', 'lost'], ['report', 'informe, denuncia', 'ri-pórt'], ['cash', 'efectivo', 'kash']],
    [
      step(['Good evening. How can I help you?', 'Buenas noches. ¿En qué puedo ayudarle?', 'gud ív-ning. jáu kan ai jelp iu ↘'], [
        ['I lost my wallet.', 'Perdí mi billetera.', 'ai lost mai uó-let ↘'],
        ['Someone took my wallet.', 'Alguien me sacó la billetera.', 'sam-uan tuk mai uó-let ↘'],
        ['I think I lost my wallet on the bus.', 'Creo que perdí mi billetera en el bus.', 'ai think ai lost mai uó-let on dhe bas ↘'],
      ]),
      step(['I am sorry. When and where did it happen?', 'Lo siento. ¿Cuándo y dónde ocurrió?', 'ai am só-ri. uén and uér did it já-pen ↘'], [
        ['It happened an hour ago, near the park.', 'Pasó hace una hora, cerca del parque.', 'it já-pend an auer e-gó, nir dhe park ↘'],
        ['This morning, at the train station.', 'Esta mañana, en la estación de trenes.', 'dhis mór-ning, at dhe trein stéi-shon ↘'],
        ['Yesterday, at the shopping mall.', 'Ayer, en el centro comercial.', 'yés-ter-dei, at dhe shó-ping mol ↘'],
      ]),
      step(['What was in the wallet?', '¿Qué había en la billetera?', 'uát uos in dhe uó-let ↘'], [
        ['My identification card and some money.', 'Mi cédula de identidad y algo de dinero.', 'mai ai-den-ti-fi-kéi-shon kard and sam má-ni ↘'],
        ['My credit card and my driver license.', 'Mi tarjeta de crédito y mi licencia de conducir.', 'mai kré-dit kard and mai dráiver lái-sens ↘'],
        ['Two cards, some cash, and a photo.', 'Dos tarjetas, algo de efectivo y una foto.', 'tuu kards, sam kash, and e fóu-tou ↘'],
      ]),
    ], ['Please fill out this report. We will call you if we find it.', 'Por favor, llena este informe. Te llamaremos si la encontramos.']),

  scene('llamada', 'Llamada de trabajo', '☎️', 'la recepcionista de la empresa', ['trabajo'], 2, 'Llama a una empresa, pide hablar con una persona y deja un mensaje.',
    [['manager', 'gerente', 'má-ne-yer'], ['message', 'mensaje', 'mé-sich'], ['busy', 'ocupado', 'bí-si'], ['call back', 'devolver la llamada', 'kol bak']],
    [
      step(['Good morning, Tech Solutions. How can I help you?', 'Buenos días, Tech Solutions. ¿En qué puedo ayudarle?', 'gud mór-ning, tek so-liú-shons. jáu kan ai jelp iu ↘'], [
        ['Good morning. May I speak with the manager?', 'Buenos días. ¿Puedo hablar con el gerente?', 'gud mór-ning. mei ai spiik uídh dhe má-ne-yer ↗'],
        ['Hello. I would like to speak with sales.', 'Hola. Quisiera hablar con ventas.', 'jelóu. ai uud láik tu spiik uídh seils ↘'],
        ['Hi. Can you connect me to support?', 'Hola. ¿Puede comunicarme con soporte?', 'jái. kan iu ko-nékt mi tu sa-pórt ↗'],
      ]),
      step(['I am sorry, that person is busy. Would you like to leave a message?', 'Lo siento, esa persona está ocupada. ¿Quiere dejar un mensaje?', 'ai am só-ri, dhat pér-son is bí-si. uud iu láik tu liiv e mé-sich ↗'], [
        ['Yes, please. Tell them [Alex] called.', 'Sí, por favor. Dígale que llamó [Alex]. (Di tu nombre.)', 'iés, plíiz. tel dhem [Álex] kold ↘'],
        ['Yes. Please ask them to call me back.', 'Sí. Por favor, pídale que me llame.', 'iés. plíiz ask dhem tu kol mi bak ↘'],
        ['No, thank you. I will call back later.', 'No, gracias. Llamaré más tarde.', 'nóu, thénk iu. ai uil kol bak léi-ter ↘'],
      ]),
      step(['Okay. Can I have your phone number, please?', 'Bien. ¿Me da su número de teléfono, por favor?', 'oukéi. kan ai jav yor foun nám-ber, plíiz ↗'], [
        ['Yes, my number is on your screen.', 'Sí, mi número aparece en su pantalla.', 'iés, mai nám-ber is on yor skriin ↘'],
        ['Sure. I will send it by email.', 'Claro. Se lo enviaré por correo.', 'shur. ai uil send it bai í-meil ↘'],
        ['Of course. Please write it down.', 'Por supuesto. Por favor, anótelo.', 'ov kors. plíiz rait it daun ↘'],
      ]),
    ], ['Thank you. Have a nice day.', 'Gracias. Que tenga un buen día.']),
];
