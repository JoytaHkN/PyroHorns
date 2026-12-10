/**
 * Seguir el final de una conversación solo si el usuario está ahí. Antes cada trozo de respuesta saltaba abajo y no se podía
 * subir a leer mientras escribía. Puro.
 */
export const isNearBottom = (offset: number, viewport: number, content: number, slack = 80): boolean => content - viewport - offset <= slack;
