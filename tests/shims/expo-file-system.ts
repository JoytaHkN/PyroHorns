// En node no hay archivos de la app: un sustituto mínimo para que el código que los toca se pueda cargar en las pruebas.
export class File {
  uri: string;
  exists = false;
  constructor(..._parts: unknown[]) {
    this.uri = 'file:///shim';
  }
  copy() {}
  delete() {}
}
export class Directory {
  exists = false;
  constructor(..._parts: unknown[]) {}
  create() {}
}
export const Paths = { document: '/shim/document', cache: '/shim/cache' };
