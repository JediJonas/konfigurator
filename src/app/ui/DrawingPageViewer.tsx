import { useEffect, useRef } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { uiStrings } from './strings.sv';

interface DrawingPageViewerProps {
  pages: readonly string[];
  pageIndex: number;
  onShowPage: (pageIndex: number) => void;
  onClose: () => void;
}

/**
 * En sida av ritningen i stort format i en modal (ägarens önskan), så att man
 * ser den tydligare. Föregående och Nästa, eller piltangenterna, stegar
 * mellan sidorna; Esc, Stäng eller ett tryck utanför sidan stänger.
 */
export function DrawingPageViewer({ pages, pageIndex, onShowPage, onClose }: DrawingPageViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hasPrevious = pageIndex > 0;
  const hasNext = pageIndex < pages.length - 1;
  const label = uiStrings.pageLabel(pageIndex + 1, pages.length);
  const page = pages[pageIndex] ?? '';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Fokus på själva modalen och inte på krysset, så att krysset inte står markerat medan man stegar med piltangenterna.
    dialog.focus();
  }, []);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' && hasPrevious) onShowPage(pageIndex - 1);
    else if (event.key === 'ArrowRight' && hasNext) onShowPage(pageIndex + 1);
    else return;
    event.preventDefault();
  }

  return (
    <dialog
      ref={dialogRef}
      className="page-viewer"
      tabIndex={-1}
      aria-label={label}
      onClose={onClose}
      onKeyDown={handleKeyDown}
      // Ett tryck på bakgrunden runt sidan stänger; trycket landar då på själva dialogen.
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
      <div className="page-viewer-bar">
        <span className="page-viewer-label" aria-live="polite">
          {label}
        </span>
        <button type="button" className="secondary-button page-viewer-close" aria-label={uiStrings.close} title={uiStrings.close} onClick={() => dialogRef.current?.close()}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      {/* Föregående och Nästa på var sida om sidan (ägarens val). */}
      <div className="page-viewer-stage">
        <button type="button" className="page-viewer-step" onMouseDown={keepFocusOnDialog} aria-label={uiStrings.previousPage} title={uiStrings.previousPage} onClick={() => onShowPage(pageIndex - 1)} disabled={!hasPrevious}>
          <ChevronIcon path="M15 5l-7 7 7 7" />
        </button>
        <div className="page-viewer-frame">
          <img className="page-viewer-image" draggable={false} src={toSvgDataUrl(page)} alt={label} style={{ '--page-ratio': readAspectRatio(page) } as CSSProperties} />
        </div>
        <button type="button" className="page-viewer-step" onMouseDown={keepFocusOnDialog} aria-label={uiStrings.nextPage} title={uiStrings.nextPage} onClick={() => onShowPage(pageIndex + 1)} disabled={!hasNext}>
          <ChevronIcon path="M9 5l7 7-7 7" />
        </button>
      </div>
    </dialog>
  );
}

/**
 * En pil som klickas med musen tar inte fokus, så att fokus står kvar på
 * modalen: piltangenterna fungerar även när pilen blir avstängd vid första
 * eller sista sidan, och ingen ram blir kvar på pilen.
 */
function keepFocusOnDialog(event: MouseEvent) {
  event.preventDefault();
}

function ChevronIcon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

/** Sidans bredd delad med höjden ur SVG:ns viewBox, så att sidan fyller rutan utan att förvrängas. */
function readAspectRatio(svg: string): number {
  const match = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
  const width = Number(match?.[1]);
  const height = Number(match?.[2]);
  return width > 0 && height > 0 ? width / height : DEFAULT_PAGE_RATIO;
}

/** A4 stående, om sidan saknar viewBox. */
const DEFAULT_PAGE_RATIO = 210 / 297;

export function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
