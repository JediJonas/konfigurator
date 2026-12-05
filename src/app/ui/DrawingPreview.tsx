import { useState } from 'react';
import { DrawingPageViewer, toSvgDataUrl } from './DrawingPageViewer';
import { uiStrings } from './strings.sv';

/**
 * Sidorna i ritningen som de skrivs ut, i stället för 3D-vyn när fliken
 * Ritning är vald (ägarens val). Varje sida är samma SVG som blir PDF:en, och
 * ett tryck öppnar sidan större (`DrawingPageViewer`).
 */
export function DrawingPreview({ pages }: { pages: readonly string[] }) {
  const [openPage, setOpenPage] = useState<number>();
  // Blir ritningen kortare medan en sida är öppen visas den sista.
  const shownPage = openPage === undefined ? undefined : Math.min(openPage, pages.length - 1);

  return (
    <div className="drawing-preview">
      {/* Rubriken och hjälptexten visas inte i mobilen, där sidorna får hela ytan (ägarens önskan). */}
      <div className="drawing-preview-intro">
        <h2 className="drawing-preview-title">{uiStrings.drawingTitle}</h2>
        <p className="field-hint">
          {uiStrings.drawingHint} {uiStrings.openPageHint}
        </p>
      </div>
      <ol className="drawing-pages">
        {pages.map((svg, index) => (
          <li key={index} className="drawing-page">
            <button type="button" className="drawing-page-button" onClick={() => setOpenPage(index)}>
              <img src={toSvgDataUrl(svg)} alt={uiStrings.pageLabel(index + 1, pages.length)} />
            </button>
            <span className="drawing-page-number" aria-hidden="true">
              {uiStrings.pageLabel(index + 1, pages.length)}
            </span>
          </li>
        ))}
      </ol>
      {shownPage !== undefined && shownPage >= 0 ? (
        <DrawingPageViewer pages={pages} pageIndex={shownPage} onShowPage={setOpenPage} onClose={() => setOpenPage(undefined)} />
      ) : null}
    </div>
  );
}
