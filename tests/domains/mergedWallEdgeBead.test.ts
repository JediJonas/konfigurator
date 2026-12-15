import { describe, expect, it } from 'vitest';
import { listOuterEdges } from '../../src/core/geometry/outerEdges';
import { buildParts } from '../../src/core/pipeline/buildParts';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { HOST_PARAMS } from './extensionFixtures';
import { houseWithTower, TOWER_PARAMS } from './neighborFixtures';

const domainBead = gingerbreadDomain.edgeBead;
if (!domainBead) throw new Error('Domänen saknar kristyr');
const options = { mergeDistance: domainBead.mergeDistance, maxHoleGap: domainBead.maxHoleGap, holeMargin: domainBead.radius };
const THICKNESS = 4;

describe('kristyr där husets tak möter tornets vägg', () => {
  it('lägger en rand längs taket mot tornet, på husets sida av den sammanslagna väggen (ägarens önskan)', () => {
    const parts = buildParts(houseWithTower(TOWER_PARAMS), gingerbreadDomain);
    // Tornet står vid husets högra vägg; väggens sida mot huset ligger en tjocklek innanför ytterkanten.
    const wallInside = HOST_PARAMS.width / 2 - THICKNESS;
    // En vågrät rand tvärs över tornets bredd, där takets ovansida möter väggen.
    const isAtWall = (point: { x: number; y: number }) =>
      point.x > wallInside - 4 * domainBead.radius && point.x < wallInside + 0.5 && point.y > HOST_PARAMS.wallHeight + THICKNESS;
    const alongTower = listOuterEdges(parts, options)
      .flatMap((line) => line.slice(1).map((end, index) => ({ start: line[index] ?? end, end })))
      .filter(({ start, end }) => isAtWall(start) && isAtWall(end) && start.z * end.z < 0);
    expect(alongTower.length).toBeGreaterThan(0);
  });
});
