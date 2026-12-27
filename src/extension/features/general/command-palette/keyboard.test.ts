import { isCommandPaletteShortcut, isContentEditableTarget, isMacPlatform } from './keyboard';

const keyboardEvent = (overrides: Partial<KeyboardEvent> = {}) =>
  ({
    altKey: false,
    code: 'KeyK',
    ctrlKey: false,
    key: 'k',
    metaKey: false,
    shiftKey: false,
    ...overrides,
  } as KeyboardEvent);

describe('command palette keyboard helpers', () => {
  it('detects the platform-specific shortcut', () => {
    expect(isCommandPaletteShortcut(keyboardEvent({ metaKey: true }), true)).toBe(true);
    expect(isCommandPaletteShortcut(keyboardEvent({ ctrlKey: true }), false)).toBe(true);
    expect(isCommandPaletteShortcut(keyboardEvent({ ctrlKey: true }), true)).toBe(false);
    expect(isCommandPaletteShortcut(keyboardEvent({ metaKey: true }), false)).toBe(false);
    expect(isCommandPaletteShortcut(keyboardEvent({ ctrlKey: true, shiftKey: true }), false)).toBe(
      false,
    );
  });

  it('rejects Alt so AltGr+K (Ctrl+Alt+K on Windows) and Option+K never open the palette', () => {
    expect(isCommandPaletteShortcut(keyboardEvent({ ctrlKey: true, altKey: true }), false)).toBe(
      false,
    );
    expect(isCommandPaletteShortcut(keyboardEvent({ metaKey: true, altKey: true }), true)).toBe(
      false,
    );
  });

  it('matches on the physical key only for non-Latin keyboard layouts', () => {
    expect(isCommandPaletteShortcut(keyboardEvent({ metaKey: true, key: 'л' }), true)).toBe(true);
    expect(
      isCommandPaletteShortcut(keyboardEvent({ ctrlKey: true, key: 'j', code: 'KeyJ' }), false),
    ).toBe(false);
    // Colemak/Dvorak: physical K types another Latin letter — must NOT trigger.
    expect(
      isCommandPaletteShortcut(keyboardEvent({ ctrlKey: true, key: 'e', code: 'KeyK' }), false),
    ).toBe(false);
  });

  it('detects macOS platform names', () => {
    expect(isMacPlatform('MacIntel')).toBe(true);
    expect(isMacPlatform('Win32')).toBe(false);
  });

  it('blocks only contenteditable targets, not plain form fields', () => {
    document.body.innerHTML = `
      <input id="input" />
      <textarea id="textarea"></textarea>
      <div id="editor" contenteditable="true"><span id="editor-child"></span></div>
      <div id="disabled-editor" contenteditable="false"><span id="disabled-child"></span></div>
      <div id="plain"></div>
    `;

    expect(isContentEditableTarget(document.querySelector('#editor'))).toBe(true);
    expect(isContentEditableTarget(document.querySelector('#editor-child'))).toBe(true);
    expect(isContentEditableTarget(document.querySelector('#input'))).toBe(false);
    expect(isContentEditableTarget(document.querySelector('#textarea'))).toBe(false);
    expect(isContentEditableTarget(document.querySelector('#disabled-child'))).toBe(false);
    expect(isContentEditableTarget(document.querySelector('#plain'))).toBe(false);
  });
});
