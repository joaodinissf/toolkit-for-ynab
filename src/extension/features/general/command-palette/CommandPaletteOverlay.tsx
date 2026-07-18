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
function buildAddTransactionStage(destinations: CommandDestination[]): CommandDestination[] {
  const allAccounts: CommandDestination = {
    id: 'action:add-transaction:all-accounts',
    kind: 'action',
    name: 'New transaction (All Accounts)',
    context: 'Add Transaction ›',
    target: { type: 'add-transaction' },
    searchText: 'New transaction All Accounts',
    order: 0,
  };

  const accountEntries = destinations
    .filter((destination) => destination.target.type === 'account')
    .map((destination, index): CommandDestination => {
      const accountId = destination.target.type === 'account' ? destination.target.accountId : '';
      return {
        ...destination,
        id: `action:add-transaction:${accountId}`,
        kind: 'action',
        context: 'Add Transaction ›',
        target: { type: 'add-transaction', accountId },
        order: index + 1,
      };
    });

  return [allAccounts, ...accountEntries];
}

interface CommandPaletteOverlayProps {
  getDestinations: () => CommandDestination[];
  onNavigate: (target: NavigationTarget) => void;
}

function consumeKeyboardEvent(event: KeyboardEvent) {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

export function CommandPaletteOverlay({ getDestinations, onNavigate }: CommandPaletteOverlayProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [stage, setStage] = React.useState<PaletteStage>('root');
  const [query, setQuery] = React.useState('');
  const [destinations, setDestinations] = React.useState<CommandDestination[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const stageDestinations = React.useMemo(
    () => (stage === 'root' ? destinations : buildAddTransactionStage(destinations)),
    [destinations, stage],
  );
  const filteredDestinations = React.useMemo(
    () => searchDestinations(query, stageDestinations),
    [stageDestinations, query],
  );

  const setSelection = React.useCallback(
    (nextIndex: number) => {
      const resultCount = filteredDestinations.length;
      setSelectedIndex(resultCount === 0 ? 0 : (nextIndex + resultCount) % resultCount);
    },
    [filteredDestinations],
  );

  const closePalette = React.useCallback(() => {
    setIsOpen(false);
    setStage('root');

    const previousFocus = previousFocusRef.current;
    window.requestAnimationFrame(() => {
      if (previousFocus?.isConnected) {
        previousFocus.focus();
      }
    });
  }, []);

  const openPalette = React.useCallback(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDestinations(getDestinations());
    setStage('root');
    setQuery('');
    setSelectedIndex(0);
    setIsOpen(true);
  }, [getDestinations]);

  const activateDestination = React.useCallback(
    (destination: CommandDestination) => {
      // The root "Add Transaction" action opens the account-picker stage instead
      // of navigating; picking an entry there (or any other destination) navigates.
      if (destination.target.type === 'add-transaction' && stage === 'root') {
        setStage('addTransaction');
        setQuery('');
        setSelectedIndex(0);
        return;
      }

      closePalette();
      onNavigate(destination.target);
    },
    [closePalette, onNavigate, stage],
  );

  React.useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      if (isCommandPaletteShortcut(event, isMacPlatform())) {
        // Never steal the shortcut where the page has already given it meaning.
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

      if (!isOpen) {
        return;
      }

      // Alt/Option+1…9 activates the nth visible result directly. Match on
      // event.code — on macOS Option+digit composes characters, so event.key is
      // unusable. (Firefox on Linux reserves Alt+digit for tab switching; arrows
      // and Enter remain the fallback there.)
      if (event.altKey && /^Digit[1-9]$/.test(event.code)) {
        consumeKeyboardEvent(event);
        const destination = filteredDestinations[Number(event.code.charAt(5)) - 1];
        if (destination) {
          activateDestination(destination);
        }
        return;
      }

      switch (event.key) {
        case 'Escape':
          consumeKeyboardEvent(event);
          // From the account-picker stage, Escape steps back before closing.
          if (stage === 'addTransaction') {
            setStage('root');
            setQuery('');
            setSelectedIndex(0);
          } else {
            closePalette();
          }
          break;
        case 'Tab':
          // Focus trap: the input is the only focus target while open; arrow keys
          // are the list-navigation model.
          consumeKeyboardEvent(event);
          break;
        case 'ArrowDown':
          consumeKeyboardEvent(event);
          setSelection(selectedIndex + 1);
          break;
        case 'ArrowUp':
          consumeKeyboardEvent(event);
          setSelection(selectedIndex - 1);
          break;
        case 'Enter': {
          consumeKeyboardEvent(event);
          const destination = filteredDestinations[selectedIndex];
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
    filteredDestinations,
    isOpen,
    openPalette,
    selectedIndex,
    setSelection,
    stage,
  ]);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }

    document.body.classList.add('tk-command-palette-open');
    return () => document.body.classList.remove('tk-command-palette-open');
  }, [isOpen]);

  React.useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  React.useEffect(() => {
    setSelection(0);
  }, [query, setSelection]);

  React.useEffect(() => {
    if (!isOpen || filteredDestinations.length === 0) {
      return;
    }

    document
      .getElementById(`tk-command-palette-option-${selectedIndex}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [filteredDestinations, isOpen, selectedIndex]);

  if (!isOpen) {
    return null;
  }

  const hasQuery = Boolean(query.trim());
  const isMac = isMacPlatform();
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
      >
        <div className="tk-command-palette__search">
          <svg className="ynab-new-icon tk-command-palette__search-icon" width="18" height="18">
            <use href="#icon_sprite_search" />
          </svg>
          <input
            ref={inputRef}
            className="tk-command-palette__input"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder={
              stage === 'addTransaction'
                ? 'Choose an account for the new transaction…'
                : 'Search pages, accounts, categories, and reports…'
            }
            aria-label="Search navigation destinations"
            aria-controls="tk-command-palette-results"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-activedescendant={
              filteredDestinations.length > 0
                ? `tk-command-palette-option-${selectedIndex}`
                : undefined
            }
            autoComplete="off"
            role="combobox"
            spellCheck={false}
          />
          <kbd className="tk-command-palette__shortcut">{shortcutLabel}</kbd>
        </div>

        <div
          id="tk-command-palette-results"
          className="tk-command-palette__results"
          role="listbox"
          aria-label="Navigation destinations"
        >
          {filteredDestinations.length === 0 ? (
            <div className="tk-command-palette__empty">No destinations found</div>
          ) : (
            filteredDestinations.map((destination, index) => {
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
                    id={`tk-command-palette-option-${index}`}
                    className={`tk-command-palette__option ${
                      selectedIndex === index ? 'is-selected' : ''
                    }`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === index}
                    onMouseEnter={() => setSelection(index)}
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
            })
          )}
        </div>

        <div className="tk-command-palette__footer" aria-hidden="true">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
