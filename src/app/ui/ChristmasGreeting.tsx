import { useEffect, useState } from 'react';
import '@fontsource/great-vibes/latin-400.css';
import { rememberGreeting, shouldShowGreeting } from '../state/christmasGreeting';
import { uiStrings } from './strings.sv';

const GREETING_FONT = '1em "Great Vibes"';

/** Väntan efter att sidan laddats, så att kameran hinner zooma in på huset först (ägarens önskan). */
const GREETING_DELAY_MS = 2000;

/** Animationerna som tonar ut hälsningen, med och utan minskad rörelse (`app.css`). */
const GREETING_END_ANIMATIONS = new Set(['christmas-greeting-out', 'christmas-greeting-fade-out']);

function findBrowserStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Väntar på skrivstilen, så att hälsningen inte först syns i ett annat typsnitt. Går den inte att ladda visas ingen hälsning. */
async function loadGreetingFont(): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts) return false;
  try {
    const faces = await document.fonts.load(GREETING_FONT, uiStrings.christmasGreeting);
    return faces.length > 0;
  } catch {
    return false;
  }
}

/**
 * "God Jul" i julröd skrivstil med vit kant, lite snett mitt över huset (ägarens önskan). Den
 * tonas in och växer lite, står kvar några sekunder och tonas ut, en gång per jul. Den tar
 * inga tryck, så att man kan vrida huset direkt. Den kommer 2 s efter att sidan laddats, och skärmläsaren hoppar över den.
 */
export function ChristmasGreeting() {
  const [isShown, setIsShown] = useState(false);

  useEffect(() => {
    const storage = findBrowserStorage();
    const now = new Date();
    if (!shouldShowGreeting(storage, now)) return;
    let isCancelled = false;
    const delay = new Promise((resolve) => setTimeout(resolve, GREETING_DELAY_MS));
    void Promise.all([loadGreetingFont(), delay]).then(([isLoaded]) => {
      if (isCancelled || !isLoaded) return;
      rememberGreeting(storage, now);
      setIsShown(true);
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  if (!isShown) return null;
  return (
    <div className="christmas-greeting" aria-hidden="true">
      <span className="christmas-greeting-text" onAnimationEnd={(event) => GREETING_END_ANIMATIONS.has(event.animationName) && setIsShown(false)}>
        {uiStrings.christmasGreeting}
      </span>
    </div>
  );
}
