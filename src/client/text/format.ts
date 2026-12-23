import type { Lang } from '../../core/protocol';

/** Numbers the way people in that language write them. */
export function formats(lang: Lang) {
  const locale = lang === 'nl' ? 'nl-NL' : 'en-GB';
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const one = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const two = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return {
    /** €1,650 or −€20 */
    eur: (x: number) => `${Math.round(x) < 0 ? '−' : ''}€${whole.format(Math.abs(Math.round(x)))}`,
    num: (x: number) => one.format(x).replace('-', '−'),
    /** Fine enough for a quarter-hour of 1 MW: 0.25 MWh. */
    fine: (x: number) => two.format(x),
    pct: (x: number) => `${Math.round(x * 100)}%`,
    clock: (hour: number) => `${String(hour).padStart(2, '0')}:00`,
    /** Joe, Ann and Bob */
    list: (items: readonly string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items),
    date: (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
  };
}
