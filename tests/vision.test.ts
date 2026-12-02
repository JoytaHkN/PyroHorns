// Visión (P77): formatos, nombres del complemento y mensajes.
import { LOCAL_MODELS, modelById } from '@/data/models';
import { DEFAULT_IMAGE_QUESTION, imageMessage, imageQuestion, isReadableImage, isUnreadableImage, isVisionModel, mmprojCandidates, mmprojFileName, visionErrorMessage } from '@/lib/vision';
import { parseIncoming } from '@/lib/incoming-parse';
import { OCR_QUESTION } from '@/lib/vision';
import { check, done } from './helpers';

check(isReadableImage('foto.JPG') && isReadableImage('a.png') && isReadableImage('b.gif') && !isReadableImage('c.webp') && !isReadableImage('d.txt'), 'formatos que lee el motor');
check(isUnreadableImage('IMG_1.HEIC') && isUnreadableImage('x.webp') && !isUnreadableImage('x.jpg'), 'formatos que no lee');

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
done();
