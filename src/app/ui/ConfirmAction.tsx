import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { revealInPanel } from './scrollToHeading';
import { uiStrings } from './strings.sv';

interface ConfirmActionProps {
  /** Knappens text, t.ex. "Ta bort". */
  label: string;
  /** En ikon före texten, t.ex. i snabbvalen. */
  icon?: ReactNode;
  /**
   * Knappens namn för skärmläsare när texten inte räcker för att skilja den från andra,
   * t.ex. "Ta bort sektion 2". Det ska börja med den synliga texten (WCAG 2.5.3).
   */
  accessibleLabel?: string;
  /** Vad som händer, visas ovanför knapparna. */
  question: string;
  /** Texten på knappen som gör det, t.ex. "Ja, ta bort". */
  confirmLabel: string;
  /** Namnet för skärmläsare på knappen som gör det, t.ex. "Ja, ta bort sektion 2". */
  confirmAccessibleLabel?: string;
  onConfirm: () => void;
  className?: string;
  /** Ökas den, t.ex. med Delete-tangenten, visas frågan som om man tryckt på knappen. */
  confirmRequest?: number;
}

/**
 * En knapp som man får bekräfta i panelen innan något tas bort eller ersätts.
 * Knapparna rullas fram så att de syns, även längst ner i arket i mobilen.
 */
export function ConfirmAction({
  label,
  icon,
  accessibleLabel,
  question,
  confirmLabel,
  confirmAccessibleLabel,
  onConfirm,
  className = '',
  confirmRequest = 0,
}: ConfirmActionProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  // En ny begäran visar frågan direkt i samma rendering, utan en extra effekt.
  const [handledRequest, setHandledRequest] = useState(confirmRequest);
  if (confirmRequest !== handledRequest) {
    setHandledRequest(confirmRequest);
    if (confirmRequest > 0) setIsConfirming(true);
  }
  const groupRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isConfirming || !groupRef.current) return;
    // Fokus på "Ja, ta bort", så att Enter bekräftar (ägarens önskan); Esc och Avbryt ångrar sig.
    confirmRef.current?.focus({ preventScroll: true });
    revealInPanel(groupRef.current);
  }, [isConfirming]);
  if (!isConfirming) {
    return (
      <button type="button" className={`secondary-button ${className}`} aria-label={accessibleLabel} onClick={() => setIsConfirming(true)}>
        {icon}
        {label}
      </button>
    );
  }
  return (
    <div
      ref={groupRef}
      className={`confirm-action ${className}-confirm`}
      role="group"
      aria-label={accessibleLabel ?? label}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        setIsConfirming(false);
      }}
    >
      <p className="field-hint">{question}</p>
      <div className="confirm-action-buttons">
        <button
          ref={confirmRef}
          type="button"
          className="secondary-button"
          aria-label={confirmAccessibleLabel}
          onClick={() => {
            setIsConfirming(false);
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
        <button type="button" className="secondary-button" onClick={() => setIsConfirming(false)}>
          {uiStrings.cancel}
        </button>
      </div>
    </div>
  );
}
