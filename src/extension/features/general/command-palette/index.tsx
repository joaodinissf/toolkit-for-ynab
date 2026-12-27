import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Feature } from 'toolkit/extension/features/feature';
import { CommandPaletteOverlay } from './CommandPaletteOverlay';
import { CommandPaletteNavigator } from './navigation';
import { collectCommandDestinations, isYNABNavigationReady } from './sources';

const COMMAND_PALETTE_ROOT_ID = 'tk-command-palette-root';

export class CommandPalette extends Feature {
  private reactRoot: Root | null = null;

  private container: HTMLElement | null = null;

  private navigator: CommandPaletteNavigator | null = null;

  private reportedErrors = new Set<string>();

  shouldInvoke() {
    return true;
  }

  injectCSS() {
    return require('./index.css');
  }

  invoke() {
    if (!this.reactRoot) {
      // Another instance already owns the palette (e.g. a second copy of the
      // extension is installed); two would fight over the shortcut.
      if (document.getElementById(COMMAND_PALETTE_ROOT_ID)) {
        return;
      }

      const container = document.createElement('div');
      container.id = COMMAND_PALETTE_ROOT_ID;
      document.body.append(container);
      this.container = container;
      this.reactRoot = createRoot(container);
    }
    if (!this.navigator) {
      this.navigator = new CommandPaletteNavigator();
    }

    this.reactRoot.render(
      <CommandPaletteOverlay
        getDestinations={this.getDestinations}
        isReady={isYNABNavigationReady}
        onOpen={() => this.navigator?.cancelPendingNavigation()}
        onNavigate={(target) => this.navigator?.activate(target)}
      />,
    );
  }

  destroy() {
    this.navigator?.destroy();
    this.navigator = null;
    // Unmounting runs the overlay's effect cleanups (global listener, body class).
    this.reactRoot?.unmount();
    this.reactRoot = null;
    this.container?.remove();
    this.container = null;
  }

  private getDestinations = () =>
    collectCommandDestinations(document, undefined, this.reportErrorOnce);

  // Destinations are collected on every open; one report per failure is enough.
  private reportErrorOnce = (exception: Error) => {
    if (!this.reportedErrors.has(exception.message)) {
      this.reportedErrors.add(exception.message);
      this.logError(exception);
    }
  };
}
