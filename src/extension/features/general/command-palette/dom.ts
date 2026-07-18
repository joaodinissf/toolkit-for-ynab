/** CSS.escape with a quote-escaping fallback for environments without it (jsdom). */
export function escapeSelectorValue(value: string) {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
    ? CSS.escape(value)
    : value.replace(/["\\]/g, '\\$&');
}

/**
 * True when the element or any ancestor is hidden via the `hidden` attribute,
 * `display: none`, or `visibility: hidden`.
 */
export function hasHiddenAncestor(element: HTMLElement) {
  let current: HTMLElement | null = element;
  while (current) {
    const style = current.ownerDocument.defaultView?.getComputedStyle(current);
    if (current.hidden || style?.display === 'none' || style?.visibility === 'hidden') {
      return true;
    }

    current = current.parentElement;
  }

  return false;
}
