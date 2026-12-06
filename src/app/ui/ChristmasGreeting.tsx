import { useEffect, useState } from 'react';
import '@fontsource/great-vibes/latin-400.css';
import { useCameraView } from '../state/cameraView';
import { rememberGreeting, shouldShowGreeting } from '../state/christmasGreeting';
import { uiStrings } from './strings.sv';

const GREETING_FONT = '1em "Great Vibes"';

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
 * inga tryck, så att man kan vrida huset direkt. Den kommer när kameran står still på huset,
 * efter glidningen in om det blir någon (ägarens önskan), och skärmläsaren hoppar över den.
 */
export function ChristmasGreeting() {
  const [isFontReady, setIsFontReady] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const isStartViewShown = useCameraView((state) => state.isStartViewShown);

  useEffect(() => {
    if (!shouldShowGreeting(findBrowserStorage(), new Date())) return;
    let isCancelled = false;
    void loadGreetingFont().then((isLoaded) => {
      if (!isCancelled && isLoaded) setIsFontReady(true);
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  const isShown = isFontReady && isStartViewShown && !hasEnded;

  useEffect(() => {
    if (isShown) rememberGreeting(findBrowserStorage(), new Date());
  }, [isShown]);

  if (!isShown) return null;
  return (
    <div className="christmas-greeting" aria-hidden="true">
      <span className="christmas-greeting-text" onAnimationEnd={(event) => GREETING_END_ANIMATIONS.has(event.animationName) && setHasEnded(true)}>
        {uiStrings.christmasGreeting}
      </span>
    </div>
  );
}
