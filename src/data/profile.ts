/** Datos que se piden en un registro típico (P55-A, pedido el 2026-12-01). Todos opcionales. */
export const PROFILE_FIELDS: readonly { key: string; label: string; placeholder: string; keyboard?: 'email-address' | 'phone-pad' | 'numeric' | 'url' }[] = [
  { key: 'nombre', label: 'Nombre', placeholder: 'Cómo te llamas' },
  { key: 'apellidos', label: 'Apellidos', placeholder: '' },
  { key: 'apodo', label: 'Apodo', placeholder: 'Cómo prefieres que te digan' },
  { key: 'nacimiento', label: 'Fecha de nacimiento', placeholder: 'dd/mm/aaaa' },
  { key: 'genero', label: 'Género', placeholder: 'Como lo indiques tú' },
  { key: 'correo', label: 'Correo', placeholder: 'tu@correo.com', keyboard: 'email-address' },
  { key: 'telefono', label: 'Teléfono', placeholder: '+56 9 ...', keyboard: 'phone-pad' },
  { key: 'pais', label: 'País', placeholder: '' },
  { key: 'ciudad', label: 'Ciudad o localidad', placeholder: '' },
  { key: 'direccion', label: 'Dirección', placeholder: 'Calle y número' },
  { key: 'codigo_postal', label: 'Código postal', placeholder: '', keyboard: 'numeric' },
  { key: 'idioma', label: 'Idiomas', placeholder: 'Español, inglés…' },
  { key: 'ocupacion', label: 'Ocupación', placeholder: '' },
  { key: 'empresa', label: 'Empresa o estudios', placeholder: '' },
  { key: 'web', label: 'Sitio web', placeholder: 'https://', keyboard: 'url' },
  { key: 'intereses', label: 'Intereses', placeholder: 'Lo que te gusta hacer' },
];

export const fieldLabel = (key: string) => PROFILE_FIELDS.find((f) => f.key === key)?.label ?? key;
