import { useEffect, useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { HouseSettings } from './HouseSettings';
import { SavedHouses } from './SavedHouses';
import { SharedLinkResult, useShareHouseLink } from './ShareHouseLink';
import { uiStrings } from './strings.sv';

/** Rutan som är öppen under knapparna: Mina hus, länken som delades, Inställningar eller menyn i mobilen. */
type ToolbarPopover = 'houses' | 'share' | 'settings' | 'menu';

/**
 * Mina hus, Dela länk och Inställningar uppe till höger i verktygsfältet
 * (ägarens val). I mobilen ligger de i menyn (⋯). Rutorna stängs med Esc eller ett tryck utanför dem.
 */
export function ToolbarActions() {
  const [open, setOpen] = useState<ToolbarPopover>();
  const { current, share } = useShareHouseLink();
  const areaRef = useRef<HTMLDivElement>(null);
  const housesId = useId();
  const menuId = useId();
  const settingsId = useId();
  useDismiss(areaRef, open !== undefined, () => setOpen(undefined));

  const toggle = (popover: ToolbarPopover) => setOpen((previous) => (previous === popover ? undefined : popover));

  async function shareFromToolbar() {
    await share();
    setOpen('share');
  }

  return (
    <div className="toolbar-actions" ref={areaRef}>
      <button type="button" className="toolbar-button toolbar-button-outlined toolbar-wide" aria-expanded={open === 'houses'} aria-controls={open === 'houses' ? housesId : undefined} onClick={() => toggle('houses')}>
        <HouseIcon />
        {uiStrings.savedHouses}
      </button>
      <button type="button" className="toolbar-button toolbar-button-outlined toolbar-wide" onClick={() => void shareFromToolbar()}>
        <LinkIcon />
        {uiStrings.shareLink}
      </button>
      <button type="button" className="toolbar-button toolbar-button-outlined toolbar-wide" aria-expanded={open === 'settings'} aria-controls={open === 'settings' ? settingsId : undefined} onClick={() => toggle('settings')}>
        <SettingsIcon />
        {uiStrings.settings}
      </button>
      <button type="button" className="toolbar-button toolbar-narrow" aria-label={uiStrings.moreMenu} aria-expanded={open === 'menu'} aria-controls={open === 'menu' ? menuId : undefined} onClick={() => toggle('menu')}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open === 'houses' ? (
        <section id={housesId} className="toolbar-popover" aria-label={uiStrings.savedHouses}>
          <SavedHouses />
        </section>
      ) : null}
      {open === 'share' ? (
        <section className="toolbar-popover" aria-label={uiStrings.shareLink}>
          <SharedLinkResult shared={current} />
        </section>
      ) : null}
      {open === 'settings' ? (
        <section id={settingsId} className="toolbar-popover" aria-label={uiStrings.settings}>
          <HouseSettings />
        </section>
      ) : null}
      {open === 'menu' ? (
        <section id={menuId} className="toolbar-popover" aria-label={uiStrings.moreMenu}>
          <button type="button" className="secondary-button toolbar-menu-button" onClick={() => void share()}>
            <LinkIcon />
            {uiStrings.shareLink}
          </button>
          <SharedLinkResult shared={current} />
          <h2 className="toolbar-popover-heading">{uiStrings.savedHouses}</h2>
          <SavedHouses />
          <h2 className="toolbar-popover-heading">{uiStrings.settings}</h2>
          <HouseSettings />
        </section>
      ) : null}
    </div>
  );
}

function HouseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9v11h14V9" />
      <path d="M10 20v-6h4v6" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" />
      <path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
    </svg>
  );
}

/** Stänger rutan med Esc eller ett tryck utanför knapparna och rutan. */
function useDismiss(areaRef: RefObject<HTMLElement | null>, isOpen: boolean, close: () => void) {
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && areaRef.current?.contains(event.target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      // Fokus tillbaka till knappen som öppnade rutan, så att man inte hamnar först på sidan.
      areaRef.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [areaRef, isOpen, close]);
}
