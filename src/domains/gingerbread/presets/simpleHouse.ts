import { DESIGN_SCHEMA_VERSION } from '../../../core/model/design';
import type { Design } from '../../../core/model/design';
import type { Preset } from '../../../core/model/domain';
import { GINGERBREAD_DOUGH } from '../materials';
import { GROUND_SOCKET_ID, PLATE_TYPE_ID } from '../objects/plate';
import { SECTION_TYPE_ID } from '../objects/section';
import { GINGERBREAD_DOMAIN_ID, GINGERBREAD_DOMAIN_VERSION } from '../identity';

/**
 * Startmåtten för huset i mallen: långsidan 20 cm (ägarens önskan; förut 300 mm),
 * och gaveln och vägghöjden minskade lika mycket. De står här och inte i schemat, så att
 * sparade hus och länkar, där fält med standardvärdet utelämnas, ser ut som förut.
 */
const START_SECTION_PARAMS = { width: 165, depth: 200, wallHeight: 95 } as const;

export const simpleHousePreset: Preset = {
  id: 'gb.simple-house',
  labelKey: 'preset.simpleHouse',
  create: (): Design => ({
    version: DESIGN_SCHEMA_VERSION,
    domain: GINGERBREAD_DOMAIN_ID,
    domainVersion: GINGERBREAD_DOMAIN_VERSION,
    material: { id: GINGERBREAD_DOUGH.id, thickness: GINGERBREAD_DOUGH.thickness },
    root: {
      id: 'plate',
      type: PLATE_TYPE_ID,
      params: {},
      children: [
        {
          id: 'S1',
          type: SECTION_TYPE_ID,
          params: { ...START_SECTION_PARAMS },
          attachment: { socketId: GROUND_SOCKET_ID, u: 0, v: 0, rotationDegrees: 0 },
          children: [],
        },
      ],
    },
  }),
};
