/** ¿El mensaje pide la vista previa? («genérame la vista previa», «quiero ver el preview», «previsualiza la página»). Puro. */
export const asksForPreview = (text: string): boolean => /vista\s+previa|previsualiz|\bpreview\b/i.test(text.normalize('NFC'));
