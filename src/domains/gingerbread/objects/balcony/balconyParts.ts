import type { Mm, Vec3 } from '../../../../core/geometry/vector';
import { vec3 } from '../../../../core/geometry/vector';
import type { Part } from '../../../../core/model/part';
import type { SurfaceArea } from '../../../../core/model/objectType';
import { BUILD_STEP } from '../../buildOrder';
import { CLEARANCE_MM } from '../clearance';
import { wallRectangle } from '../openings/openingShape';
import { planeMatrix, rectangle } from '../uprightPart';

/** Balkongens mått i väggens plan: x längs väggen från mitten, y uppåt från fatet och z utåt från väggens utsida. */
export interface BalconySize {
  width: Mm;
  depth: Mm;
  /** Golvets ovansida över fatet. */
  floorHeight: Mm;
  /** Sidornas höjd över golvet. */
  railingHeight: Mm;
  thickness: Mm;
}

/**
 * Balkongen (ägarens val): bara ett golv och tre hela sidor, utan stolpar och
 * stöd. Framsidan går hela vägen ut, sidorna står mellan den och väggen, och
 * golvet ligger mellan sidorna. Sidorna går ner förbi golvets kant, så att den syns
 * som en låda från alla håll och golvet limmas mot dem och mot väggen.
 */
export function buildBalconyParts(instanceId: string, size: BalconySize): Part[] {
  const { width, depth, floorHeight, railingHeight, thickness } = size;
  const half = width / 2;
  const bottom = floorHeight - thickness;
  const sideHeight = railingHeight + thickness;
  const part = (id: string, labelKey: string, draft: Pick<Part, 'outline' | 'transform'> & { hasInsideAtZero?: boolean }): Part => ({
    id: `${instanceId}/${id}`,
    sourceInstanceId: instanceId,
    labelKey,
    holes: [],
    thickness,
    buildStep: BUILD_STEP.details,
    ...draft,
  });
  return [
    // Golvet ligger med ovansidan i golvets höjd; tjockleken går nedåt.
    part('floor', 'part.balconyFloor', {
      outline: rectangle(width - 2 * thickness, depth - thickness),
      transform: planeMatrix(vec3(1, 0, 0), vec3(0, 0, 1), vec3(-half + thickness, floorHeight, 0)),
    }),
    // Framsidan står längst ut, med tjockleken inåt mot väggen.
    part('front', 'part.balconyFront', {
      outline: rectangle(width, sideHeight),
      transform: planeMatrix(vec3(1, 0, 0), vec3(0, 1, 0), vec3(-half, bottom, depth - thickness)),
      hasInsideAtZero: true,
    }),
    // Sidorna: lokalt x utåt från väggen och y uppåt, tjockleken mot −x.
    part('side-right', 'part.balconySide', {
      outline: rectangle(depth - thickness, sideHeight),
      transform: planeMatrix(vec3(0, 0, 1), vec3(0, 1, 0), vec3(half, bottom, 0)),
    }),
    part('side-left', 'part.balconySide', {
      outline: rectangle(depth - thickness, sideHeight),
      transform: planeMatrix(vec3(0, 0, 1), vec3(0, 1, 0), vec3(-half + thickness, bottom, 0)),
      hasInsideAtZero: true,
    }),
  ];
}

/** Det av balkongen som står mot väggen och måste rymmas på den: golvets kant och sidornas ändar. */
export function balconyWallOutline({ width, floorHeight, railingHeight, thickness }: BalconySize): Vec3[] {
  return wallRectangle(-width / 2, floorHeight - thickness, width / 2, floorHeight + railingHeight);
}

/**
 * Det balkongen tar av väggen: där golvet och sidorna står mot den, som måste
 * vara hel vägg, med `CLEARANCE_MM` runt om, så att fönster och dörrar inte
 * kommer för nära och hörnen får kristyr. Mellan sidorna, ovanför golvet, får
 * fönster sitta, t.ex. ett fönster som man ser ut på balkongen genom.
 */
export function describeBalconySurface(size: BalconySize, targetPartId: string | undefined): SurfaceArea[] {
  if (!targetPartId) return [];
  const { width, floorHeight, railingHeight, thickness } = size;
  const half = width / 2;
  const bottom = floorHeight - thickness;
  const top = floorHeight + railingHeight;
  const floor: SurfaceArea = {
    targetPartId,
    solidRegion: wallRectangle(-half, bottom, half, floorHeight),
    coveredRegion: wallRectangle(-half - CLEARANCE_MM, bottom - CLEARANCE_MM, half + CLEARANCE_MM, floorHeight + CLEARANCE_MM),
  };
  const side = (sign: 1 | -1): SurfaceArea => {
    const [left, right] = [sign * half, sign * (half - thickness)].sort((a, b) => a - b) as [Mm, Mm];
    return {
      targetPartId,
      solidRegion: wallRectangle(left, bottom, right, top),
      coveredRegion: wallRectangle(left - CLEARANCE_MM, bottom - CLEARANCE_MM, right + CLEARANCE_MM, top + CLEARANCE_MM),
    };
  };
  return [floor, side(1), side(-1)];
}
