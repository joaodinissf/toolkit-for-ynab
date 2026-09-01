import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Feature } from 'toolkit/extension/features/feature';
import { CommandPaletteOverlay } from './CommandPaletteOverlay';
import { CommandPaletteNavigator } from './navigation';
import { collectCommandDestinations, isYNABNavigationReady } from './sources';

const COMMAND_PALETTE_ROOT_ID = 'tk-command-palette-root';

export class CommandPalette extends Feature {
  private reactRoot: Root | null = null;

  private navigator: CommandPaletteNavigator | null = null;

  shouldInvoke() {
    return true;
  }

  injectCSS() {
    return require('./index.css');
  }

  invoke() {
    let container = document.getElementById(COMMAND_PALETTE_ROOT_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = COMMAND_PALETTE_ROOT_ID;
      document.body.append(container);
    }

    if (!this.reactRoot) {
      this.reactRoot = createRoot(container);
    }
    if (!this.navigator) {
      this.navigator = new CommandPaletteNavigator();
    }

    this.reactRoot.render(
      <CommandPaletteOverlay
        getDestinations={collectCommandDestinations}
        isReady={isYNABNavigationReady}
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
    document.getElementById(COMMAND_PALETTE_ROOT_ID)?.remove();
  }
}
