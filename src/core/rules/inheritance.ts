import type { Instance } from '../model/design';
import type { Domain } from '../model/domain';
import { listAncestorsFrom } from '../model/instanceTree';
import type { ObjectType } from '../model/objectType';
import type { ParamSchema } from '../model/paramForm';
import { describeParams, pickInheritedParams } from '../model/paramForm';
import { findObjectType } from '../pipeline/placeInstances';

/**
 * Värdena för fälten som ett nytt objekt ärver. Ärvs de från föräldern, och inte
 * från ett objekt av samma typ, går de genom objekttypens `adaptParentParams`,
 * t.ex. så att en ny tillbyggnad får flackare tak än huset.
 */
export function findInheritedParams(root: Instance, domain: Domain, parentId: string, objectType: ObjectType<unknown>): Record<string, unknown> {
  const source = findInheritanceSource(root, parentId, objectType.id, {
    isSiblingFirst: isSiblingFirst(domain),
    parentTypeIds: objectType.inheritsFromParentTypes,
  });
  if (!source) return {};
  if (source.id !== parentId) return pickInheritedParams(objectType.params, source.params);
  const parentParams = withDefaults(findObjectType(domain, source.type).params, source.params);
  const params = objectType.adaptParentParams ? objectType.adaptParentParams(parentParams) : parentParams;
  return pickInheritedParams(objectType.params, params);
}

/**
 * Förälderns värden med schemats standardvärden där den saknar ett, t.ex. taket på
 * huset i mallen, som bara sparar sina mått. Annars ärvs inte ett tak som aldrig har ändrats.
 */
function withDefaults(schema: ParamSchema, params: Record<string, unknown>): Record<string, unknown> {
  const defaults = Object.fromEntries(describeParams(schema).map((field) => [field.key, field.defaultValue]));
  return { ...defaults, ...params };
}

/** Vad objekttyperna i domänen säger om arvet, se `ObjectType.inheritsFromSiblings` och `inheritsFromParentTypes`. */
interface InheritanceOptions {
  isSiblingFirst?: (typeId: string) => boolean;
  parentTypeIds?: readonly string[];
}

/**
 * Objektet som ett nytt objekt ärver fält från. När föräldern är av samma typ,
 * eller av en typ som objekttypen ärver från (`inheritsFromParentTypes`), är det det senast
 * skapade objektet av samma typ på föräldern och annars föräldern själv, så att en
 * ny tillbyggnad eller veranda får samma tak som förra på huset, och den första
 * husets tak (ägarens önskan). Annars är det det senast skapade objektet av samma
 * typ på föräldern, och finns inget där på närmaste förälder uppåt som har ett.
 * Så får ett fönster samma mått som förra fönstret på sektionen, och det första
 * fönstret på en tillbyggnad samma mått som fönstren på huset. När föräldertypen har
 * `inheritsFromSiblings` och föräldern saknar ett sådant objekt prövas först det senaste
 * syskonet av samma typ, så att fönstret i en ny takkupa blir som förra kupans fönster.
 */
export function findInheritanceSource(root: Instance, parentId: string, objectTypeId: string, options: InheritanceOptions = {}): Instance | undefined {
  const { isSiblingFirst = () => false, parentTypeIds = [] } = options;
  const [parent, ...ancestors] = listAncestorsFrom(root, parentId);
  if (!parent) return undefined;
  const latestOn = (holder: Instance) => [...holder.children].reverse().find((child) => child.type === objectTypeId);
  if (parent.type === objectTypeId || parentTypeIds.includes(parent.type)) return latestOn(parent) ?? parent;
  const grandparent = ancestors[0];
  if (grandparent && isSiblingFirst(parent.type)) {
    const siblings = grandparent.children.filter((child) => child.type === parent.type && child.id !== parent.id).reverse();
    const fromSibling = siblings.map(latestOn).find((child) => child !== undefined);
    if (fromSibling && !parent.children.some((child) => child.type === objectTypeId)) return fromSibling;
  }
  for (const holder of [parent, ...ancestors]) {
    const latest = latestOn(holder);
    if (latest) return latest;
  }
  return undefined;
}

/** Sant för objekttyper vars barn hellre ärver från ett syskon av samma typ (`ObjectType.inheritsFromSiblings`). */
export function isSiblingFirst(domain: Domain): (typeId: string) => boolean {
  return (typeId) => domain.objectTypes.some((type) => type.id === typeId && type.inheritsFromSiblings === true);
}
