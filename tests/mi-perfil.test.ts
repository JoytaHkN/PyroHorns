import { PROFILE_FIELDS, fieldsOf, scopeOf } from '@/data/profile';
import { instructionFor, profileContextForModel, setSurroundings } from '@/lib/engine';
import { DEFAULT_PREFS, preferencesPrompt } from '@/lib/profile-prefs';
import { hasPrivate, sharedProfile } from '@/lib/profile-private';
import { countsOf, summaryOf } from '@/lib/profile-summary';
import { systemPrompt } from '@/lib/system-prompt';
import { useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import type { ProfileEntry } from '@/types/chat';
import { check, done } from './helpers';

const e = (id: string, text: string, field?: string, share?: boolean): ProfileEntry => ({ id, text, createdAt: 1, ...(field ? { field } : {}), ...(share === false ? { share } : {}) });
const all = [
  e('1', 'Ana', 'nombre'), e('2', 'Soto', 'apellidos'), e('3', 'Anita', 'apodo'), e('4', 'Temuco', 'ciudad'),
  e('5', 'ana@correo.cl', 'correo'), e('6', '+56 9 1234 5678', 'telefono'), e('7', 'Calle 1', 'direccion'), e('8', '4780000', 'codigo_postal'),
  e('9', 'Ingeniera', 'ocupacion'), e('10', 'Ajedrez', 'intereses'), e('11', 'foto.jpg', 'foto'),
  e('12', 'Prefiero ejemplos cortos'), e('13', 'Mi gata se llama Luna', undefined, false),
];

// Reparto de los 16 campos: 12 de identidad y 4 de contexto; país y ciudad son de identidad.
check(fieldsOf('identidad').length === 12 && fieldsOf('contexto').length === 4 && PROFILE_FIELDS.length === 16, '12 de identidad y 4 de contexto');
check(['ocupacion', 'empresa', 'intereses', 'idioma'].every((k) => scopeOf(k) === 'contexto'), 'ocupación, empresa, intereses e idiomas son contexto');
check(scopeOf('pais') === 'identidad' && scopeOf('ciudad') === 'identidad' && scopeOf('foto') === 'identidad', 'país, ciudad y foto son identidad');
check(scopeOf(undefined) === 'contexto' && scopeOf('campo-viejo') === 'contexto', 'las notas y los campos desconocidos son contexto: nada queda sin dueño');
check(new Set(PROFILE_FIELDS.map((f) => f.key)).size === 16, 'ningún campo está duplicado entre apartados');

// Lo que recibe el modelo: sin cambios si no se toca nada, y P61 siempre.
const base = sharedProfile(all).join(' | ');
check(base.includes('Nombre: Ana Soto') && base.includes('Apodo: Anita') && base.includes('Ciudad o localidad: Temuco') && base.includes('Ocupación: Ingeniera') && base.includes('Prefiero ejemplos cortos'), 'por defecto el asistente recibe lo de siempre');
check(!base.includes('ana@correo.cl') && !base.includes('1234') && !base.includes('Calle 1') && !base.includes('4780000') && !base.includes('foto.jpg'), 'P61: correo, teléfono, dirección, código postal y foto no llegan');
check(!base.includes('Luna'), 'una nota marcada «no usar» no llega');
const noIdentity = sharedProfile(all, { identidad: false, contexto: true }).join(' | ');
check(!noIdentity.includes('Ana') && !noIdentity.includes('Temuco') && noIdentity.includes('Ingeniera') && noIdentity.includes('Prefiero ejemplos cortos'), 'sin identidad: solo llega el contexto');
const noContext = sharedProfile(all, { identidad: true, contexto: false }).join(' | ');
check(noContext.includes('Ana') && !noContext.includes('Ingeniera') && !noContext.includes('Prefiero'), 'sin contexto: solo llega la identidad');
check(sharedProfile(all, { identidad: false, contexto: false }).length === 0, 'con los dos apagados no llega nada');
check(hasPrivate(all), 'hasPrivate no depende de los interruptores (el modelo sigue sin ver el contacto)');

// Preferencias: cada una produce su frase y «auto» no cambia nada.
check(preferencesPrompt(DEFAULT_PREFS, ['Nombre: Ana']) === '', '«como siempre» no añade nada');
check(preferencesPrompt({ ...DEFAULT_PREFS, language: 'en' }).includes('inglés'), 'idioma de respuesta');
check(preferencesPrompt({ ...DEFAULT_PREFS, style: 'formal' }).includes('usted') && preferencesPrompt({ ...DEFAULT_PREFS, style: 'cercano' }).includes('tuteando'), 'estilo');
check(preferencesPrompt({ ...DEFAULT_PREFS, address: 'apodo' }, ['Nombre: Ana Soto', 'Apodo: Anita']).includes('«Anita»'), 'tratamiento por apodo');
check(preferencesPrompt({ ...DEFAULT_PREFS, address: 'nombre' }, ['Nombre: Ana Soto', 'Apodo: Anita']).includes('«Ana»'), 'tratamiento por nombre (solo el primero)');
check(preferencesPrompt({ ...DEFAULT_PREFS, address: 'apodo' }, ['Nombre: Ana']).includes('«Ana»'), 'sin apodo cae al nombre');
check(preferencesPrompt({ ...DEFAULT_PREFS, address: 'apodo' }, []) === '', 'si el asistente no puede ver ningún nombre, no inventa uno');
check(preferencesPrompt({ ...DEFAULT_PREFS, address: 'ninguno' }, ['Nombre: Ana']).includes('No llames'), 'sin nombre');

// Nivel de detalle: sustituye la regla de largo de siempre, local y nube.
const legacy = systemPrompt('lfm3-1.7b');
check(legacy.includes('breve y directa') && systemPrompt('lfm3-1.7b', undefined, undefined, 'auto') === legacy, '«como siempre» deja la instrucción idéntica');
const detailed = systemPrompt('lfm3-1.7b', undefined, undefined, 'detallado');
check(detailed.includes('Responde con detalle') && !detailed.includes('breve y directa') && detailed.includes('idioma del usuario'), 'detallado reemplaza la brevedad y conserva el idioma');
check(systemPrompt('lfm3-1.7b', undefined, undefined, 'breve').includes('breve y directa'), 'breve');

// El motor: la instrucción real lleva el perfil y las preferencias, y la vista de privacidad muestra eso mismo.
useChat.setState({ profile: all });
useSettings.setState({ prefs: { language: 'fr', style: 'formal', detail: 'detallado', address: 'apodo' }, profileUse: { identidad: true, contexto: true } });
const surroundings = () => ({ device: 'Pixel', build: 'x', voice: 'Whisper', profile: sharedProfile(useChat.getState().profile, useSettings.getState().profileUse), hidden: hasPrivate(useChat.getState().profile) });
setSurroundings(surroundings);
const prompt = instructionFor('lfm3-1.7b');
const sent = profileContextForModel();
check(prompt.includes(sent.profile) && sent.profile.includes('Ana Soto') && prompt.includes(sent.preferences), 'la vista de privacidad es exactamente lo que lleva la instrucción');
check(sent.preferences.includes('francés') && sent.preferences.includes('usted') && sent.preferences.includes('«Anita»') && prompt.includes('Responde con detalle'), 'las preferencias llegan al modelo');
check(!prompt.includes('ana@correo.cl') && !prompt.includes('Calle 1') && sent.hidden, 'la instrucción no lleva datos de contacto');
useSettings.getState().setProfileUse('identidad', false);
const without = profileContextForModel();
check(!without.profile.includes('Ana') && without.profile.includes('Ingeniera') && !without.preferences.includes('Anita'), 'apagar la identidad la saca del modelo y del tratamiento');
useSettings.getState().setProfileUse('contexto', false);
check(profileContextForModel().profile === '' && !instructionFor('lfm3-1.7b').includes('Lo que el usuario escribió sobre sí mismo'), 'con todo apagado el modelo no recibe nada del perfil');
useSettings.getState().setProfileUse('identidad', true);
useSettings.getState().setProfileUse('contexto', true);

// Almacén: compartir por nota y borrado por apartado.
const store = useChat.getState();
store.setProfileShare('13', true);
check(useChat.getState().profile.find((p) => p.id === '13')!.share === undefined, 'volver a compartir una nota');
store.setProfileShare('13', false);
check(useChat.getState().profile.find((p) => p.id === '13')!.share === false, 'dejar de compartir una nota');
store.setProfileShare('1', false);
check(useChat.getState().profile.find((p) => p.id === '1')!.share === undefined, 'los datos con campo no se controlan por nota, solo por apartado');
const gone = store.clearProfile('identidad');
check(gone.length === 9 && useChat.getState().profile.every((p) => scopeOf(p.field) === 'contexto') && useChat.getState().profile.length === 4, 'borrar la identidad no toca el contexto');
check(countsOf(useChat.getState().profile, 'contexto').notes === 2 && countsOf(useChat.getState().profile, 'contexto').data === 2, 'el contexto sigue entero');
store.clearProfile('contexto');
check(useChat.getState().profile.length === 0, 'borrar el contexto');

// Resúmenes de la pantalla principal.
const sum = summaryOf(all, { ...DEFAULT_PREFS, language: 'en' }, { identidad: true, contexto: false });
check(sum.who === 'Anita' && sum.identity.includes('con foto') && sum.knowledge.includes('2 notas') && sum.prefs === 'inglés' && sum.privacy.includes('contexto'), 'resúmenes de los apartados');
check(summaryOf([], DEFAULT_PREFS, { identidad: true, contexto: true }).prefs === 'sin cambiar nada', 'resumen sin preferencias');
done();
