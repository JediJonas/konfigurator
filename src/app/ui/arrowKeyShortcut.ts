import type { StepDirection } from '../../core/rules/stepInstance';
import type { Vec3 } from '../../core/geometry/vector';
import type { CameraView } from '../state/cameraView';
import type { ShortcutKey } from './historyShortcut';
import type { InstanceStep } from '../../core/rules/stepInstances';
import type { MarkedTarget, SelectionTarget } from './selectionTarget';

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

/** Vad ett tryck ändrar: ett fält på objektet, eller läget längs kopplingspunkten med `socketU` i världen. */
export type ArrowKeyStep = { kind: 'param'; key: string; direction: StepDirection } | { kind: 'along'; socketU: Vec3; screenDirection: StepDirection };

/**
 * Steget för det som är valt. Ett objekt flyttas och får ny storlek efter
 * objekttypens `keyboardParams`. En vald vägg ändrar sektionens fält för
 * väggens längd och höjd med Skift (`PartParam.keyboardDimension`); utan Skift
 * gör pilarna inget där, så att man inte flyttar sektionen av misstag. Ett
 * takfall har inga sådana fält. Sektionen på fatet flyttas inte.
 */
export function chooseArrowKeyStep(action: ArrowKeyAction, target: SelectionTarget): ArrowKeyStep | undefined {
  if (target.kind === 'socket') {
    if (action.kind !== 'resize') return undefined;
    const param = target.socket.partParams?.find((candidate) => candidate.keyboardDimension === action.dimension);
    return param ? { kind: 'param', key: param.key, direction: action.direction } : undefined;
  }
  const { entry } = target;
  const keys = entry.objectType.keyboardParams ?? {};
  // Sektionen på fatet har inget läge i panelen och flyttas inte heller här.
  const isOnPlate = target.kind === 'section' && !target.isRemovable;
  if (action.kind === 'move-across')
    return entry.socket && !isOnPlate ? { kind: 'along', socketU: entry.socket.frame.u, screenDirection: action.screenDirection } : undefined;
  const key = action.kind === 'move-up' ? keys.lift : keys[action.dimension];
  return key ? { kind: 'param', key, direction: action.direction } : undefined;
}

/**
 * Stegen för flera markerade objekt (ägarens val): pilarna flyttar alla, även
 * olika sorter, och Skift + pil ändrar storleken bara när alla är av samma
 * sort, t.ex. bara fönster. Ett objekt som sitter på ett annat markerat följer
 * med det och flyttas inte för sig. Objekt som pilen inte gäller, t.ex. sektionen
 * på fatet, står kvar. Ger inget när pilen inte gäller något av dem.
 */
export function chooseMarkedSteps(action: ArrowKeyAction, targets: readonly MarkedTarget[], view: CameraView | undefined): InstanceStep[] | undefined {
  if (action.kind === 'resize' && new Set(targets.map((target) => target.entry.instance.type)).size > 1) return undefined;
  const steps = targets.flatMap((target): InstanceStep[] => {
    if (action.kind !== 'resize' && target.isInsideMarked) return [];
    const step = chooseArrowKeyStep(action, target);
    const instanceId = target.entry.instance.id;
    if (!step) return [];
    if (step.kind === 'param') return [{ kind: 'param', instanceId, key: step.key, direction: step.direction }];
    return [{ kind: 'along', instanceId, direction: chooseStepAlongU(step.socketU, view, step.screenDirection) }];
  });
  return steps.length > 0 ? steps : undefined;
}
