import { convexHull, isPointInPolygon } from '../../../core/geometry/hull';
import { transformPoint } from '../../../core/geometry/matrix';
import type { Polygon } from '../../../core/geometry/polygon';
import type { Mm, Vec2, Vec3 } from '../../../core/geometry/vector';
import { dot3, subtract3, vec2, vec3 } from '../../../core/geometry/vector';
import type { Part } from '../../../core/model/part';
import type { InteractionResolver } from '../../../core/pipeline/interaction';
import type { WorldHalfSpace } from '../../../core/pipeline/partRegions';
import { regionOnPart, regionThroughPart, removeRegionsFromPart, removeRegionsKeepingPieces } from '../../../core/pipeline/partRegions';
import type { PlacedInstance } from '../../../core/pipeline/placeInstances';
import type { Socket } from '../../../core/model/objectType';
import { SECTION_TYPE_ID } from '../objects/section';
import { FLUSH_DEPTH_MM } from '../objects/sectionParams';
import { VERANDA_TYPE_ID } from '../objects/veranda/veranda';
import { hasRole, PART_ROLE } from '../partRoles';
import { WALL_SURFACE } from '../socketKinds';

/** En del räknas som upprätt (vägg eller takkant) när normalen nästan saknar höjd. */
const UPRIGHT_NORMAL_Y = 0.01;
/** En takyta räknas som lutande nedåt utåt när den sjunker mer än så per mm. */
const DOWNWARD_SLOPE = 1e-6;
/** Helt tak som står kvar längs takfallets övre kant bakom en tillbyggnad i liv med väggen (ägarens val: 20 mm), mätt längs takfallet. */
const UPPER_EDGE_STRIP_MM = 20;
/** Områden som möts längs en linje får gå så här mycket in i varandra, så att ingen tunn remsa blir kvar mellan dem. */
const REGION_OVERLAP_MM = 0.01;
/** En kant på en takskiva räknas som takfot när den ligger så nära skivans lägsta undersida. */
const EAVE_TOLERANCE_MM = 0.01;
/** En punkt räknas som innanför värdens väggar när den ligger inom så här mycket från ytterkanten. */
const INSIDE_PLAN_TOLERANCE_MM = 0.01;
/** Två takytor på värden möts när deras undersidor har ett hörn så nära varandra. */
const MEETING_CORNER_MM = 0.01;

/** En takyta på värden som en skiva: undersidans plan, normal uppåt och tjocklek. */
export interface HostRoofSlab {
  underside: Vec3;
  normal: Vec3;
  thickness: Mm;
  /** Skivan sett uppifrån (x, z), konvex och moturs. */
  plan: Polygon;
  /** Skivans lägsta undersida, t.ex. takfotens nederkant. */
  lowestUnderside: Mm;
  /**
   * Skivans ändytor utom takfoten, vinkelräta mot skivan, som halvrum där
   * skivan ligger. Vid ett brott, t.ex. mansardtakets, slutar skivan där i
   * stället för att räknas uppåt rakt ovanför sig, över grannskivan.
   */
  ends: WorldHalfSpace[];
  /** Undersidans hörn, för att se vilka skivor som möts. */
  undersideCorners: Vec3[];
}

/**
 * Vinkelrännor med snickarmetoden (SPEC.md avsnitt 8): huvudhusets tak
 * förblir helt. Tillbyggnadens tak, som är förlängt in över värden, klipps
 * där dess undersida möter värdens tak, så att det ligger ovanpå värdens tak.
 * Fungerar mot alla taktyper, med olika lutning och bredd och när
 * tillbyggnaden är lika hög som värden.
 *
 * Där tillbyggnadens tak ligger helt under värdens takutsprång får det gå in
 * under utsprånget till väggen. Värdens takutsprång tas ur där tillbyggnaden
 * sitter (`openHostRoof`), så väggar och takkanter behöver inte kapas mot det.
 */
export const valleyResolver: InteractionResolver = {
  id: 'gb.valleys',
  affectsSurfaces: false,
  resolve: (placed, parts) =>
    placed.reduce<Part[]>(
      (current, entry) => {
        const host = findHost(placed, entry);
        const socket = entry.socket;
        if (!host || !socket) return current;
        const slabs = describeHostRoof(host);
        const walls = hostWallPlan(host);
        const outward = socket.frame.normal;
        const reachOutward = (points: Vec3[]) => Math.max(...points.map((point) => dot3(point, outward)));
        // Värdens tak är helt så länge tillbyggnadens väggar inte går upp över värdens vägg; då kapas tillbyggnaden mot det.
        // Annars tas värdens takutsprång ur där tillbyggnaden sitter och tillbyggnaden kapas inte där urtaget är.
        const isOpeningHost = hasWallsAboveHost(entry) || isFlush(entry);
        // I liv med väggen kapas taket mot värdens tak även i urtaget, så att vinkelrännan går rak ända ner till takfoten.
        const outsides = isOpeningHost && !isFlush(entry) ? listOutsideStrip(entry, socket) : [];
        const clipOwn = (part: Part): Part[] => {
          // Väggar som går upp över värdens vägg kapas mot värdens tak och kan bli flera bitar.
          if (isUpright(part) && part.isAwaitingTrim) {
            return removeRegionsKeepingPieces(part, reachingWallRegions(part, slabs, walls, outward)).filter((piece) => !isInsidePlan(piece, walls));
          }
          if (isUpright(part) && isOpeningHost) return [part];
          const regions = isUpright(part)
            ? uprightRegions(part, slabs)
            : [
                ...roofRegions(part, slabs, { walls, outward, outsides }),
                ...insideHostRim(part, host, slabs),
                ...besideHostWalls(part, slabs, walls, socket),
                beyondHost(part, walls, outward),
                ...insideHostWhenRising(part, socket),
              ];
          const clipped = removeRegionsFromPart(part, regions, reachOutward);
          return clipped ? [clipped] : [];
        };
        const own = new Map(current.filter((part) => part.sourceInstanceId === entry.instance.id).map((part) => [part.id, clipOwn(part)]));
        return current.flatMap((part) => {
          if (part.sourceInstanceId === host.instance.id) return isOpeningHost && isRoofSlabPart(part) ? openHostRoof(part, entry, socket) : [part];
          return own.get(part.id) ?? [part];
        });
      },
      [...parts],
    ),
};

/** Tillbyggnader och verandor, som båda får vinkelränna mot värdens tak. */
const EXTENSION_TYPE_IDS: readonly string[] = [SECTION_TYPE_ID, VERANDA_TYPE_ID];

/** Värden när objektet är en tillbyggnad eller en veranda på en annan sektions vägg. */
function findHost(placed: readonly PlacedInstance[], entry: PlacedInstance): PlacedInstance | undefined {
  if (!EXTENSION_TYPE_IDS.includes(entry.instance.type) || entry.socket?.kind !== WALL_SURFACE) return undefined;
  const host = placed.find((candidate) => candidate.instance.id === entry.parentId);
  return host?.instance.type === SECTION_TYPE_ID ? host : undefined;
}

function partNormal(part: Part): Vec3 {
  const origin = transformPoint(part.transform, vec3(0, 0, 0));
  return subtract3(transformPoint(part.transform, vec3(0, 0, 1)), origin);
}

export function isUpright(part: Part): boolean {
  return Math.abs(partNormal(part).y) < UPRIGHT_NORMAL_Y;
}

/** Värdens lutande takytor och takskivor som de byggdes, före samverkan. */
export function describeHostRoof(host: PlacedInstance): HostRoofSlab[] {
  return host.parts.filter(isRoofSlabPart).map((part) => {
    const corners = (z: Mm) => part.outline.map((point) => transformPoint(part.transform, vec3(point.x, point.y, z)));
    const underside = corners(0);
    return {
      underside: transformPoint(part.transform, vec3(0, 0, 0)),
      normal: partNormal(part),
      thickness: part.thickness,
      plan: convexHull([...underside, ...corners(part.thickness)].map((point) => vec2(point.x, point.z))),
      lowestUnderside: Math.min(...underside.map((point) => point.y)),
      ends: describeSlabEnds(part, underside),
      undersideCorners: underside,
    };
  });
}

function isMeeting(slab: HostRoofSlab, other: HostRoofSlab): boolean {
  return slab.undersideCorners.some((corner) =>
    other.undersideCorners.some((otherCorner) => Math.hypot(corner.x - otherCorner.x, corner.y - otherCorner.y, corner.z - otherCorner.z) < MEETING_CORNER_MM),
  );
}

/** Ändytorna längs konturens kanter, utom kanterna i takfotens höjd. */
function describeSlabEnds(part: Part, underside: readonly Vec3[]): WorldHalfSpace[] {
  const lowest = Math.min(...underside.map((point) => point.y));
  const origin = transformPoint(part.transform, vec3(0, 0, 0));
  return part.outline.flatMap((start, index) => {
    const nextIndex = (index + 1) % part.outline.length;
    const end = part.outline[nextIndex] ?? start;
    const [startWorld, endWorld] = [underside[index], underside[nextIndex]];
    if (!startWorld || !endWorld) return [];
    if (Math.max(startWorld.y, endWorld.y) - lowest < EAVE_TOLERANCE_MM) return [];
    // Konturen går moturs, så kantens utåtriktade normal i delens plan är (dy, −dx).
    const outwardInPlane = subtract3(transformPoint(part.transform, vec3(end.y - start.y, -(end.x - start.x), 0)), origin);
    return [{ normal: outwardInPlane, offset: dot3(outwardInPlane, startWorld), depth: 0 }];
  });
}

/** Värdens väggar sett uppifrån, ytterkanten. */
export function hostWallPlan(host: PlacedInstance): Polygon {
  const halfWidth = Number(host.params.width) / 2;
  const halfDepth = Number(host.params.depth) / 2;
  const corners = [vec3(-halfWidth, 0, -halfDepth), vec3(halfWidth, 0, -halfDepth), vec3(halfWidth, 0, halfDepth), vec3(-halfWidth, 0, halfDepth)];
  return convexHull(corners.map((corner) => transformPoint(host.matrix, corner)).map((point) => vec2(point.x, point.z)));
}

/** Inom en konvex polygon sett uppifrån, där polygonens y är z. */
function insidePlan(plan: Polygon, depth: Mm): WorldHalfSpace[] {
  return plan.map((start, index) => {
    const end = plan[(index + 1) % plan.length] ?? start;
    const normal = vec3(end.y - start.y, 0, -(end.x - start.x));
    return { normal, offset: normal.x * start.x + normal.z * start.y, depth };
  });
}

function belowTopOf(slab: HostRoofSlab, depth: Mm): WorldHalfSpace {
  const top = vec3(
    slab.underside.x + slab.normal.x * slab.thickness,
    slab.underside.y + slab.normal.y * slab.thickness,
    slab.underside.z + slab.normal.z * slab.thickness,
  );
  return { normal: slab.normal, offset: dot3(slab.normal, top), depth };
}

function belowUndersideOf(slab: HostRoofSlab, depth: Mm): WorldHalfSpace {
  return { normal: slab.normal, offset: dot3(slab.normal, slab.underside), depth };
}

function aboveUndersideOf(slab: HostRoofSlab, depth: Mm): WorldHalfSpace {
  const normal = vec3(-slab.normal.x, -slab.normal.y, -slab.normal.z);
  return { normal, offset: dot3(normal, slab.underside), depth };
}

/** Om takytan sjunker när man går utåt från värden, som ett takfall ner mot takfoten. Normalen pekar uppåt. */
function slopesDownOutward(surface: { normal: Vec3 }, outward: Vec3): boolean {
  return (-surface.normal.x * outward.x - surface.normal.z * outward.z) / surface.normal.y < -DOWNWARD_SLOPE;
}

/** Värdens omgivning för en tillbyggnads tak: väggarna sett uppifrån, utåt och halvrummen som ligger utanför urtaget i värdens tak. */
export interface HostSurroundings {
  walls: Polygon;
  outward: Vec3;
  outsides?: readonly WorldHalfSpace[];
}

/**
 * Det som tas bort från en takyta på tillbyggnaden: allt under värdens tak
 * innanför värdens väggar, och där den skulle gå genom en takyta på värden.
 * Mot ett takfall som sjunker utåt räknas allt som når över takfotens
 * nederkant som genom takytan, så att taket antingen ligger ovanpå eller går
 * hela vägen in under utsprånget, aldrig båda.
 */
export function roofRegions(part: Part, slabs: readonly HostRoofSlab[], around: HostSurroundings): Vec2[][] {
  const { walls, outward, outsides = [] } = around;
  const top = part.thickness;
  const crossing = (slab: HostRoofSlab): WorldHalfSpace =>
    slopesDownOutward(slab, outward) ? { normal: vec3(0, -1, 0), offset: -slab.lowestUnderside, depth: top } : aboveUndersideOf(slab, top);
  // Med ett urtag i värdens tak kapas inget där urtaget är: bara utanför det (varje halvrum i `outsides` för sig).
  const regionsOf = (spaces: WorldHalfSpace[]) => listRegionsOutside(part, spaces, outsides);
  const throughSlabs = slabs.flatMap((slab) => [
    ...regionsOf([...insidePlan(slab.plan, 0), ...insidePlan(walls, 0), belowTopOf(slab, 0), ...slab.ends]),
    ...regionsOf([...insidePlan(slab.plan, 0), ...insidePlan(walls, 0), belowUndersideOf(slab, 0)]),
    ...regionsOf([...insidePlan(slab.plan, 0), belowTopOf(slab, 0), crossing(slab), ...slab.ends]),
  ]);
  return [...throughSlabs, ...grooveRegions(part, slabs, crossing, outsides)];
}

/**
 * Där två takytor på värden möts i ett utåtgående brott, t.ex. mansardtakets
 * brytlinje eller nocken, lämnar skivornas ovansidor en skåra. Den räknas som
 * fylld, så att tillbyggnadens tak inte får en udd ner i den: under båda
 * ovansidorna och genom någon av skivorna, inom de två skivorna sett uppifrån.
 * Värdens tak är konvext, så det gäller alla skivor som möts.
 */
/** Området i `spaces`, men bara utanför urtaget i värdens tak: ett område för varje halvrum i `outsides`. */
function listRegionsOutside(part: Part, spaces: WorldHalfSpace[], outsides: readonly WorldHalfSpace[]): Vec2[][] {
  return outsides.length === 0 ? [regionOnPart(part, spaces)] : outsides.map((outside) => regionOnPart(part, [...spaces, outside]));
}

function grooveRegions(
  part: Part,
  slabs: readonly HostRoofSlab[],
  crossing: (slab: HostRoofSlab) => WorldHalfSpace,
  outsides: readonly WorldHalfSpace[],
): Vec2[][] {
  return slabs.flatMap((slab, index) =>
    slabs.slice(index + 1).flatMap((other) => {
      if (!isMeeting(slab, other)) return [];
      const between = [...insidePlan(convexHull([...slab.plan, ...other.plan]), 0), belowTopOf(slab, 0), belowTopOf(other, 0)];
      return [...listRegionsOutside(part, [...between, crossing(slab)], outsides), ...listRegionsOutside(part, [...between, crossing(other)], outsides)];
    }),
  );
}

/** En takskiva räknas som plan när normalens höjd är så nära 1. */
const LEVEL_NORMAL_Y = 1 - 1e-9;

/**
 * Innanför kanten runt värdens platta tak. Kanten står runt hela takskivan och
 * bryter av tillbyggnadens tak (ägarens önskan): det som når upp över skivans
 * undersida innanför kantens ytterkant tas bort, så att taket slutar mot
 * kanten i stället för att gå över skivan och genom kanten. Under skivan får
 * det gå in under takutsprånget till väggen som förut.
 */
function insideHostRim(part: Part, host: PlacedInstance, slabs: readonly HostRoofSlab[]): Vec2[][] {
  const hasRim = host.parts.some((hostPart) => hasRole(hostPart, PART_ROLE.rim));
  if (!hasRim) return [];
  return slabs
    .filter((slab) => slab.normal.y > LEVEL_NORMAL_Y)
    .map((slab) => regionOnPart(part, [...insidePlan(slab.plan, part.thickness), aboveUndersideOf(slab, part.thickness)]));
}

/**
 * Innanför väggen som tillbyggnaden sitter på, för en takyta som stiger in
 * mot värden, t.ex. ett pulpettak som är högst mot väggen. Den möter aldrig
 * värdens tak ovanifrån som en ränna, utan skulle gå upp genom det och
 * fortsätta ovanför, så den slutar vid väggen.
 */
function insideHostWhenRising(part: Part, socket: Socket): Vec2[][] {
  const outward = socket.frame.normal;
  if (!slopesDownOutward({ normal: partNormal(part) }, outward)) return [];
  return [regionOnPart(part, [{ normal: outward, offset: dot3(outward, socket.frame.origin), depth: 0 }])];
}

/**
 * Bortom värdens bortre vägg. Ett tak som ryms enligt reglerna klipps alltid
 * före den, men när en tillbyggnad är för hög ska det förlängda taket inte
 * sticka ut genom hela huset medan felet visas.
 */
export function beyondHost(part: Part, walls: Polygon, outward: Vec3): Vec2[] {
  const far = Math.min(...walls.map((corner) => corner.x * outward.x + corner.y * outward.z));
  return regionOnPart(part, [{ normal: outward, offset: far, depth: 0 }]);
}

/**
 * Bredvid värdens väggar, innanför väggen som tillbyggnaden sitter på. När
 * tillbyggnaden når ut till värdens hörn går dess takutsprång förbi värdens
 * vägg, och det förlängda taket ska då inte gå in längs huset, varken under
 * värdens takutsprång eller bredvid värdens tak. Ovanpå värdens takutsprång
 * får det ligga kvar, där det är en del av rännan.
 */
function besideHostWalls(part: Part, slabs: readonly HostRoofSlab[], walls: Polygon, socket: Socket): Vec2[][] {
  if (slabs.length === 0) return [];
  const middle = part.thickness / 2;
  const outward = socket.frame.normal;
  const insideWall: WorldHalfSpace = { normal: outward, offset: dot3(outward, socket.frame.origin), depth: middle };
  const outsideOf = (plan: Polygon, overlap: Mm) =>
    insidePlan(plan, middle).map((edge) => {
      const length = Math.hypot(edge.normal.x, edge.normal.z);
      return { ...edge, normal: vec3(-edge.normal.x, 0, -edge.normal.z), offset: -edge.offset + overlap * length };
    });
  const roofPlan = convexHull(slabs.flatMap((slab) => slab.plan));
  const besideRoof = outsideOf(roofPlan, REGION_OVERLAP_MM).map((edge) => regionOnPart(part, [edge, insideWall]));
  const underOverhang = outsideOf(walls, 0).flatMap((edge) =>
    slabs.map((slab) => regionOnPart(part, [edge, insideWall, ...insidePlan(slab.plan, middle), belowTopOf(slab, middle)])),
  );
  return [...besideRoof, ...underOverhang];
}

/** En tillbyggnad i liv med väggen, vars gavel är en del av värdens vägg. */
function isFlush(extension: PlacedInstance): boolean {
  return extension.instance.type === SECTION_TYPE_ID && Number(extension.params.depth) === FLUSH_DEPTH_MM;
}

/** Om någon av tillbyggnadens väggar går upp över värdens vägg, så att den är öppen mot värdens tak. */
function hasWallsAboveHost(extension: PlacedInstance): boolean {
  return extension.parts.some((part) => isUpright(part) && part.isAwaitingTrim);
}

/** Det som tas bort från en vägg eller takkant: där den når upp i en takyta på värden. */
function uprightRegions(part: Part, slabs: readonly HostRoofSlab[]): Vec2[][] {
  const middle = part.thickness / 2;
  return slabs.map((slab) => regionOnPart(part, [...insidePlan(slab.plan, middle), aboveUndersideOf(slab, middle)]));
}

/** Takytor och takskivor, men inte takkanterna, som står upprätt. */
function isRoofSlabPart(part: Part): boolean {
  return hasRole(part, PART_ROLE.roofFace, PART_ROLE.roofPlate) && !isUpright(part);
}

/** Om hela delen ligger innanför värdens väggar sett uppifrån, t.ex. en bit av en vägg bortom värdens nock. */
function isInsidePlan(part: Part, walls: Polygon): boolean {
  return part.outline.every((point) => {
    const world = transformPoint(part.transform, vec3(point.x, point.y, 0));
    return isPointInPolygon(vec2(world.x, world.z), walls, INSIDE_PLAN_TOLERANCE_MM);
  });
}

/**
 * Det som tas bort från en tillbyggnadsvägg som går upp över värdens vägg
 * (ägarens val): det som ligger inuti värdens kropp, under värdens tak innanför
 * väggarna, takskivorna där väggen går genom dem, och det som skulle hamna
 * bortom värdens bortre vägg. Det som är kvar över takytan, kinden mot taket, är
 * en egen bit.
 */
function reachingWallRegions(part: Part, slabs: readonly HostRoofSlab[], walls: Polygon, outward: Vec3): Vec2[][] {
  const middle = part.thickness / 2;
  const hostBody = regionOnPart(part, [...insidePlan(walls, middle), ...slabs.map((slab) => belowTopOf(slab, middle))]);
  const throughSlabs = slabs.map((slab) => regionOnPart(part, [...insidePlan(slab.plan, middle), belowTopOf(slab, middle), aboveUndersideOf(slab, middle)]));
  return [hostBody, ...throughSlabs, beyondHost(part, walls, outward)];
}

/**
 * Urtagets sidor och bakre gräns: tillbyggnadens bredd, eller bredare där dess tak
 * går ut över väggarna med takutsprång, och värdens vägg. I liv med väggen går
 * urtaget genom hela väggens tjocklek, där gavelspetsen står.
 */
function describeStrip(extension: PlacedInstance, socket: Socket) {
  const outward = socket.frame.normal;
  const origin = transformPoint(extension.matrix, vec3(0, 0, 0));
  const across = subtract3(transformPoint(extension.matrix, vec3(1, 0, 0)), origin);
  const halfWidth = Number(extension.params.width) / 2;
  const reverse = vec3(-across.x, -across.y, -across.z);
  const inward = vec3(-outward.x, -outward.y, -outward.z);
  const roofAcross = extension.parts
    .filter(isRoofSlabPart)
    .flatMap((part) => part.outline.map((point) => dot3(subtract3(transformPoint(part.transform, vec3(point.x, point.y, 0)), origin), across)));
  // I liv med väggen följer urtaget bara taket, så att det slutar där vinkelrännan börjar vid takfoten.
  const wallHalfWidth = isFlush(extension) ? Number.NEGATIVE_INFINITY : halfWidth;
  const reachRight = Math.max(wallHalfWidth, ...roofAcross);
  const reachLeft = Math.max(wallHalfWidth, ...roofAcross.map((value) => -value));
  return {
    right: { normal: across, offset: dot3(across, origin) + reachRight },
    left: { normal: reverse, offset: dot3(reverse, origin) + reachLeft },
    behind: { normal: inward, offset: dot3(inward, socket.frame.origin) + (isFlush(extension) ? wallThicknessOf(extension) : 0) },
  };
}

/**
 * Urtaget i värdens tak (ägarens önskan): värdens takutsprång tas ur där
 * tillbyggnaden sitter, så att den kommer intill väggen. Urtaget är lika brett
 * som tillbyggnadens tak, går från värdens vägg och utåt och följer
 * tillbyggnadens takprofil, så det blir en triangel under ett sadeltak och finns
 * inte där tillbyggnaden är lägre än utsprånget.
 */
function openHostRoof(part: Part, extension: PlacedInstance, socket: Socket): Part[] {
  const { right, left, behind } = describeStrip(extension, socket);
  if (isFlush(extension)) {
    // I liv med väggen tas bara det som ligger under tillbyggnadens tak vid ovansidan, så att urtaget följer vinkelrännan.
    // Sidorna ges av tillbyggnadens takfall och takfötter, inte av urtagets bredd.
    // Ett takfall som lutar ner mot väggen tas ur ända in till vinkelrännan, så att det inte syns genom fönstren i gavelspetsen
    // (ägarens önskan), men med en remsa kvar vid övre kanten så att det är en bit. Övriga takfall bara genom väggens tjocklek, eftersom tillbyggnadens takfall annars skulle nå dem bortom nocken.
    const inward = slopesDownOutward({ normal: partNormal(part) }, socket.frame.normal) ? [belowUpperEdge(part)] : [{ ...behind, depth: part.thickness }];
    // Bara där värdens ovansida ligger under tillbyggnadens takskiva. Där skivorna möts står värdens tak kvar, så att inget glapp blir mellan dem.
    const limits = describeHostRoof(extension).map((slab) => {
      const top = belowTopOf(slab, part.thickness);
      return { ...top, offset: top.offset - slab.thickness };
    });
    return removeRegionsKeepingPieces(part, [regionOnPart(part, [...inward, ...limits])]);
  }
  return removeRegionsKeepingPieces(part, [regionThroughPart(part, [right, left, behind, ...listRoofLimits(extension)])]);
}

/**
 * Under takfallets övre kant med en remsa helt tak kvar (ägarens önskan), så att
 * takfallet hänger ihop i en bit även när tillbyggnaden når upp till brytlinjen eller nocken.
 */
function belowUpperEdge(part: Part): WorldHalfSpace {
  const upward = vec3(0, 1, 0);
  const topHeight = Math.max(...part.outline.map((point) => transformPoint(part.transform, vec3(point.x, point.y, part.thickness)).y));
  // Remsan mäts längs takfallet, så höjden den tar är kortare ju flackare taket är.
  const normal = partNormal(part);
  const rise = Math.sqrt(Math.max(0, 1 - normal.y * normal.y) / dot3(normal, normal));
  return { normal: upward, offset: topHeight - UPPER_EDGE_STRIP_MM * rise, depth: part.thickness };
}

/** Skivornas tjocklek, samma för väggar och tak. */
function wallThicknessOf(extension: PlacedInstance): Mm {
  return extension.context.thickness;
}

/** Det som ligger utanför urtaget: bortom en sida, eller innanför värdens vägg. Varje halvrum är ett alternativ. */
function listOutsideStrip(extension: PlacedInstance, socket: Socket): WorldHalfSpace[] {
  const { right, left, behind } = describeStrip(extension, socket);
  return [right, left, behind].map((space) => ({ normal: vec3(-space.normal.x, -space.normal.y, -space.normal.z), offset: -space.offset, depth: 0 }));
}

/**
 * Tillbyggnadens takytor som halvrum: det som ligger under alla takytorna är
 * inne i tillbyggnaden. Urtaget i värdens tak blir bara så högt som
 * tillbyggnaden når, och finns inte alls där tillbyggnaden är lägre än takutsprånget.
 */
function listRoofLimits(extension: PlacedInstance): WorldHalfSpace[] {
  return describeHostRoof(extension).map((slab) => belowTopOf(slab, 0));
}
