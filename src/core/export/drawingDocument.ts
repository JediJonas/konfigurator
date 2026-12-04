import type { Part } from '../model/part';
import { layoutPartPages } from '../layout/pageLayout';
import type { PartGroup } from '../layout/partGroups';
import { groupIdenticalParts } from '../layout/partGroups';
import type { PlacedInstance } from '../pipeline/placeInstances';
import type { PaperFormat } from '../layout/paper';
import type { ResolveLabel } from './drawingSvg';
import { measureLabel, renderPartsPageSvg } from './drawingSvg';
import { describeGroup, listPartPaths } from './partNames';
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

/** Hela ritningen som en SVG per sida i skala 1:1: översikt först (bilden och dellistan), sedan delarna. */
export function buildDrawingPages(request: DrawingRequest): string[] {
  const groups = groupIdenticalParts(request.parts);
  const paths = listPartPaths(request.parts, request.placed ?? [], request.resolveLabel);
  const nameGroup = (group: PartGroup) => describeGroup(group, paths, request.resolveLabel(group.labelKey));
  const partPages = layoutPartPages(groups, request.paper, (group, maxWidth) => measureLabel(group, nameGroup, maxWidth));
  const overviewPageCount = countOverviewPages(request.overview);
  const pageCount = partPages.length + overviewPageCount;
  const overview = renderOverviewPages({ ...request.overview, groups }, request.paper, pageCount, nameGroup);
  const drawings = partPages.map((page, index) =>
    renderPartsPageSvg(page, request.paper, { pageNumber: index + 1 + overviewPageCount, pageCount }, nameGroup),
  );
  return [...overview, ...drawings];
}
