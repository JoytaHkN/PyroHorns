import { MATERIAL } from '@/data/material';
import { MATERIAL_BYTES, MATERIAL_FILES } from '@/data/material-files';
import { localName, rawUrl } from '@/lib/material';
import { check, done } from './helpers';

check(MATERIAL.every((m) => (MATERIAL_FILES[m.id]?.length ?? 0) > 0 && (MATERIAL_BYTES[m.id] ?? 0) > 0 && /^[0-9a-f]{40}$/.test(m.commit)), 'cada fuente tiene archivos y un commit fijo');
check(MATERIAL.every((m) => new Set(MATERIAL_FILES[m.id]!.map(localName)).size === MATERIAL_FILES[m.id]!.length), 'los nombres no se pisan');
check(localName('translations/es/lessons/3-NeuralNetworks/04-OwnFramework/README.md') === '3-NeuralNetworks · 04-OwnFramework.md', 'nombre con sus carpetas');
check(localName('translations/README-es.md') === 'README-es.md', 'guía suelta');
check(rawUrl(MATERIAL[3]!, 'Projects/1-Beginner/Bin2Dec-App.md') === 'https://raw.githubusercontent.com/florinpop17/app-ideas/9e8dd00f10b881babc273d66949b7ffa0e310097/Projects/1-Beginner/Bin2Dec-App.md', 'baja del commit fijo');
done();
