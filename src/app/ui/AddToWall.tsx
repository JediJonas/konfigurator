import { useId, useState } from 'react';
import type { Socket } from '../../core/model/objectType';
import type { PlacedInstance } from '../../core/pipeline/placeInstances';
import { activeDomain, translate } from '../activeDomain';
import { useAddPreparedChild, useWallProposals } from '../rules/useWallProposals';
import { listWallObjectTypes } from '../rules/wallProposals';
import { uiStrings } from './strings.sv';
import { Plus } from 'lucide-react';

interface AddToWallProps {
  entry: PlacedInstance;
  /** Väggens första kopplingspunkt; förslaget väljer den punkt på väggen där objektet ryms. */
  wall: Socket;
  /**
   * Var objektet hamnar när ingen rubrik säger det, t.ex. takfallet. Det står i
   * knappens namn för skärmläsare och i texten när inget ryms; själva knappen
   * är kort, eftersom takfallet visas valt i listan och markerat i 3D-vyn.
   */
  placeLabel?: string;
}

/** Knapparna för att bygga till en vägg, en per objekttyp som kan fästa där, t.ex. + Sektion, + Fönster och + Dörr. Utan rubrik (ägarens val). */
export function AddToWall({ entry, wall, placeLabel }: AddToWallProps) {
  return (
    <div className="add-to-wall">
      <div className="add-buttons">
        <AddButtons entry={entry} wall={wall} placeLabel={placeLabel} />
      </div>
    </div>
  );
}

/** Knapparna utan ram, så att de kan stå i samma rutnät som andra knappar, t.ex. + Fönster bredvid Ta bort i en kupa (ägarens önskan). */
export function AddButtons({ entry, wall, placeLabel }: AddToWallProps) {
  const addPrepared = useAddPreparedChild();
  const idPrefix = useId();
  const instanceId = entry.instance.id;
  // Förslagen prövar många storlekar och lägen, så de räknas vid sidan av; tills de är kända går alla knappar att trycka på.
  const states = useWallProposals(entry, wall);
  const proposals = listWallObjectTypes(activeDomain, entry, wall).map((objectType) => {
    const state = states?.find((candidate) => candidate.objectTypeId === objectType.id);
    return { objectType, canAdd: state?.canAdd ?? true, blockingMessage: state?.blockingMessage };
  });
  // Texten för en knapp som inte går att trycka på visas när man håller pekaren över den eller trycker på den (ägarens önskan).
  const [shownTipId, setShownTipId] = useState<string>();
  if (proposals.length === 0) return null;
  return (
    <>
      {proposals.map(({ objectType, canAdd, blockingMessage }) => {
        const tipId = `${idPrefix}-${objectType.id}`;
        const isTipShown = shownTipId === objectType.id;
        return (
          <span key={objectType.id} className="add-button-slot" onMouseLeave={() => isTipShown && setShownTipId(undefined)}>
            <button
              type="button"
              className="secondary-button add-button"
              aria-disabled={canAdd ? undefined : true}
              aria-label={
                placeLabel ? uiStrings.addObjectAt(addLabel(objectType.id, objectType.labelKey), placeLabel) : addLabel(objectType.id, objectType.labelKey)
              }
              aria-describedby={canAdd ? undefined : tipId}
              onClick={() =>
                canAdd
                  ? addPrepared({ parentId: instanceId, socketId: wall.id, objectTypeId: objectType.id })
                  : setShownTipId(isTipShown ? undefined : objectType.id)
              }
              onBlur={() => isTipShown && setShownTipId(undefined)}
            >
              <Plus aria-hidden="true" size={18} />
              {translate(objectType.labelKey)}
            </button>
            {canAdd ? null : (
              <span role="tooltip" id={tipId} className="button-tip" data-shown={isTipShown}>
                {placeLabel ? uiStrings.objectAt(translate(objectType.labelKey), placeLabel) : translate(objectType.labelKey)}:{' '}
                {blockingMessage ?? noRoomMessage(wall, objectType.id)}
              </span>
            )}
          </span>
        );
      })}
    </>
  );
}

/** Varför inget ryms, med domänens egen text för objekttypen eller sorten av kopplingspunkt när den finns, t.ex. en skorsten eller ett takfall. */
function noRoomMessage(wall: Socket, objectTypeId: string): string {
  return activeDomain.strings[`cannotAdd.${objectTypeId}`] ?? activeDomain.strings[`cannotAdd.${wall.kind}`] ?? uiStrings.cannotAdd;
}

/** Domänen kan ge en egen text, t.ex. "Lägg till sektion". */
function addLabel(objectTypeId: string, labelKey: string): string {
  const domainLabel = activeDomain.strings[`add.${objectTypeId}`];
  return domainLabel ?? uiStrings.addObject(translate(labelKey));
}
