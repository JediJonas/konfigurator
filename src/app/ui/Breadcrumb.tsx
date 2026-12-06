import type { Instance } from '../../core/model/design';
import { nameGroupSide } from '../../core/export/partNames';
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
        {crumbs.map((crumb, index) => {
          const label = labelOf(crumb, root);
          const isCurrent = index === crumbs.length - 1;
          return (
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
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function labelOf(crumb: Crumb, root: Instance): string {
  if (crumb.kind === 'house') return uiStrings.house;
  // Taket med valt takfall heter t.ex. Tak sida 2 (ägarens val).
  if (crumb.kind === 'place') return crumb.sideLabelKey ? nameGroupSide(translate(crumb.labelKey), translate(crumb.sideLabelKey)) : translate(crumb.labelKey);
  return nameInstance(root, crumb.instanceId);
}

function keyOf(crumb: Crumb): string {
  if (crumb.kind === 'house') return 'house';
  if (crumb.kind === 'place') return `${crumb.instanceId}/${crumb.labelKey}`;
  return crumb.instanceId;
}
