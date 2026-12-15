import type { Part } from '../../core/model/part';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { SelectionTarget } from './selectionTarget';
import { isShownUnderParent } from './socketSelection';

/** Det som ramas in i 3D-vyn när en sektion är vald (ägarens önskan). */
export interface SectionOutline {
  /** Delarna som ramen går runt: sektionens egna och det som sitter på den, t.ex. fönster och kupor. */
  partIds: ReadonlySet<string>;
  /** Objekten vars tryckytor, t.ex. fönster- och dörrhål, räknas till sektionen, så att ramen inte går runt hålen. */
  instanceIds: ReadonlySet<string>;
}

/**
 * Sektionen som snabbvalen gäller, med det som sitter på den och visas under
 * den i panelen. Sektioner som sitter på den, t.ex. tillbyggnader, är egna och
 * ramas inte in. Ger ingenting när något annat än en sektion är valt.
 */
export function describeSectionOutline(
  placed: readonly PlacedInstance[],
  parts: readonly Part[],
  target: SelectionTarget | undefined,
): SectionOutline | undefined {
  if (target?.kind !== 'section') return undefined;
  const instanceIds = new Set([target.entry.instance.id]);
  // Föräldrar kommer före sina barn i `placed`, så en genomgång räcker.
  for (const entry of placed) {
    if (entry.parentId !== undefined && instanceIds.has(entry.parentId) && isShownUnderParent(entry)) instanceIds.add(entry.instance.id);
  }
  const partIds = new Set(parts.filter((part) => instanceIds.has(part.sourceInstanceId)).map((part) => part.id));
  return { partIds, instanceIds };
}
