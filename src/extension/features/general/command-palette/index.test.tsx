import { act } from 'react-dom/test-utils';
import { CommandPalette } from './index';

jest.mock('toolkit/extension/ynab-toolkit', () => ({}));
jest.mock('toolkit/extension/utils/collections', () => ({
  Collections: {
    get accountsCollection() {
      throw new Error('AccountsCollection was removed');
    },
    get masterCategoriesCollection() {
      throw new Error('MasterCategoriesCollection was removed');
    },
  },
}));

describe('CommandPalette', () => {
  const instances: CommandPalette[] = [];

  function create() {
    const instance = new CommandPalette();
    instance.logError = jest.fn();
    instances.push(instance);
    return instance;
  }

  function press(key: string, init: KeyboardEventInit = {}) {
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
    });
  }

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    (window as any).ynabToolKit = { options: {} };
    document.body.innerHTML = `
      <ul class="nav-main">
        <li class="navlink-budget"><a href="#"><span class="navlink-label">Plan</span></a></li>
      </ul>
    `;
  });

  afterEach(() => {
    act(() => instances.splice(0).forEach((instance) => instance.destroy()));
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  });

  it('opens and navigates to pages even when the YNAB collections are gone', () => {
    const palette = create();
    const link = document.querySelector<HTMLElement>('.navlink-budget a')!;
    link.click = jest.fn();
    act(() => palette.invoke());

    press('k', { ctrlKey: true });
    press('ArrowDown');
    press('Enter');

    expect(link.click).toHaveBeenCalledTimes(1);
    expect(palette.logError).toHaveBeenCalledTimes(2);
  });

  it('mounts one palette when a second instance is invoked, and removes it on destroy', () => {
    const first = create();
    const second = create();
    act(() => first.invoke());
    act(() => second.invoke());

    press('k', { ctrlKey: true });
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);

    act(() => second.destroy());
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    act(() => first.destroy());
    expect(document.getElementById('tk-command-palette-root')).toBeNull();
  });
});
