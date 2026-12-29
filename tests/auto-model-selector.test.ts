import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  capabilityScore,
  pickBestAvailableModel,
  sortModelsByCapability,
  type AutoModelCandidate,
} from '../src/lib/auto-model-selector';

const sample: AutoModelCandidate[] = [
  {
    id: 'm-mid',
    label: 'Modelo Medio',
    provider: 'opencode',
    available: true,
    scores: { coding: 70, reasoning: 70, tools: 70 },
  },
  {
    id: 'm-top-off',
    label: 'Modelo Top Sin Cupo',
    provider: 'openrouter',
    available: false,
    scores: { coding: 95, reasoning: 95, tools: 90 },
  },
  {
    id: 'm-top-on',
    label: 'Modelo Top Disponible',
    provider: 'openrouter',
    available: true,
    scores: { coding: 95, reasoning: 95, tools: 90 },
  },
];

test('capabilityScore pondera programación, razonamiento y herramientas', () => {
  assert.equal(capabilityScore({ coding: 100, reasoning: 100, tools: 100 }), 100);
  assert.equal(capabilityScore({ coding: 0, reasoning: 0, tools: 0 }), 0);
});

test('sortModelsByCapability ordena primero por capacidad y luego por disponibilidad', () => {
  const sorted = sortModelsByCapability(sample);
  assert.equal(sorted[0]?.id, 'm-top-on');
  assert.equal(sorted[1]?.id, 'm-top-off');
  assert.equal(sorted[2]?.id, 'm-mid');
});

test('pickBestAvailableModel devuelve el mejor modelo disponible', () => {
  const onlyOff = sample.filter((m) => m.id !== 'm-top-on');
  assert.equal(pickBestAvailableModel(onlyOff)?.id, 'm-mid');
});
