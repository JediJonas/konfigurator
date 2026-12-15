import { useId } from 'react';
import { activeDomain, translate } from '../activeDomain';
import { useShallow } from 'zustand/react/shallow';
import { useDesignStore } from '../state/designStore';
import { useViewSettings } from '../state/viewSettings';
import { NumberInput } from './NumberInput';
import { ScaleHouse } from './ScaleHouse';
import { StartOver } from './StartOver';
import { uiStrings } from './strings.sv';

const THICKNESS_FIELD = { kind: 'number', key: 'thickness', meta: { labelKey: 'thickness', unit: 'mm', step: 0.5 }, min: 2, max: 10, defaultValue: 4 } as const;

/**
 * Inställningar för hela huset och vyn i tre delar med linjer emellan (ägarens önskan): tjockleken,
 * kristyren och degreceptet i ritningen, sedan Skala huset och sist Börja om.
 * De står i en ruta uppe till höger, eller i menyn i mobilen (ägarens val);
 * pappersformatet står bara under Ritning. `onHouseChanged` anropas när huset har ersatts med mallen
 * eller skalats, så att rutan kan stängas och huset syns.
 */
export function HouseSettings({ onHouseChanged }: { onHouseChanged?: () => void }) {
  const { design, setThickness } = useDesignStore(useShallow(({ design, setThickness }) => ({ design, setThickness })));
  const { isEdgeBeadShown, setEdgeBeadShown, isRecipeIncluded, setRecipeIncluded } = useViewSettings();
  const thicknessId = useId();
  const edgeBeadId = useId();
  const recipeId = useId();
  const hasRecipe = activeDomain.materials.some((material) => material.recipe);
  return (
    <div className="house-settings">
      <div className="house-settings-group">
        <NumberInput id={thicknessId} label={uiStrings.thickness} field={THICKNESS_FIELD} value={design.material.thickness} onChange={setThickness} />
        {activeDomain.edgeBead ? (
          <label className="field field-checkbox" htmlFor={edgeBeadId}>
            <input id={edgeBeadId} type="checkbox" checked={isEdgeBeadShown} onChange={(event) => setEdgeBeadShown(event.target.checked)} />
            <span>{translate(activeDomain.edgeBead.labelKey)}</span>
          </label>
        ) : null}
        {hasRecipe ? (
          <label className="field field-checkbox" htmlFor={recipeId}>
            <input id={recipeId} type="checkbox" checked={isRecipeIncluded} onChange={(event) => setRecipeIncluded(event.target.checked)} />
            <span>{translate('recipe.include')}</span>
          </label>
        ) : null}
      </div>
      <div className="house-settings-group">
        <ScaleHouse onScaled={onHouseChanged} />
      </div>
      <div className="house-settings-group">
        <StartOver onStartedOver={onHouseChanged} />
      </div>
    </div>
  );
}
