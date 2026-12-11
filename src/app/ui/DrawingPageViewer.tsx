import { useEffect, useRef } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { uiStrings } from './strings.sv';
import { readPageStep } from './pageSwipe';
import { readScrollStep } from './pageScroll';
import { usePagePinch } from './usePagePinch';
import { MIN_PAGE_ZOOM } from './pagePinch';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface DrawingPageViewerProps {
  pages: readonly string[];
  pageIndex: number;
  onShowPage: (pageIndex: number) => void;
  onClose: () => void;
}

/**
 * En sida av ritningen i en modal (ägarens önskan), så att man ser den
 * tydligare. Sidan fyller modalens bredd och rullas i höjdled (ägarens
 * önskan), med fingret, mushjulet eller upp- och nedpilarna. I mobilen
 * zoomar man in och ut med två fingrar (ägarens önskan). Föregående och
 * Nästa, eller piltangenterna, stegar mellan sidorna, och i mobilen ett svep
 * åt vänster eller höger när sidan inte är inzoomad (ägarens önskan). Esc, Stäng eller ett tryck utanför sidan stänger.
 */
export function DrawingPageViewer({ pages, pageIndex, onShowPage, onClose }: DrawingPageViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hasPrevious = pageIndex > 0;
  const hasNext = pageIndex < pages.length - 1;
  const label = uiStrings.pageLabel(pageIndex + 1, pages.length);
  const page = pages[pageIndex] ?? '';
  const swipeStart = useRef<SwipeStart | undefined>(undefined);
  const zoom = usePagePinch(frameRef, pageIndex);
  // Inzoomad flyttar ett drag i sidled sidan i stället för att bläddra.
  const isZoomedIn = zoom > MIN_PAGE_ZOOM;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Fokus på själva modalen och inte på krysset, så att krysset inte står markerat medan man stegar med piltangenterna.
    dialog.focus();
  }, []);

  // En ny sida visas från överkanten.
  useEffect(() => {
    frameRef.current?.scrollTo({ top: 0 });
  }, [pageIndex]);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' && hasPrevious) onShowPage(pageIndex - 1);
    else if (event.key === 'ArrowRight' && hasNext) onShowPage(pageIndex + 1);
    else if (!scrollFrame(event.key)) return;
    event.preventDefault();
  }

  /** Rullar sidan för upp- och nedpilarna, Page Up, Page Down, Home och End, eftersom fokus står på modalen och inte på rutan som rullar. */
  function scrollFrame(key: string): boolean {
    const frame = frameRef.current;
    const step = frame ? readScrollStep(key, frame.clientHeight) : undefined;
    if (!frame || step === undefined) return false;
    const bottom = frame.scrollHeight - frame.clientHeight;
    frame.scrollTo({ top: Math.min(bottom, Math.max(0, frame.scrollTop + step)) });
    return true;
  }

  function showStep(step: number) {
    const next = pageIndex + step;
    if (step !== 0 && next >= 0 && next < pages.length) onShowPage(next);
  }

  // Bara ett finger: ett andra finger (nyp för att zooma) gör att draget inte räknas.
  function handlePointerDown(event: PointerEvent) {
    if (event.pointerType === 'mouse') return;
    swipeStart.current = event.isPrimary ? { x: event.clientX, y: event.clientY, time: event.timeStamp } : undefined;
  }

  function handlePointerUp(event: PointerEvent) {
    const start = swipeStart.current;
    swipeStart.current = undefined;
    if (!start || !event.isPrimary || isZoomedIn) return;
    showStep(readPageStep({ deltaX: event.clientX - start.x, deltaY: event.clientY - start.y, durationMs: event.timeStamp - start.time }));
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
        <button
          type="button"
          className="secondary-button page-viewer-close"
          aria-label={uiStrings.close}
          title={uiStrings.close}
          onClick={() => dialogRef.current?.close()}
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>
      {/* Föregående och Nästa ovanpå sidan: mitt på höjden på dator och nertill i mobilen (ägarens val). */}
      <div
        className="page-viewer-stage"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          swipeStart.current = undefined;
        }}
      >
        <button
          type="button"
          className="page-viewer-step"
          onMouseDown={keepFocusOnDialog}
          aria-label={uiStrings.previousPage}
          title={uiStrings.previousPage}
          onClick={() => onShowPage(pageIndex - 1)}
          disabled={!hasPrevious}
        >
          <ChevronLeft aria-hidden="true" size={24} />
        </button>
        {/* Rutan som rullar går att nå med tangentbordet (WCAG), fast fokus annars står på modalen. */}
        <div ref={frameRef} className="page-viewer-frame" tabIndex={0}>
          <img
            className="page-viewer-image"
            draggable={false}
            src={toSvgDataUrl(page)}
            alt={label}
            style={{ aspectRatio: readAspectRatio(page), width: `${zoom * 100}%` } as CSSProperties}
          />
        </div>
        <button
          type="button"
          className="page-viewer-step"
          onMouseDown={keepFocusOnDialog}
          aria-label={uiStrings.nextPage}
          title={uiStrings.nextPage}
          onClick={() => onShowPage(pageIndex + 1)}
          disabled={!hasNext}
        >
          <ChevronRight aria-hidden="true" size={24} />
        </button>
      </div>
    </dialog>
  );
}

interface SwipeStart {
  x: number;
  y: number;
  time: number;
}

/**
 * En pil som klickas med musen tar inte fokus, så att fokus står kvar på
 * modalen: piltangenterna fungerar även när pilen blir avstängd vid första
 * eller sista sidan, och ingen ram blir kvar på pilen.
 */
function keepFocusOnDialog(event: MouseEvent) {
  event.preventDefault();
}

/** Sidans bredd delad med höjden ur SVG:ns viewBox, så att sidan får sin höjd innan bilden har laddats och rullningen inte hoppar. */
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
