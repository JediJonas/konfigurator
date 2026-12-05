import { useEffect, useId, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { HouseSettings } from './HouseSettings';
import { SavedHouses } from './SavedHouses';
import { SharedLinkResult, useShareHouseLink } from './ShareHouseLink';
import { uiStrings } from './strings.sv';
import { Ellipsis, House, Link, SlidersHorizontal } from 'lucide-react';

/** Rutan som är öppen under knapparna: Mina hus, länken som delades, Inställningar eller menyn i mobilen. */
type ToolbarPopover = 'houses' | 'share' | 'settings' | 'menu';

/**
 * Mina hus, Dela länk och Inställningar uppe till höger i verktygsfältet
 * (ägarens val). I mobilen ligger de i menyn (⋯). Rutorna stängs med Esc eller ett tryck utanför dem.
 * Menyn i mobilen stängs också när huset sparas, ett sparat hus öppnas eller man börjar om (ägarens önskan),
 * så att huset syns; rutorna på dator står kvar öppna.
 */
export function ToolbarActions() {
  const [open, setOpen] = useState<ToolbarPopover>();
  const { current, share } = useShareHouseLink();
  const areaRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const housesId = useId();
  const menuId = useId();
  const settingsId = useId();
  useDismiss(areaRef, open !== undefined, () => setOpen(undefined));

  const toggle = (popover: ToolbarPopover) => setOpen((previous) => (previous === popover ? undefined : popover));

  /** Stänger menyn och ger fokus till menyknappen, eftersom knappen man tryckte på försvinner med menyn. */
  function closeMenu() {
    setOpen(undefined);
    menuButtonRef.current?.focus();
  }

  async function shareFromToolbar() {
    await share();
    setOpen('share');
  }

  return (
    <div className="toolbar-actions" ref={areaRef}>
      <button type="button" className="toolbar-button toolbar-button-outlined toolbar-wide" aria-expanded={open === 'houses'} aria-controls={open === 'houses' ? housesId : undefined} onClick={() => toggle('houses')}>
        <House aria-hidden="true" size={18} />
        {uiStrings.savedHouses}
      </button>
      <button type="button" className="toolbar-button toolbar-button-outlined toolbar-wide" onClick={() => void shareFromToolbar()}>
        <Link aria-hidden="true" size={18} />
        {uiStrings.shareLink}
      </button>
      <button type="button" className="toolbar-button toolbar-button-outlined toolbar-wide" aria-expanded={open === 'settings'} aria-controls={open === 'settings' ? settingsId : undefined} onClick={() => toggle('settings')}>
        <SlidersHorizontal aria-hidden="true" size={18} />
        {uiStrings.settings}
      </button>
      <button ref={menuButtonRef} type="button" className="toolbar-button toolbar-narrow" aria-label={uiStrings.moreMenu} aria-expanded={open === 'menu'} aria-controls={open === 'menu' ? menuId : undefined} onClick={() => toggle('menu')}>
        <Ellipsis aria-hidden="true" size={20} />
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
            <Link aria-hidden="true" size={18} />
            {uiStrings.shareLink}
          </button>
          <SharedLinkResult shared={current} />
          <h2 className="toolbar-popover-heading">{uiStrings.savedHouses}</h2>
          <SavedHouses onOpened={closeMenu} onSaved={closeMenu} />
          <h2 className="toolbar-popover-heading">{uiStrings.settings}</h2>
          <HouseSettings onStartedOver={closeMenu} />
        </section>
      ) : null}
    </div>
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
