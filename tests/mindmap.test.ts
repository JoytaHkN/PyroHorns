import { flatten, parseOutline } from '@/lib/mindmap';
import { check, done } from './helpers';

// El formato que se le pide (y que Qwen3 1.7B respetó en las dos pruebas).
const a = parseOutline('## Protocolo OSPF\n\n- Estado de enlace.\n- Usa Hello.\n\n## Costo\n\n- Depende del ancho de banda.', 'Redes');
check(a.text === 'Redes' && a.children.map((c) => c.text).join('|') === 'Protocolo OSPF|Costo' && a.children[0]!.children.length === 2, 'secciones y puntos');
// Lo que escribía antes: etiquetas y sangrías cada vez más hondas.
const b = parseOutline('- **Tema Central:** Conmutación\n  - **Rama Principal:** OSPF\n    - **Subidea:** El proceso\n      - **Subsubidea:** Vecinos\n        - **Subsubsubidea:** Hello\n  - **Rama Principal:**', 'Redes');
check(b.text === 'Conmutación' && b.children.length === 1 && b.children[0]!.text === 'OSPF', 'sin etiquetas y el tronco al centro');
check(flatten(b.children[0]!).map((x) => `${x.depth}${x.text}`).join('|') === '0El proceso|1Vecinos|2Hello', 'profundidad con tope');
check(parseOutline('', 'Vacío').children.length === 0, 'sin texto no hay ramas');
done();
