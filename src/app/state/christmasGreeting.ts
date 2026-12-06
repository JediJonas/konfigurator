import type { HintStorage } from './seenHints';

/**
 * Julhälsningen "God Jul" över huset (ägarens önskan): den visas några sekunder
 * första gången sidan laddas under julen, och sedan inte igen förrän nästa jul.
 */
const GREETING_STORAGE_PREFIX = 'konfigurator.christmasGreetingSeen.';

/** December, månad 11 räknat från 0 i JavaScript. */
const DECEMBER_MONTH_INDEX = 11;
const FIRST_GREETING_DAY = 1;
/** Annandag jul är sista dagen hälsningen visas, så att den inte behöver tas bort efter jul. */
const LAST_GREETING_DAY = 26;

/** Sant från 1 till 26 december, i användarens egen tidszon. */
export function isChristmasSeason(date: Date): boolean {
  const day = date.getDate();
  return date.getMonth() === DECEMBER_MONTH_INDEX && day >= FIRST_GREETING_DAY && day <= LAST_GREETING_DAY;
}

function greetingKey(date: Date): string {
  return GREETING_STORAGE_PREFIX + date.getFullYear();
}

/** Läser om årets hälsning redan är visad. Går lagringen inte att läsa visas den inte, så att den inte kommer vid varje laddning. */
export function hasSeenGreeting(storage: HintStorage | undefined, date: Date): boolean {
  try {
    return storage?.getItem(greetingKey(date)) === '1';
  } catch {
    return true;
  }
}

/** Sparar att årets hälsning är visad. */
export function rememberGreeting(storage: HintStorage | undefined, date: Date): void {
  try {
    storage?.setItem(greetingKey(date), '1');
  } catch {
    // Lagringen kan vara avstängd eller full; då gäller det bara det här besöket.
  }
}

/** Sant när hälsningen ska visas: under julen och inte redan visad i år. */
export function shouldShowGreeting(storage: HintStorage | undefined, date: Date): boolean {
  return isChristmasSeason(date) && !hasSeenGreeting(storage, date);
}
