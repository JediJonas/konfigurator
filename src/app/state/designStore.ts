import { create } from 'zustand';
import type { Design, Instance } from '../../core/model/design';
import type { PaperFormat } from '../../core/layout/paper';
import { findInstance } from '../../core/model/instanceTree';
import { scaleDesign } from '../../core/model/scaleDesign';
import { findRemoval, removeAllAndRenumber, removeAndRenumber } from '../../core/model/instanceNumbering';
import type { ChildRequest } from '../../core/rules/placement';
import { setParamWithinRules } from '../../core/rules/paramAdjustment';
import { snapAttachmentOffset } from '../../core/rules/placement';
import { addProposedChild, addProposedInstance } from '../../core/rules/addProposedChild';
import { pasteInstance, pasteInstances } from '../../core/rules/pasteInstance';
import type { StepDirection } from '../../core/rules/stepInstance';
import { stepAlongSocket, stepParam } from '../../core/rules/stepInstance';
import type { InstanceStep } from '../../core/rules/stepInstances';
import { stepInstances } from '../../core/rules/stepInstances';
import { activeDomain } from '../activeDomain';
import type { CameraView } from './cameraView';
import type { DesignHistory } from './designHistory';
import { EMPTY_HISTORY, recordChange, redoChange, undoChange } from './designHistory';

/** Ett objekt som redan föreslagits vid sidan av, för designen det räknades för. */
export interface PreparedAddition {
  basedOn: Design;
  instance: Instance;
}

/** Objektet eller fältgruppen som öppnades med ett tryck i 3D-vyn. */
export interface FocusedInstance {
  instanceId: string;
  /** Fältgruppen som ska fällas ut, t.ex. taket. */
  groupKey?: string;
  count: number;
}

/** En kopplingspunkt på ett visst objekt, t.ex. vägg 2 på S1. */
export interface SocketRef {
  instanceId: string;
  socketId: string;
  /** Ökar vid varje val, så att sektionen öppnas igen när man trycker på samma vägg en gång till. */
  count?: number;
}

/**
 * Id:n som byttes i senaste ändringen av designen, t.ex. S3 → S2 när S2 togs bort,
 * så att panelen kan hålla samma objekt öppet. Gäller bara när `design` är den öppna designen.
 */
export interface InstanceIdChange {
  design: Design;
  renames: ReadonlyMap<string, string>;
  removedIds: readonly string[];
  /** Objektet som kom tillbaka, t.ex. när en borttagning ångras. */
  addedId?: string;
}

interface DesignState {
  design: Design;
  /** Id:n som byttes i senaste borttagningen, eller när den ångrades eller gjordes om. */
  instanceIdChange?: InstanceIdChange;
  paper: PaperFormat['id'];
  /** Kopplingspunkten som är vald i 3D-vyn eller i panelen. */
  selectedSocket?: SocketRef;
  /**
   * Objektet man tryckte på i 3D-vyn när det inte har någon kopplingspunkt, t.ex. ett fönster,
   * eller fältgruppen man tryckte på, t.ex. en sektions tak. Räknaren ökar vid varje tryck,
   * så att objektet och gruppen öppnas igen om man har stängt dem.
   */
  focusedInstance?: FocusedInstance;
  /**
   * Kopplingspunkten i en fältgrupp som knapparna i gruppen lägger till på,
   * t.ex. takfallet man tryckte på för + Takkupa och + Skorsten. Står kvar
   * när annat väljs, så att samma takfall gäller när Tak öppnas igen.
   */
  selectedGroupSocket?: SocketRef;
  /** Objektet som är öppet i panelen; det visas markerat i 3D-vyn när det är ett fönster eller en dörr. */
  openInstanceId?: string;
  /** Falskt efter ett tryck utanför huset: det öppna fönstret visas då inte längre markerat. */
  isOpenInstanceHighlighted: boolean;
  /**
   * Objekten som är markerade med Ctrl/Cmd- eller Shift-klick (ägarens önskan),
   * i den ordning de markerades. Tomt, eller ett enda, när bara ett är valt.
   * Det senaste är också öppet i panelen.
   */
  markedInstanceIds: readonly string[];
  /**
   * Lägger till ett objekt i markeringen, eller tar bort det om det redan är med.
   * Är markeringen tom börjar den med `currentId`, det som var valt innan.
   */
  toggleMarked: (instanceId: string, currentId?: string) => void;
  /** Sätter ett fält, även på de andra markerade av samma sort. Gör ett nytt val, t.ex. taktypen, att en ärvd lutning inte går flyttas lutningen till närmaste som går. */
  setParam: (instanceId: string, key: string, value: unknown) => void;
  setThickness: (thickness: number) => void;
  /** Skalar alla mått i huset, t.ex. 1,1 för 10 % större. Går att ångra med ett steg. */
  scaleHouse: (factor: number) => void;
  setPaper: (paper: PaperFormat['id']) => void;
  selectSocket: (socket: SocketRef | undefined) => void;
  /** Väljer Hus, som i brödsmulan, t.ex. efter ett tryck utanför huset: inget är valt eller öppet (ägarens önskan). */
  selectHouse: () => void;
  /** Ökar vid varje `selectHouse`, så att panelen fäller ihop det som är öppet. */
  houseSelectCount: number;
  /**
   * Öppnar ett objekt i panelen, t.ex. fönstret man tryckte på. Väljer bort vald kopplingspunkt.
   * Med `groupSocketId` väljs också kopplingspunkten i gruppen, t.ex. takfallet man tryckte på.
   */
  focusInstance: (instanceId: string, groupKey?: string, groupSocketId?: string) => void;
  /** Väljer takfallet som knapparna under Tak lägger till på, utan att öppna eller rulla något. */
  selectGroupSocket: (socket: SocketRef) => void;
  setOpenInstanceId: (instanceId: string | undefined) => void;
  /**
   * Lägger till ett objekt som snäpper mitt i kopplingspunkten. Gör inget om reglerna inte tillåter det.
   * Ett förslag som redan räknats för samma design läggs in direkt, eftersom förslaget kan ta en halv sekund.
   */
  addChild: (request: ChildRequest, prepared?: PreparedAddition) => void;
  removeChild: (instanceId: string) => void;
  /** Tar bort flera objekt på en gång, som ett steg i historiken. */
  removeChildren: (instanceIds: readonly string[]) => void;
  /**
   * Objekten som Kopiera sparade, med det som sitter på dem: ett, eller flera
   * markerade på samma vägg eller takfall. Gäller bara medan sidan är öppen.
   */
  copiedInstances: readonly Instance[];
  copyInstances: (instanceIds: readonly string[]) => void;
  /**
   * Klistrar in kopian på väggen eller takfallet närmast mitten där den ryms,
   * och flera kopior med samma avstånd mellan sig, markerade. Falskt när de inte ryms någonstans.
   */
  pasteInto: (target: { parentId: string; socketId: string }) => boolean;
  /** Flyttar ett objekt längs sin kopplingspunkt till närmaste tillåtna snäppläge. */
  moveAlongSocket: (instanceId: string, u: number) => void;
  /** Flyttar ett objekt ett snäppsteg längs kopplingspunkten (piltangenterna). Falskt när det inte går. */
  stepAlongSocket: (instanceId: string, direction: StepDirection) => boolean;
  /** Ändrar ett talfält ett steg (piltangenterna). Falskt när det inte går. */
  stepParam: (instanceId: string, key: string, direction: StepDirection) => boolean;
  /** Tar ett steg med alla markerade objekt; alla eller inget. Falskt när det inte går. */
  stepMarked: (steps: readonly InstanceStep[], mergeKey: string) => boolean;
  /**
   * Ökar varje gång ett annat hus öppnas eller man börjar om, så att panelen
   * stänger det som var öppet i förra huset i stället för att öppna något i det nya.
   */
  houseCount: number;
  /** Namnet huset senast sparades eller öppnades under; föreslås när man sparar igen. */
  houseName?: string;
  /**
   * Byter hela designen, t.ex. mot den som sparades senast. Historiken töms, eftersom det är ett annat hus.
   * Med en vinkel visas huset med den, t.ex. vinkeln från förra gången sidan var öppen.
   */
  replaceDesign: (design: Design, houseName?: string, view?: CameraView) => void;
  /**
   * Ändras när ett annat hus öppnas, så att 3D-vyn visar det med den sparade
   * vinkeln, eller ställer in kameran på det som med Centrera när ingen vinkel sparades.
   */
  viewRequest: ViewRequest;
  /** Öppnar ett sparat hus eller ett från en länk. Går att ångra, så att huset som var öppet går att få tillbaka. Kameran visar huset med den sparade vinkeln, annars ställs den in på huset. */
  openDesign: (design: Design, houseName?: string, view?: CameraView, isGliding?: boolean) => void;
  setHouseName: (houseName: string) => void;
  /**
   * Börjar om med domänens mall, utan namn, och centrerar kameran sett från samma håll som när appen
   * startar (ägarens önskan). Autosparet sparar mallen över det som var sparat. Går att ångra.
   */
  resetDesign: () => void;
  /** Tidigare och ångrade designer för Ångra och Gör om. */
  history: DesignHistory;
  /** Går tillbaka till designen före senaste ändringen. */
  undo: () => void;
  /** Gör om det som senast ångrades. */
  redo: () => void;
}

/** Hur 3D-vyn ska visa ett hus som just öppnats. */
export interface ViewRequest {
  /** Ökar vid varje öppnat hus. */
  count: number;
  view?: CameraView;
  /** Centrera sett från kamerans startläge i stället för från där den står, t.ex. efter Börja om. */
  isFromStart?: boolean;
  /** Glid till vinkeln i stället för att hoppa dit, t.ex. när ett hus öppnas från en länk (ägarens önskan). */
  isGliding?: boolean;
}

type DesignStateUpdate = Partial<DesignState>;

/** Visar designen efter ett steg med piltangenterna; falskt när steget inte gick. */
function applyStep(set: (update: DesignStateUpdate) => void, get: () => DesignState, next: Design | undefined, mergeKey: string): boolean {
  if (!next) return false;
  set(changeDesign(get(), next, mergeKey));
  return true;
}

/** Ny design och historik efter en ändring; `mergeKey` slår ihop täta ändringar av samma sak till ett steg. */
function changeDesign(state: DesignState, design: Design, mergeKey?: string): DesignStateUpdate {
  if (design === state.design) return {};
  return { design, history: recordChange(state.history, state.design, design, { mergeKey, at: Date.now() }) };
}

/** Id:n som byts när man går från `current` till `next`: en borttagning, eller en borttagning som ångras. */
function describeIdChange(current: Design, next: Design): InstanceIdChange | undefined {
  const removal = findRemoval(current.root, next.root);
  if (removal) return { design: next, renames: removal.renames, removedIds: removal.removedIds };
  const restored = findRemoval(next.root, current.root);
  if (!restored) return undefined;
  const renames = new Map([...restored.renames].map(([before, after]) => [after, before]));
  return { design: next, renames, removedIds: [], addedId: restored.removedId };
}

/**
 * Släpper valen som pekar på objekt som inte finns i den nya designen eller har bytt id,
 * så att inget annat objekt öppnas av sig självt. Vald takfall följer med sitt objekt.
 */
function keepSelections(state: DesignState, design: Design, change: InstanceIdChange | undefined): DesignStateUpdate {
  const isKept = (instanceId: string | undefined) =>
    instanceId !== undefined &&
    !change?.renames.has(instanceId) &&
    !change?.removedIds.includes(instanceId) &&
    findInstance(design.root, instanceId) !== undefined;
  return {
    instanceIdChange: change,
    selectedSocket: isKept(state.selectedSocket?.instanceId) ? state.selectedSocket : undefined,
    focusedInstance: isKept(state.focusedInstance?.instanceId) ? state.focusedInstance : undefined,
    selectedGroupSocket: followSocket(state.selectedGroupSocket, design, change),
    markedInstanceIds: state.markedInstanceIds
      .filter((instanceId) => !change?.removedIds.includes(instanceId))
      .map((instanceId) => change?.renames.get(instanceId) ?? instanceId)
      .filter((instanceId) => findInstance(design.root, instanceId) !== undefined),
  };
}

/** Kopplingspunkten på samma objekt efter att id:n har bytts, eller ingen när objektet är borta. */
function followSocket(socket: SocketRef | undefined, design: Design, change: InstanceIdChange | undefined): SocketRef | undefined {
  if (!socket || change?.removedIds.includes(socket.instanceId)) return undefined;
  const instanceId = change?.renames.get(socket.instanceId) ?? socket.instanceId;
  return findInstance(design.root, instanceId) ? { ...socket, instanceId } : undefined;
}

/** Byter till en design ur historiken och släpper valen som pekar på objekt som inte finns i den. */
function showDesignFromHistory(state: DesignState, step: { design: Design; history: DesignHistory } | undefined): DesignStateUpdate {
  if (!step) return {};
  return { design: step.design, history: step.history, ...keepSelections(state, step.design, describeIdChange(state.design, step.design)) };
}

/** Tar bort objektet och numrerar om de andra av samma sort, t.ex. S3 och S4 blir S2 och S3 när S2 tas bort. */
function removeFromDesign(state: DesignState, instanceId: string): DesignStateUpdate {
  const removal = removeAndRenumber(state.design.root, instanceId);
  const design = { ...state.design, root: removal.root };
  return { ...changeDesign(state, design), ...keepSelections(state, design, { design, renames: removal.renames, removedIds: removal.removedIds }) };
}

/** Tar bort flera objekt och numrerar om resten. */
function removeAllFromDesign(state: DesignState, instanceIds: readonly string[]): DesignStateUpdate {
  const removal = removeAllAndRenumber(state.design.root, instanceIds);
  const design = { ...state.design, root: removal.root };
  return { ...changeDesign(state, design), ...keepSelections(state, design, { design, renames: removal.renames, removedIds: removal.removedIds }) };
}

/**
 * Objekten som ett fält i panelen ändrar (ägarens önskan): det öppna, och är
 * det markerat med andra, alla markerade av samma sort, det öppna först.
 */
function listSameTypeMarked(state: DesignState, instanceId: string): string[] {
  if (state.markedInstanceIds.length < 2 || !state.markedInstanceIds.includes(instanceId)) return [instanceId];
  const typeOf = (id: string) => findInstance(state.design.root, id)?.type;
  const type = typeOf(instanceId);
  return [instanceId, ...state.markedInstanceIds.filter((id) => id !== instanceId && typeOf(id) === type)];
}

/** Markeringen efter ett Ctrl/Cmd- eller Shift-klick på `instanceId`. */
function toggleInMarked(marked: readonly string[], instanceId: string, currentId: string | undefined): string[] {
  const start = marked.length > 0 ? [...marked] : currentId !== undefined ? [currentId] : [];
  return start.includes(instanceId) ? start.filter((id) => id !== instanceId) : [...start, instanceId];
}

function createStartDesign(): Design {
  const preset = activeDomain.presets[0];
  if (!preset) throw new Error(`Domänen "${activeDomain.id}" har ingen mall att börja från.`);
  return preset.create();
}

export const useDesignStore = create<DesignState>((set, get) => ({
  design: createStartDesign(),
  paper: 'A4',
  history: EMPTY_HISTORY,
  setParam: (instanceId, key, value) =>
    set((state) => {
      const instanceIds = listSameTypeMarked(state, instanceId);
      const design = instanceIds.reduce((current, id) => setParamWithinRules(current, activeDomain, { instanceId: id, key, value }), state.design);
      return changeDesign(state, design, `param:${instanceIds.join(',')}:${key}`);
    }),
  setThickness: (thickness) => set((state) => changeDesign(state, { ...state.design, material: { ...state.design.material, thickness } }, 'thickness')),
  scaleHouse: (factor) => set((state) => changeDesign(state, scaleDesign(state.design, activeDomain.objectTypes, factor))),
  setPaper: (paper) => set({ paper }),
  isOpenInstanceHighlighted: true,
  markedInstanceIds: [],
  toggleMarked: (instanceId, currentId) =>
    set((state) => {
      const marked = toggleInMarked(state.markedInstanceIds, instanceId, currentId);
      const last = marked.at(-1);
      return {
        markedInstanceIds: marked.length > 1 ? marked : [],
        selectedSocket: undefined,
        focusedInstance: last ? { instanceId: last, count: (state.focusedInstance?.count ?? 0) + 1 } : undefined,
        isOpenInstanceHighlighted: last !== undefined,
      };
    }),
  houseSelectCount: 0,
  selectHouse: () =>
    set((state) => ({
      markedInstanceIds: [],
      selectedSocket: undefined,
      focusedInstance: undefined,
      isOpenInstanceHighlighted: false,
      houseSelectCount: state.houseSelectCount + 1,
    })),
  selectSocket: (socket) =>
    set((state) => ({
      markedInstanceIds: [],
      selectedSocket: socket ? { ...socket, count: (state.selectedSocket?.count ?? state.focusedInstance?.count ?? 0) + 1 } : undefined,
      focusedInstance: undefined,
      // Inget valt, t.ex. ett tryck utanför huset, släcker också det öppna fönstrets markering.
      isOpenInstanceHighlighted: socket !== undefined,
    })),
  focusInstance: (instanceId, groupKey, groupSocketId) =>
    set((state) => ({
      markedInstanceIds: [],
      selectedSocket: undefined,
      focusedInstance: { instanceId, groupKey, count: (state.focusedInstance?.count ?? 0) + 1 },
      isOpenInstanceHighlighted: true,
      selectedGroupSocket: groupSocketId ? { instanceId, socketId: groupSocketId } : state.selectedGroupSocket,
    })),
  selectGroupSocket: (selectedGroupSocket) => set({ selectedGroupSocket, isOpenInstanceHighlighted: true }),
  // Öppnas något annat i panelen gäller markeringen inte längre.
  setOpenInstanceId: (openInstanceId) =>
    set((state) => ({
      openInstanceId,
      isOpenInstanceHighlighted: true,
      ...(openInstanceId !== undefined && state.markedInstanceIds.includes(openInstanceId) ? {} : { markedInstanceIds: [] }),
    })),
  addChild: (request, prepared) =>
    set((state) =>
      changeDesign(
        state,
        prepared?.basedOn === state.design
          ? addProposedInstance(state.design, request.parentId, prepared.instance)
          : addProposedChild(state.design, activeDomain, request),
      ),
    ),
  removeChild: (instanceId) => set((state) => removeFromDesign(state, instanceId)),
  removeChildren: (instanceIds) => set((state) => removeAllFromDesign(state, instanceIds)),
  copiedInstances: [],
  copyInstances: (instanceIds) =>
    set((state) => ({
      copiedInstances: instanceIds.flatMap((instanceId) => findInstance(state.design.root, instanceId) ?? []),
    })),
  pasteInto: (target) => {
    const { design, copiedInstances } = get();
    const [single] = copiedInstances;
    if (!single) return false;
    const pasted =
      copiedInstances.length === 1
        ? pasteInstance(design, activeDomain, { ...target, copied: single })
        : pasteInstances(design, activeDomain, { ...target, copied: copiedInstances });
    if (pasted === design) return false;
    // Flera kopior står markerade efteråt, så att de kan flyttas tillsammans (ägarens önskan).
    const before = new Set(findInstance(design.root, target.parentId)?.children.map((child) => child.id));
    const copyIds = (findInstance(pasted.root, target.parentId)?.children ?? []).map((child) => child.id).filter((id) => !before.has(id));
    const last = copyIds.at(-1);
    set((state) => ({
      ...changeDesign(state, pasted),
      ...(copyIds.length > 1 && last
        ? {
            markedInstanceIds: copyIds,
            selectedSocket: undefined,
            focusedInstance: { instanceId: last, count: (state.focusedInstance?.count ?? 0) + 1 },
            isOpenInstanceHighlighted: true,
          }
        : {}),
    }));
    return true;
  },
  moveAlongSocket: (instanceId, u) =>
    set((state) => changeDesign(state, snapAttachmentOffset(state.design, activeDomain, instanceId, u), `move:${instanceId}`)),
  // Samma nycklar som fälten i panelen, så att ett snabbt tryck i taget blir ett steg i historiken.
  stepAlongSocket: (instanceId, direction) => applyStep(set, get, stepAlongSocket(get().design, activeDomain, instanceId, direction), `move:${instanceId}`),
  stepParam: (instanceId, key, direction) =>
    applyStep(set, get, stepParam(get().design, activeDomain, { instanceId, key, direction }), `param:${instanceId}:${key}`),
  stepMarked: (steps, mergeKey) => applyStep(set, get, stepInstances(get().design, activeDomain, steps), mergeKey),
  replaceDesign: (design, houseName, view) =>
    set((state) => ({
      houseCount: state.houseCount + 1,
      design,
      houseName,
      history: EMPTY_HISTORY,
      ...(view ? { viewRequest: { count: state.viewRequest.count + 1, view } } : {}),
      selectedSocket: undefined,
      focusedInstance: undefined,
      selectedGroupSocket: undefined,
      markedInstanceIds: [],
    })),
  viewRequest: { count: 0 },
  houseCount: 0,
  openDesign: (design, houseName, view, isGliding) =>
    set((state) => ({
      houseCount: state.houseCount + 1,
      ...changeDesign(state, design),
      houseName,
      viewRequest: { count: state.viewRequest.count + 1, view, ...(isGliding ? { isGliding } : {}) },
      selectedSocket: undefined,
      focusedInstance: undefined,
      selectedGroupSocket: undefined,
      markedInstanceIds: [],
    })),
  setHouseName: (houseName) => set({ houseName }),
  resetDesign: () =>
    set((state) => ({
      houseCount: state.houseCount + 1,
      ...changeDesign(state, createStartDesign()),
      houseName: undefined,
      viewRequest: { count: state.viewRequest.count + 1, isFromStart: true },
      selectedSocket: undefined,
      focusedInstance: undefined,
      selectedGroupSocket: undefined,
      markedInstanceIds: [],
    })),
  undo: () => set((state) => showDesignFromHistory(state, undoChange(state.history, state.design))),
  redo: () => set((state) => showDesignFromHistory(state, redoChange(state.history, state.design))),
}));
