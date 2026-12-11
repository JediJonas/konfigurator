import type { Mm, Vec2, Vec3 } from '../../../../core/geometry/vector';
import { vec2, vec3 } from '../../../../core/geometry/vector';
import type { BuildContext, SurfaceArea } from '../../../../core/model/objectType';
import { CLEARANCE_MM } from '../clearance';
import { roofContext } from '../sectionGeometry';
import { profileAlong, wallSupport } from '../sectionWalls';
import type { VerandaParams } from './verandaParams';

/**
 * Det verandan tar av väggen bakom sig (ägarens val): där sidorna står mot
 * väggen och där taket möter den, med `CLEARANCE_MM` runt om, även utanför
 * sidorna, så att hörnet mellan sidan och väggen får kristyr. Ett fönster
 * eller en dörr där blir ett fel. Mellan sidorna och under taket är väggen
 * fri, så att man kan sätta fönster och dörrar bakom verandan.
 *
 * Sidornas nedersta hörn mot väggen måste stå på hel vägg, så att verandan
 * har något att fästas mot. Områdena ligger i verandans bakkant, i egna koordinater.
 */
export function describeVerandaSurface(params: VerandaParams, context: BuildContext): SurfaceArea[] {
  const targetPartId = context.socket?.ownerPartId;
  if (!targetPartId) return [];
  const backZ = -params.depth / 2;
  const toBack = (points: readonly Vec2[]): Vec3[] => points.map((point) => vec3(point.x, point.y, backZ));
  const half = params.width / 2;
  const inner = half - context.thickness;
  const underside = undersideAtBack(params, context);
  const slabHeight = measureSlabHeight(params, context.thickness);
  const top = Math.max(params.wallHeight, ...underside.map((point) => point.y)) + slabHeight + CLEARANCE_MM;
  // Taket där det möter väggen, från kanten under undersidan till en kant över ovansidan.
  const roofBand = [
    ...underside.map((point) => vec2(point.x, point.y - CLEARANCE_MM)),
    ...[...underside].reverse().map((point) => vec2(point.x, point.y + slabHeight + CLEARANCE_MM)),
  ];
  const foot = (sign: 1 | -1) => toBack(box(sign * inner, sign * half, 0, context.thickness));
  const side = (sign: 1 | -1): SurfaceArea => ({
    targetPartId,
    solidRegion: foot(sign),
    coveredRegion: toBack(box(sign * (inner - CLEARANCE_MM), sign * (half + CLEARANCE_MM), 0, top)),
  });
  // Taket behöver ingen egen hel vägg; sidans fot räknas igen, eftersom varje yta har en.
  return [side(1), side(-1), { targetPartId, solidRegion: foot(1), coveredRegion: toBack(roofBand) }];
}

/** Takets undersida längs verandans bakkant, mot väggen, som (x, höjd) från höger till vänster sett utifrån. */
function undersideAtBack(params: VerandaParams, context: BuildContext): Vec2[] {
  const half = params.width / 2;
  const back = { outerStart: vec2(-half, -params.depth / 2), outerEnd: vec2(half, -params.depth / 2) };
  return profileAlong(wallSupport(params, roofContext(context, false)), back).map((point) => vec2(point.x - half, point.y));
}

/** Takskivans höjd mätt lodrätt, för det brantaste takfallet. */
function measureSlabHeight(params: VerandaParams, thickness: Mm): Mm {
  const steepest = params.roof === 'flat' ? 0 : Math.max(params.roofPitch, params.roof === 'mansard' ? params.mansardLowerPitch : 0);
  return thickness / Math.cos((steepest * Math.PI) / 180);
}

/** En rektangel moturs mellan två x och två höjder, oavsett i vilken ordning de ges. */
function box(x1: Mm, x2: Mm, bottom: Mm, top: Mm): Vec2[] {
  const [left, right] = [Math.min(x1, x2), Math.max(x1, x2)];
  return [vec2(left, bottom), vec2(right, bottom), vec2(right, top), vec2(left, top)];
}
