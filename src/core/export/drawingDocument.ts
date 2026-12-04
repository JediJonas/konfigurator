import type { Part } from '../model/part';
import { layoutPartPages } from '../layout/pageLayout';
import type { PartGroup } from '../layout/partGroups';
import { describeGroup, groupIdenticalParts } from '../layout/partGroups';
import type { PaperFormat } from '../layout/paper';
import type { ResolveLabel } from './drawingSvg';
import { measureLabelWidth, renderPartsPageSvg } from './drawingSvg';
import type { OverviewContent } from './overviewSvg';
import { countOverviewPages, renderOverviewPages } from './overviewSvg';

export interface DrawingRequest {
  parts: readonly Part[];
  paper: PaperFormat;
  resolveLabel: ResolveLabel;
  overview: Omit<OverviewContent, 'groups'>;
}

/** Hela ritningen som en SVG per sida i skala 1:1: översikt först (bilden och dellistan), sedan delarna. */
export function buildDrawingPages(request: DrawingRequest): string[] {
  const groups = groupIdenticalParts(request.parts);
  const nameGroup = (group: PartGroup) => describeGroup(group, groups, request.resolveLabel(group.labelKey));
  const partPages = layoutPartPages(groups, request.paper, (group, tile) => measureLabelWidth(group, nameGroup, tile));
  const overviewPageCount = countOverviewPages(request.overview);
  const pageCount = partPages.length + overviewPageCount;
  const overview = renderOverviewPages({ ...request.overview, groups }, request.paper, pageCount, nameGroup);
  const drawings = partPages.map((page, index) =>
    renderPartsPageSvg(page, request.paper, { pageNumber: index + 1 + overviewPageCount, pageCount }, nameGroup),
  );
  return [...overview, ...drawings];
}
