import { useId, useState } from 'react';
import { activeDomain } from '../activeDomain';
import { captureCameraView } from '../state/cameraView';
import { useDesignStore } from '../state/designStore';
import type { Design } from '../../core/model/design';
import { createHouseLink } from '../storage/houseLink';
import { uiStrings } from './strings.sv';

export interface SharedLink {
  link: string;
  status: string;
}

/**
 * Gör en länk med hela huset, så att det går att öppna på en annan enhet. I
 * mobilen öppnas delningsmenyn, annars kopieras länken. Länken gäller huset
 * som det var; ändras huset glöms den.
 */
export function useShareHouseLink() {
  const design = useDesignStore((state) => state.design);
  const houseName = useDesignStore((state) => state.houseName);
  const [shared, setShared] = useState<SharedLink & { design: Design }>();
  const current: SharedLink | undefined = shared?.design === design ? shared : undefined;

  async function share() {
    const pageUrl = window.location.href.split('#')[0] ?? window.location.href;
    const created = await createHouseLink(pageUrl, { design, name: houseName?.trim() || undefined, view: captureCameraView() }, activeDomain);
    if (isTouchDevice() && navigator.share) {
      // I mobilen och på iPad öppnas delningsmenyn, t.ex. för AirDrop eller Meddelanden.
      try {
        await navigator.share({ title: houseName?.trim() || uiStrings.projectName, url: created });
        return setShared({ link: created, design, status: '' });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return setShared({ link: created, design, status: '' });
      }
    }
    try {
      await navigator.clipboard.writeText(created);
      setShared({ link: created, design, status: uiStrings.linkCopied });
    } catch {
      setShared({ link: created, design, status: uiStrings.linkCopyFailed });
    }
  }

  return { current, share };
}

/** Länken i ett fält, om webbläsaren inte låter appen kopiera, och om den kopierades. */
export function SharedLinkResult({ shared }: { shared: SharedLink | undefined }) {
  const linkId = useId();
  return (
    <div className="share-house">
      <p className="field-hint">{uiStrings.shareLinkHint}</p>
      {shared ? (
        <div className="field">
          <label htmlFor={linkId}>{uiStrings.houseLink}</label>
          <input id={linkId} type="text" value={shared.link} readOnly onFocus={(event) => event.target.select()} />
        </div>
      ) : null}
      <p className="field-hint" role="status">
        {shared?.status}
      </p>
    </div>
  );
}

/** Pekskärm som huvudsakligt sätt att peka, som i mobilen och på iPad. */
function isTouchDevice(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}
