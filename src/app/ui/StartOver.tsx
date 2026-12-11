import { useDesignStore } from '../state/designStore';
import { ConfirmAction } from './ConfirmAction';
import { uiStrings } from './strings.sv';

/**
 * Nollställer det sparade huset och börjar om med mallen. Man får bekräfta
 * i panelen först; efteråt går huset att få tillbaka med Ångra tills sidan laddas om.
 */
export function StartOver({ onStartedOver }: { onStartedOver?: () => void }) {
  const resetDesign = useDesignStore((state) => state.resetDesign);
  function startOver() {
    resetDesign();
    onStartedOver?.();
  }
  return (
    <ConfirmAction
      label={uiStrings.startOver}
      question={uiStrings.startOverQuestion}
      confirmLabel={uiStrings.confirmStartOver}
      onConfirm={startOver}
      className="start-over"
    />
  );
}
