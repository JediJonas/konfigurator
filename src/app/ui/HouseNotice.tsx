import { useEffect, useState } from 'react';
import { useHouseNotice } from '../state/houseNotice';
import type { HouseNoticeKind } from '../state/houseNotice';
import { NOTICE_VISIBLE_MS } from './noticeTiming';
import { uiStrings } from './strings.sv';
import { X } from 'lucide-react';

/**
 * Notisen om huset, ovanpå 3D-vyn (ägarens val): huset från en länk eller att huset
 * skalades. Att något gick försvinner av sig själv efter en stund, men står kvar
 * medan pekaren eller fokus är på den; att länken inte gick att öppna står kvar
 * tills man stänger den.
 */
export function HouseNotice() {
  const notice = useHouseNotice((state) => state.notice);
  const scalePercent = useHouseNotice((state) => state.scalePercent);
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
        <p>{describeNotice(notice, scalePercent)}</p>
        <button type="button" className="house-notice-close" onClick={dismissNotice} aria-label={uiStrings.closeNotice} title={uiStrings.closeNotice}>
          <X aria-hidden="true" size={18} />
        </button>
      </div>
    </div>
  );
}

function describeNotice(notice: HouseNoticeKind, scalePercent: number | undefined): string {
  if (notice === 'linkFailed') return uiStrings.linkFailed;
  if (notice === 'houseScaled') return uiStrings.houseScaled(scalePercent ?? 100);
  return uiStrings.linkOpened;
}
