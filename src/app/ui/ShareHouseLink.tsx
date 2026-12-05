import { useId, useState } from 'react';
import type { SyntheticEvent } from 'react';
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

/**
 * Länken i ett fält med en knapp Kopiera bredvid, och om den kopierades. Ett
 * tryck i fältet markerar hela länken; i Safari på iPhone räcker inte
 * `select()` när fältet får fokus, eftersom trycket släpps efteråt och tar bort
 * markeringen, så den görs om när trycket är klart (ägarens önskan: det var
 * svårt att markera länken i mobilen).
 */
export function SharedLinkResult({ shared }: { shared: SharedLink | undefined }) {
  const linkId = useId();
  const [copied, setCopied] = useState<{ link: string; status: string }>();
  const status = copied && copied.link === shared?.link ? copied.status : shared?.status;

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied({ link, status: uiStrings.linkCopied });
    } catch {
      setCopied({ link, status: uiStrings.linkCopyFailed });
    }
  }

  return (
    <div className="share-house">
      <p className="field-hint">{uiStrings.shareLinkHint}</p>
      {shared ? (
        <div className="field">
          <label htmlFor={linkId}>{uiStrings.houseLink}</label>
          <div className="save-house-row">
            <input id={linkId} type="text" value={shared.link} readOnly onFocus={selectAll} onClick={selectAll} />
            <button type="button" className="secondary-button" aria-label={uiStrings.copyLink} onClick={() => void copyLink(shared.link)}>
              {uiStrings.copy}
            </button>
          </div>
        </div>
      ) : null}
      <p className="field-hint" role="status">
        {status}
      </p>
    </div>
  );
}

function selectAll(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  input.setSelectionRange(0, input.value.length);
}

/** Pekskärm som huvudsakligt sätt att peka, som i mobilen och på iPad. */
function isTouchDevice(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}
