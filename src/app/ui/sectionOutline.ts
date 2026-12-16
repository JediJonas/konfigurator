import type { Polygon } from '../../core/geometry/polygon';
import { subtractMergedRegions } from '../../core/model/mergedRegions';
import type { Part } from '../../core/model/part';
import { PART_PIECE_SEPARATOR } from '../../core/model/part';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import type { SelectionTarget } from './selectionTarget';
import { isShownUnderParent } from './socketSelection';

/** Det som ramas in i 3D-vyn när en sektion är vald (ägarens önskan). */
export interface SectionOutline {
  /** Objekten som ramen går runt: sektionen och det som sitter på den, t.ex. fönster och kupor. */
  instanceIds: ReadonlySet<string>;
  /** Delarna som hör till sektionen i sin helhet. */
  wholePartIds: ReadonlySet<string>;
  /**
   * Delarna där bara en del av ytan hör till sektionen, med den ytan i delens
   * eget plan och utan hål, t.ex. tillbyggnadens gavel i husets vägg eller
   * husets vägg utan gaveln (`Part.mergedRegions`).
   */
  areas: ReadonlyMap<string, Polygon[]>;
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
  const sourceOf = listPartSources(placed);
  const isSelected = (partId: string) => instanceIds.has(findSource(sourceOf, partId) ?? '');
  const wholePartIds = new Set<string>();
  const areas = new Map<string, Polygon[]>();
  for (const part of parts) {
    const area = describeSelectedArea(part, instanceIds.has(part.sourceInstanceId), isSelected);
    if (area === 'whole') wholePartIds.add(part.id);
    else if (area.length > 0) areas.set(part.id, area);
  }
  return { instanceIds, wholePartIds, areas };
}

/** Den del av delens yta som hör till de valda objekten, utan hål, eller hela delen. */
function describeSelectedArea(part: Part, isOwnSelected: boolean, isSelected: (partId: string) => boolean): Polygon[] | 'whole' {
  const merged = Object.entries(part.mergedRegions ?? {});
  const mergedSelected = merged.filter(([id]) => isSelected(id));
  if (merged.length === 0 || (isOwnSelected && mergedSelected.length === merged.length)) return isOwnSelected ? 'whole' : [];
  const own = isOwnSelected ? subtractMergedRegions(part).map((piece) => piece.outline) : [];
  return [...own, ...mergedSelected.flatMap(([, polygons]) => polygons)];
}

/** Objektet som varje del byggdes av, innan delarna slogs ihop. */
function listPartSources(placed: readonly PlacedInstance[]): Map<string, string> {
  return new Map(placed.flatMap((entry) => entry.parts.map((part) => [part.id, entry.instance.id] as const)));
}

/** Objektet som delen `partId`, eller den del den är en bit av, byggdes av. */
function findSource(sourceOf: ReadonlyMap<string, string>, partId: string): string | undefined {
  return sourceOf.get(partId) ?? sourceOf.get(partId.split(PART_PIECE_SEPARATOR)[0] ?? partId);
}
