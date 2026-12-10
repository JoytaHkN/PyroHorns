import { artifactName, isArtifact } from '@/lib/artifact-name';
import { check, done } from './helpers';

check(isArtifact('html', '<p>') && isArtifact('', '<!DOCTYPE html><html>') && isArtifact('xml', '<svg viewBox="0 0 1 1">') && !isArtifact('js', 'const a = 1'), 'qué se puede ver');
check(artifactName('<title>Mi / checklist: v2</title>') === 'Mi checklist v2' && artifactName('<div>') === 'Artefacto', 'nombre sin caracteres raros');
done();
