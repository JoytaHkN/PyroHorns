// Contador de lo que costaría por API: ventanas de días, proyección y comparación con el plan.
import { compare, daysOfData, lastDays, usd, verdict } from '@/lib/api-cost';
import { dayKey } from '@/lib/calendar';
import { check, done } from './helpers';

const now = new Date(2026, 11, 14, 12).getTime();
const key = (back: number) => dayKey(new Date(now - back * 86_400_000));
const days = { [key(0)]: { turns: 10, cost: 30 }, [key(1)]: { turns: 20, cost: 20 }, [key(4)]: { turns: 5, cost: 10 }, [key(40)]: { turns: 9, cost: 99 } };

check(lastDays(days, 7, now).cost === 60 && lastDays(days, 7, now).turns === 35 && lastDays(days, 7, now).active === 3, 'suma los últimos 7 días');
check(lastDays(days, 1, now).cost === 30 && lastDays({}, 7, now).cost === 0, 'un día; sin datos');
check(daysOfData({}, now) === 0 && daysOfData({ [key(4)]: { turns: 1, cost: 1 } }, now) === 5 && daysOfData(days, now) === 30, 'días de datos, con tope');
check(compare({ [key(0)]: { turns: 1, cost: 5 } }, 20, now) === null, 'con pocos días no proyecta');
const c = compare({ [key(0)]: { turns: 4, cost: 30 }, [key(1)]: { turns: 4, cost: 30 }, [key(2)]: { turns: 4, cost: 30 } }, 20, now)!;
check(c.basis === 3 && c.spent === 90 && c.month === 900 && c.times === 45, 'proyección a 30 días');
check(Math.abs(c.flash - 900 * (14.6 / 569.2)) < 1e-9 && c.flash < c.pro && c.pro < 100, 'DeepSeek más barato que Claude por API');
check(verdict(c).includes('45 veces') && !verdict(c).includes('DeepSeek'), 'con $900 al mes ni DeepSeek Flash ($23) baja de tu plan de $20');
const mid = { ...c, month: 600, times: 30, flash: 600 * (14.6 / 569.2), pro: 600 * (35.5 / 569.2) };
check(verdict(mid).includes('30 veces') && verdict(mid).includes('DeepSeek Flash') && !verdict(mid).includes('Pro'), 'con $600 al mes solo Flash baja de $20');
check(verdict({ ...c, month: 10 }).includes('más barato que tu plan'), 'si pagar por uso sale menos, lo dice');
check(usd(5) === 'US$5,00' && usd(776.2) === 'US$776' && usd(0) === 'US$0,00', 'formato de dólares');
done();
