import type { Matrix4 } from '../geometry/matrix';
import { identityMatrix, multiplyMatrices, rotationYMatrix, transformPoint, translationMatrix } from '../geometry/matrix';
import { degreesToRadians, vec3 } from '../geometry/vector';
import type { Vec3 } from '../geometry/vector';
import type { Design, Instance } from '../model/design';
import type { Domain } from '../model/domain';
import type { Modifier } from '../model/modifier';
import type { BuildContext, ObjectType, Socket, SurfaceArea } from '../model/objectType';
import type { Part } from '../model/part';
import { frameMatrix, transformFrame } from './frame';

/** Ett objekt med allt som flödet har räknat fram om det, i världens koordinater. */
export interface PlacedInstance {
  instance: Instance;
  objectType: ObjectType<unknown>;
  params: Record<string, unknown>;
  context: BuildContext;
  /** Objektets eget koordinatsystem i världen. */
  matrix: Matrix4;
  /** Kopplingspunkten objektet sitter i, i världen. Saknas för roten. */
  socket?: Socket;
  parentId?: string;
  /** Objektets egna kopplingspunkter, i världen. */
  sockets: Socket[];
  /** Objektets delar i världen, innan andra objekt har påverkat dem. */
  parts: Part[];
  /** Påverkan med områdena flyttade till världen. */
  modifiers: Modifier[];
  /** Ytorna objektet behöver på andra delar, i världen. */
  surfaceAreas: SurfaceArea[];
  /** Ytorna utöver hålen där ett tryck väljer objektet, i världen (`ObjectType.pickRegions`). */
  pickRegions: Vec3[][];
}

export interface PlaceOptions {
  /**
   * Hoppa över ett objekt, och allt som sitter på det, när förälderns
   * kopplingspunkt saknas, i stället för att kasta. Används när en ändring
   * kan ha tagit bort punkten, t.ex. ett takfall när taket vrids.
   */
  isSkippingDetached?: boolean;
}

/** Går igenom monteringsträdet och placerar varje objekt i förälderns kopplingspunkt. */
export function placeInstances(design: Design, domain: Domain, options: PlaceOptions = {}): PlacedInstance[] {
  const placed: PlacedInstance[] = [];
  const rootContext: BuildContext = { thickness: design.material.thickness };
  placeInstance({
    instance: design.root,
    parentMatrix: identityMatrix(),
    parentSockets: [],
    parentChildren: [],
    domain,
    context: rootContext,
    placed,
    isSkippingDetached: options.isSkippingDetached ?? false,
  });
  return placed;
}

interface PlaceStep {
  instance: Instance;
  parentMatrix: Matrix4;
  /** Förälderns kopplingspunkter i förälderns eget koordinatsystem. */
  parentSockets: Socket[];
  parentId?: string;
  /** Förälderns alla barn, så att ett objekt kan se de andra i samma kopplingspunkt. */
  parentChildren: readonly Instance[];
  domain: Domain;
  context: BuildContext;
  placed: PlacedInstance[];
  isSkippingDetached: boolean;
}

function placeInstance(step: PlaceStep): void {
  const { instance, domain } = step;
  const objectType = findObjectType(domain, instance.type);
  if (step.isSkippingDetached && isDetached(instance, step.parentSockets)) return;
  const localSocket = findParentSocket(instance, step.parentSockets);
  const siblings = objectType.readsSiblings ? listSiblings(instance, step.parentChildren) : undefined;
  const local = buildLocalRemembered(domain, { instance, objectType, socket: localSocket, thickness: instance.thickness ?? step.context.thickness, siblings });
  const { params, context } = local;
  const matrix = multiplyMatrices(step.parentMatrix, placementMatrix(instance, localSocket, local.mount));
  step.placed.push({
    instance,
    objectType,
    params,
    context,
    matrix,
    socket: localSocket && { ...localSocket, frame: transformFrame(step.parentMatrix, localSocket.frame) },
    parentId: step.parentId,
    sockets: local.sockets.map((socket) => ({ ...socket, frame: transformFrame(matrix, socket.frame) })),
    parts: local.parts.map((part) => ({ ...part, transform: multiplyMatrices(matrix, part.transform) })),
    modifiers: local.modifiers.map((modifier) => ({
      ...modifier,
      region: modifier.region.map((point) => transformPoint(matrix, point)),
    })),
    surfaceAreas: local.surfaceAreas.map((area) => ({
      ...area,
      solidRegion: area.solidRegion.map((point) => transformPoint(matrix, point)),
      coveredRegion: area.coveredRegion.map((point) => transformPoint(matrix, point)),
    })),
    pickRegions: local.pickRegions.map((region) => region.map((point) => transformPoint(matrix, point))),
  });
  for (const child of instance.children) {
    placeInstance({
      ...step,
      instance: child,
      parentMatrix: matrix,
      parentSockets: local.sockets,
      parentId: instance.id,
      parentChildren: instance.children,
      context,
    });
  }
}

/** Det objekttypen bygger i objektets egna koordinater, innan det placeras i världen. */
interface LocalBuild {
  params: Record<string, unknown>;
  context: BuildContext;
  mount?: Matrix4;
  sockets: Socket[];
  parts: Part[];
  modifiers: Modifier[];
  surfaceAreas: SurfaceArea[];
  pickRegions: Vec3[][];
}

interface LocalRequest {
  instance: Instance;
  objectType: ObjectType<unknown>;
  socket: Socket | undefined;
  thickness: number;
  siblings?: readonly Instance[];
}

/**
 * Det senast byggda för varje objekt. Regelsökningarna prövar hundratals
 * designer där bara ett objekt har ändrats, och designen ändras utan att
 * oförändrade objekt kopieras, så samma objekt kommer igen. Objekttypernas
 * funktioner är rena, så resultatet gäller så länge objektet, förälderns
 * kopplingspunkt (samma objekt när föräldern också hämtades härifrån),
 * tjockleken och, för objekttyper som läser dem, objekten bredvid är desamma.
 */
const localBuilds = new WeakMap<Domain, WeakMap<Instance, { request: LocalRequest; build: LocalBuild }>>();

function buildLocalRemembered(domain: Domain, request: LocalRequest): LocalBuild {
  let cache = localBuilds.get(domain);
  if (!cache) {
    cache = new WeakMap();
    localBuilds.set(domain, cache);
  }
  const known = cache.get(request.instance);
  if (
    known &&
    known.request.socket === request.socket &&
    known.request.thickness === request.thickness &&
    known.request.objectType === request.objectType &&
    areSameInstances(known.request.siblings, request.siblings)
  )
    return known.build;
  const build = buildLocal(request);
  cache.set(request.instance, { request, build });
  return build;
}

/** De andra objekten i samma kopplingspunkt på föräldern. */
function listSiblings(instance: Instance, parentChildren: readonly Instance[]): Instance[] {
  const socketId = instance.attachment?.socketId;
  return parentChildren.filter((other) => other !== instance && other.attachment?.socketId === socketId);
}

function areSameInstances(a: readonly Instance[] | undefined, b: readonly Instance[] | undefined): boolean {
  if (!a || !b) return a === b;
  return a.length === b.length && a.every((instance, index) => instance === b[index]);
}

function buildLocal({ instance, objectType, socket, thickness, siblings }: LocalRequest): LocalBuild {
  const context: BuildContext = { thickness, socket, attachment: socket ? instance.attachment : undefined, ...(siblings ? { siblings } : {}) };
  const parsed = parseParams(objectType, instance);
  const params: Record<string, unknown> = (objectType.resolveParams?.(parsed, context) ?? parsed) as Record<string, unknown>;
  return {
    params,
    context,
    mount: objectType.mountMatrix?.(params, context),
    sockets: objectType.sockets(instance, params, context),
    parts: objectType.parts(instance, params, context),
    modifiers: objectType.modifiers?.(instance, params, context) ?? [],
    surfaceAreas: objectType.surfaceAreas?.(params, context) ?? [],
    pickRegions: objectType.pickRegions?.(params, context) ?? [],
  };
}

export function findObjectType(domain: Domain, typeId: string): ObjectType<unknown> {
  const objectType = domain.objectTypes.find((candidate) => candidate.id === typeId);
  if (!objectType) throw new Error(`Okänd objekttyp "${typeId}" i domänen "${domain.id}".`);
  return objectType;
}

/** Fyller i standardvärden och kastar om något värde är ogiltigt. */
export function parseParams(objectType: ObjectType<unknown>, instance: Instance): Record<string, unknown> {
  return objectType.params.parse(instance.params);
}

function isDetached(instance: Instance, parentSockets: readonly Socket[]): boolean {
  const attachment = instance.attachment;
  return attachment !== undefined && !parentSockets.some((socket) => socket.id === attachment.socketId);
}

function findParentSocket(instance: Instance, parentSockets: Socket[]): Socket | undefined {
  const attachment = instance.attachment;
  if (!attachment) return undefined;
  const socket = parentSockets.find((candidate) => candidate.id === attachment.socketId);
  if (!socket) throw new Error(`Kopplingspunkten "${attachment.socketId}" finns inte på föräldern till "${instance.id}".`);
  return socket;
}

function placementMatrix(instance: Instance, socket: Socket | undefined, mount: Matrix4 | undefined): Matrix4 {
  const attachment = instance.attachment;
  if (!attachment || !socket) return identityMatrix();
  const offset = translationMatrix(vec3(attachment.u, 0, attachment.v));
  const rotation = rotationYMatrix(degreesToRadians(attachment.rotationDegrees));
  return multiplyMatrices(frameMatrix(socket.frame), multiplyMatrices(offset, multiplyMatrices(rotation, mount ?? identityMatrix())));
}
