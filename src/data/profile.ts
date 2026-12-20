import { COUNTRIES } from './countries';

/** Datos que se piden en un registro típico (P55-A, pedido el 2026-12-01). Todos opcionales. */
export interface ProfileFieldDef {
  key: string;
  label: string;
  placeholder: string;
  keyboard?: 'email-address' | 'phone-pad' | 'numeric' | 'url';
  /** Cómo se rellena: escribiendo (por defecto), eligiendo una fecha, una opción o varias. */
  kind?: 'date' | 'choice' | 'multi';
  options?: readonly string[];
  /** A qué apartado de «Mi perfil» pertenece: quién soy (identidad) o lo que el asistente usa como contexto. */
  scope: ProfileScope;
}

export type ProfileScope = 'identidad' | 'contexto';

const GENDERS = ['Mujer', 'Hombre', 'No binario', 'Prefiero no decirlo'];
const LANGUAGES = ['Español', 'Inglés', 'Portugués', 'Francés', 'Alemán', 'Italiano', 'Mapudungun', 'Quechua', 'Aimara', 'Guaraní', 'Catalán', 'Chino', 'Japonés', 'Coreano', 'Ruso', 'Árabe', 'Lengua de señas'];
const INTERESTS = ['Música', 'Deporte', 'Fútbol', 'Cine y series', 'Lectura', 'Videojuegos', 'Tecnología', 'Programación', 'Ciberseguridad', 'Cocina', 'Viajes', 'Naturaleza', 'Pesca', 'Camping', 'Ciclismo', 'Fotografía', 'Arte', 'Historia', 'Ciencia', 'Autos y motos', 'Mascotas', 'Jardinería', 'Finanzas', 'Salud'];

export const PROFILE_FIELDS: readonly ProfileFieldDef[] = [
  { key: 'nombre', label: 'Nombre', placeholder: 'Cómo te llamas', scope: 'identidad' },
  { key: 'apellidos', label: 'Apellidos', placeholder: '', scope: 'identidad' },
  { key: 'apodo', label: 'Apodo', placeholder: 'Cómo prefieres que te digan', scope: 'identidad' },
  { key: 'nacimiento', label: 'Fecha de nacimiento', placeholder: '', kind: 'date', scope: 'identidad' },
  { key: 'genero', label: 'Género', placeholder: 'Elegir', kind: 'choice', options: GENDERS, scope: 'identidad' },
  { key: 'correo', label: 'Correo', placeholder: 'tu@correo.com', keyboard: 'email-address', scope: 'identidad' },
  { key: 'telefono', label: 'Teléfono', placeholder: '+56 9 ...', keyboard: 'phone-pad', scope: 'identidad' },
  { key: 'pais', label: 'País', placeholder: 'Elegir', kind: 'choice', options: COUNTRIES.map((c) => c.name), scope: 'identidad' },
  { key: 'ciudad', label: 'Ciudad o localidad', placeholder: '', scope: 'identidad' },
  { key: 'direccion', label: 'Dirección', placeholder: 'Calle y número', scope: 'identidad' },
  { key: 'codigo_postal', label: 'Código postal', placeholder: '', keyboard: 'numeric', scope: 'identidad' },
  { key: 'idioma', label: 'Idiomas', placeholder: 'Elegir', kind: 'multi', options: LANGUAGES, scope: 'contexto' },
  { key: 'ocupacion', label: 'Ocupación', placeholder: '', scope: 'contexto' },
  { key: 'empresa', label: 'Empresa o estudios', placeholder: '', scope: 'contexto' },
  { key: 'web', label: 'Sitio web', placeholder: 'tusitio.com', keyboard: 'url', scope: 'identidad' },
  { key: 'intereses', label: 'Intereses', placeholder: 'Elegir', kind: 'multi', options: INTERESTS, scope: 'contexto' },
];

export const fieldLabel = (key: string) => PROFILE_FIELDS.find((f) => f.key === key)?.label ?? key;

/** Campos de un apartado, en el orden del formulario. */
export const fieldsOf = (scope: ProfileScope): ProfileFieldDef[] => PROFILE_FIELDS.filter((f) => f.scope === scope);

/**
 * Apartado al que pertenece una fila guardada: los campos, el suyo; la foto, identidad; las notas libres (sin campo) y cualquier
 * campo que ya no exista, contexto (así nada guardado queda sin dueño).
 */
export const scopeOf = (field?: string): ProfileScope => (field === 'foto' ? 'identidad' : (PROFILE_FIELDS.find((f) => f.key === field)?.scope ?? 'contexto'));
