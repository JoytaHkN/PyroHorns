/**
 * Apartado «Idiomas»: inglés, chino, ruso, alemán y francés para un hispanohablante de Chile. Contenido propio (no copiado de ningún
 * repositorio). Lo que distingue al español de Chile y se usa para explicar los sonidos: no tiene /θ/ (seseo); «y» y «ll» suenan igual;
 * la «j» ante e/i es palatal [ç] («gente», «jirafa») y ante a/o/u es [x] («caja»); la «s» al final de sílaba se aspira o se pierde
 * («los amigos» → «loh amigoh»); la «d» entre vocales se debilita («cansao»); «b» y «v» suenan igual; solo hay cinco vocales y las
 * oclusivas p, t, k no llevan soplo de aire.
 */
import type { SpeechLang } from '@/lib/pronounce';

export interface Sound {
  id: string;
  /** Cómo se escribe o se llama el sonido. */
  symbol: string;
  example: string;
  /** Pronunciación en alfabeto fonético internacional. */
  ipa: string;
  /** Cómo producirlo, desde el español de Chile. */
  tip: string;
  /** Dos palabras que solo se distinguen por este sonido. */
  pair?: [string, string];
  /** Cómo leer las palabras de ejemplo con letras del español de Chile (en los idiomas sin audio). */
  say?: string;
}

export interface Phrase {
  id: string;
  /** En el idioma que se estudia. */
  target: string;
  /** Pinyin (chino) o transcripción en letras latinas (ruso). */
  roman?: string;
  ipa?: string;
  /** Cómo leerla con letras del español, marcando los sonidos que no existen en Chile. */
  figurada?: string;
  es: string;
  /** Qué cuidar al decirla. */
  note?: string;
}

export interface Language {
  id: SpeechLang;
  name: string;
  native: string;
  /** Voz del teléfono (texto a voz). */
  locale: string;
  /** false: sin audios; se lee la pronunciación escrita y el micrófono la califica (inglés, pedido del 2026-12-09). */
  listen?: boolean;
  intro: string;
  /** Entonación y ritmo, comparados con el español de Chile. */
  prosody: string[];
  sounds: Sound[];
  phrases: Phrase[];
}

const en: Language = {
  id: 'en',
  name: 'Inglés',
  native: 'English',
  locale: 'en-US',
  listen: false,
  intro: 'Inglés americano. Lo más difícil para un chileno: sonidos que no existen (th, v, sh), las vocales cortas y largas, y no «comerse» las eses finales. Cómo leer: la sílaba con tilde va fuerte; ↘ baja la voz al final y ↗ la sube; «th» es soplar con la lengua entre los dientes; «dh» es la d suave de «nada»; «v» con los dientes de arriba en el labio; «j» es solo un soplo.',
  prosody: [
    'El inglés marca las sílabas fuertes y debilita las demás (ritmo por acentos); el español de Chile pronuncia todas las sílabas con tiempo parecido. Alarga y subraya la palabra importante y «aplasta» las pequeñas (to, the, a).',
    'Las afirmaciones y las preguntas con what, where, how bajan al final. Las preguntas de sí o no suben al final.',
    'No aspires ni pierdas la s final: «cats», «dogs», «bus» suenan completas. En el plural se oye la s (o z).',
    'Una palabra no empieza con «es»: school es /skuːl/, no «eschool».',
  ],
  sounds: [
    { id: 'th1', symbol: 'th sorda', example: 'think', ipa: '/θ/', tip: 'El español de Chile no la tiene. Pon la punta de la lengua entre los dientes y sopla aire, sin voz. No es «s» ni «f».', pair: ['think', 'sink'], say: 'think → «think» (en «th» asoma la lengua y sopla) · sink → «sink» (s normal, como «sí»).' },
    { id: 'th2', symbol: 'th sonora', example: 'they', ipa: '/ð/', tip: 'Igual que la anterior, pero haciendo vibrar la voz. Se parece a la «d» débil de «nada», con la lengua entre los dientes.', pair: ['they', 'day'], say: 'they → «dhéi» (d suave de «nada») · day → «déi» (d marcada de «dado»).' },
    { id: 'v', symbol: 'v', example: 'very', ipa: '/v/', tip: 'En Chile «b» y «v» son iguales. En inglés la v se hace apoyando los dientes de arriba en el labio de abajo y haciendo vibrar la voz.', pair: ['very', 'berry'], say: 'very → «véri» (labio de abajo contra los dientes) · berry → «béri» (labios juntos).' },
    { id: 'sh', symbol: 'sh', example: 'ship', ipa: '/ʃ/', tip: 'Como pedir silencio: «shhh». Labios algo redondeados, sin la «t» de la «ch» chilena.', pair: ['ship', 'chip'], say: 'ship → «ship» (como pedir silencio) · chip → «chip» (como «chico»).' },
    { id: 'ch', symbol: 'ch', example: 'chip', ipa: '/tʃ/', tip: 'Es tu «ch» de «chico». Lo distinto es la sh, no esta.', say: 'chip → «chip», igual que en «chico».' },
    { id: 'i', symbol: 'i corta y larga', example: 'ship / sheep', ipa: '/ɪ/ · /iː/', tip: 'Tu «i» se parece a la larga. La corta es más relajada, entre «i» y «e», boca menos sonriente. La larga se alarga y se tensa.', pair: ['ship', 'sheep'], say: 'ship → «ship», i corta y floja, casi «e» · sheep → «shiip», i larga y sonriendo.' },
    { id: 'ae', symbol: 'a de cat', example: 'cat', ipa: '/æ/', tip: 'Entre «a» y «e»: abre la boca como para «a» pero con la lengua adelante, como sonriendo.', pair: ['cat', 'cut'], say: 'cat → «ket» abriendo la boca como para «a» · cut → «kat», con la a corta y floja.' },
    { id: 'schwa', symbol: 'vocal débil (schwa)', example: 'banana', ipa: '/ə/', tip: 'Las vocales sin acento se reducen a un «a/e» muy flojo. En «banana» solo la sílaba del medio es fuerte: bə-NÆ-nə. En español no se reducen; aquí sí.', say: 'banana → «be-ná-ne»: solo la del medio suena clara.' },
    { id: 'r', symbol: 'r', example: 'red', ipa: '/ɹ/', tip: 'No se vibra. La lengua se curva hacia atrás sin tocar el paladar y los labios se redondean un poco. Nada de «rr».', say: 'red → «red», sin vibrar: redondea los labios como para «u» y no toques el paladar.' },
    { id: 'h', symbol: 'h', example: 'hat', ipa: '/h/', tip: 'Solo un soplo suave de aire, como empañar un vidrio. No es la «j» chilena, que es mucho más áspera.', say: 'hat → «jet» con la j apenas soplada y la boca abierta como para «a».' },
    { id: 'j', symbol: 'j / y', example: 'jet / yet', ipa: '/dʒ/ · /j/', tip: 'La j es una «ch» con voz (jam). La y es tu «y» suave de «yo». No las mezcles: jet y yet son palabras distintas.', pair: ['jet', 'yet'], say: 'jet → «dyét», con un golpe de d delante · yet → «iét», suave como en «hielo».' },
    { id: 'sfinal', symbol: 's final', example: 'cats, dogs', ipa: '/s/ · /z/', tip: 'En Chile la s final se aspira o se pierde («los amigos» → «loh amigoh»). En inglés es la señal del plural y de la tercera persona: pronúnciala siempre. Tras sonido con voz suena z (dogs).', say: 'cats → «kets» (s sorda) · dogs → «dogz» (s que zumba).' },
  ],
  phrases: [
    { id: 'en-1', target: 'Hello', ipa: '/həˈloʊ/', figurada: 'jelóu ↘', es: 'Hola', note: 'La h es aire suave.' },
    { id: 'en-2', target: 'Nice to meet you', ipa: '/naɪs tə miːt juː/', figurada: 'náis te mít iu ↘', es: 'Mucho gusto' },
    { id: 'en-3', target: 'My name is Ana', ipa: '/maɪ neɪm ɪz ˈænə/', figurada: 'mai néim is Ána ↘', es: 'Me llamo Ana', note: 'Pronuncia la s final de «is» y de «name is».' },
    { id: 'en-4', target: "I'm from Chile", ipa: '/aɪm frʌm ˈtʃɪli/', figurada: 'áim frem Chíli ↘', es: 'Soy de Chile', note: 'En «Chile» la i es corta /ɪ/, no «ii».' },
    { id: 'en-5', target: 'How much is this?', ipa: '/haʊ mʌtʃ ɪz ðɪs/', figurada: 'jáu mach is dhis ↘', es: '¿Cuánto cuesta esto?', note: '«dh»: lengua entre los dientes.' },
    { id: 'en-6', target: 'Where is the bathroom?', ipa: '/wɛr ɪz ðə ˈbæθruːm/', figurada: 'uér is dhe báth-rum ↘', es: '¿Dónde está el baño?', note: '«th» y «dh»: lengua entre los dientes. Baja el tono al final.' },
    { id: 'en-7', target: "I don't understand", ipa: '/aɪ doʊnt ˌʌndərˈstænd/', figurada: 'ai dóunt an-der-sténd ↘', es: 'No entiendo' },
    { id: 'en-8', target: 'Could you speak more slowly, please?', ipa: '/kʊd juː spiːk mɔːr ˈsloʊli pliːz/', figurada: 'kud iu spíik mor slóu-li, plíiz ↗', es: '¿Podría hablar más despacio, por favor?', note: 'Sube el tono al final; «speak» no lleva «e» delante.' },
    { id: 'en-9', target: 'Thank you very much', ipa: '/θæŋk juː ˈvɛri mʌtʃ/', figurada: 'thénk iu véri mach ↘', es: 'Muchas gracias', note: '«th» con la lengua entre los dientes y «v» con el labio.' },
    { id: 'en-10', target: 'I would like a coffee', ipa: '/aɪ wʊd laɪk ə ˈkɔfi/', figurada: 'ai uud láik e kófi ↘', es: 'Quisiera un café' },
    { id: 'en-11', target: 'What time is it?', ipa: '/wʌt taɪm ɪz ɪt/', figurada: 'uát táim is it ↘', es: '¿Qué hora es?' },
    { id: 'en-12', target: "I'm learning English", ipa: '/aɪm ˈlɜrnɪŋ ˈɪŋɡlɪʃ/', figurada: 'áim lér-ning íng-glish ↘', es: 'Estoy aprendiendo inglés', note: '«English» termina en sh, no en ch.' },
    { id: 'en-13', target: 'Excuse me', ipa: '/ɪkˈskjuːz miː/', figurada: 'iks-kiúus mi ↗', es: 'Disculpe' },
    { id: 'en-14', target: 'See you tomorrow', ipa: '/siː juː təˈmɑroʊ/', figurada: 'síi iu tu-márou ↘', es: 'Hasta mañana' },
  ],
};

const fr: Language = {
  id: 'fr',
  name: 'Francés',
  native: 'Français',
  locale: 'fr-FR',
  intro: 'Francés de Francia. Lo más difícil para un chileno: las vocales redondeadas (u, eu), las nasales, la r de la garganta y las letras finales que no suenan.',
  prosody: [
    'En francés no se acentúa palabra por palabra: todas las sílabas pesan casi igual y solo la última sílaba de cada grupo de palabras sube o se alarga.',
    'Las palabras se pegan: la liaison une las palabras («les amis» → «lez ami»). Es lo contrario de la s aspirada chilena: aquí la s sí suena, pero pegada a la vocal siguiente.',
    'Afirmaciones: bajan al final. Preguntas de sí o no: suben al final. Las letras finales (t, d, s, x, z) casi nunca se pronuncian.',
    'La e final sin acento no suena («grande» → /gʁɑ̃d/).',
  ],
  sounds: [
    { id: 'u', symbol: 'u', example: 'tu, lune', ipa: '/y/', tip: 'Di una «i» y, sin mover la lengua, redondea los labios como para decir «u». No es la «u» española.', pair: ['tu', 'tout'] },
    { id: 'eu', symbol: 'eu / œu', example: 'peu, peur', ipa: '/ø/ · /œ/', tip: 'Di una «e» y redondea los labios. /ø/ (peu) es cerrada; /œ/ (peur) es más abierta.' },
    { id: 'nasal', symbol: 'vocales nasales', example: 'on, an, in', ipa: '/ɔ̃/ · /ɑ̃/ · /ɛ̃/', tip: 'El aire sale por la nariz y no se pronuncia la «n»: «bon» no termina en n. En español de Chile la vocal ante «n» sí queda nasal, pero aquí la n desaparece del todo.', pair: ['bon', 'beau'] },
    { id: 'r', symbol: 'r', example: 'rouge, merci', ipa: '/ʁ/', tip: 'Se hace en la garganta, con fricción suave, como una «j» chilena de «caja» pero con voz y más atrás, o como hacer gárgaras flojo. No se vibra con la lengua.' },
    { id: 'j', symbol: 'j / g(e,i)', example: 'je, jour', ipa: '/ʒ/', tip: 'Una «sh» con voz: como el «sh» de «shhh» pero vibrando. Parecida a la «y» fuerte de «yo» en Argentina.' },
    { id: 'ch', symbol: 'ch', example: 'chat', ipa: '/ʃ/', tip: 'Es «sh», no la «ch» de «chico». Un chileno suele decir «ch»: evítalo.', pair: ['chat', 'sa'] },
    { id: 'gn', symbol: 'gn', example: 'montagne', ipa: '/ɲ/', tip: 'Es tu «ñ» de «niño». Este es fácil.' },
    { id: 'ou', symbol: 'ou', example: 'vous, rouge', ipa: '/u/', tip: 'Tu «u» de siempre. Sin dificultad.' },
    { id: 'e', symbol: 'é / è', example: 'été, mère', ipa: '/e/ · /ɛ/', tip: 'Dos «e» distintas: é es cerrada (sonríe), è es abierta. Tu «e» queda entre ambas: practica el contraste.' },
    { id: 'silent', symbol: 'letras finales mudas', example: 'petit, grand, vous', ipa: '/pəti/ · /gʁɑ̃/', tip: 'No pronuncies la última consonante (t, d, s, x, z). Chile ya aspira o pierde la s final: aquí es lo normal, salvo en la liaison.' },
    { id: 'liaison', symbol: 'liaison', example: 'les amis', ipa: '/lezami/', tip: 'La consonante muda aparece ante una vocal: «les amis» → /le.za.mi/, «vous avez» → /vu.za.ve/.' },
    { id: 'h', symbol: 'h muda', example: "l'homme", ipa: '/lɔm/', tip: 'La h nunca suena, ni siquiera suave.' },
  ],
  phrases: [
    { id: 'fr-1', target: 'Bonjour', ipa: '/bɔ̃.ʒuʁ/', figurada: 'bõʒúr (õ nasal, sin n)', es: 'Buenos días / Hola', note: 'No pronuncies la n; la r va en la garganta.' },
    { id: 'fr-2', target: "Je m'appelle Ana", ipa: '/ʒə ma.pɛl a.na/', figurada: 'ʒe mapél ána', es: 'Me llamo Ana' },
    { id: 'fr-3', target: 'Enchanté', ipa: '/ɑ̃.ʃɑ̃.te/', figurada: 'ãshãté', es: 'Mucho gusto', note: 'Dos vocales nasales; ch = sh.' },
    { id: 'fr-4', target: 'Je viens du Chili', ipa: '/ʒə vjɛ̃ dy ʃi.li/', figurada: 'ʒe viɛ̃ dü shilí', es: 'Vengo de Chile', note: '«du» lleva la ü francesa; «Chili» empieza con sh.' },
    { id: 'fr-5', target: 'Combien ça coûte ?', ipa: '/kɔ̃.bjɛ̃ sa kut/', figurada: 'kõbiɛ̃ sa kút', es: '¿Cuánto cuesta?' },
    { id: 'fr-6', target: 'Où sont les toilettes ?', ipa: '/u sɔ̃ le twa.lɛt/', figurada: 'u sõ le tualét', es: '¿Dónde están los baños?' },
    { id: 'fr-7', target: 'Je ne comprends pas', ipa: '/ʒə nə kɔ̃.pʁɑ̃ pa/', figurada: 'ʒe ne kõprã pa', es: 'No entiendo', note: 'La «s» de comprends no suena.' },
    { id: 'fr-8', target: 'Pouvez-vous parler plus lentement ?', ipa: '/pu.ve vu paʁ.le ply lɑ̃t.mɑ̃/', figurada: 'puvé vu parlé plü lãtmã', es: '¿Puede hablar más despacio?', note: 'Sube el tono al final.' },
    { id: 'fr-9', target: 'Merci beaucoup', ipa: '/mɛʁ.si bo.ku/', figurada: 'mersí boku', es: 'Muchas gracias', note: 'La r es de garganta.' },
    { id: 'fr-10', target: 'Je voudrais un café', ipa: '/ʒə vu.dʁɛ œ̃ ka.fe/', figurada: 'ʒe vudré ɛ̃ kafé', es: 'Quisiera un café' },
    { id: 'fr-11', target: 'Quelle heure est-il ?', ipa: '/kɛl œʁ ɛ.til/', figurada: 'kel ër etíl', es: '¿Qué hora es?' },
    { id: 'fr-12', target: "J'apprends le français", ipa: '/ʒa.pʁɑ̃ lə fʁɑ̃.sɛ/', figurada: 'ʒaprã le frãsé', es: 'Estoy aprendiendo francés' },
    { id: 'fr-13', target: 'Excusez-moi', ipa: '/ɛk.sky.ze mwa/', figurada: 'ekskü-zé muá', es: 'Disculpe' },
    { id: 'fr-14', target: 'À demain', ipa: '/a də.mɛ̃/', figurada: 'a demɛ̃', es: 'Hasta mañana' },
  ],
};

const de: Language = {
  id: 'de',
  name: 'Alemán',
  native: 'Deutsch',
  locale: 'de-DE',
  intro: 'Alemán estándar. Buena noticia para un chileno: tu «j» sirve para los dos sonidos «ch» del alemán. Lo difícil: ü, ö, la r, y que p, t, k llevan soplo de aire.',
  prosody: [
    'El alemán acentúa la sílaba fuerte de cada palabra y baja el tono al final de las frases; las preguntas de sí o no suben.',
    'Las vocales largas y cortas cambian el significado (Staat/Stadt). Una vocal ante una sola consonante suele ser larga; ante dos, corta.',
    'Las vocales que empiezan una palabra llevan un pequeño «golpe» de la glotis: «ein Apfel» se oye /ain ˈapfəl/ sin unir las vocales.',
    'Todos los sustantivos van con mayúscula.',
  ],
  sounds: [
    { id: 'ich', symbol: 'ch tras e, i, ä, ö, ü', example: 'ich, Mädchen', ipa: '/ç/', tip: 'Es exactamente tu «j» chilena de «gente» o «jirafa» (la j palatal). Tu propio acento te da este sonido.', pair: ['ich', 'ach'] },
    { id: 'ach', symbol: 'ch tras a, o, u', example: 'Bach, Buch', ipa: '/x/', tip: 'Es tu «j» de «caja», «jota». Garganta con fricción áspera.' },
    { id: 'u', symbol: 'ü', example: 'über, Tür', ipa: '/yː/', tip: 'Di «i» y redondea los labios como para decir «u». La lengua queda adelante.', pair: ['Tür', 'Tier'] },
    { id: 'o', symbol: 'ö', example: 'schön, öffnen', ipa: '/øː/', tip: 'Di «e» y redondea los labios.', pair: ['können', 'kennen'] },
    { id: 'r', symbol: 'r', example: 'rot, Freund', ipa: '/ʁ/', tip: 'De garganta, como la «j» de «caja» pero con voz. No se vibra con la lengua. Al final de palabra casi desaparece: «Vater» → /ˈfaːtɐ/ («fata»).' },
    { id: 'z', symbol: 'z', example: 'zwei, Zeit', ipa: '/ts/', tip: 'Como la «tz» de «pizza». Siempre así, aunque esté al inicio.' },
    { id: 's', symbol: 's ante vocal', example: 'Sonne, sagen', ipa: '/z/', tip: 'Una s con vibración de voz, como un zumbido: «z» inglesa. En Chile no existe: sin vibrar se oye como una «ss» y suena a extranjero.' },
    { id: 'sch', symbol: 'sch, sp- y st- iniciales', example: 'Schule, Sport, Straße', ipa: '/ʃ/', tip: 'Sh: «Sport» se dice «shport», «Straße» «shtrase». No agregues la «e» chilena («esport»).' },
    { id: 'ei', symbol: 'ei, eu, ie', example: 'mein, neu, Liebe', ipa: '/aɪ/ · /ɔʏ/ · /iː/', tip: 'ei = «ai» (no «ei» de «rey»); eu / äu = «oi»; ie = «i» larga. Mira la letra: el alemán suena al revés de lo que parece.', pair: ['Wein', 'Wien'] },
    { id: 'w', symbol: 'w y v', example: 'Wasser, Vater', ipa: '/v/ · /f/', tip: 'w se dice /v/ (labio con dientes, como la v inglesa); v se dice casi siempre /f/ (Vater = «fata»). Nada de «b».' },
    { id: 'final', symbol: 'consonantes finales sordas', example: 'Hund, Tag', ipa: '/hʊnt/ · /taːk/', tip: 'Al final de palabra b, d, g suenan p, t, k: «Hund» → «hunt». Tu «d» débil final no sirve aquí.' },
    { id: 'asp', symbol: 'p, t, k con soplo', example: 'Tisch, Kind', ipa: '/tʰ/ · /kʰ/', tip: 'En español p, t, k no llevan soplo. En alemán sí: pon un papel frente a la boca y hazlo moverse al decir «Tisch».' },
  ],
  phrases: [
    { id: 'de-1', target: 'Hallo', ipa: '/ˈhalo/', figurada: 'jálo (j suave)', es: 'Hola' },
    { id: 'de-2', target: 'Ich heiße Ana', ipa: '/ɪç ˈhaɪ̯sə ˈana/', figurada: 'iç jáise ána', es: 'Me llamo Ana', note: 'ç = tu «j» de «gente». ei = «ai».' },
    { id: 'de-3', target: 'Freut mich', ipa: '/fʁɔɪ̯t mɪç/', figurada: 'froit miç', es: 'Mucho gusto', note: 'eu = «oi».' },
    { id: 'de-4', target: 'Ich komme aus Chile', ipa: '/ɪç ˈkɔmə aʊ̯s ˈtʃiːlə/', figurada: 'iç kóme aus chíle', es: 'Soy de Chile' },
    { id: 'de-5', target: 'Wie viel kostet das?', ipa: '/viː fiːl ˈkɔstət das/', figurada: 'vi fil kóstet das', es: '¿Cuánto cuesta esto?', note: 'w = v inglesa; v = f.' },
    { id: 'de-6', target: 'Wo ist die Toilette?', ipa: '/voː ɪst diː toaˈlɛtə/', figurada: 'vo ist di toaléte', es: '¿Dónde está el baño?' },
    { id: 'de-7', target: 'Ich verstehe nicht', ipa: '/ɪç fɛɐ̯ˈʃteːə nɪçt/', figurada: 'iç ferstée niçt', es: 'No entiendo', note: 'st inicial = sht.' },
    { id: 'de-8', target: 'Können Sie bitte langsamer sprechen?', ipa: '/ˈkœnən ziː ˈbɪtə ˈlaŋzamɐ ˈʃpʁɛçn̩/', figurada: 'kénen si bíte lángsama shpréçen', es: '¿Puede hablar más despacio, por favor?' },
    { id: 'de-9', target: 'Vielen Dank', ipa: '/ˈfiːlən daŋk/', figurada: 'fílen dank', es: 'Muchas gracias', note: 'V = f. Ie = i larga.' },
    { id: 'de-10', target: 'Ich möchte einen Kaffee', ipa: '/ɪç ˈmœçtə ˈaɪ̯nən kaˈfeː/', figurada: 'iç méçte áinen kafé', es: 'Quisiera un café' },
    { id: 'de-11', target: 'Wie spät ist es?', ipa: '/viː ʃpɛːt ɪst ɛs/', figurada: 'vi shpet ist es', es: '¿Qué hora es?' },
    { id: 'de-12', target: 'Ich lerne Deutsch', ipa: '/ɪç ˈlɛʁnə dɔɪ̯tʃ/', figurada: 'iç lérne doitsh', es: 'Estoy aprendiendo alemán' },
    { id: 'de-13', target: 'Entschuldigung', ipa: '/ɛntˈʃʊldɪɡʊŋ/', figurada: 'entshúldigung', es: 'Disculpe' },
    { id: 'de-14', target: 'Bis morgen', ipa: '/bɪs ˈmɔʁɡn̩/', figurada: 'bis mórgen', es: 'Hasta mañana' },
  ],
};

const ru: Language = {
  id: 'ru',
  name: 'Ruso',
  native: 'Русский',
  locale: 'ru-RU',
  intro: 'Ruso estándar. Buena noticia para un chileno: la «rr» vibrante y la «j» de «caja» ya las tienes. Lo difícil: la «ы», las consonantes blandas y el acento móvil.',
  prosody: [
    'En ruso se pronuncia más fuerte y más largo la sílaba acentuada, y las vocales sin acento se debilitan: «молоко» se dice «malakó».',
    'El acento puede caer en cualquier sílaba y cambia según la forma de la palabra: aprende cada palabra con su acento (en la app se marca).',
    'Preguntas de sí o no: el tono sube en la palabra clave, no al final. Las afirmaciones bajan al final.',
    'Las consonantes pueden ser duras o blandas (palatalizadas); cambia el significado: «мат» (mat) ≠ «мать» (matʹ).',
  ],
  sounds: [
    { id: 'y', symbol: 'ы', example: 'мы, быть', ipa: '/ɨ/', tip: 'No existe en español. Di «i» pero lleva la lengua hacia atrás, como si fueras a decir «u», sin redondear los labios. Los labios van estirados.', pair: ['мы', 'ми'] },
    { id: 'r', symbol: 'р', example: 'рука, работа', ipa: '/r/', tip: 'Tu «rr» de «perro». Se vibra la punta de la lengua. Este lo tienes ganado.' },
    { id: 'kh', symbol: 'х', example: 'хорошо, хлеб', ipa: '/x/', tip: 'Tu «j» de «caja». Mismo sonido áspero de garganta.' },
    { id: 'zh', symbol: 'ж', example: 'жизнь', ipa: '/ʐ/', tip: 'Una «sh» con voz, con la lengua levantada y algo curvada hacia atrás: «sh» vibrando. Más gruesa que la «y» de «yo».', pair: ['жар', 'шар'] },
    { id: 'sh', symbol: 'ш', example: 'шапка, хорошо', ipa: '/ʂ/', tip: 'Una «sh» más gruesa que la de «shhh»: la lengua apunta hacia atrás.' },
    { id: 'ch', symbol: 'ч', example: 'чай', ipa: '/tɕ/', tip: 'Una «ch» más suave que la chilena, con la lengua más plana; siempre es blanda.' },
    { id: 'sch', symbol: 'щ', example: 'борщ, щи', ipa: '/ɕː/', tip: 'Una «sh» suave y larga, con la lengua plana. Casi un «shch» largo y blando.' },
    { id: 'ts', symbol: 'ц', example: 'цирк', ipa: '/ts/', tip: 'Como la «tz» de «pizza». Siempre dura.' },
    { id: 'soft', symbol: 'consonantes blandas', example: 'ть, ль, нь', ipa: '/tʲ/ · /lʲ/ · /nʲ/', tip: 'Se dicen con la lengua pegada al paladar, como un «iot» (y) rápido tras la consonante. «нь» ≈ tu «ñ» de «niño». «ль» ≈ «l» + «y» ligera, no la «ll» chilena.', pair: ['мат', 'мать'] },
    { id: 'hardl', symbol: 'л dura', example: 'лампа, мал', ipa: '/ɫ/', tip: 'Una «l» oscura, con el fondo de la lengua subido, como la «l» final del inglés «ball».' },
    { id: 'red', symbol: 'о sin acento', example: 'молоко', ipa: '/mɐlɐˈko/', tip: 'La «о» sin acento suena «a»: молоко = «malakó». Solo la sílaba acentuada guarda su vocal.' },
    { id: 'final', symbol: 'consonantes finales', example: 'хлеб, друг', ipa: '/xlʲep/ · /druk/', tip: 'Al final de palabra, б, д, г, в suenan п, т, к, ф: «хлеб» → «jlep».' },
  ],
  phrases: [
    { id: 'ru-1', target: 'Здравствуйте', roman: 'Zdrávstvuyte', ipa: '/ˈzdrastvʊjtʲe/', figurada: 'zdrástvuite', es: 'Buenos días / Hola (formal)', note: 'La «в» del medio no se pronuncia: «zdrástvuite».' },
    { id: 'ru-2', target: 'Привет', roman: 'Privét', ipa: '/prʲɪˈvʲet/', figurada: 'privét', es: 'Hola (informal)' },
    { id: 'ru-3', target: 'Меня зовут Ана', roman: 'Menyá zavút Ana', ipa: '/mʲɪˈnʲa zɐˈvut ˈana/', figurada: 'minyá zavút ána', es: 'Me llamo Ana', note: 'Acento en «ya» y «vut».' },
    { id: 'ru-4', target: 'Приятно познакомиться', roman: 'Priyátno poznakómitsya', ipa: '/prʲɪˈjatnə pəznɐˈkomʲɪtsə/', figurada: 'priyátna paznakómitsa', es: 'Mucho gusto' },
    { id: 'ru-5', target: 'Я из Чили', roman: 'Ya iz Chíli', ipa: '/ja iz ˈtɕilʲi/', figurada: 'ya is chíli', es: 'Soy de Chile', note: '«из» suena «is» porque la «ч» siguiente es sorda.' },
    { id: 'ru-6', target: 'Сколько это стоит?', roman: 'Skólko éto stóit?', ipa: '/ˈskolʲkə ˈɛtə ˈstoɪt/', figurada: 'skólka éta stóit', es: '¿Cuánto cuesta esto?' },
    { id: 'ru-7', target: 'Где туалет?', roman: 'Gde tualét?', ipa: '/ɡdʲe tuɐˈlʲet/', figurada: 'gdié tualét', es: '¿Dónde está el baño?', note: 'Empieza con «gd» sin vocal en medio.' },
    { id: 'ru-8', target: 'Я не понимаю', roman: 'Ya ne ponimáyu', ipa: '/ja nʲe pənʲɪˈmaju/', figurada: 'ya nie panimáyu', es: 'No entiendo' },
    { id: 'ru-9', target: 'Говорите медленнее, пожалуйста', roman: 'Govoríte médlenneye, pozhálusta', ipa: '/ɡəvɐˈrʲitʲe ˈmʲedlʲɪnʲːɪje pɐˈʐaləstə/', figurada: 'gavarítie médlen-nieie pazhálusta', es: 'Hable más despacio, por favor', note: 'ж = sh con voz. «нн» es una n larga. «Пожалуйста» en la práctica se oye «pazhálsta».' },
    { id: 'ru-10', target: 'Спасибо большое', roman: 'Spasíbo bolshóye', ipa: '/spɐˈsʲibə bɐlʲˈʂoje/', figurada: 'spasíba balshóie', es: 'Muchas gracias' },
    { id: 'ru-11', target: 'Я хочу кофе', roman: 'Ya khochú kófe', ipa: '/ja xɐˈtɕu ˈkofʲe/', figurada: 'ya jachú kófie', es: 'Quiero un café', note: 'х = tu «j» de «caja».' },
    { id: 'ru-12', target: 'Который час?', roman: 'Kotóryi chas?', ipa: '/kɐˈtorɨj tɕas/', figurada: 'katóryi chas', es: '¿Qué hora es?', note: 'Termina en ы + й.' },
    { id: 'ru-13', target: 'Я учу русский', roman: 'Ya uchú rússkiy', ipa: '/ja ʊˈtɕu ˈruskʲɪj/', figurada: 'ya uchú ruskii', es: 'Estoy aprendiendo ruso' },
    { id: 'ru-14', target: 'Извините', roman: 'Izvinítye', ipa: '/ɪzvʲɪˈnʲitʲe/', figurada: 'izvinítie', es: 'Disculpe' },
    { id: 'ru-15', target: 'До завтра', roman: 'Do závtra', ipa: '/dɐ ˈzaftrə/', figurada: 'da záftra', es: 'Hasta mañana' },
  ],
};

const zh: Language = {
  id: 'zh',
  name: 'Chino',
  native: '中文 (普通话)',
  locale: 'zh-CN',
  intro: 'Chino mandarín. Cada sílaba lleva un tono que cambia el significado. Lo difícil para un chileno: los tonos, las consonantes con soplo y las retroflejas. El pinyin es la escritura con letras latinas.',
  prosody: [
    'Hay 4 tonos y uno neutro. Tono 1 (mā): alto y plano. Tono 2 (má): sube, como una pregunta «¿ah?». Tono 3 (mǎ): baja y vuelve a subir (se queda abajo si hay más palabras). Tono 4 (mà): cae de golpe, como una orden «¡ya!».',
    'Cambio de tono: dos tonos 3 seguidos → el primero pasa a tono 2 («nǐ hǎo» se dice «ní hǎo»). «bù» (no) pasa a «bú» ante tono 4: «bú shì».',
    'La entonación de la frase es plana: la altura de la voz la usan los tonos. Para preguntar se agrega «吗 ma» al final en lugar de subir el tono.',
    'Para un hispanohablante, lo que más ayuda: entrena los tonos con la mano que sube y baja, y escucha mucho a un nativo.',
  ],
  sounds: [
    { id: 'tones', symbol: 'los 4 tonos', example: 'mā má mǎ mà', ipa: '¯ ˊ ˇ ˋ', tip: '妈 mā (mamá), 麻 má (cáñamo), 马 mǎ (caballo), 骂 mà (regañar). Mismo «ma», cuatro palabras. Dibuja la curva con la mano al decirlas.', pair: ['mā', 'mà'] },
    { id: 'bpk', symbol: 'b, d, g (sin soplo)', example: 'bà, dà, gē', ipa: '/p/ · /t/ · /k/', tip: 'Ojo: en pinyin «b, d, g» suenan como tu «p, t, k» españolas (sin soplo de aire). Es lo opuesto de lo que parece.' },
    { id: 'pkt', symbol: 'p, t, k (con soplo)', example: 'pà, tā, kě', ipa: '/pʰ/ · /tʰ/ · /kʰ/', tip: 'Igual que b, d, g pero soltando un golpe de aire. Pon un papel delante de la boca: debe moverse con «pà» y no con «bà».', pair: ['bà', 'pà'] },
    { id: 'zh', symbol: 'zh, ch, sh, r', example: 'zhōng, chī, shì, rén', ipa: '/ʈʂ/ · /ʈʂʰ/ · /ʂ/ · /ʐ/', tip: 'Consonantes retroflejas: la punta de la lengua se levanta y curva hacia atrás. Ni «ch» chilena ni «sh» suave. «r» es una «sh» con voz, no una «r» española.', pair: ['shì', 'sì'] },
    { id: 'zcs', symbol: 'z, c, s', example: 'zì, cì, sì', ipa: '/ts/ · /tsʰ/ · /s/', tip: 'z = «ts» sin soplo (como «tz» de «pizza»); c = «ts» con soplo; s = tu «s» (pronúnciala completa, no la aspires).' },
    { id: 'jqx', symbol: 'j, q, x', example: 'jī, qī, xī', ipa: '/tɕ/ · /tɕʰ/ · /ɕ/', tip: 'Lengua plana y adelante, sonriendo. j = «y» + «ch» suave; q = lo mismo con soplo; x = una «s» suave y fina. Siempre se escriben con i o ü.' },
    { id: 'u', symbol: 'ü', example: 'nǚ, lǜ', ipa: '/y/', tip: 'Di «i» y redondea los labios como para decir «u» (igual que la ü alemana y la u francesa).', pair: ['nǚ', 'nǐ'] },
    { id: 'ng', symbol: '-n y -ng', example: 'xīn, xīng', ipa: '/n/ · /ŋ/', tip: '-ng es la «n» de «tengo» o «banco» (nasal de fondo de garganta), pero al final de la sílaba. Tu «n» final de «pan» es -n.', pair: ['xīn', 'xīng'] },
    { id: 'e', symbol: 'e', example: 'hē, kě', ipa: '/ɤ/', tip: 'Una «o» sin redondear los labios, como si dijeras «o» con la boca de «e».' },
    { id: 'wy', symbol: 'w, y iniciales', example: 'wǒ, yī', ipa: '/w/ · /j/', tip: 'w = «u» rápida («uo»); y = tu «i» rápida o «y» suave de «yo».' },
    { id: 'sandhi', symbol: 'tono 3 + tono 3', example: 'nǐ hǎo', ipa: 'ní hǎo', tip: 'El primero se pronuncia con tono 2. Se escribe nǐ hǎo, se dice ní hǎo.' },
    { id: 'neutral', symbol: 'tono neutro', example: 'xièxie, nǐmen', ipa: '', tip: 'Sílaba corta y ligera, sin tono propio: la segunda de «xièxie», «bàba». No se enfatiza.' },
  ],
  phrases: [
    { id: 'zh-1', target: '你好', roman: 'nǐ hǎo', figurada: 'ní jao', es: 'Hola', note: 'Dos tonos 3: se dice «ní hǎo».' },
    { id: 'zh-2', target: '我叫安娜', roman: 'wǒ jiào Ānnà', es: 'Me llamo Ana', note: 'jiào: tono 4, cae.' },
    { id: 'zh-3', target: '很高兴认识你', roman: 'hěn gāoxìng rènshi nǐ', es: 'Mucho gusto', note: 'r de rèn = «sh» con voz.' },
    { id: 'zh-4', target: '我来自智利', roman: 'wǒ láizì Zhìlì', es: 'Soy de Chile', note: 'zh: lengua curvada hacia atrás.' },
    { id: 'zh-5', target: '这个多少钱？', roman: 'zhège duōshao qián?', es: '¿Cuánto cuesta esto?', note: 'qián con soplo de aire.' },
    { id: 'zh-6', target: '厕所在哪里？', roman: 'cèsuǒ zài nǎlǐ?', es: '¿Dónde está el baño?' },
    { id: 'zh-7', target: '我不明白', roman: 'wǒ bù míngbai', es: 'No entiendo', note: 'ng final: la n de «tengo».' },
    { id: 'zh-8', target: '请说慢一点', roman: 'qǐng shuō màn yìdiǎn', es: 'Hable más despacio, por favor' },
    { id: 'zh-9', target: '谢谢', roman: 'xièxie', es: 'Gracias', note: 'Segunda sílaba neutra y corta.' },
    { id: 'zh-10', target: '我想要一杯咖啡', roman: 'wǒ xiǎng yào yì bēi kāfēi', es: 'Quisiera un café' },
    { id: 'zh-11', target: '现在几点？', roman: 'xiànzài jǐ diǎn?', es: '¿Qué hora es?' },
    { id: 'zh-12', target: '我在学习中文', roman: 'wǒ zài xuéxí Zhōngwén', es: 'Estoy aprendiendo chino' },
    { id: 'zh-13', target: '对不起', roman: 'duìbuqǐ', es: 'Disculpe / Lo siento' },
    { id: 'zh-14', target: '明天见', roman: 'míngtiān jiàn', es: 'Hasta mañana' },
    { id: 'zh-15', target: '再见', roman: 'zàijiàn', es: 'Adiós' },
  ],
};

export const LANGUAGES: Language[] = [en, zh, ru, de, fr];
export const languageById = (id: string): Language | undefined => LANGUAGES.find((l) => l.id === id);

/** Métodos de estudio que usa el apartado, con la razón de cada uno. */
export const METHODS: { title: string; how: string }[] = [
  { title: 'Repaso espaciado', how: 'Cada tarjeta vuelve justo antes de olvidarla: primero en 1 día, luego 3, luego más. Fallar la devuelve en 10 minutos. Es la forma más eficiente de memorizar vocabulario y frases.' },
  { title: 'Recuerdo activo', how: 'Antes de ver la respuesta, intenta decirla en voz alta. Recordar con esfuerzo fija más que releer.' },
  { title: 'Escuchar, repetir, comparar (shadowing)', how: 'En inglés lees cómo suena escrito en español de Chile, lo dices y la app marca las palabras a corregir. En los otros idiomas además puedes oírlo con la voz del teléfono.' },
  { title: 'Pares mínimos', how: 'Pares como ship/sheep o bà/pà que solo se diferencian por un sonido. Entrenan justo los sonidos que tu español no distingue.' },
  { title: 'Poco cada día', how: '10 a 15 minutos diarios rinden más que dos horas el fin de semana. El repaso del día aparece solo.' },
  { title: 'Input comprensible', how: 'Conversa con el tutor de IA con frases cortas. En inglés, «Rutina 30 min» tiene situaciones para contestar hablando.' },
];

/** Recursos de la comunidad: enlaces de las listas «awesome-language-learning» (MIT y CC0). Solo enlaces, no se copia su contenido. */
export const RESOURCES: { label: string; url: string }[] = [
  { label: 'Lista de recursos (IgnacioLD, CC0)', url: 'https://github.com/IgnacioLD/awesome-language-learning' },
  { label: 'Lista de recursos (jqhoogland, MIT)', url: 'https://github.com/jqhoogland/awesome-language-learning' },
  { label: 'Mimora: entrenador de pronunciación (MIT)', url: 'https://github.com/vikonix/Mimora' },
];

/** Mensaje para empezar a practicar con el tutor de IA (entra en el cuadro del chat; se envía al tocar enviar). */
export function tutorPrompt(language: Language): string {
  return (
    `Eres mi tutor de ${language.name.toLowerCase()} (${language.native}). Soy chileno y hablo español de Chile. ` +
    `Habla conmigo en ${language.name.toLowerCase()} con frases cortas, con la traducción al español entre paréntesis. ` +
    'Si me equivoco, corrígeme con una explicación breve y, cuando sea un problema de pronunciación, compara con cómo suena el español de Chile ' +
    '(por ejemplo la s aspirada, la j de «gente», que no distingo b de v). Termina siempre con una pregunta sencilla para seguir. ' +
    'Empieza saludándome y preguntándome cómo estoy.'
  );
}
