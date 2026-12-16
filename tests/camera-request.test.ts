import { cameraRequest } from '@/lib/camera-request';
import { check, done } from './helpers';

check(cameraRequest('sácame una foto') === true, 'sácame una foto');
check(cameraRequest('tómame una foto') === true, 'tómame una foto');
check(cameraRequest('@foto') === true, 'orden @foto');
check(cameraRequest('usa la cámara') === true, 'usa la cámara');
check(cameraRequest('¿puedes sacarme una foto?') === false, 'sin el verbo exacto no se dispara (evita falsos positivos)');
check(cameraRequest('genera una imagen de un gato') === false, 'pedir una imagen generada no es pedir la cámara');
check(cameraRequest('hola, ¿cómo estás?') === false, 'un saludo cualquiera no dispara la cámara');
done();
