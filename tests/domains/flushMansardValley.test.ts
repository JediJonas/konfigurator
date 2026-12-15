import { describe, expect, it } from 'vitest';
import { listOuterEdges } from '../../src/core/geometry/outerEdges';
import type { Vec3 } from '../../src/core/geometry/vector';
import { evaluateDesign } from '../../src/core/rules/evaluateDesign';
import { gingerbreadDomain } from '../../src/domains/gingerbread';
import { designWithExtensions, extension, EXTENSION_PARAMS } from './extensionFixtures';

/** Samma mått på kristyren som i 3D-vyn ungefär; testet beror inte på dem. */
const BEAD_OPTIONS = { mergeDistance: 1, maxHoleGap: 1, holeMargin: 1.5, cornerRadius: 2 };
const keyAsLabel = (key: string) => key;

describe('kristyren där en mansardtillbyggnad i liv med väggen möter husets mansardtak', () => {
  const design = designWithExtensions(extension('side-right', { ...EXTENSION_PARAMS, roof: 'mansard', width: 100, wallHeight: 100, isFlush: true }));
  const host = design.root.children[0];
  if (host) host.params = { ...host.params, roof: 'mansard' };
  const { parts, violations } = evaluateDesign(design, gingerbreadDomain, keyAsLabel);
  const edges = listOuterEdges(parts, BEAD_OPTIONS);

  it('bygger utan fel', () => {
    expect(violations.filter((violation) => violation.level === 'error')).toEqual([]);
  });

  it('har ingen rand på väggen under vinkelrännan, där takfallen ska täcka den', () => {
    // Husets vägg står i x = 66–70 och tillbyggnadens takfot ligger vid y = 100. Gavelspetsens kant får inte synas mellan takfallen.
    const isOnWallBelowValley = (point: Vec3) => point.x > 65 && point.x < 71 && point.y > 100.5 && point.y < 120 && Math.abs(point.z) > 40;
    expect(edges.filter((edge) => edge.some(isOnWallBelowValley))).toEqual([]);
  });
});
