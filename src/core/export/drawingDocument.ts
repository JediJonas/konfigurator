import type { Part } from '../model/part';
import { layoutPartPages } from '../layout/pageLayout';
import type { PartGroup } from '../layout/partGroups';
import { groupIdenticalParts } from '../layout/partGroups';
import type { PlacedInstance } from '../pipeline/placeInstances';
import type { PaperFormat } from '../layout/paper';
import type { NameGroup, ResolveLabel } from './drawingSvg';
import { measureLabel, renderPartsPageSvg } from './drawingSvg';
import { describeGroup, listPartPaths, sortByName } from './partNames';
import type { OverviewContent } from './overviewSvg';
import { countOverviewPages, renderOverviewPages } from './overviewSvg';

export interface DrawingRequest {
  parts: readonly Part[];
  paper: PaperFormat;
  resolveLabel: ResolveLabel;
  /** Objekten som delarna kommer från, så att delarna får samma namn som i 3D-vyn. Utan dem heter delarna bara efter sin sort. */
  placed?: readonly PlacedInstance[];
  overview: Omit<OverviewContent, 'groups'>;
}

/**
 * Ritningens delar med sina namn, numrerade i byggordning (ägarens önskan),
 * så att varje steg har delar i en följd, och inom steget efter namnet, så
 * att Vägg 1 kommer före Vägg 2.
 */
export function listDrawingGroups(request: Pick<DrawingRequest, 'parts' | 'placed' | 'resolveLabel'>): { groups: PartGroup[]; nameGroup: NameGroup } {
  const paths = listPartPaths(request.parts, request.placed ?? [], request.resolveLabel);
  const nameGroup = (group: PartGroup) => describeGroup(group, paths, request.resolveLabel(group.labelKey));
  const groups = sortByName(groupIdenticalParts(request.parts), paths, nameGroup).map((group, index) => ({ ...group, number: index + 1 }));
  return { groups, nameGroup };
}

/** Hela ritningen som en SVG per sida i skala 1:1: översikt först (bilden, dellistan och receptet), sedan delarna. */
export function buildDrawingPages(request: DrawingRequest): string[] {
  const { groups, nameGroup } = listDrawingGroups(request);
  const partPages = layoutPartPages(groups, request.paper, (group, maxWidth, tile) => measureLabel(group, nameGroup, maxWidth, tile));
  const overviewPageCount = countOverviewPages({ ...request.overview, groups }, request.paper, nameGroup);
  const pageCount = partPages.length + overviewPageCount;
  const overview = renderOverviewPages({ ...request.overview, groups }, request.paper, pageCount, nameGroup);
  const drawings = partPages.map((page, index) => renderPartsPageSvg(page, request.paper, { pageNumber: index + 1 + overviewPageCount, pageCount }, nameGroup));
  return [...overview, ...drawings];
}
