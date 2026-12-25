/** Fuera de Android no hay buzón ni visor de archivos. */
export const bankMailFetch = async (_host: string, _user: string, _password: string, _messageId: string, _uid: number): Promise<{ uid: number; date: number; raw: string }> => {
  throw new Error('Solo en Android');
};
export const viewFile = async (_path: string, _mime: string): Promise<void> => {
  throw new Error('Solo en Android');
};
