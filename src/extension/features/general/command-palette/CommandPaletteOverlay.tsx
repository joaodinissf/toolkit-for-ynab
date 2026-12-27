import * as React from 'react';
import { isCommandPaletteShortcut, isContentEditableTarget, isMacPlatform } from './keyboard';
import { searchDestinations } from './search';
import type { CommandDestination, DestinationKind, NavigationTarget } from './types';

const KIND_LABELS: Record<DestinationKind, string> = {
  action: 'Actions',
  page: 'Pages',
  account: 'Accounts',
  category: 'Categories',
  report: 'Reports',
};

type PaletteStage = 'root' | 'addTransaction';

// The account-picker stage reuses the root stage's account destinations, re-keyed
// as add-transaction actions, behind a default "no pre-selected account" entry.
// Loan accounts are left out: their registers have no Add Transaction button.
function buildAddTransactionStage(destinations: CommandDestination[]): CommandDestination[] {
  const allAccounts: CommandDestination = {
    id: 'action:add-transaction:all-accounts',
    kind: 'action',
    name: 'New transaction (All Accounts)',
    context: 'Add Transaction ›',
    target: { type: 'add-transaction' },
    searchText: 'New transaction All Accounts Add Transaction',
    order: 0,
  };

  const accountEntries = destinations
    .filter(
      (
        destination,
      ): destination is CommandDestination & { target: { type: 'account'; accountId: string } } =>
        destination.target.type === 'account' && !destination.target.isLoan,
    )
    .map(
      (destination, index): CommandDestination => ({
        id: `action:add-transaction:${destination.target.accountId}`,
        kind: 'action',
        name: destination.name,
        context: 'Add Transaction ›',
        target: { type: 'add-transaction', accountId: destination.target.accountId },
        // Fresh search text: the root entry's searchText mentions "Account",
        // not this stage's visible context.
        searchText: `${destination.name} Add Transaction account`,
        order: index + 1,
      }),
    );

  return [allAccounts, ...accountEntries];
}

const READY_POLL_INTERVAL = 250;
// After this, list whatever can be collected rather than claim to be loading forever.
const READY_POLL_LIMIT = 40;

interface CommandPaletteOverlayProps {
  getDestinations: () => CommandDestination[];
  /** False while YNAB is still loading and destinations cannot be collected yet. */
  isReady?: () => boolean;
  onNavigate: (target: NavigationTarget) => void;
  onOpen?: () => void;
}

// Keyed by destination, not position, so aria-activedescendant changes (and is
// announced) when a new result takes the selected position.
function optionId(destination: CommandDestination) {
  return `tk-command-palette-option-${destination.id}`;
}

function consumeKeyboardEvent(event: KeyboardEvent) {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

export function CommandPaletteOverlay({
  getDestinations,
  isReady = () => true,
  onNavigate,
  onOpen,
}: CommandPaletteOverlayProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [stage, setStage] = React.useState<PaletteStage>('root');
  const [query, setQuery] = React.useState('');
  const [destinations, setDestinations] = React.useState<CommandDestination[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  // Physical key that last acted on the palette, held until its keyup.
  const heldKeyRef = React.useRef<string | null>(null);
  const lastMousePositionRef = React.useRef<{ x: number; y: number } | null>(null);
  // Source of truth for the keyboard listener (registered once): a burst of key
  // events must accumulate here without waiting for React to commit. Kept in sync
  // by setSelection and resetSelection, never overwritten from render state.
  const selectedIndexRef = React.useRef(0);

  const resetSelection = React.useCallback(() => {
    selectedIndexRef.current = 0;
    setSelectedIndex(0);
  }, []);
  const stageDestinations = React.useMemo(
    () => (stage === 'root' ? destinations : buildAddTransactionStage(destinations)),
    [destinations, stage],
  );
  const filteredDestinations = React.useMemo(
    () => searchDestinations(query, stageDestinations),
    [stageDestinations, query],
  );
  // Read by the keydown listener, which is registered once and must see the
  // latest results even before React re-renders after a burst of key events.
  const filteredDestinationsRef = React.useRef(filteredDestinations);
  filteredDestinationsRef.current = filteredDestinations;

  // Both helpers drive selection through selectedIndexRef so a burst of key
  // events (repeat, or several before React commits) accumulates correctly and
  // the keydown listener — registered once — always reads the latest index.
  const setSelection = React.useCallback((nextIndex: number) => {
    const resultCount = filteredDestinationsRef.current.length;
    const boundedIndex = resultCount === 0 ? 0 : (nextIndex + resultCount) % resultCount;
    selectedIndexRef.current = boundedIndex;
    setSelectedIndex(boundedIndex);
  }, []);

  const moveSelection = React.useCallback(
    (delta: number) => setSelection(selectedIndexRef.current + delta),
    [setSelection],
  );

  const closePalette = React.useCallback((restoreFocus = true) => {
    setIsOpen(false);
    setStage('root');

    // Restoring focus is only right on cancel; after deliberate navigation the
    // destination (e.g. a new transaction row) owns focus.
    if (!restoreFocus) {
      return;
    }

    const previousFocus = previousFocusRef.current;
    window.requestAnimationFrame(() => {
      if (previousFocus?.isConnected) {
        previousFocus.focus();
      }
    });
  }, []);

  const openPalette = React.useCallback(() => {
    onOpen?.();
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lastMousePositionRef.current = null;
    const ready = isReady();
    setIsLoading(!ready);
    setDestinations(ready ? getDestinations() : []);
    setStage('root');
    setQuery('');
    resetSelection();
    setIsOpen(true);
  }, [getDestinations, isReady, onOpen, resetSelection]);

  const activateDestination = React.useCallback(
    (destination: CommandDestination) => {
      // The root "Add Transaction" action opens the account-picker stage instead
      // of navigating; picking an entry there (or any other destination) navigates.
      if (destination.target.type === 'add-transaction' && stage === 'root') {
        setStage('addTransaction');
        setQuery('');
        resetSelection();
        return;
      }

      closePalette(false);
      onNavigate(destination.target);
    },
    [closePalette, onNavigate, resetSelection, stage],
  );

  React.useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      // While an IME candidate window is open, Enter/Escape/arrows belong to the
      // IME; touching them would commit or discard the user's composition.
      if (event.isComposing || event.keyCode === 229) {
        return;
      }

      if (isCommandPaletteShortcut(event, isMacPlatform())) {
        // Never steal the shortcut where the page has already given it meaning.
        // (This listener is window-capture, so only an earlier window-capture
        // listener can have prevented it; contenteditable is the practical case.)
        if (!isOpen && (event.defaultPrevented || isContentEditableTarget(event.target))) {
          return;
        }

        consumeKeyboardEvent(event);
        // Swallow auto-repeats so holding the shortcut doesn't flicker the palette
        // (or leak repeats to the browser), but only act on the initial press.
        if (event.repeat) {
          return;
        }
        if (isOpen) {
          closePalette();
        } else {
          openPalette();
        }
        return;
      }

      // The key that closed the palette may still be held: its repeats must not
      // reach whatever YNAB focuses next, such as a new transaction row.
      if (event.repeat && event.code && event.code === heldKeyRef.current) {
        consumeKeyboardEvent(event);
        return;
      }
      heldKeyRef.current = null;

      if (!isOpen) {
        return;
      }

      // Alt/Option+1…9 activates the nth visible result directly. Match on
      // event.code — on macOS Option+digit composes characters, so event.key is
      // unusable. (Firefox on Linux reserves Alt+digit for tab switching; arrows
      // and Enter remain the fallback there.)
      // ctrl/meta excluded: Windows reports AltGr as Ctrl+Alt, and AltGr+digit
      // types real characters ([, {, @) on European layouts.
      // shift excluded too: macOS Option+Shift+digit composes characters (€, ™…).
      if (
        event.altKey &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        /^Digit[1-9]$/.test(event.code)
      ) {
        consumeKeyboardEvent(event);
        heldKeyRef.current = event.code;
        // A held key must not activate through stages (e.g. into the account picker).
        if (event.repeat) {
          return;
        }
        const destination = filteredDestinationsRef.current[Number(event.code.charAt(5)) - 1];
        if (destination) {
          activateDestination(destination);
        }
        return;
      }

      switch (event.key) {
        case 'Escape':
          consumeKeyboardEvent(event);
          heldKeyRef.current = event.code;
          // From the account-picker stage, Escape steps back before closing.
          if (stage === 'addTransaction') {
            setStage('root');
            setQuery('');
            resetSelection();
          } else {
            closePalette();
          }
          break;
        case 'Tab':
          // Focus trap: the input is the only focus target while open; arrow keys
          // are the list-navigation model.
          consumeKeyboardEvent(event);
          inputRef.current?.focus();
          break;
        case 'ArrowDown':
          consumeKeyboardEvent(event);
          moveSelection(1);
          break;
        case 'ArrowUp':
          consumeKeyboardEvent(event);
          moveSelection(-1);
          break;
        case 'Enter': {
          consumeKeyboardEvent(event);
          heldKeyRef.current = event.code;
          // A held Enter must not activate through stages.
          if (event.repeat) {
            break;
          }
          const destination = filteredDestinationsRef.current[selectedIndexRef.current];
          if (destination) {
            activateDestination(destination);
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyboard, true);
    return () => window.removeEventListener('keydown', handleKeyboard, true);
  }, [
    activateDestination,
    closePalette,
    isOpen,
    moveSelection,
    openPalette,
    resetSelection,
    stage,
  ]);

  // The keyup of a key the palette consumed must not reach YNAB either.
  React.useEffect(() => {
    const handleKeyup = (event: KeyboardEvent) => {
      if (event.code && event.code === heldKeyRef.current) {
        heldKeyRef.current = null;
        consumeKeyboardEvent(event);
      }
    };

    window.addEventListener('keyup', handleKeyup, true);
    return () => window.removeEventListener('keyup', handleKeyup, true);
  }, []);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }

    document.body.classList.add('tk-command-palette-open');
    return () => document.body.classList.remove('tk-command-palette-open');
  }, [isOpen]);

  // Opened while YNAB was still loading: keep checking until the sidebar exists,
  // then fill the list in place.
  React.useEffect(() => {
    if (!isOpen || !isLoading) {
      return;
    }

    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (isReady() || attempts >= READY_POLL_LIMIT) {
        setDestinations(getDestinations());
        setIsLoading(false);
      }
    }, READY_POLL_INTERVAL);
    return () => window.clearInterval(timer);
  }, [getDestinations, isLoading, isOpen, isReady]);

  React.useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen || filteredDestinations.length === 0) {
      return;
    }

    document
      .getElementById(optionId(filteredDestinations[selectedIndex] ?? filteredDestinations[0]))
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [filteredDestinations, isOpen, selectedIndex]);

  if (!isOpen) {
    return null;
  }

  const hasQuery = Boolean(query.trim());
  const isMac = isMacPlatform();
  const isPickingAccount = stage === 'addTransaction';
  const resultCount = filteredDestinations.length;
  const selectedDestination = filteredDestinations[selectedIndex];
  const emptyMessage = isLoading ? 'YNAB is still loading…' : 'No destinations found';
  const resultMessage = `${resultCount} ${resultCount === 1 ? 'result' : 'results'}`;
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl K';

  return (
    <div
      className="tk-command-palette"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          closePalette();
        }
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div
        className="tk-command-palette__dialog"
        role="dialog"
        aria-label="Command palette"
        aria-modal="true"
        onMouseDown={(event) => {
          // Keep focus in the input: typing after a click on a heading or the
          // footer would otherwise reach YNAB behind the palette.
          if (event.target !== inputRef.current) {
            event.preventDefault();
          }
        }}
      >
        <div className="tk-command-palette__status" role="status">
          {isPickingAccount ? 'Choose an account for the new transaction. ' : ''}
          {resultCount === 0 ? emptyMessage : resultMessage}
        </div>
        <div className="tk-command-palette__search">
          <svg className="ynab-new-icon tk-command-palette__search-icon" width="18" height="18">
            <use href="#icon_sprite_search" />
          </svg>
          <input
            ref={inputRef}
            className="tk-command-palette__input"
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              resetSelection();
            }}
            placeholder={
              isPickingAccount
                ? 'Choose an account for the new transaction…'
                : 'Search pages, accounts, categories, and reports…'
            }
            aria-label={
              isPickingAccount
                ? 'Choose an account for the new transaction'
                : 'Search navigation destinations'
            }
            aria-controls="tk-command-palette-results"
            aria-autocomplete="list"
            aria-expanded={resultCount > 0}
            aria-activedescendant={selectedDestination ? optionId(selectedDestination) : undefined}
            autoComplete="off"
            role="combobox"
            spellCheck={false}
          />
          <kbd className="tk-command-palette__shortcut">{shortcutLabel}</kbd>
        </div>

        <div className="tk-command-palette__results">
          {resultCount === 0 && (
            <div className="tk-command-palette__empty" aria-hidden="true">
              {emptyMessage}
            </div>
          )}
          <div
            id="tk-command-palette-results"
            role="listbox"
            aria-label={isPickingAccount ? 'Accounts' : 'Navigation destinations'}
          >
            {filteredDestinations.map((destination, index) => {
              const previousDestination = filteredDestinations[index - 1];
              const showGroup = !hasQuery && previousDestination?.kind !== destination.kind;

              return (
                <React.Fragment key={destination.id}>
                  {showGroup && (
                    <div className="tk-command-palette__group" role="presentation">
                      {KIND_LABELS[destination.kind]}
                    </div>
                  )}
                  <button
                    id={optionId(destination)}
                    className={`tk-command-palette__option ${
                      selectedIndex === index ? 'is-selected' : ''
                    }`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === index}
                    onMouseMove={(event) => {
                      // Ignore the synthetic hover browsers fire when keyboard
                      // scrolling slides a row under the stationary cursor. The
                      // first event after opening only records the position: it
                      // may itself be synthetic, and a real move follows at once.
                      const last = lastMousePositionRef.current;
                      const position = { x: event.clientX, y: event.clientY };
                      lastMousePositionRef.current = position;
                      if (!last || (last.x === position.x && last.y === position.y)) {
                        return;
                      }
                      setSelection(index);
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => activateDestination(destination)}
                  >
                    <span className="tk-command-palette__option-name">{destination.name}</span>
                    <span className="tk-command-palette__option-context">
                      {destination.context}
                    </span>
                    {index < 9 && (
                      <kbd className="tk-command-palette__option-hint" aria-hidden="true">
                        {isMac ? `⌥${index + 1}` : `Alt ${index + 1}`}
                      </kbd>
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <div className="tk-command-palette__footer" aria-hidden="true">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>{isPickingAccount ? 'Esc Back' : 'Esc Close'}</span>
        </div>
      </div>
    </div>
  );
}
