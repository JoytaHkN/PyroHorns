/** Guías de emergencia propias, cortas y en español, para Chile. Funcionan sin internet. */
export const EMERGENCY_PHONES = [
  { label: 'Ambulancia (SAMU)', number: '131', emoji: '🚑' },
  { label: 'Bomberos', number: '132', emoji: '🚒' },
  { label: 'Carabineros', number: '133', emoji: '🚓' },
  { label: 'PDI', number: '134', emoji: '🕵️' },
];

export interface Guide {
  id: string;
  title: string;
  emoji: string;
  what: string;
  text: string;
}

export const GUIDES: Guide[] = [
  {
    id: 'sismo', title: 'Terremoto y tsunami', emoji: '🌊', what: 'Qué hacer durante y después',
    text: '### Durante\n- Agáchate, cúbrete bajo un mueble firme y sujétate. Lejos de vidrios y cosas que caigan.\n- No corras ni uses escaleras o ascensor mientras tiembla.\n- En la calle: lejos de fachadas, postes y cables.\n\n### Si estás en la costa\n- Si cuesta mantenerse de pie o el sismo es muy largo, **evacúa sin esperar aviso**.\n- Sube sobre la **cota 30** (30 m sobre el mar) siguiendo las vías de evacuación, a pie.\n- No vuelvas hasta que lo indique la autoridad: pueden venir varias olas.\n\n### Después\n- Corta gas, luz y agua si hay daños u olor a gas.\n- Usa mensajes en vez de llamadas.\n- Espera réplicas.',
  },
  {
    id: 'incendio', title: 'Incendio', emoji: '🔥', what: 'Salir con vida',
    text: '- Avisa a Bomberos: **132**.\n- Solo intenta apagarlo si es pequeño y tienes salida a tu espalda.\n- Aceite en la sartén: **nunca agua**; tápalo y corta el gas.\n- Con humo, avanza agachado.\n- Toca la puerta antes de abrirla: si está caliente, busca otra salida.\n- Si se te prende la ropa: detente, tírate al suelo y rueda.\n- Una vez fuera, no vuelvas a entrar.',
  },
  {
    id: 'rcp', title: 'RCP y atragantamiento', emoji: '❤️', what: 'Cuando alguien no respira',
    text: '### No responde y no respira normal\n1. Llama al **131** y pon el altavoz.\n2. Boca arriba sobre suelo duro. Manos al centro del pecho.\n3. Comprime **5 a 6 cm**, **100 a 120 por minuto**, dejando que el pecho suba.\n4. Si sabes ventilar: 30 compresiones y 2 ventilaciones. Si no, solo compresiones sin parar.\n5. Si hay un desfibrilador (DEA), enciéndelo y sigue sus voces.\n\n### Atragantamiento (adulto o niño mayor de 1 año)\n- Si tose con fuerza, anímale a toser.\n- Si no puede hablar ni respirar: 5 golpes entre los omóplatos y 5 compresiones sobre el ombligo, hacia arriba. Repite.\n- Si pierde el conocimiento, empieza RCP.',
  },
  {
    id: 'heridas', title: 'Sangrado, quemaduras y golpes', emoji: '🩹', what: 'Primeros auxilios',
    text: '### Sangrado abundante\n- Presiona fuerte y sin soltar con un paño limpio.\n- No retires objetos clavados: sujétalos.\n- Torniquete solo en brazo o pierna y si la presión no basta; anota la hora.\n\n### Quemaduras\n- Agua corriente fresca **20 minutos**.\n- Sin hielo, pasta ni mantequilla. No revientes ampollas.\n\n### Golpe en la cabeza o cuello\n- No muevas a la persona salvo peligro.\n- Vómitos, sueño raro o confusión: urgencia.',
  },
  {
    id: 'agua', title: 'Agua segura', emoji: '💧', what: 'Beber sin enfermar',
    text: '- Guarda al menos **2 litros por persona y día** para varios días.\n- **Hervir** 1 minuto con burbujas (3 minutos en la cordillera, sobre 2.000 m).\n- **Cloro** doméstico sin perfume (hipoclorito 5–6 %): 2 gotas por litro, esperar 30 minutos. Si está turbia, fíltrala antes con tela y usa el doble.\n- Hervir y clorar no quita combustibles ni químicos.\n- No bebas agua de mar ni de inundación sin tratar.',
  },
  {
    id: 'luz', title: 'Corte de luz', emoji: '🔦', what: 'Horas o días sin energía',
    text: '- Linterna antes que velas.\n- **Nunca** braseros ni generadores dentro de la casa: el monóxido mata sin olor.\n- Abre el refrigerador lo mínimo: aguanta unas 4 horas; un congelador lleno, unas 48.\n- Ahorra batería: modo ahorro y brillo bajo. PyroHorns sigue funcionando sin internet.\n- Desenchufa equipos delicados por la subida al volver.',
  },
  {
    id: 'perdido', title: 'Perdido en el campo', emoji: '🧭', what: 'Quedarse, abrigarse y hacerse ver',
    text: '- **Detente** y piensa antes de caminar. Si te buscan, quedarte ayuda.\n- Llama al 133 y da referencias; manda tu ubicación por mensaje.\n- Abrigo primero: refugio del viento y la lluvia, aislado del suelo.\n- Señales: tres de algo (silbidos, luces, fogatas) es pedir auxilio.\n- Si caminas, deja marcas y baja hacia caminos solo con buena visibilidad.',
  },
];

export const KIT = [
  'Agua (2 L por persona y día)', 'Comida que no necesite cocina', 'Linterna y pilas', 'Radio a pilas', 'Botiquín', 'Remedios de uso diario y recetas',
  'Cargador o batería externa', 'Copias de documentos', 'Dinero en efectivo', 'Abrigo y mantas', 'Silbato', 'Mascarillas y artículos de higiene', 'Abrelatas y cortaplumas',
];

/** Otros recursos: solo enlaces (pesan demasiado o no tienen licencia para copiarlos). */
export const SURVIVAL_LINKS = [
  { label: 'Offline Emergency Library (enciclopedias y mapas para PC o USB, ≈ 87 GB)', url: 'https://github.com/elhajahmadj/offline-emergency-library' },
  { label: 'Offline Survival Project', url: 'https://github.com/dedsec1121fk/Offline-Survival-Project' },
  { label: 'Awesome Survival (lista de recursos)', url: 'https://github.com/alx-xlx/awesome-survival' },
  { label: 'Survival Manual con dibujos', url: 'https://github.com/ligi/SurvivalManual/wiki' },
];
