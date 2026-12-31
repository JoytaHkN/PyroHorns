// P072 (decisión B): el desplegable por grupos del selector de modelos — umbral de la rueda, agrupar por proveedor
// (OpenCode Go primero), abrir el grupo del elegido y filtrar con el buscador.
import { defaultOpenGroup, filterOptions, groupModels, WHEEL_MAX, type GroupOption } from '@/lib/model-wheel';
import { check, done } from './helpers';

const go = (id: string, label: string): GroupOption => ({ id: `oc:opencode-go/${id}`, label, hint: `opencode-go/${id}`, group: 'OpenCode Go', groupKey: 'opencode-go' });
const zen = (id: string, label: string): GroupOption => ({ id: `oc:opencode/${id}`, label, hint: `opencode/${id}`, group: 'OpenCode', groupKey: 'opencode' });
const otro = (id: string, label: string): GroupOption => ({ id: `oc:anthropic/${id}`, label, hint: `anthropic/${id}`, group: 'Anthropic', groupKey: 'anthropic' });

const muchos: GroupOption[] = [
  otro('claude', 'Claude'),
  zen('g1', 'Gratis 1'),
  zen('g2', 'Gratis 2'),
  go('a', 'GLM-5.4'),
  go('b', 'GPT-5.6'),
  go('c', 'Kimi'),
];

// El umbral de P072.
check(WHEEL_MAX === 8, 'la rueda se usa con 8 modelos o menos');

// Agrupar: OpenCode Go siempre primero, con ⭐; cada grupo conserva su nombre y sus modelos.
const grupos = groupModels(muchos);
check(grupos[0]?.key === 'opencode-go', 'OpenCode Go va primero');
check(grupos[0]?.star === true, 'OpenCode Go lleva ⭐');
check(grupos.find((g) => g.key === 'opencode')?.star === false, 'un grupo gratis no lleva ⭐');
check(grupos.length === 3, 'tres proveedores → tres grupos');
check(grupos[0]?.options.length === 3, 'el grupo de pago reúne sus tres modelos');
check(grupos.find((g) => g.key === 'anthropic')?.name === 'Anthropic', 'el grupo toma el nombre del proveedor');

// El orden relativo del resto se mantiene (estable salvo por subir OpenCode Go).
check(grupos[1]?.key === 'anthropic' && grupos[2]?.key === 'opencode', 'el resto conserva el orden de llegada');

// Modelos sin grupo caen en un único cajón.
check(groupModels([{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }]).length === 1, 'sin proveedor, un solo grupo');

// Abrir el grupo del modelo elegido; si no hay elegido, el primero.
check(defaultOpenGroup(grupos, 'oc:opencode/g1') === 'opencode', 'abre el grupo que trae el modelo elegido');
check(defaultOpenGroup(grupos, null) === 'opencode-go', 'sin elegido, abre el primero (OpenCode Go)');
check(defaultOpenGroup(grupos, 'no-existe') === 'opencode-go', 'con un id que ya no está, abre el primero');
check(defaultOpenGroup([], null) === null, 'sin grupos no hay nada que abrir');

// El buscador filtra por nombre, pista o id; sin texto, todo.
check(filterOptions(muchos, '').length === muchos.length, 'sin texto, la lista completa');
check(filterOptions(muchos, 'glm').length === 1 && filterOptions(muchos, 'glm')[0]?.id === 'oc:opencode-go/a', 'busca por nombre');
check(filterOptions(muchos, 'opencode-go/b').length === 1, 'busca por la pista técnica');
check(filterOptions(muchos, 'GRATIS').length === 2, 'el buscador ignora mayúsculas');
check(filterOptions([{ id: 'x', label: 'Modelo X', description: 'Construir y planificar' }], 'planificar').length === 1, 'el buscador también encuentra la descripción');
check(filterOptions(muchos, 'zzz').length === 0, 'sin coincidencias, lista vacía');

done();
