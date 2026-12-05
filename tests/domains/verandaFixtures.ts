import type { Instance } from '../../src/core/model/design';
import { VERANDA_TYPE_ID } from '../../src/domains/gingerbread/objects/veranda/veranda';

/** En veranda med pulpettak, 25 mm räcke och tre fält på framsidan (ingången i mitten). */
export const VERANDA_PARAMS = { width: 120, depth: 50, wallHeight: 60, railingHeight: 25, roof: 'shed', roofPitch: 15, eaveOverhang: 5, gableOverhang: 5 };

export function verandaOn(socketId: string, params: Record<string, unknown> = {}, u = 0, id = 'V1'): Instance {
  return { id, type: VERANDA_TYPE_ID, params: { ...VERANDA_PARAMS, ...params }, attachment: { socketId, u, v: 0, rotationDegrees: 0 }, children: [] };
}
