/**
 * Material de estudio abierto (plan del 2026-12-09). No viaja en el APK: se baja de GitHub, de un commit fijo, solo cuando se pide.
 * Licencias comprobadas ese día con la API de GitHub. Lo que no tiene licencia clara queda solo como enlace, sin copiarlo.
 */
export interface Material {
  id: 'genai' | 'ia' | 'entrevistas' | 'ideas';
  label: string;
  what: string;
  repo: string;
  commit: string;
  license: string;
  author: string;
  language: 'español' | 'inglés';
}

export const MATERIAL: Material[] = [
  { id: 'genai', label: 'IA generativa para principiantes', what: 'Lecciones sobre modelos de lenguaje, instrucciones y aplicaciones.', repo: 'microsoft/generative-ai-for-beginners', commit: '6e34d08a1d20e294a153cd78cdc9f3b434b48b67', license: 'MIT', author: 'Microsoft', language: 'español' },
  { id: 'ia', label: 'IA para principiantes', what: 'Redes neuronales, visión y lenguaje, desde cero.', repo: 'microsoft/AI-For-Beginners', commit: '1ff3c870707ec312f4c4a3bba4eaf0d9e06456a3', license: 'MIT', author: 'Microsoft', language: 'español' },
  { id: 'entrevistas', label: 'Coding Interview University', what: 'Plan de estudio de informática para entrevistas técnicas.', repo: 'jwasham/coding-interview-university', commit: '2399df2f688ba9fafe11c399cc067d7270921bb1', license: 'CC-BY-SA-4.0', author: 'John Washam y colaboradores', language: 'español' },
  { id: 'ideas', label: 'Ideas de apps para practicar', what: 'Proyectos por nivel, con lo que debe hacer cada uno.', repo: 'florinpop17/app-ideas', commit: '9e8dd00f10b881babc273d66949b7ffa0e310097', license: 'MIT', author: 'Florin Pop y colaboradores', language: 'inglés' },
];

/** Solo enlaces: no se copia nada (sin licencia o con una que no permite integrarlo sin decidirlo). */
export const MATERIAL_LINKS: { label: string; url: string }[] = [
  { label: 'You Don’t Know JS (libros de JavaScript)', url: 'https://github.com/getify/You-Dont-Know-JS' },
  { label: 'System Design Primer', url: 'https://github.com/donnemartin/system-design-primer' },
  { label: 'Awesome Design Patterns', url: 'https://github.com/DovAmir/awesome-design-patterns' },
  { label: 'RealWorld: la misma app en muchos lenguajes', url: 'https://github.com/realworld-apps/realworld' },
  { label: 'Awesome Sysadmin', url: 'https://github.com/awesome-foss/awesome-sysadmin' },
];
