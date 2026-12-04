import { uiStrings } from './strings.sv';

/**
 * Sidorna i ritningen som de skrivs ut, i stället för 3D-vyn när fliken
 * Ritning är vald (ägarens val). Varje sida är samma SVG som blir PDF:en.
 */
export function DrawingPreview({ pages }: { pages: readonly string[] }) {
  return (
    <div className="drawing-preview">
      <h2 className="drawing-preview-title">{uiStrings.drawingTitle}</h2>
      <p className="field-hint">{uiStrings.drawingHint}</p>
      <ol className="drawing-pages">
        {pages.map((svg, index) => (
          <li key={index} className="drawing-page">
            <img src={toDataUrl(svg)} alt={uiStrings.pageLabel(index + 1, pages.length)} />
            <span className="drawing-page-number" aria-hidden="true">
              {uiStrings.pageLabel(index + 1, pages.length)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function toDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
