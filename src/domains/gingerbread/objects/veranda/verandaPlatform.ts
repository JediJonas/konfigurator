import { multiplyMatrices, translationMatrix } from '../../../../core/geometry/matrix';
import type { Mm } from '../../../../core/geometry/vector';
import { vec3 } from '../../../../core/geometry/vector';
import type { Part } from '../../../../core/model/part';
import { BUILD_STEP } from '../../buildOrder';
import type { StairBox, StairSize } from '../stairs/stairs';
import { buildStairParts, describeStairBox, stairHeight } from '../stairs/stairs';
import { planeMatrix, rectangle } from '../uprightPart';
import { listFrontBays } from './verandaFrame';
import type { VerandaParams } from './verandaParams';

/**
 * Verandan med trappsteg (ägarens önskan) står på en upphöjning lika hög som
 * trappan: sidorna går ner till fatet och bär ett golv i översta stegets höjd,
 * och trappan står framför ingången, lika bred som den. Höjden och räcket
 * mäts från golvet, så att verandan lyfts som en dörr med trappa.
 */

/** Golvets ovansida över fatet: översta trappstegets höjd, eller fatet utan trappa. */
export function verandaFloorHeight(params: Pick<VerandaParams, 'stairSteps'>, thickness: Mm): Mm {
  return stairHeight(params.stairSteps, thickness);
}

/** Verandan med höjden mätt från fatet, som sektionens kod räknar sidorna och taket med. */
export function liftVeranda<P extends Pick<VerandaParams, 'stairSteps' | 'wallHeight'>>(params: P, thickness: Mm): P {
  return { ...params, wallHeight: params.wallHeight + verandaFloorHeight(params, thickness) };
}

/** Ingångens bredd som den blir mellan stolparna, eller 0 när framsidan inte har någon ingång. */
export function measureEntranceWidth(params: Pick<VerandaParams, 'width' | 'entranceWidth'>): Mm {
  const entrance = listFrontBays(params.width, params.entranceWidth).find((bay) => bay.isEntrance);
  return entrance ? entrance.end - entrance.start : 0;
}

/** Trappan, lika bred som ingången, eller ingen trappa när framsidan saknar ingång. */
function stairSizeOf(params: VerandaParams, thickness: Mm): StairSize {
  const openingWidth = measureEntranceWidth(params);
  return { openingWidth, stepCount: openingWidth > 0 ? params.stairSteps : 0, thickness, sideMargin: 0 };
}

/** Trappans låda och var den står: mitt på framsidans utsida, i verandans koordinater (z utåt). */
export function describeVerandaStairBox(params: VerandaParams, thickness: Mm): { box: StairBox; frontZ: Mm } {
  return { box: describeStairBox(stairSizeOf(params, thickness)), frontZ: params.depth / 2 };
}

/**
 * Golvet innanför sidorna och framsidan, med ovansidan i golvets höjd, och
 * trappan framför ingången. Utan trappsteg står verandan på fatet utan golv.
 */
export function buildVerandaPlatform(instanceId: string, params: VerandaParams, thickness: Mm): Part[] {
  const floorHeight = verandaFloorHeight(params, thickness);
  if (floorHeight <= 0) return [];
  const toFront = translationMatrix(vec3(0, 0, params.depth / 2));
  const stairs = buildStairParts(instanceId, stairSizeOf(params, thickness)).map((part) => ({
    ...part,
    transform: multiplyMatrices(toFront, part.transform),
  }));
  return [buildFloor(instanceId, params, thickness, floorHeight), ...stairs];
}

/** Golvet mellan sidorna och från husets vägg till framsidan; tjockleken går nedåt. */
function buildFloor(instanceId: string, params: VerandaParams, thickness: Mm, floorHeight: Mm): Part {
  const innerHalf = params.width / 2 - thickness;
  return {
    id: `${instanceId}/floor`,
    sourceInstanceId: instanceId,
    labelKey: 'part.verandaFloor',
    outline: rectangle(innerHalf * 2, params.depth - thickness),
    holes: [],
    thickness,
    // Lokalt x tvärs över och y utåt från väggen.
    transform: planeMatrix(vec3(1, 0, 0), vec3(0, 0, 1), vec3(-innerHalf, floorHeight, -params.depth / 2)),
    buildStep: BUILD_STEP.details,
  };
}
