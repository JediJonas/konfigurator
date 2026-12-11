import { buildBeadGeometry } from '../three/edgeBeadGeometry';
import { listOuterEdges } from '../../core/geometry/outerEdges';
import type { Design } from '../../core/model/design';
import type { Domain, EdgeBead } from '../../core/model/domain';
import type { Part } from '../../core/model/part';
import { evaluateDesign } from '../../core/rules/evaluateDesign';
import type { RuleViolation } from '../../core/rules/rule';

/** En design att räkna delar, regelbrott och rand för. */
export interface DesignViewRequest {
  id: number;
  design: Design;
  /** Randen längs ytterkanterna, t.ex. kristyr. Saknas när den inte visas. */
  edgeBead?: EdgeBead;
}

/**
 * Randens geometri i typade listor, som workern kan lämna över utan att
 * kopiera; som vanliga listor tog överföringen längre tid än att visa den.
 */
export interface BeadBuffers {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

/** Det 3D-vyn och panelen visar för en design, utan placeringen, som har funktioner och räknas där den används. */
export interface DesignViewResult {
  requestId: number;
  parts: Part[];
  violations: RuleViolation[];
  /** Randens geometri, färdig att visa. Saknas när randen inte visas eller designen inte gick att räkna. */
  bead?: BeadBuffers;
  /** Varför designen inte gick att räkna, t.ex. ett ogiltigt värde. */
  error?: string;
}

/**
 * Delar, regelbrott och rand för designen. Räknas i en worker
 * (`designViewWorker.ts`), eftersom det i ett stort hus tar flera tiondels
 * sekunder i en mobil och annars skulle låsa fälten och 3D-vyn vid varje ändring.
 */
export function computeDesignView(request: DesignViewRequest, domain: Domain, resolveLabel: (key: string) => string): DesignViewResult {
  try {
    const { parts, violations } = evaluateDesign(request.design, domain, resolveLabel);
    const { edgeBead } = request;
    const data = edgeBead
      ? buildBeadGeometry(
          listOuterEdges(parts, {
            mergeDistance: edgeBead.mergeDistance,
            maxHoleGap: edgeBead.maxHoleGap,
            holeMargin: edgeBead.radius,
            cornerRadius: edgeBead.cornerRadius,
          }),
          edgeBead.radius,
        )
      : undefined;
    const bead = data && { positions: new Float32Array(data.positions), normals: new Float32Array(data.normals), indices: new Uint32Array(data.indices) };
    return { requestId: request.id, parts, violations, bead };
  } catch (error) {
    return { requestId: request.id, parts: [], violations: [], error: error instanceof Error ? error.message : String(error) };
  }
}
