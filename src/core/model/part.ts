import type { Matrix4 } from '../geometry/matrix';
import type { Polygon } from '../geometry/polygon';
import type { Mm, Vec2 } from '../geometry/vector';

/** Markering som ritas på delen men inte skärs, t.ex. en vikmarkering. */
export interface Mark {
  kind: 'line' | 'outline';
  points: Vec2[];
  label?: string;
}

/** En rak linje för randen på delens yta, i delens plan (mm). */
export interface EdgeBeadLine {
  start: Vec2;
  end: Vec2;
  /** Enhetsriktning i delens plan som linjen flyttas åt, in på ytan. */
  toward: Vec2;
  /**
   * Sant när linjen fogas ihop med konturens kanter, t.ex. ett streck som går
   * ut till hörnet och ska mötas av hörnets streck. Andra linjer hålls för sig.
   */
  isJoinedToOutline?: boolean;
}

/**
 * En platt bit. Konturen ligger i delens eget plan (mm) och extruderas
 * längs lokal z från 0 till `thickness`. `transform` placerar den i världen.
 */
export interface Part {
  /** Stabilt id, t.ex. "S1/side-left". */
  id: string;
  sourceInstanceId: string;
  /** Nyckel i domänens texter. */
  labelKey: string;
  /** Moturs, mm. */
  outline: Polygon;
  holes: Polygon[];
  thickness: Mm;
  transform: Matrix4;
  /** Id på delen som denna är en spegelvänd kopia av. */
  mirroredPairOf?: string;
  marks?: Mark[];
  buildStep: number;
  /**
   * Sant när delens sida vid z = 0 vetter in i det som byggs, t.ex. en väggs
   * insida eller takets undersida. 3D-vyn ritar den sidan mörkare, som i skugga.
   */
  hasInsideAtZero?: boolean;
  /**
   * Där delens sidor vetter in i det som byggs, när det bara gäller en del av
   * delen, i delens egna koordinater, t.ex. en vägg som har slagits ihop med en
   * annan sektions vägg. Ersätter `hasInsideAtZero` när 3D-vyn skuggar insidan.
   */
  insideRegions?: InsideRegions;
  /**
   * Sant när kristyren läggs på delens framsida (z = tjockleken), kant i kant
   * med delen, i stället för på delens kant, t.ex. på en fönsterlucka.
   */
  hasEdgeBeadOnFront?: boolean;
  /**
   * Sant när delens kristyr läggs först och hålls för sig: den slås inte ihop
   * med och knyts inte till andra kanter, t.ex. runt hålet delen sitter i, och
   * ligger kvar där delens kant är. Gäller t.ex. ett dörrblad.
   */
  hasSeparateEdgeBead?: boolean;
  /**
   * Konturens kanter som får rand, numrerade efter punkten de börjar i. Saknas
   * får alla kanter och hål rand; en tom lista ger ingen rand. Delen döljer
   * ändå andra delars kanter. Randen hålls för sig som med `hasSeparateEdgeBead`,
   * på framsidan eller baksidan (`isEdgeBeadOnBack`), så att den går rakt ut
   * till delens hörn. T.ex. ett trappsteg som bara har rand framtill.
   */
  edgeBeadEdges?: readonly number[];
  /**
   * Linjer i delens plan som randen läggs längs i stället för runt hålen, t.ex.
   * stolpar och räcke på en veranda. Varje linje flyttas en strängradie åt
   * `toward`, in på delens yta, som randen runt ett hål. Konturens rand är som förut.
   */
  edgeBeadLines?: readonly EdgeBeadLine[];
  /**
   * Sant när man ser igenom delen, så att den inte stänger något och kanter
   * bakom den får kristyr, t.ex. en verandas sidor med öppningar mellan
   * stolparna och fönstren på väggen bakom dem.
   */
  isSeeThrough?: boolean;
  /** Sant när den separata randen ligger på baksidan (z = 0) i stället för framsidan, t.ex. på ett dörrblad som är spegelvänt. */
  isEdgeBeadOnBack?: boolean;
  /**
   * Fältgruppen i objektets parametrar som styr delen, t.ex. taket. Trycker man
   * på delen i 3D-vyn öppnas den gruppen.
   */
  paramGroupKey?: string;
  /**
   * Sant när delen är förlängd så att samverkan ska klippa den, t.ex. en
   * tillbyggnads tak in över värden till vinkelrännan. Måtten är inte färdiga
   * förrän samverkan har körts, så regler som mäter delen väntar till dess.
   */
  isAwaitingTrim?: boolean;
  /**
   * Delar som samverkan har slagit ihop med denna till en bit, t.ex. en takkupas
   * framvägg som står i liv med väggen under. Det som satt på dem sitter nu på denna.
   */
  mergedPartIds?: string[];
  /**
   * Var de ihopslagna delarna ligger på denna, i delens eget plan, per id i
   * `mergedPartIds`. Så kan 3D-vyn markera bara den väggen man har valt.
   * En hopslagen del utan område markeras som hela delen.
   */
  mergedRegions?: Record<string, Polygon[]>;
  /**
   * Delens sort i domänen, t.ex. en takyta, så att samverkan kan känna igen
   * delen utan att läsa dess id. Domänen bestämmer värdena.
   */
  role?: string;
}

/**
 * En del som klipps i bitar, t.ex. en vägg som delas av en granne, får id:n
 * som "S1/side-right~2". Bitarna räknas fortfarande som samma del.
 */
export const PART_PIECE_SEPARATOR = '~';

/** Områden på delens två sidor som vetter in i det som byggs. */
export interface InsideRegions {
  /** På sidan vid z = 0. */
  atZero: Polygon[];
  /** På sidan vid z = tjockleken. */
  atThickness: Polygon[];
}

/** Sant när delen är `partId`, en bit av den eller en del som den har slagits ihop med (`mergedPartIds`). */
export function isPieceOf(part: Part, partId: string): boolean {
  return part.id === partId || part.id.startsWith(`${partId}${PART_PIECE_SEPARATOR}`) || (part.mergedPartIds?.includes(partId) ?? false);
}
