// Modelos reales de Gemini, OpenRouter y NVIDIA: dirección de la lista y qué se deja.
import { modelsUrl, newOnes, niceName, parseLive } from '@/lib/cloud-models';
import { check, done } from './helpers';

check(modelsUrl('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions') === 'https://generativelanguage.googleapis.com/v1beta/openai/models' && modelsUrl('https://openrouter.ai/api/v1/chat/completions') === 'https://openrouter.ai/api/v1/models' && modelsUrl('https://integrate.api.nvidia.com/v1/chat/completions') === 'https://integrate.api.nvidia.com/v1/models', 'la lista de modelos de cada proveedor');
const gemini = parseLive('google', { data: [{ id: 'models/gemini-2.5-flash' }, { id: 'models/gemini-embedding-001' }, { id: 'models/imagen-4' }, { id: 'models/gemma-3-27b-it' }, { id: 'models/veo-3' }, { id: 'models/gemini-2.5-flash' }] });
check(gemini.map((m) => m.apiModel).join() === 'gemini-2.5-flash,gemma-3-27b-it', 'Gemini: sin el prefijo «models/», sin repetidos ni imágenes, video o embeddings');
const router = parseLive('openrouter', { data: [{ id: 'nvidia/nemotron-3:free' }, { id: 'openai/gpt-5' }, { id: 'google/gemma-4-31b-it:free' }] });
check(router.map((m) => m.apiModel).join() === 'google/gemma-4-31b-it:free,nvidia/nemotron-3:free', 'OpenRouter: solo los gratis, en orden');
const nvidia = parseLive('nvidia', { data: [{ id: 'nvidia/nv-embedqa-e5-v5' }, { id: 'meta/llama-3.3-70b-instruct' }, { id: 'nvidia/nemotron-3-super' }] });
check(nvidia.length === 2 && nvidia[0]!.apiModel === 'meta/llama-3.3-70b-instruct', 'NVIDIA: los de chat, sin embeddings');
check(parseLive('google', null).length === 0 && parseLive('google', { data: 'x' as never }).length === 0 && parseLive('google', { models: [{ name: 'models/gemini-x' }] }).length === 1, 'respuestas raras no rompen');
check(niceName('models/gemini-2.5-flash') === 'gemini 2.5 flash' && niceName('google/gemma-4:free') === 'gemma 4 (free)', 'nombres legibles');
check(parseLive('nvidia', { data: Array.from({ length: 300 }, (_, i) => ({ id: `a/m${i}` })) }).length === 120, 'tope de 120');
check(Array.isArray(newOnes('nvidia', [{ apiModel: 'nuevo/x', name: 'x' }])) && newOnes('nvidia', [{ apiModel: 'nuevo/x', name: 'x' }]).length === 1, 'solo los nuevos');
done();
