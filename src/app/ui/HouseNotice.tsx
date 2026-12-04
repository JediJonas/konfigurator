import { useEffect, useState } from 'react';
import { useHouseNotice } from '../state/houseNotice';
import { uiStrings } from './strings.sv';

/** Hur länge notisen om ett öppnat hus står kvar när man inte rör den. */
export const NOTICE_VISIBLE_MS = 8000;

/**
 * Notisen om huset från en länk, ovanpå 3D-vyn (ägarens val). Att huset öppnades
 * försvinner av sig själv efter en stund, men står kvar medan pekaren eller fokus
 * är på den; att länken inte gick att öppna står kvar tills man stänger den.
 */
export function HouseNotice() {
  const notice = useHouseNotice((state) => state.notice);
  const dismissNotice = useHouseNotice((state) => state.dismissNotice);
  const [isHeld, setIsHeld] = useState(false);
  const isError = notice === 'linkFailed';
  useEffect(() => {
    if (!notice || isError || isHeld) return;
    const timer = window.setTimeout(dismissNotice, NOTICE_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, isError, isHeld, dismissNotice]);
  if (!notice) return null;
  return (
    <div className="house-notice-row">
      <div
        className={`house-notice${isError ? ' house-notice-error' : ''}`}
        role={isError ? 'alert' : 'status'}
        onPointerEnter={() => setIsHeld(true)}
        onPointerLeave={() => setIsHeld(false)}
        onFocus={() => setIsHeld(true)}
        onBlur={() => setIsHeld(false)}
      >
        <p>{isError ? uiStrings.linkFailed : uiStrings.linkOpened}</p>
        <button type="button" className="house-notice-close" onClick={dismissNotice} aria-label={uiStrings.closeNotice} title={uiStrings.closeNotice}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
