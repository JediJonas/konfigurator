import type { Matrix4 } from '../geometry/matrix';
import type { Polygon } from '../geometry/polygon';
import type { Mm, Vec2, Vec3 } from '../geometry/vector';
import type { Attachment, Instance } from './design';
import type { Modifier } from './modifier';
import type { ParamSchema } from './paramForm';
import type { Part } from './part';

/** Kopplingstyp, t.ex. "ground" eller "wall-surface". Domänen bestämmer vilka som finns. */
export type SocketKind = string;

/**
 * Kopplingspunktens koordinatsystem. Ett barn placeras så att dess lokala x
 * följer `u`, lokala y följer `normal` och lokala z följer u × normal.
 * Punktens (u, v) är koordinater längs `u` och u × normal.
 */
export interface Frame3 {
  origin: Vec3;
  u: Vec3;
  normal: Vec3;
}

export interface Socket {
  /** Unikt på objektet, t.ex. "side-right". */
  id: string;
  kind: SocketKind;
  /** Nyckel i domänens texter, för listor i panelen. */
  labelKey: string;
  frame: Frame3;
  /** Ytan i (u, v) som det som fästs här måste rymmas inom, sett vinkelrätt mot punkten. */
  bounds: Vec2[];
  /**
   * Ytan som objektets topp får nå upp i, när den får gå högre än `bounds`,
   * t.ex. ett tak som läggs ovanpå ägarens tak. Saknas den gäller `bounds` för hela objektet.
   */
  topBounds?: Vec2[];
  /** Hela id:t på delen som påverkas av t.ex. hål. Saknas när punkten inte hör till någon del. */
  ownerPartId?: string;
  /** Fälten i objektets parametrar som ändrar punktens del, t.ex. väggens längd och höjd. Panelen visar dem vid delen. */
  partParams?: PartParam[];
  /**
   * Fältgruppen som punkten hör till i panelen, t.ex. taket för ett takfall.
   * Det som sitter i punkten visas då under gruppen och inte som en egen del.
   */
  paramGroupKey?: string;
  /**
   * Andra delar vars kopplingspunkter är alternativ för samma ställe, t.ex.
   * väggen under ett takfall. Ett objekt som klarar reglerna där men inte här
   * flyttas dit, på samma sätt som mellan punkterna på samma del.
   */
  alternativePartIds?: string[];
  /**
   * Där punktens yta går rakt ovanför utsidan av delen under den (den första i
   * `alternativePartIds`), som v, t.ex. var takfallets ovansida ligger rakt
   * ovanför väggens utsida. Ett objekt kan ställa sig i liv med den delen där.
   */
  supportEdgeV?: Mm;
  /**
   * Där punktens yta fortsätter på en annan del med en knyck, t.ex. ett
   * takfall som går över i ett flackare ovanför en brytlinje. Ett objekt
   * får då gå över knycken och påverka båda delarna.
   */
  continuation?: SurfaceContinuation;
}

/**
 * Ytan fortsätter förbi linjen v = `v` (vinkelrät mot u) i en annan dels plan,
 * vriden `bendRadians` runt linjen, bort från normalen när talet är positivt.
 */
export interface SurfaceContinuation {
  ownerPartId: string;
  /** Knyckens läge längs v, där de två delarnas ovansidor möts. */
  v: Mm;
  bendRadians: number;
  /** Hur långt bortom knycken, längs den fortsatta ytan, den andra delen börjar. Ytan mellan räknas som hel. */
  startDistance: Mm;
}

/**
 * Ett fält som ändrar en del, med det namn fältet har vid delen. Gavelns
 * längd är t.ex. sektionens bredd, men heter Längd under väggen.
 */
export interface PartParam {
  key: string;
  /** Nyckel i domänens texter. */
  labelKey: string;
  /** Hjälptext under fältet, nyckel i domänens texter, t.ex. att längden också ändrar väggen mittemot. */
  hintKey?: string;
  /** Måttet som Skift + piltangenterna ändrar när delen är vald: bredden (vänster och höger) eller höjden (upp och ner). */
  keyboardDimension?: 'width' | 'height';
}

/**
 * Hur ett objekt använder ytan på en annan del, t.ex. ett fönster i en vägg.
 * Områdena är punkter i objektets eget koordinatsystem och läggs vinkelrätt mot delen.
 */
export interface SurfaceArea {
  /** Hela id:t på delen, t.ex. "S1/side-right". */
  targetPartId: string;
  /** Måste vara hel del, utom där objektets egna öppningar går, t.ex. en kant runt ett fönster. */
  solidRegion: Vec3[];
  /** Det objektet tar av ytan, t.ex. öppningen och luckorna. Två objekt får inte ta samma yta. */
  coveredRegion: Vec3[];
}

/** Det objekttyperna får veta om designen när de räknar fram delar. */
export interface BuildContext {
  thickness: Mm;
  /** Kopplingspunkten på föräldern som objektet sitter i. Saknas för roten. */
  socket?: Socket;
  /** Var objektet sitter i kopplingspunkten. Saknas för roten och för förslag som ännu inte har ett läge. */
  attachment?: Attachment;
  /**
   * De andra objekten i samma kopplingspunkt, bara för objekttyper med
   * `readsSiblings`, t.ex. en dörr som lyfts till golvet på något framför den.
   */
  siblings?: readonly Instance[];
}

export interface ObjectType<P = Record<string, unknown>> {
  id: string;
  labelKey: string;
  params: ParamSchema;
  /** Början på id:t för nya objekt, t.ex. "S" ger S1, S2 … */
  instanceIdPrefix: string;
  /** Kopplingstyper som detta objekt kan fästa i. Tom för roten. */
  attachesTo: SocketKind[];
  /**
   * Kopplingstyperna där ett nytt objekt kan läggas till, t.ex. med en knapp i
   * panelen. Det kan sedan flyttas till de andra i `attachesTo`. Saknas den gäller `attachesTo`.
   */
  addsTo?: SocketKind[];
  sockets(instance: Instance, params: P, context: BuildContext): Socket[];
  /** Delar i objektets eget koordinatsystem; flödet lägger på placeringen. */
  parts(instance: Instance, params: P, context: BuildContext): Part[];
  /** Påverkan på andra objekts delar, t.ex. en öppning i förälderns vägg. */
  modifiers?(instance: Instance, params: P, context: BuildContext): Modifier[];
  /**
   * Plana ytor i eget koordinatsystem där ett tryck i 3D-vyn väljer objektet,
   * utöver hålen det tar upp, t.ex. en bit vägg som visar en dörr.
   */
  pickRegions?(params: P, context: BuildContext): Vec3[][];
  /** Ytor på andra delar som objektet behöver, t.ex. väggen runt ett fönster. Prövas av regeln `onSolidPart`. */
  surfaceAreas?(params: P, context: BuildContext): SurfaceArea[];
  /**
   * Hur objektets eget koordinatsystem sitter i kopplingspunktens (x → u,
   * y → normal, z → u × normal). Saknas den sitter objektets origo i punkten utan vridning.
   */
  mountMatrix?(params: P, context: BuildContext): Matrix4;
  /**
   * Det av objektet som måste rymmas inom kopplingspunktens yta, som punkter i
   * eget koordinatsystem. Saknas den används hela objektets delar.
   */
  socketOutline?(params: P, context: BuildContext): Vec3[];
  /**
   * Objektets topp som ska rymmas inom kopplingspunktens `topBounds`, som
   * punkter i eget koordinatsystem. Saknas den prövas bara `socketOutline`.
   */
  socketTopOutline?(params: P, context: BuildContext): Vec3[];
  /** Ytan objektet tar på marken, i eget x och z. Används för att objekt inte ska gå in i varandra. */
  footprint?(params: P, context: BuildContext): Polygon;
  /**
   * Förslag på parametrar för ett nytt objekt i en kopplingspunkt, från det
   * största till det minsta. Det första som klarar reglerna används.
   * `inherited` är förälderns värden för fälten som ärvs. Objekttypen lägger dem
   * på varje förslag, och får byta ut ett ärvt värde som inte går i kopplingspunkten.
   */
  /**
   * Sant när ett nytt objekt hellre ska behålla sin storlek och flyttas från
   * mitten än bli mindre, t.ex. ett andra fönster bredvid det första. Annars
   * prövas alla storlekar i mitten innan objektet flyttas.
   */
  prefersSizeOverCenter?: boolean;
  /**
   * Avståndet som ett nytt objekt om möjligt håller till det andra objekt med
   * ett sådant avstånd tar av samma del, t.ex. ett nytt fönster till en dörr.
   * Ryms objektet bara närmare hamnar det där, så länge reglerna klaras.
   */
  proposalSpacing?: Mm;
  /**
   * Sant när ett nytt objekt på den här typen hellre ärver från samma sorts objekt på ett
   * syskon av samma typ än från föräldern, t.ex. fönstret i en ny takkupa från förra kupans fönster.
   */
  inheritsFromSiblings?: boolean;
  /**
   * Typer av föräldrar som ett nytt objekt ärver från som om de vore av samma typ,
   * t.ex. verandan från sektionen: först förra objektet av samma typ på föräldern, annars föräldern.
   */
  inheritsFromParentTypes?: readonly string[];
  /**
   * Värdena ett nytt objekt får när det ärver från föräldern och inte från ett
   * objekt av samma typ på den, t.ex. en flackare takvinkel än husets. `lineage` är
   * föräldern först och sedan dess föräldrar uppåt så länge de är av samma typ eller
   * en typ i `inheritsFromParentTypes`. Saknas den ärvs förälderns värden som de är.
   */
  adaptParentParams?(lineage: readonly InheritedAncestor[], socket: Socket): Record<string, unknown>;
  /**
   * Sant när parametrarna går att tillverka tillsammans, t.ex. rutor som inte
   * är för små, även i sammanhanget där objektet sitter. Prövas av regeln `validParams`.
   */
  isParamsValid?(params: P, context: BuildContext): boolean;
  /**
   * Parametrarna som objektet byggs med i sitt sammanhang, när de skiljer sig
   * från de sparade, t.ex. Längd 0 när en kryssruta säger det. Panelen visar de
   * sparade värdena, så att en längd finns kvar när kryssrutan tas bort.
   */
  resolveParams?(params: P, context: BuildContext): P;
  /**
   * Sant när objektet byggs efter de andra objekten i samma kopplingspunkt
   * (`BuildContext.siblings`). Det byggs då om när något av dem ändras.
   */
  readsSiblings?: boolean;
  /** Fälten som inte visas för just det här objektet, t.ex. en kryssruta som bara går på vissa väggar. */
  listHiddenParams?(params: P, context: BuildContext): string[];
  paramCandidates?(socket: Socket, context: BuildContext, inherited: Record<string, unknown>, findRelated: RelatedParamsLookup): Record<string, unknown>[];
  /**
   * Samma objekt, med samma storlek, på andra lägen i kopplingspunkten än längs
   * u, närmast först och utan `params` själv, t.ex. ett fönster högre eller lägre
   * på väggen. Prövas när en kopia klistras in och inte ryms på sin egen höjd.
   */
  listOtherPlacements?(socket: Socket, params: Record<string, unknown>): Record<string, unknown>[];
  /**
   * Lägen längs kopplingspunktens u som ett nytt objekt prövas på först, i alla
   * storlekar, före mitten, t.ex. en dörr mitt bakom en veranda. `siblings` är
   * objekten som redan sitter i samma kopplingspunkt.
   */
  preferredOffsets?(socket: Socket, siblings: readonly Instance[]): number[];
  /**
   * Fälten som piltangenterna i 3D-vyn ändrar: `lift` flyttar objektet uppåt i
   * kopplingspunkten (upp och ner), t.ex. fönstrets höjd över golvet, och
   * `width` och `height` är storleken (med Skift). Vänster och höger flyttar
   * alltid längs kopplingspunktens u.
   */
  keyboardParams?: KeyboardParams;
  /**
   * Objekt som ett nytt objekt av typen får direkt, i sina egna
   * kopplingspunkter, om de klarar reglerna, t.ex. ett fönster i en ny takkupa.
   */
  startsWith?: readonly StartingChild[];
}

/**
 * En förälder som ett nytt objekt ärver från: värdena, med standardvärden för fält
 * den inte har sparat, och kopplingspunkten den själv sitter i.
 */
export interface InheritedAncestor {
  params: Record<string, unknown>;
  socketId?: string;
}

/**
 * Värdena för det objekt av en annan typ som ett nytt objekt kan rätta sig
 * efter: det senast skapade av den typen på föräldern, och finns inget där
 * på närmaste förälder uppåt som har ett. T.ex. ett nytt objekt som ska linjera
 * med ett annat. `undefined` när det inte finns något.
 */
export type RelatedParamsLookup = (objectTypeId: string) => Record<string, unknown> | undefined;

/** Nycklarna i parameterschemat som piltangenterna ändrar (`ObjectType.keyboardParams`). */
export interface KeyboardParams {
  lift?: string;
  width?: string;
  height?: string;
}

/** Ett objekt som ett nytt objekt får direkt: objekttypen och kopplingspunkten det sitter i. */
export interface StartingChild {
  socketId: string;
  objectTypeId: string;
}
