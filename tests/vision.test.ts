// Visión (P77): formatos, nombres del complemento y mensajes.
import { LOCAL_MODELS, modelById } from '@/data/models';
import { isImageModel, pickImageModel } from '@/lib/vision';
import { DEFAULT_IMAGE_QUESTION, imageMessage, imageQuestion, isReadableImage, isUnreadableImage, isVisionModel, mmprojCandidates, mmprojFileName, visionErrorMessage } from '@/lib/vision';
import { parseIncoming } from '@/lib/incoming-parse';
import { OCR_QUESTION } from '@/lib/vision';
import { check, done } from './helpers';

check(isReadableImage('foto.JPG') && isReadableImage('a.png') && isReadableImage('c.webp') && isReadableImage('IMG_1.HEIC') && !isReadableImage('d.txt'), 'formatos que se pueden ver');
check(isUnreadableImage('logo.svg') && !isUnreadableImage('x.webp') && !isUnreadableImage('x.jpg'), 'solo SVG no');

const qwen = modelById('qwen3-vl-4b-q4');
const mini = modelById('minicpm-v-1b');
const chat = LOCAL_MODELS.find((m) => !m.mmproj)!;
check(isVisionModel(qwen) && isVisionModel(mini) && !isVisionModel(chat), 'solo los modelos con complemento ven imágenes');
check(mmprojFileName(qwen) === 'mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf', 'nombre del complemento de Qwen3-VL');
check(mmprojFileName(chat) === null && mmprojCandidates(chat).length === 0, 'sin complemento no hay nombre');
check(mmprojCandidates(mini).join('|') === 'mmproj-model-f16.gguf|mmproj-MiniCPM-V-4.7-1B-f16.gguf', 'MiniCPM-V: nombre original y el de datasets');
check(mmprojCandidates(qwen).length === 1, 'Qwen3-VL: un solo nombre');

check(imageQuestion('  ') === DEFAULT_IMAGE_QUESTION && imageQuestion(' ¿Qué marca es? ') === '¿Qué marca es?', 'pregunta por defecto o la del usuario');
check(imageMessage('') === '📷 Imagen adjunta' && imageMessage('¿Qué es?') === '📷 ¿Qué es?', 'texto del mensaje con imagen');
check(visionErrorMessage(new Error('java.lang.RuntimeException: No se pudo leer la imagen')) === 'No pude ver la imagen: No se pudo leer la imagen', 'error del motor, corto');
check(imageQuestion('hola', true) === OCR_QUESTION && imageMessage('hola', true) === '📷 Transcribir el texto', 'transcribir ignora el texto escrito');
check(parseIncoming('{"kind":"image","text":"/data/cache/vision-share-1.jpg"}')?.kind === 'image', 'imagen compartida: ruta normal');
check(parseIncoming('{"kind":"image","text":"content://x/1"}') === null, 'imagen compartida: solo rutas de archivo');
check(isImageModel(qwen) && isImageModel(mini) && !isImageModel(chat), 'modelos de imágenes por tipo');
check(isImageModel({ id: 'x', name: 'Algo-VL 2B', file: 'algo-vl-2b.gguf' }) && isImageModel({ id: 'y', name: 'LLaVA 7B', file: 'llava.gguf' }), 'y por el nombre, aunque sean nuevos');
check(!isImageModel({ id: 'lfm3', name: 'LFM3 1.7B', file: 'LFM3-1.7B.gguf' }) && !isImageModel({ id: 'c', name: 'Volvo', file: 'volvo.gguf' }), 'sin falsos positivos');
const all = LOCAL_MODELS;
check(pickImageModel(chat.id, null, all, (id) => id === 'minicpm-v-1b') === 'minicpm-v-1b', 'chat sin visión: el primero de imágenes listo');
check(pickImageModel(chat.id, 'qwen3-vl-4b-q4', all, () => true) === 'qwen3-vl-4b-q4', 'el elegido para imágenes manda');
check(pickImageModel('minicpm-v-1b', 'qwen3-vl-4b-q4', all, () => true) === 'minicpm-v-1b', 'si el chat ya es de imágenes, se usa ese');
check(pickImageModel(chat.id, 'qwen3-vl-4b-q4', all, () => false) === null, 'ninguno listo: nada');
check(pickImageModel(chat.id, 'nemotron-bolt-uncensored', all, () => true) === 'nemotron-bolt-uncensored', 'elegido a mano con complemento, aunque no sea «de imágenes»');
done();
