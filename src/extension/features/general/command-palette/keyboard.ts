export function isMacPlatform(platform = navigator.platform) {
  return /Mac/i.test(platform);
}

// Plain inputs and textareas do NOT block the shortcut — Cmd/Ctrl+K has no meaning
// there, and palettes conventionally open from them. Only rich-text surfaces where
// the combination already means something (e.g. insert-link) are exempt.
export function isContentEditableTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return false;
  }

  return Boolean(target.closest('[contenteditable]:not([contenteditable="false"])'));
}

export function isCommandPaletteShortcut(
  event: Pick<KeyboardEvent, 'altKey' | 'code' | 'ctrlKey' | 'key' | 'metaKey' | 'shiftKey'>,
  isMac = isMacPlatform(),
) {
  // event.code identifies the physical key on non-Latin keyboard layouts where
  // event.key is not "k".
  const isKKey = event.code === 'KeyK' || event.key?.toLocaleLowerCase() === 'k';
  if (!isKKey || event.altKey || event.shiftKey) {
    return false;
  }

  return isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
}
