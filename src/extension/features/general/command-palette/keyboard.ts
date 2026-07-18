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
  // Trust the logical key; fall back to the physical position only when the
  // layout types a non-Latin character there (e.g. Cyrillic "л"), so Latin
  // layouts that move K (Dvorak, Colemak) keep their own shortcuts.
  const key = event.key ?? '';
  const isKKey = key.toLowerCase() === 'k' || (event.code === 'KeyK' && !/^[a-z]$/i.test(key));
  if (!isKKey || event.altKey || event.shiftKey) {
    return false;
  }

  return isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
}
