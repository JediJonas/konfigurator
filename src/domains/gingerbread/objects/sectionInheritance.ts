import type { InheritedAncestor, Socket } from '../../../core/model/objectType';
import { WALL_BESIDE } from '../socketKinds';
import { flattenParentRoof } from './extensionProposal';
import { isBesideSocketId } from './sectionSockets';

/**
 * Det en ny sektion ärver från föräldern (`ObjectType.adaptParentParams`). En
 * tillbyggnad får förälderns tak med 75 % av lutningen (ägarens önskan). När raden
 * av tillbyggnader har nått botten, så att en ny inte ryms och det blir en sektion
 * bredvid den lägsta, hoppar raden upp igen och sektionen får farförälderns tak som
 * det är, t.ex. tillbyggnaden före den lägsta (ägarens val). Annars blir det 75 % även bredvid.
 */
export function inheritSectionParams(lineage: readonly InheritedAncestor[], socket: Socket): Record<string, unknown> {
  const [parent, grandparent] = lineage;
  if (!parent) return {};
  const isParentExtension = parent.socketId !== undefined && !isBesideSocketId(parent.socketId);
  const hasReachedBottom = socket.kind === WALL_BESIDE && isParentExtension && grandparent !== undefined;
  return hasReachedBottom ? grandparent.params : flattenParentRoof(parent.params);
}
