import { useId, useState } from 'react';
import { findLargestScale } from '../../core/model/scaleDesign';
import { activeDomain } from '../activeDomain';
import { useDesignStore } from '../state/designStore';
import { useHouseNotice } from '../state/houseNotice';
import { NumberInput } from './NumberInput';
import { uiStrings } from './strings.sv';

/** Procenten som föreslås: 10 % större (ägarens exempel). */
const DEFAULT_SCALE_PERCENT = 110;
const MIN_SCALE_PERCENT = 50;
const MAX_SCALE_PERCENT = 200;
const SCALE_STEP_PERCENT = 5;

/**
 * Skalar hela huset med en procentsats, t.ex. 110 % för 10 % större. Fältet går
 * bara så högt att inget mått går förbi sitt fälts största värde. Det går att
 * ångra, så det behövs ingen fråga först. `onScaled` anropas efteråt, så att
 * rutan kan stängas och huset syns.
 */
export function ScaleHouse({ onScaled }: { onScaled?: () => void }) {
  const design = useDesignStore((state) => state.design);
  const scaleHouse = useDesignStore((state) => state.scaleHouse);
  const id = useId();
  const largestPercent = Math.min(
    MAX_SCALE_PERCENT,
    Math.floor((findLargestScale(design, activeDomain.objectTypes) * 100) / SCALE_STEP_PERCENT) * SCALE_STEP_PERCENT,
  );
  const [chosenPercent, setChosenPercent] = useState(DEFAULT_SCALE_PERCENT);
  const percent = Math.min(chosenPercent, largestPercent);
  const field = {
    kind: 'number',
    key: 'scale',
    meta: { labelKey: 'scale', unit: '%', step: SCALE_STEP_PERCENT },
    min: MIN_SCALE_PERCENT,
    max: largestPercent,
    defaultValue: DEFAULT_SCALE_PERCENT,
  } as const;

  function scale() {
    scaleHouse(percent / 100);
    useHouseNotice.getState().showNotice('houseScaled', percent);
    onScaled?.();
  }

  return (
    <div className="scale-house">
      <NumberInput id={id} label={uiStrings.scale} field={field} value={percent} onChange={setChosenPercent} hint={uiStrings.scaleHint} />
      <button type="button" className="secondary-button" disabled={percent === 100} onClick={scale}>
        {uiStrings.scaleHouse}
      </button>
    </div>
  );
}
