import type { Mm } from '../geometry/vector';
import type { Design } from './design';
import type { ObjectType } from './objectType';
import type { Rule } from '../rules/rule';
import type { InteractionResolver } from '../pipeline/interaction';
import type { JointStyle } from './joint';
import type { Recipe, ScaledRecipe } from './recipe';

export interface Material {
  id: string;
  labelKey: string;
  thickness: Mm;
  sheet: { width: Mm; height: Mm };
  /** Färg i 3D-vyn, som CSS-färg. */
  color: string;
  /** Receptet som kan tas med i underlaget, med mängderna räknade för det som byggs. */
  recipe?: ScaledRecipe;
}

/** En rand som kan visas längs delarnas ytterkanter i 3D-vyn. Den påverkar inte ritningen. */
export interface EdgeBead {
  /** Text för kryssrutan som visar randen. */
  labelKey: string;
  /** Som CSS-färg. */
  color: string;
  radius: Mm;
  /** Parallella kanter närmare varandra än så här får en gemensam rand, t.ex. på båda sidor om en smal list. */
  mergeDistance: Mm;
  /** Hål med mer material än så här mellan sig, eller mot delens kant, får var sin rand i stället för en gemensam. */
  maxHoleGap: Mm;
  /** Topparna på randen, t.ex. taknocken, rundas så här mycket. */
  cornerRadius: Mm;
  /** Receptet för randen, som tas med i ritningen som det är, utan att räknas om. */
  recipe?: Recipe;
}

export interface Preset {
  id: string;
  labelKey: string;
  create(): Design;
}

export interface Domain {
  id: string;
  version: number;
  // Objekttyperna har olika parametertyper; flödet validerar params mot schemat innan anrop.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- se raden ovan
  objectTypes: ObjectType<any>[];
  /** Kopplingsregler som gäller hela designen. */
  rules: Rule[];
  /** Samverkan mellan objekt som möts, t.ex. tak som bildar vinkelrännor. Körs i ordning efter påverkan. */
  interactions: InteractionResolver[];
  materials: Material[];
  /** Fogarna i domänen; den första används tills man kan välja. */
  jointStyles: JointStyle[];
  presets: Preset[];
  strings: Record<string, string>;
  /** Randen längs ytterkanterna, om domänen har någon. */
  edgeBead?: EdgeBead;
  /**
   * Gör om parametrarna i en design från en äldre `domainVersion` till dagens.
   * Körs efter `migrateDesign`; varje höjning av domänens version får ett steg här.
   */
  migrateParams?: (design: Design) => Design;
}
