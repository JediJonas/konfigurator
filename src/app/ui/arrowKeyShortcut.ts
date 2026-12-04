import type { StepDirection } from '../../core/rules/stepInstance';
import type { Vec3 } from '../../core/geometry/vector';
import type { CameraView } from '../state/cameraView';
import type { ShortcutKey } from './historyShortcut';

/**
 * Vad en piltangent gör med det markerade objektet (ägarens önskan): pilarna
 * flyttar det, vänster och höger längs väggen eller takfoten och upp och ner,
 * och med Skift ändrar de storleken (ägarens val): höger och vänster bredden,
 * upp och ner höjden.
 */
export type ArrowKeyAction =
  | { kind: 'move-across'; screenDirection: StepDirection }
  | { kind: 'move-up'; direction: StepDirection }
  | { kind: 'resize'; dimension: 'width' | 'height'; direction: StepDirection };

const ARROW_STEPS: Record<string, { axis: 'across' | 'up'; direction: StepDirection }> = {
  ArrowRight: { axis: 'across', direction: 1 },
  ArrowLeft: { axis: 'across', direction: -1 },
  ArrowUp: { axis: 'up', direction: 1 },
  ArrowDown: { axis: 'up', direction: -1 },
};

/** Piltangenten utan Ctrl, Cmd och Alt, som webbläsaren och systemet använder själva. */
export function readArrowKeyAction(event: ShortcutKey): ArrowKeyAction | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  const arrow = ARROW_STEPS[event.key];
  if (!arrow) return undefined;
  if (event.shiftKey) return { kind: 'resize', dimension: arrow.axis === 'across' ? 'width' : 'height', direction: arrow.direction };
  return arrow.axis === 'across' ? { kind: 'move-across', screenDirection: arrow.direction } : { kind: 'move-up', direction: arrow.direction };
}

/**
 * Hur liten del av kopplingspunktens u som får synas åt sidan i bilden för att
 * räknas. Tittar man nästan längs väggen gäller fältets håll i stället.
 */
const MIN_SIDEWAYS_SHARE = 0.1;

/**
 * Hållet längs kopplingspunktens u som flyttar objektet åt `screenDirection`
 * i bilden (1 = höger), så att högerpilen flyttar åt höger på skärmen även när
 * man ser väggen bakifrån. Tittar man längs väggen gäller fältets håll: höger
 * sett utifrån mot väggen, där u pekar åt vänster (`shownOffset.ts`).
 */
export function chooseStepAlongU(socketU: Vec3, view: CameraView | undefined, screenDirection: StepDirection): StepDirection {
  const fieldDirection: StepDirection = screenDirection === 1 ? -1 : 1;
  if (!view) return fieldDirection;
  const [x, , z] = view.position;
  const [targetX, , targetZ] = view.target;
  // Bildens högerhåll på golvet: framåt × upp, där upp är världens y.
  const forwardX = targetX - x;
  const forwardZ = targetZ - z;
  const length = Math.hypot(forwardX, forwardZ);
  if (length === 0) return fieldDirection;
  const sideways = (socketU.x * -forwardZ + socketU.z * forwardX) / length;
  if (Math.abs(sideways) <= MIN_SIDEWAYS_SHARE * Math.hypot(socketU.x, socketU.z)) return fieldDirection;
  return (Math.sign(sideways) === screenDirection ? 1 : -1) as StepDirection;
}
