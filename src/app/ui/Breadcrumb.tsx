import type { Instance } from '../../core/model/design';
import { translate } from '../activeDomain';
import { nameInstance } from './instanceNames';
import type { Crumb } from './panelBreadcrumb';
import { uiStrings } from './strings.sv';

interface BreadcrumbProps {
  crumbs: readonly Crumb[];
  root: Instance;
  onChoose: (crumb: Crumb) => void;
}

/**
 * Raden överst i panelen som visar var man är, t.ex. Hus › Sektion 1 ›
 * Vägg 2, och går tillbaka uppåt med ett tryck (ägarens önskan). Det sista
 * ledet är markerat gult som det valda i 3D-vyn. Raden står ovanför panelens
 * rullyta, har fast höjd och rullar i sidled, så att panelen under inte flyttar sig.
 */
export function Breadcrumb({ crumbs, root, onChoose }: BreadcrumbProps) {
  return (
    <nav className="breadcrumb-nav" aria-label={uiStrings.breadcrumb}>
      <ol className="breadcrumb">
        {crumbs.flatMap((crumb, index) => {
          const label = labelOf(crumb, root);
          const isCurrent = index === crumbs.length - 1;
          // Taket med valt takfall: Tak 1 › Sida 2, där takfallet är det man står på.
          const sideLabelKey = crumb.kind === 'place' && isCurrent ? crumb.sideLabelKey : undefined;
          if (sideLabelKey) {
            return [
              <li key={keyOf(crumb)}>
                <span className="breadcrumb-place">{label}</span>
              </li>,
              <li key={`${keyOf(crumb)}/side`}>
                <span className="breadcrumb-current" aria-current="location">
                  {translate(sideLabelKey)}
                </span>
              </li>,
            ];
          }
          return [
            <li key={keyOf(crumb)}>
              {isCurrent ? (
                <span className="breadcrumb-current" aria-current="location">
                  {label}
                </span>
              ) : (
                <button type="button" className="breadcrumb-button" aria-label={uiStrings.goTo(label)} onClick={() => onChoose(crumb)}>
                  {label}
                </button>
              )}
            </li>,
          ];
        })}
      </ol>
    </nav>
  );
}

function labelOf(crumb: Crumb, root: Instance): string {
  if (crumb.kind === 'house') return uiStrings.house;
  if (crumb.kind === 'place') return translate(crumb.labelKey);
  return nameInstance(root, crumb.instanceId);
}

function keyOf(crumb: Crumb): string {
  if (crumb.kind === 'house') return 'house';
  if (crumb.kind === 'place') return `${crumb.instanceId}/${crumb.labelKey}`;
  return crumb.instanceId;
}
