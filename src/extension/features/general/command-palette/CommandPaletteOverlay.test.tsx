import * as React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { CommandPaletteOverlay } from './CommandPaletteOverlay';
import { buildCommandDestinations } from './destinations';

describe('CommandPaletteOverlay', () => {
  let container: HTMLDivElement;
  let root: Root;
  const destinations = buildCommandDestinations({
    pages: [
      { id: 'budget', name: 'Budget', selector: '.navlink-budget' },
      { id: 'accounts', name: 'All Accounts', selector: '.navlink-accounts' },
      { id: 'reports', name: 'Reflect', selector: '.navlink-reports' },
    ],
  });

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '';
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  });

  function renderPalette({
    getDestinations = jest.fn(() => destinations),
    isReady = undefined as (() => boolean) | undefined,
    onNavigate = jest.fn(),
  } = {}) {
    act(() => {
      root.render(
        <CommandPaletteOverlay
          getDestinations={getDestinations}
          isReady={isReady}
          onNavigate={onNavigate}
        />,
      );
    });
    return { getDestinations, onNavigate };
  }

  function dispatchKey(init: KeyboardEventInit, target: EventTarget = window) {
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
    });
  }

  function openPalette() {
    dispatchKey({ key: 'k', ctrlKey: true });
  }

  it('opens, renders destinations, and focuses search for Ctrl+K', () => {
    const { getDestinations } = renderPalette();

    openPalette();

    expect(getDestinations).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.querySelector('.tk-command-palette__option-name')?.textContent).toBe(
      'Add Transaction',
    );
    expect(document.activeElement).toBe(document.querySelector('.tk-command-palette__input'));
  });

  it('opens when the shortcut originates in a plain input', () => {
    const { getDestinations } = renderPalette();
    const input = document.createElement('input');
    document.body.prepend(input);

    dispatchKey({ key: 'k', ctrlKey: true }, input);

    expect(getDestinations).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('does not open from contenteditable targets or already-handled events', () => {
    const { getDestinations } = renderPalette();
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    document.body.prepend(editor);

    dispatchKey({ key: 'k', ctrlKey: true }, editor);
    expect(getDestinations).not.toHaveBeenCalled();

    act(() => {
      const handled = new KeyboardEvent('keydown', {
        key: 'k',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      handled.preventDefault();
      window.dispatchEvent(handled);
    });
    expect(getDestinations).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('ignores auto-repeated shortcut events', () => {
    renderPalette();

    openPalette();
    dispatchKey({ key: 'k', ctrlKey: true, repeat: true });

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('navigates with arrows (wrapping), activates with Enter, and closes', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    dispatchKey({ key: 'ArrowDown' });
    dispatchKey({ key: 'ArrowDown' });
    dispatchKey({ key: 'ArrowDown' });
    expect(document.querySelectorAll('.tk-command-palette__option')[3]?.className).toContain(
      'is-selected',
    );

    dispatchKey({ key: 'ArrowDown' });
    expect(document.querySelectorAll('.tk-command-palette__option')[0]?.className).toContain(
      'is-selected',
    );

    dispatchKey({ key: 'ArrowUp' });
    dispatchKey({ key: 'Enter' });

    expect(onNavigate).toHaveBeenCalledWith({ type: 'page', selector: '.navlink-reports' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('runs the two-stage Add Transaction flow', () => {
    const stageFixture = buildCommandDestinations({
      pages: [{ id: 'budget', name: 'Budget', selector: '.navlink-budget' }],
      accounts: [{ id: 'checking', name: 'Checking' }],
    });
    const { onNavigate } = renderPalette({ getDestinations: jest.fn(() => stageFixture) });
    openPalette();

    dispatchKey({ key: 'Enter' });

    expect(onNavigate).not.toHaveBeenCalled();
    expect(
      document.querySelector('.tk-command-palette__input')?.getAttribute('placeholder'),
    ).toContain('Choose an account');
    const optionNames = Array.from(
      document.querySelectorAll('.tk-command-palette__option-name'),
    ).map((option) => option.textContent);
    expect(optionNames).toEqual(['New transaction (All Accounts)', 'Checking']);

    dispatchKey({ key: 'Escape' });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.querySelector('.tk-command-palette__option-name')?.textContent).toBe(
      'Add Transaction',
    );

    dispatchKey({ key: 'Enter' });
    dispatchKey({ key: 'ArrowDown' });
    dispatchKey({ key: 'Enter' });

    expect(onNavigate).toHaveBeenCalledWith({ type: 'add-transaction', accountId: 'checking' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('leaves loan accounts out of the Add Transaction stage', () => {
    const stageFixture = buildCommandDestinations({
      accounts: [
        { id: 'checking', name: 'Checking' },
        { id: 'mortgage', name: 'Mortgage', isLoan: true },
      ],
    });
    renderPalette({ getDestinations: jest.fn(() => stageFixture) });
    openPalette();

    expect(
      Array.from(document.querySelectorAll('.tk-command-palette__option-name')).map(
        (option) => option.textContent,
      ),
    ).toContain('Mortgage');

    dispatchKey({ key: 'Enter' });

    expect(
      Array.from(document.querySelectorAll('.tk-command-palette__option-name')).map(
        (option) => option.textContent,
      ),
    ).toEqual(['New transaction (All Accounts)', 'Checking']);
  });

  it('activates the default no-account entry in the Add Transaction stage', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    dispatchKey({ key: 'Enter' });
    dispatchKey({ key: 'Enter' });

    expect(onNavigate).toHaveBeenCalledWith({ type: 'add-transaction' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('activates the nth result with Alt+digit and renders number hints', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    expect(document.querySelector('.tk-command-palette__option-hint')?.textContent).toBe('Alt 1');

    dispatchKey({ altKey: true, code: 'Digit3', key: '3' });

    expect(onNavigate).toHaveBeenCalledWith({ type: 'page', selector: '.navlink-accounts' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('advances once per arrow event even when events land before a re-render', () => {
    renderPalette();
    openPalette();

    act(() => {
      for (let press = 0; press < 3; press += 1) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      }
    });

    expect(document.querySelectorAll('.tk-command-palette__option')[3]?.className).toContain(
      'is-selected',
    );
  });

  it('activates the arrowed-to result when several arrows and Enter land before a re-render', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    act(() => {
      for (let press = 0; press < 2; press += 1) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      }
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    // options = [Add Transaction, Budget, All Accounts, Reflect]; two downs from
    // index 0 → All Accounts. A stale-closure Enter would instead act on index 0.
    expect(onNavigate).toHaveBeenCalledWith({ type: 'page', selector: '.navlink-accounts' });
  });

  it('ignores auto-repeated Enter and Alt+digit so a held key cannot chain stages', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    dispatchKey({ key: 'Enter' });
    dispatchKey({ key: 'Enter', repeat: true });

    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    dispatchKey({ altKey: true, code: 'Digit1', key: '1', repeat: true });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('ignores Alt+Shift+digit so composed characters type instead of navigating', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    dispatchKey({ altKey: true, shiftKey: true, code: 'Digit2', key: '€' });

    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('ignores AltGr (Ctrl+Alt) digit combos so European layouts can type characters', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    dispatchKey({ altKey: true, ctrlKey: true, code: 'Digit3', key: '{' });

    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('ignores Alt+digit beyond the result count and lets plain digits type', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    dispatchKey({ altKey: true, code: 'Digit9', key: '9' });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    const input = document.querySelector<HTMLInputElement>('.tk-command-palette__input')!;
    const digitEvent = new KeyboardEvent('keydown', {
      key: '1',
      code: 'Digit1',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      input.dispatchEvent(digitEvent);
    });
    expect(digitEvent.defaultPrevented).toBe(false);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('closes on Escape without navigating and traps Tab while open', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(tabEvent);
    });
    expect(tabEvent.defaultPrevented).toBe(true);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    dispatchKey({ key: 'Escape' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('leaves Enter, Escape and arrows to the IME while composing', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    const composingEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(composingEnter);
    });
    dispatchKey({ key: 'ArrowDown', isComposing: true });
    dispatchKey({ key: 'Escape', isComposing: true });

    expect(composingEnter.defaultPrevented).toBe(false);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.querySelectorAll('.tk-command-palette__option')[0]?.className).toContain(
      'is-selected',
    );
  });

  it('restores focus on cancel but not after navigating', () => {
    jest.useFakeTimers();
    try {
      const { onNavigate } = renderPalette();
      const trigger = document.createElement('button');
      document.body.prepend(trigger);
      trigger.focus();

      openPalette();
      expect(document.activeElement).not.toBe(trigger);
      dispatchKey({ key: 'Escape' });
      act(() => {
        jest.runAllTimers();
      });
      expect(document.activeElement).toBe(trigger);

      openPalette();
      dispatchKey({ key: 'ArrowDown' });
      dispatchKey({ key: 'Enter' });
      act(() => {
        jest.runAllTimers();
      });
      expect(onNavigate).toHaveBeenCalled();
      expect(document.activeElement).not.toBe(trigger);
    } finally {
      jest.useRealTimers();
    }
  });

  it('closes on backdrop mousedown and activates an entry on click', () => {
    const { onNavigate } = renderPalette();
    openPalette();

    const dialog = document.querySelector<HTMLElement>('.tk-command-palette__dialog')!;
    act(() => {
      dialog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    const option = document.querySelectorAll<HTMLElement>('.tk-command-palette__option')[1];
    act(() => {
      option.click();
    });
    expect(onNavigate).toHaveBeenCalledWith({ type: 'page', selector: '.navlink-budget' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    openPalette();
    const backdrop = document.querySelector<HTMLElement>('.tk-command-palette')!;
    act(() => {
      backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('ignores the synthetic hover that follows keyboard scrolling', () => {
    renderPalette();
    openPalette();
    dispatchKey({ key: 'ArrowDown' });
    const options = () => document.querySelectorAll<HTMLElement>('.tk-command-palette__option');
    expect(options()[1].className).toContain('is-selected');

    const hover = (index: number, clientX: number, clientY: number) => {
      act(() => {
        options()[index].dispatchEvent(
          new MouseEvent('mousemove', { bubbles: true, clientX, clientY }),
        );
      });
    };

    // First event after opening: could be synthetic, only records the position.
    hover(0, 10, 10);
    expect(options()[1].className).toContain('is-selected');
    // Same position again: the stationary-cursor case.
    hover(0, 10, 10);
    expect(options()[1].className).toContain('is-selected');
    // A real move takes over.
    hover(0, 12, 10);
    expect(options()[0].className).toContain('is-selected');
  });

  it('shows a loading state while YNAB is loading and fills in once it is ready', () => {
    jest.useFakeTimers();
    try {
      let ready = false;
      const { getDestinations, onNavigate } = renderPalette({ isReady: () => ready });
      openPalette();

      expect(getDestinations).not.toHaveBeenCalled();
      expect(document.querySelector('.tk-command-palette__empty')?.textContent).toBe(
        'YNAB is still loading…',
      );
      dispatchKey({ key: 'Enter' });
      expect(onNavigate).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(600);
      });
      expect(getDestinations).not.toHaveBeenCalled();

      ready = true;
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(getDestinations).toHaveBeenCalledTimes(1);
      expect(document.querySelector('.tk-command-palette__empty')).toBeNull();
      expect(document.querySelector('.tk-command-palette__option-name')?.textContent).toBe(
        'Add Transaction',
      );

      // Polling stops once filled: closing and waiting must not re-collect.
      dispatchKey({ key: 'Escape' });
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(getDestinations).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('stops the readiness poll when closed while still loading', () => {
    jest.useFakeTimers();
    try {
      const isReady = jest.fn(() => false);
      renderPalette({ isReady });
      openPalette();
      dispatchKey({ key: 'Escape' });
      isReady.mockClear();

      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(isReady).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('removes the global shortcut listener when unmounted', () => {
    const { getDestinations } = renderPalette();
    act(() => root.unmount());

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));

    expect(getDestinations).not.toHaveBeenCalled();
    root = createRoot(container);
  });

  function typeQuery(value: string) {
    const input = document.querySelector<HTMLInputElement>('.tk-command-palette__input')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('filters while typing, reselects the first result, and activates it', () => {
    const { onNavigate } = renderPalette();
    openPalette();
    dispatchKey({ key: 'ArrowDown' });
    dispatchKey({ key: 'ArrowDown' });

    typeQuery('reflect');

    const input = document.querySelector('.tk-command-palette__input')!;
    const selected = document.querySelector('.is-selected')!;
    expect(selected.textContent).toContain('Reflect');
    expect(input.getAttribute('aria-activedescendant')).toBe(selected.id);
    expect(document.querySelector('[role="status"]')?.textContent).toContain('1 result');

    dispatchKey({ key: 'Enter' });
    expect(onNavigate).toHaveBeenCalledWith({ type: 'page', selector: '.navlink-reports' });
  });

  it('does not navigate when nothing matches', () => {
    const { onNavigate } = renderPalette();
    openPalette();
    typeQuery('zzzzzz');

    dispatchKey({ key: 'Enter' });

    expect(document.querySelector('[role="status"]')?.textContent).toContain(
      'No destinations found',
    );
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('keeps focus in the input when other parts of the dialog are clicked', () => {
    renderPalette();
    openPalette();
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });

    document.querySelector('.tk-command-palette__footer')!.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('withholds the key that closed the palette from the page until it is released', () => {
    renderPalette();
    const pageListener = jest.fn();
    document.body.addEventListener('keydown', pageListener);
    document.body.addEventListener('keyup', pageListener);
    const enter = { key: 'Enter', code: 'Enter', bubbles: true };
    const press = (type: string, init: KeyboardEventInit = {}) =>
      act(() => {
        document.body.dispatchEvent(new KeyboardEvent(type, { ...enter, ...init }));
      });
    openPalette();
    dispatchKey({ key: 'ArrowDown' });

    press('keydown');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    press('keydown', { repeat: true });
    press('keyup');
    expect(pageListener).not.toHaveBeenCalled();

    press('keydown');
    press('keyup');
    expect(pageListener).toHaveBeenCalledTimes(2);
    document.body.removeEventListener('keydown', pageListener);
    document.body.removeEventListener('keyup', pageListener);
  });

  it('stops waiting for the sidebar and lists what it can', () => {
    jest.useFakeTimers();
    renderPalette({ isReady: () => false });
    openPalette();
    expect(document.querySelector('.tk-command-palette__option')).toBeNull();

    act(() => {
      jest.advanceTimersByTime(10000);
    });

    expect(document.querySelector('.tk-command-palette__option')).not.toBeNull();
    jest.useRealTimers();
  });
});
