import { ClipboardPaste, Copy, Plus, Trash2 } from 'lucide-react';

/** Ikonerna i snabbvalen, från Lucide som resten av appen (ägarens val), 16 px. */
const QUICK_ICON_SIZE_PX = 16;

export function AddIcon() {
  return <Plus aria-hidden="true" size={QUICK_ICON_SIZE_PX} />;
}

export function CopyIcon() {
  return <Copy aria-hidden="true" size={QUICK_ICON_SIZE_PX} />;
}

export function PasteIcon() {
  return <ClipboardPaste aria-hidden="true" size={QUICK_ICON_SIZE_PX} />;
}

export function RemoveIcon() {
  return <Trash2 aria-hidden="true" size={QUICK_ICON_SIZE_PX} />;
}
