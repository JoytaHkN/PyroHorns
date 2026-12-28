/** Trae a Finanzas lo que avisó el banco: notificaciones guardadas y, si está configurado, el correo por IMAP. */
import { bankImap, bankTake } from '@pyrohorns/llama';
import * as SecureStore from 'expo-secure-store';
import { accountForCard, accountForNotice, relinkToCard } from '@/lib/cuentas';
import { diag } from '@/lib/diag-log';
import { categorize, findRepeat, isMovementNotice, movements, parseBankMail, parsePayment } from '@/lib/finanzas';
import { needsModel } from '@/lib/finanzas-modelo';
import { errorSummary } from '@/lib/log';
import { savePayment } from '@/lib/pago-tarjeta';
import { uid, useChat } from '@/store/chat';
import { mailEvidence, noticeEvidence, type Evidence } from './pagos';
import { rememberEvidence, runBillMatch, upgradeEvidence } from './pagos-sync';

const KEY = 'finanzas-correo';
/** Dominios y nombres que se buscan en el correo (también si llega reenviado). */
const TERMS = ['bancochile', 'bancoestado', 'santander', 'bci.cl', 'itau.cl', 'scotiabank', 'bancofalabella', 'bancoripley', 'bice.cl', 'tenpo', 'mercadopago', 'coopeuch', 'machbank'];

export interface Mailbox {
  host: string;
  user: string;
  password: string;
  /** Último correo ya leído. */
  last: number;
}

export async function readMailbox(): Promise<Mailbox | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Mailbox) : null;
  } catch {
    return null;
  }
}
export const saveMailbox = (box: Mailbox) => SecureStore.setItemAsync(KEY, JSON.stringify(box));
export const forgetMailbox = () => SecureStore.deleteItemAsync(KEY);

type Known = { evidence: Evidence; text: string };

/** Anota un aviso si es un movimiento y no estaba. Devuelve si entró. `known` dice qué se obtuvo, para la lupa de «Pagos del mes». */
function record(text: string, fallback: number, known: () => Known): boolean {
  if (!isMovementNotice(text)) return false;
  // El pago de la tarjeta de crédito no es un gasto: pasa plata de una cuenta a la tarjeta (su cupo sube). Con la hora de llegada, igual en la
  // notificación y en el correo, para reconocer que son el mismo pago.
  const payment = parsePayment(text);
  if (payment) {
    const plan = savePayment(payment, fallback);
    if (plan.action === 'add') rememberEvidence(plan.transfer.id, known());
    else upgradeEvidence(plan.transfer.id, known());
    return plan.action === 'add';
  }
  const mail = parseBankMail(text);
  if (!mail) return false;
  const records = useChat.getState().money;
  const list = movements(records);
  const at = mail.at ?? fallback;
  const repeat = findRepeat(list, { amount: mail.amount, kind: mail.kind, who: mail.who, at });
  if (repeat) {
    upgradeEvidence(repeat.id, known());
    // La notificación suele llegar recortada, sin la tarjeta; el correo completo sí la trae: ahí se sabe de qué cuenta salió la compra.
    // Si no trae los 4 dígitos pero sí dice «tarjeta de crédito», se asigna a la única tarjeta de crédito registrada.
    const byCard = accountForCard(records, mail.cards) ?? (mail.creditCard && !mail.cards.length ? accountForNotice(records, mail.account, [], true) : undefined);
    const fixed = byCard ? relinkToCard(repeat, byCard, records, mail.account) : null;
    if (fixed) useChat.getState().saveMoney(fixed);
    return false;
  }
  const id = uid();
  const account = accountForNotice(records, mail.account, mail.cards, mail.creditCard);
  useChat.getState().saveMoney({ id, type: 'mov', kind: mail.kind, amount: mail.amount, who: mail.who, account: mail.account, ...(account ? { accountId: account.id } : {}), category: categorize(mail.who, mail.kind, list), at });
  rememberEvidence(id, known());
  return true;
}

/** Lo que dejaron las notificaciones. Llamar solo con la base ya abierta. */
export function takeNotices(): number {
  let added = 0;
  for (const notice of bankTake()) if (record(notice.text, notice.at, () => ({ evidence: noticeEvidence(notice.text, notice.at), text: notice.text }))) added++;
  if (added) {
    diag('banco', 'notificaciones', { nuevos: added });
    runBillMatch();
  }
  return added;
}

let running: Promise<number> | null = null;

/** El servidor rechazó el usuario o la contraseña: reintentar solo, en cada apertura, no sirve de nada hasta que se corrijan. */
let rejected = false;
export const mailRejected = (): boolean => rejected;
/** Se guardaron credenciales nuevas desde la pantalla: vuelve a intentarse solo. */
export const mailCredentialsChanged = (): void => {
  rejected = false;
};
const isRejection = (e: unknown): boolean => /rechaz[oó] el usuario o la contrase/i.test(e instanceof Error ? e.message : String(e));

/** Lo que hace un modelo con un aviso que las reglas no entendieron: devuelve cuántos movimientos anotó; lanza si no pudo. */
export type ModelParse = (raw: string, at: number) => Promise<number>;

/** Lee el correo configurado. 0 si no hay ninguno. Con `modelParse`, los avisos que las reglas no entienden se le pasan a un modelo. */
export function syncMail(modelParse?: ModelParse): Promise<number> {
  running ??= (async () => {
    const box = await readMailbox();
    if (!box) return 0;
    let last = box.last;
    try {
      const mails = await bankImap(box.host, box.user, box.password, box.last, 45, TERMS);
      let added = 0;
      let byModel = 0;
      // En orden: si el modelo falla en uno, se guarda hasta el anterior y el resto se vuelve a leer la próxima vez.
      for (const m of [...mails].sort((a, b) => a.uid - b.uid)) {
        const at = m.date || Date.now();
        const known = () => mailEvidence(m.raw, at, m.uid, box.user);
        if (record(m.raw, at, known)) added++;
        else if (modelParse && needsModel(m.raw)) {
          try {
            const before = new Set(useChat.getState().money.map((r) => r.id));
            const n = await modelParse(m.raw, at);
            // Lo que anotó el modelo también lleva su correo a la lupa.
            if (n) {
              const ev = known();
              for (const r of useChat.getState().money) if (r.type === 'mov' && !before.has(r.id)) rememberEvidence(r.id, ev);
            }
            added += n;
            byModel += n;
          } catch (e) {
            diag('banco', 'modelo_fallo', { error: errorSummary(e) });
            break;
          }
        }
        last = Math.max(last, m.uid);
      }
      rejected = false;
      diag('banco', 'correo', { leidos: mails.length, nuevos: added, porModelo: byModel });
      if (added) runBillMatch();
      return added;
    } catch (e) {
      rejected = isRejection(e);
      diag('banco', 'correo_fallo', { error: errorSummary(e) });
      throw e;
    } finally {
      // Guardar el cursor aunque haya fallado a mitad de camino: lo procesado no se vuelve a leer.
      if (last > box.last) await saveMailbox({ ...box, last }).catch(() => {});
    }
  })().finally(() => {
    running = null;
  });
  return running;
}
