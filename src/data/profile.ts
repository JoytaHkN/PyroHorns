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
}

const GENDERS = ['Mujer', 'Hombre', 'No binario', 'Prefiero no decirlo'];
const LANGUAGES = ['Español', 'Inglés', 'Portugués', 'Francés', 'Alemán', 'Italiano', 'Mapudungun', 'Quechua', 'Aimara', 'Guaraní', 'Catalán', 'Chino', 'Japonés', 'Coreano', 'Ruso', 'Árabe', 'Lengua de señas'];
const INTERESTS = ['Música', 'Deporte', 'Fútbol', 'Cine y series', 'Lectura', 'Videojuegos', 'Tecnología', 'Programación', 'Ciberseguridad', 'Cocina', 'Viajes', 'Naturaleza', 'Pesca', 'Camping', 'Ciclismo', 'Fotografía', 'Arte', 'Historia', 'Ciencia', 'Autos y motos', 'Mascotas', 'Jardinería', 'Finanzas', 'Salud'];

export const PROFILE_FIELDS: readonly ProfileFieldDef[] = [
  { key: 'nombre', label: 'Nombre', placeholder: 'Cómo te llamas' },
  { key: 'apellidos', label: 'Apellidos', placeholder: '' },
  { key: 'apodo', label: 'Apodo', placeholder: 'Cómo prefieres que te digan' },
  { key: 'nacimiento', label: 'Fecha de nacimiento', placeholder: '', kind: 'date' },
  { key: 'genero', label: 'Género', placeholder: 'Elegir', kind: 'choice', options: GENDERS },
  { key: 'correo', label: 'Correo', placeholder: 'tu@correo.com', keyboard: 'email-address' },
  { key: 'telefono', label: 'Teléfono', placeholder: '+56 9 ...', keyboard: 'phone-pad' },
  { key: 'pais', label: 'País', placeholder: 'Elegir', kind: 'choice', options: COUNTRIES.map((c) => c.name) },
  { key: 'ciudad', label: 'Ciudad o localidad', placeholder: '' },
  { key: 'direccion', label: 'Dirección', placeholder: 'Calle y número' },
  { key: 'codigo_postal', label: 'Código postal', placeholder: '', keyboard: 'numeric' },
  { key: 'idioma', label: 'Idiomas', placeholder: 'Elegir', kind: 'multi', options: LANGUAGES },
  { key: 'ocupacion', label: 'Ocupación', placeholder: '' },
  { key: 'empresa', label: 'Empresa o estudios', placeholder: '' },
  { key: 'web', label: 'Sitio web', placeholder: 'tusitio.com', keyboard: 'url' },
  { key: 'intereses', label: 'Intereses', placeholder: 'Elegir', kind: 'multi', options: INTERESTS },
];

export const fieldLabel = (key: string) => PROFILE_FIELDS.find((f) => f.key === key)?.label ?? key;
