import { asksForPreview } from '@/lib/preview-ask';
import { check, done } from './helpers';

check(asksForPreview('genérame la vista previa del chat') && asksForPreview('Quiero la VISTA  PREVIA') && asksForPreview('muéstrame un preview') && asksForPreview('previsualiza la página') && asksForPreview('haz una previsualización'), 'frases que piden la vista previa');
check(!asksForPreview('arregla el botón de enviar') && !asksForPreview('corre las pruebas') && !asksForPreview('') && !asksForPreview('revisa la previa del contrato'), 'otras frases no la piden');
done();
