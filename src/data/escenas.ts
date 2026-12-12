/**
 * Escenas de inglés (pedido del 2026-12-11, método «escuchar y luego hablar», Krashen): una conversación guiada con una misión.
 * Todo el texto es propio y está revisado a mano (gramática, conjugación y entonación); no lo escribe un modelo, así que no puede
 * traer errores nuevos. `tests/escenas.test.ts` comprueba lo que se puede comprobar con reglas (a/an, entonación, palabras de la
 * pronunciación escrita, mayúsculas y puntuación).
 *
 * Pronunciación escrita en letras del español de Chile, como en `idiomas.ts`: tilde en la sílaba fuerte, «dh» y «th» con la lengua
 * entre los dientes. La flecha final es la entonación: ↗ sube (preguntas de sí o no), ↘ baja (afirmaciones y preguntas con what,
 * where, how…). Una palabra entre [corchetes] es libre (tu nombre): se muestra pero no se exige al calificar.
 */
import { EXTRA_SCENES } from './escenas-extra';
import { MORE_SCENES } from './escenas-mas';

export type Topic = 'tecnologia' | 'musica' | 'viajes' | 'comida' | 'deporte' | 'trabajo' | 'salud' | 'compras' | 'ciudad' | 'ocio' | 'estudio';

export const TOPICS: { id: Topic; label: string; emoji: string }[] = [
  { id: 'tecnologia', label: 'Tecnología', emoji: '💻' },
  { id: 'musica', label: 'Música', emoji: '🎵' },
  { id: 'viajes', label: 'Viajes', emoji: '✈️' },
  { id: 'comida', label: 'Comida', emoji: '🍰' },
  { id: 'deporte', label: 'Deporte', emoji: '💪' },
  { id: 'trabajo', label: 'Trabajo', emoji: '💼' },
  { id: 'salud', label: 'Salud', emoji: '🩺' },
  { id: 'compras', label: 'Compras', emoji: '🛍️' },
  { id: 'ciudad', label: 'Ciudad', emoji: '🏙️' },
  { id: 'ocio', label: 'Ocio', emoji: '🎬' },
  { id: 'estudio', label: 'Estudio', emoji: '📚' },
];

export interface Line {
  text: string;
  es: string;
  /** Pronunciación escrita y, al final, la flecha de entonación. */
  say: string;
}

export interface Step {
  /** Lo que dice el personaje. */
  npc: Line;
  /** Respuestas buenas: las dos primeras son las «sugerencias». */
  answers: Line[];
}

export interface Scene {
  id: string;
  title: string;
  emoji: string;
  /** Quién habla (para el aviso de la escena). */
  who: string;
  topics: Topic[];
  /** 1 = el más fácil. */
  level: 1 | 2;
  /** Lo que tienes que lograr, en español. */
  mission: string;
  /** Palabras que conviene ver antes de entrar. */
  words: { en: string; es: string; say: string }[];
  steps: Step[];
  /** Lo que dice el personaje al terminar. */
  closing: { text: string; es: string };
}

const CORE_SCENES: Scene[] = [
  {
    id: 'cafe',
    title: 'En un café',
    emoji: '☕',
    who: 'la persona que atiende',
    topics: ['comida', 'viajes'],
    level: 1,
    mission: 'Pide un café con leche y un trozo de pastel, y paga con tarjeta.',
    words: [
      { en: 'latte', es: 'café con leche', say: 'látei' },
      { en: 'slice', es: 'trozo, porción', say: 'sláis' },
      { en: 'cake', es: 'pastel', say: 'kéik' },
      { en: 'card', es: 'tarjeta', say: 'kard' },
    ],
    steps: [
      {
        npc: { text: 'Hi! What can I get you today?', es: '¡Hola! ¿Qué te sirvo hoy?', say: 'jái! uát kan ai guét iu tudéi ↘' },
        answers: [
          { text: 'I would like a latte, please.', es: 'Quisiera un café con leche, por favor.', say: 'ai uud láik e látei, plíiz ↘' },
          { text: 'Could I have a latte, please?', es: '¿Me podría dar un café con leche, por favor?', say: 'kud ai jav e látei, plíiz ↗' },
          { text: 'Can I get a latte, please?', es: '¿Me das un café con leche, por favor?', say: 'kan ai guét e látei, plíiz ↗' },
        ],
      },
      {
        npc: { text: 'Sure. Would you like anything to eat?', es: 'Claro. ¿Quieres algo para comer?', say: 'shur. uud iu láik énithing tu iit ↗' },
        answers: [
          { text: 'Yes, I would like a slice of cake.', es: 'Sí, quisiera un trozo de pastel.', say: 'iés, ai uud láik e sláis ov kéik ↘' },
          { text: 'Yes, a slice of cake, please.', es: 'Sí, un trozo de pastel, por favor.', say: 'iés, e sláis ov kéik, plíiz ↘' },
          { text: 'Yes, I would like some cake, please.', es: 'Sí, quisiera un poco de pastel, por favor.', say: 'iés, ai uud láik sam kéik, plíiz ↘' },
        ],
      },
      {
        npc: { text: 'That is eight dollars. How would you like to pay?', es: 'Son ocho dólares. ¿Cómo quieres pagar?', say: 'dhat is éit dólars. jáu uud iu láik tu péi ↘' },
        answers: [
          { text: 'I will pay by card, please.', es: 'Pagaré con tarjeta, por favor.', say: 'ai uil péi bai kard, plíiz ↘' },
          { text: 'Can I pay by card?', es: '¿Puedo pagar con tarjeta?', say: 'kan ai péi bai kard ↗' },
          { text: 'By card, please.', es: 'Con tarjeta, por favor.', say: 'bai kard, plíiz ↘' },
        ],
      },
    ],
    closing: { text: 'Perfect. Here is your latte and your cake. Enjoy!', es: 'Perfecto. Aquí tienes tu café con leche y tu pastel. ¡Que lo disfrutes!' },
  },
  {
    id: 'trabajo',
    title: 'Entrevista de trabajo',
    emoji: '💼',
    who: 'la persona que te entrevista',
    topics: ['trabajo', 'tecnologia'],
    level: 2,
    mission: 'Preséntate, di por qué quieres el trabajo y haz una pregunta al final.',
    words: [
      { en: 'job', es: 'trabajo, empleo', say: 'yob' },
      { en: 'team', es: 'equipo', say: 'tiim' },
      { en: 'experience', es: 'experiencia', say: 'iks-pí-ri-ens' },
      { en: 'next step', es: 'siguiente paso', say: 'nekst step' },
    ],
    steps: [
      {
        npc: { text: 'Good morning. Can you tell me about yourself?', es: 'Buenos días. ¿Puedes contarme sobre ti?', say: 'gud mórning. kan iu tel mi ebáut yorsélf ↗' },
        answers: [
          { text: 'I am a student and I like computers.', es: 'Soy estudiante y me gustan los computadores.', say: 'ai am e stiúdent and ai láik kompiúters ↘' },
          { text: 'I am a developer and I love technology.', es: 'Soy desarrollador y me encanta la tecnología.', say: 'ai am e divélo-per and ai lav tek-nólo-yi ↘' },
          { text: 'I have two years of experience with computers.', es: 'Tengo dos años de experiencia con computadores.', say: 'ai jav tu yirs ov iks-pí-ri-ens uídh kompiúters ↘' },
        ],
      },
      {
        npc: { text: 'Why do you want this job?', es: '¿Por qué quieres este trabajo?', say: 'uái du iu uánt dhis yob ↘' },
        answers: [
          { text: 'I want this job because I like to learn.', es: 'Quiero este trabajo porque me gusta aprender.', say: 'ai uánt dhis yob bikós ai láik tu lérn ↘' },
          { text: 'I want this job because I love working in a team.', es: 'Quiero este trabajo porque me encanta trabajar en equipo.', say: 'ai uánt dhis yob bikós ai lav uérking in e tiim ↘' },
          { text: 'This company has great projects, and I want to grow.', es: 'Esta empresa tiene grandes proyectos y quiero crecer.', say: 'dhis kám-pa-ni jas gréit pró-yekts, and ai uánt tu gróu ↘' },
        ],
      },
      {
        npc: { text: 'Do you have any questions for me?', es: '¿Tienes alguna pregunta para mí?', say: 'du iu jav éni kuéschens for mi ↗' },
        answers: [
          { text: 'Yes, what is the next step?', es: 'Sí, ¿cuál es el siguiente paso?', say: 'iés, uát is dhe nekst step ↘' },
          { text: 'Yes, when can I start?', es: 'Sí, ¿cuándo puedo empezar?', say: 'iés, uén kan ai start ↘' },
          { text: 'No, thank you. I have everything I need.', es: 'No, gracias. Tengo todo lo que necesito.', say: 'nóu, thénk iu. ai jav évri-thing ai niid ↘' },
        ],
      },
    ],
    closing: { text: 'Thank you for your time. We will call you soon.', es: 'Gracias por tu tiempo. Te llamaremos pronto.' },
  },
  {
    id: 'aeropuerto',
    title: 'En el aeropuerto',
    emoji: '✈️',
    who: 'la persona del check-in',
    topics: ['viajes'],
    level: 1,
    mission: 'Haz el check-in: muestra tu pasaporte, pide asiento de pasillo y di que llevas una maleta.',
    words: [
      { en: 'passport', es: 'pasaporte', say: 'pás-port' },
      { en: 'aisle', es: 'pasillo (la s no suena)', say: 'ail' },
      { en: 'suitcase', es: 'maleta', say: 'sút-keis' },
      { en: 'boarding pass', es: 'tarjeta de embarque', say: 'bór-ding pas' },
    ],
    steps: [
      {
        npc: { text: 'Hello! May I see your passport, please?', es: '¡Hola! ¿Me muestra su pasaporte, por favor?', say: 'jelóu! mei ai sii yor pás-port, plíiz ↗' },
        answers: [
          { text: 'Here you are.', es: 'Aquí tiene.', say: 'jíir iu ar ↘' },
          { text: 'Sure. Here is my passport.', es: 'Claro. Aquí está mi pasaporte.', say: 'shur. jíir is mai pás-port ↘' },
          { text: 'Of course. Here it is.', es: 'Por supuesto. Aquí está.', say: 'ov kors. jíir it is ↘' },
        ],
      },
      {
        npc: { text: 'Which seat do you prefer, window or aisle?', es: '¿Qué asiento prefiere, ventana o pasillo?', say: 'uích siit du iu prifér, uíndou or ail ↘' },
        answers: [
          { text: 'An aisle seat, please.', es: 'Un asiento de pasillo, por favor.', say: 'an ail siit, plíiz ↘' },
          { text: 'I would like an aisle seat, please.', es: 'Quisiera un asiento de pasillo, por favor.', say: 'ai uud láik an ail siit, plíiz ↘' },
          { text: 'Aisle, please.', es: 'Pasillo, por favor.', say: 'ail, plíiz ↘' },
        ],
      },
      {
        npc: { text: 'Do you have any bags to check?', es: '¿Tiene equipaje para despachar?', say: 'du iu jav éni bags tu chek ↗' },
        answers: [
          { text: 'Yes, I have one suitcase.', es: 'Sí, tengo una maleta.', say: 'iés, ai jav uan sút-keis ↘' },
          { text: 'Yes, one suitcase to check, please.', es: 'Sí, una maleta para despachar, por favor.', say: 'iés, uan sút-keis tu chek, plíiz ↘' },
          { text: 'No, only my backpack.', es: 'No, solo mi mochila.', say: 'nóu, ónli mai bák-pak ↘' },
        ],
      },
    ],
    closing: { text: 'Great. Here is your boarding pass. Have a nice flight!', es: 'Muy bien. Aquí está tu tarjeta de embarque. ¡Buen vuelo!' },
  },
  {
    id: 'tienda',
    title: 'En una tienda de tecnología',
    emoji: '🎧',
    who: 'la persona que vende',
    topics: ['tecnologia'],
    level: 1,
    mission: 'Pide unos audífonos, escucha el precio y decide comprarlos.',
    words: [
      { en: 'headphones', es: 'audífonos', say: 'jed-fónz' },
      { en: 'price', es: 'precio', say: 'práis' },
      { en: 'popular', es: 'popular, de moda', say: 'pó-piu-ler' },
      { en: 'bag', es: 'bolsa', say: 'bag' },
    ],
    steps: [
      {
        npc: { text: 'Hi there! Are you looking for something?', es: '¡Hola! ¿Buscas algo?', say: 'jái dher! ar iu lúking for sam-thing ↗' },
        answers: [
          { text: 'Yes, I am looking for headphones.', es: 'Sí, busco audífonos.', say: 'iés, ai am lúking for jed-fónz ↘' },
          { text: 'Yes, do you have headphones?', es: 'Sí, ¿tienen audífonos?', say: 'iés, du iu jav jed-fónz ↗' },
          { text: 'Yes, I need new headphones.', es: 'Sí, necesito audífonos nuevos.', say: 'iés, ai niid niu jed-fónz ↘' },
        ],
      },
      {
        npc: { text: 'Of course. These are very popular. They are fifty dollars.', es: 'Por supuesto. Estos son muy populares. Cuestan cincuenta dólares.', say: 'ov kors. dhiis ar véri pó-piu-ler. dhei ar fífti dólars ↘' },
        answers: [
          { text: 'That is a good price. I will take them.', es: 'Es un buen precio. Me los llevo.', say: 'dhat is e gud práis. ai uil teik dhem ↘' },
          { text: 'They look great. I will buy them.', es: 'Se ven geniales. Los voy a comprar.', say: 'dhei luk gréit. ai uil bai dhem ↘' },
          { text: 'Yes, I will buy them, please.', es: 'Sí, los compraré, por favor.', say: 'iés, ai uil bai dhem, plíiz ↘' },
        ],
      },
      {
        npc: { text: 'Would you like a bag?', es: '¿Quieres una bolsa?', say: 'uud iu láik e bag ↗' },
        answers: [
          { text: 'No, thank you. I do not need a bag.', es: 'No, gracias. No necesito una bolsa.', say: 'nóu, thénk iu. ai du not niid e bag ↘' },
          { text: 'Yes, please. Thank you.', es: 'Sí, por favor. Gracias.', say: 'iés, plíiz. thénk iu ↘' },
          { text: 'Yes, a small bag, please.', es: 'Sí, una bolsa pequeña, por favor.', say: 'iés, e smol bag, plíiz ↘' },
        ],
      },
    ],
    closing: { text: 'Here you go. Enjoy your new headphones!', es: 'Aquí tienes. ¡Disfruta tus audífonos nuevos!' },
  },
  {
    id: 'conocer',
    title: 'Conocer a alguien en una fiesta',
    emoji: '🎉',
    who: 'Sam, a quien acabas de conocer',
    topics: ['musica'],
    level: 2,
    mission: 'Preséntate, di de dónde eres y cuéntale qué música te gusta.',
    words: [
      { en: 'music', es: 'música', say: 'miú-sik' },
      { en: 'favorite', es: 'favorito', say: 'féi-ver-it' },
      { en: 'concert', es: 'concierto', say: 'kón-sert' },
      { en: 'every month', es: 'cada mes', say: 'évri manth' },
    ],
    steps: [
      {
        npc: { text: 'Hey! I am Sam. What is your name?', es: '¡Hola! Soy Sam. ¿Cómo te llamas?', say: 'jei! ai am Sam. uát is yor néim ↘' },
        answers: [
          { text: 'Nice to meet you. My name is [Alex].', es: 'Mucho gusto. Me llamo [Alex]. (Di tu nombre.)', say: 'náis tu miit iu. mai néim is [Álex] ↘' },
          { text: 'Hi, Sam! I am [Alex].', es: '¡Hola, Sam! Soy [Alex]. (Di tu nombre.)', say: 'jái, Sam! ai am [Álex] ↘' },
          { text: 'My name is [Alex]. Nice to meet you.', es: 'Me llamo [Alex]. Mucho gusto. (Di tu nombre.)', say: 'mai néim is [Álex]. náis tu miit iu ↘' },
        ],
      },
      {
        npc: { text: 'Nice to meet you too. Where are you from?', es: 'Mucho gusto también. ¿De dónde eres?', say: 'náis tu miit iu tuu. uér ar iu frem ↘' },
        answers: [
          { text: 'I am from Chile.', es: 'Soy de Chile.', say: 'ai am frem Chíli ↘' },
          { text: 'I come from Chile. It is a long country.', es: 'Vengo de Chile. Es un país largo.', say: 'ai kam frem Chíli. it is e long káuntri ↘' },
          { text: 'I am from Chile, in South America.', es: 'Soy de Chile, en Sudamérica.', say: 'ai am frem Chíli, in sáuth emé-ri-ka ↘' },
        ],
      },
      {
        npc: { text: 'Cool! What kind of music do you like?', es: '¡Genial! ¿Qué tipo de música te gusta?', say: 'kuul! uát káind ov miú-sik du iu láik ↘' },
        answers: [
          { text: 'I like rock and pop.', es: 'Me gusta el rock y el pop.', say: 'ai láik rok and pop ↘' },
          { text: 'I love electronic music.', es: 'Me encanta la música electrónica.', say: 'ai lav i-lek-trónik miú-sik ↘' },
          { text: 'My favorite music is rock.', es: 'Mi música favorita es el rock.', say: 'mai féi-ver-it miú-sik is rok ↘' },
        ],
      },
      {
        npc: { text: 'Me too! Do you go to concerts?', es: '¡Yo también! ¿Vas a conciertos?', say: 'mi tuu! du iu gou tu kón-serts ↗' },
        answers: [
          { text: 'Yes, I go to concerts every month.', es: 'Sí, voy a conciertos cada mes.', say: 'iés, ai gou tu kón-serts évri manth ↘' },
          { text: 'Not often, but I would like to go.', es: 'No muy seguido, pero me gustaría ir.', say: 'not ófen, bat ai uud láik tu gou ↘' },
          { text: 'No, but I listen to music every day.', es: 'No, pero escucho música todos los días.', say: 'nóu, bat ai lísen tu miú-sik évri dei ↘' },
        ],
      },
    ],
    closing: { text: 'Awesome! Let us go to a concert together soon.', es: '¡Increíble! Vayamos a un concierto juntos pronto.' },
  },
  {
    id: 'gimnasio',
    title: 'En el gimnasio',
    emoji: '💪',
    who: 'la persona de recepción',
    topics: ['deporte'],
    level: 2,
    mission: 'Pregunta por el plan mensual, di cuántas veces entrenarás y responde sobre tu salud.',
    words: [
      { en: 'gym', es: 'gimnasio', say: 'yim' },
      { en: 'monthly plan', es: 'plan mensual', say: 'mán-thli plan' },
      { en: 'three times a week', es: 'tres veces por semana', say: 'thrii táims e uiik' },
      { en: 'healthy', es: 'sano', say: 'jél-thi' },
    ],
    steps: [
      {
        npc: { text: 'Welcome to the gym! How can I help you?', es: '¡Bienvenido al gimnasio! ¿En qué te puedo ayudar?', say: 'uélkam tu dhe yim! jáu kan ai jelp iu ↘' },
        answers: [
          { text: 'I would like to join the gym.', es: 'Quisiera inscribirme en el gimnasio.', say: 'ai uud láik tu yoin dhe yim ↘' },
          { text: 'How much is a monthly plan?', es: '¿Cuánto cuesta un plan mensual?', say: 'jáu mach is e mán-thli plan ↘' },
          { text: 'I want to start training.', es: 'Quiero empezar a entrenar.', say: 'ai uánt tu start tréi-ning ↘' },
        ],
      },
      {
        npc: { text: 'A monthly plan is thirty dollars. How often do you want to train?', es: 'El plan mensual cuesta treinta dólares. ¿Con qué frecuencia quieres entrenar?', say: 'e mán-thli plan is thír-ti dólars. jáu ófen du iu uánt tu trein ↘' },
        answers: [
          { text: 'I want to train three times a week.', es: 'Quiero entrenar tres veces por semana.', say: 'ai uánt tu trein thrii táims e uiik ↘' },
          { text: 'I will come on Monday, Wednesday, and Friday.', es: 'Vendré lunes, miércoles y viernes.', say: 'ai uil kam on mán-dei, uénz-dei, and frái-dei ↘' },
          { text: 'Every day, if I can.', es: 'Todos los días, si puedo.', say: 'évri dei, if ai kan ↘' },
        ],
      },
      {
        npc: { text: 'Great. Do you have any health problems?', es: 'Muy bien. ¿Tienes algún problema de salud?', say: 'gréit. du iu jav éni jelth próblems ↗' },
        answers: [
          { text: 'No, I feel healthy.', es: 'No, me siento sano.', say: 'nóu, ai fiil jél-thi ↘' },
          { text: 'No, I do not have any problems.', es: 'No, no tengo ningún problema.', say: 'nóu, ai du not jav éni próblems ↘' },
          { text: 'Yes, my knee hurts a little.', es: 'Sí, me duele un poco la rodilla.', say: 'iés, mai nii jerts e lítl ↘' },
        ],
      },
    ],
    closing: { text: 'Perfect. Let us start your first class today!', es: 'Perfecto. ¡Empecemos tu primera clase hoy!' },
  },
];

/** Todas las escenas: las primeras seis y las de `escenas-mas.ts` y `escenas-extra.ts`. */
export const SCENES: Scene[] = [...CORE_SCENES, ...MORE_SCENES, ...EXTRA_SCENES];

export const sceneById = (id: string) => SCENES.find((s) => s.id === id);
