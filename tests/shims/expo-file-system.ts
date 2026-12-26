// En node no hay archivos de la app: un sustituto mínimo para que el código que los toca se pueda cargar en las pruebas.
export class File {
  uri: string;
  name: string;
  exists = false;
  constructor(...parts: unknown[]) {
    this.uri = typeof parts[0] === 'string' ? parts[0] : 'file:///shim';
    this.name = this.uri.split('/').pop() ?? '';
  }
  text(): string { return ''; }
  write(_data: string) {}
  writeSync(_data: string) {}
  copy() {}
  copySync() {}
  move(_dir: Directory) {}
  delete() {}
}
export class Directory {
  uri: string;
  name: string;
  exists = false;
  constructor(...parts: unknown[]) {
    this.uri = typeof parts[0] === 'string' ? parts[0] : 'file:///shim';
    this.name = this.uri.split('/').pop() ?? '';
  }
  create() {}
  delete() {}
  list(): (File | Directory)[] { return []; }
}
export const Paths = { document: '/shim/document', cache: '/shim/cache' };
