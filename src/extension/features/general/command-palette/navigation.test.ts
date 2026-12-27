import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import * as emberUtils from 'toolkit/extension/utils/ember';
import { ReportSelectorComponent } from 'toolkit/extension/features/toolkit-reports/pages/root/components/report-selector/component';
import { CommandPaletteNavigator } from './navigation';

describe('CommandPaletteNavigator', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('clears an active category filter and scrolls the category row into view', () => {
    document.body.innerHTML = `
      <input id="tk-categories-filter-input" value="groceries" />
      <div class="budget-table-row is-sub-category" data-entity-id="category-id"></div>
    `;
    const row = document.querySelector<HTMLElement>('[data-entity-id="category-id"]')!;
    row.scrollIntoView = jest.fn();
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteBudgetPage: () => true,
    });

    navigator.activate({
      type: 'category',
      categoryId: 'category-id',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    jest.runAllTimers();

    expect(document.querySelector<HTMLInputElement>('#tk-categories-filter-input')?.value).toBe('');
    expect(row.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
  });

  it('never toggles an open group while its category row is still hidden', () => {
    document.body.innerHTML = `
      <div class="budget-table-row is-master-category" aria-expanded="true">
        <div class="budget-table-cell-name">Living Costs</div>
        <button class="budget-table-cell-collapse"></button>
      </div>
      <div class="budget-table-row is-sub-category" data-entity-id="category-id" style="display: none"></div>
    `;
    const row = document.querySelector<HTMLElement>('[data-entity-id="category-id"]')!;
    row.scrollIntoView = jest.fn();
    const collapse = document.querySelector<HTMLElement>('.budget-table-cell-collapse')!;
    collapse.click = jest.fn();
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteBudgetPage: () => true,
    });

    navigator.activate({
      type: 'category',
      categoryId: 'category-id',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    jest.advanceTimersByTime(200);
    row.style.display = 'block';
    jest.runAllTimers();

    expect(collapse.click).not.toHaveBeenCalled();
    expect(row.scrollIntoView).toHaveBeenCalled();
  });

  it('cancels pending category navigation when destroyed', () => {
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteBudgetPage: () => true,
    });

    navigator.activate({
      type: 'category',
      categoryId: 'missing',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    expect(jest.getTimerCount()).toBe(1);

    navigator.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('clicks the Reflect navlink and then the tab matching the label', () => {
    document.body.innerHTML = `
      <li class="navlink-reports"><a href="#"></a></li>
      <button id="unrelated">Net Worth</button>
      <div class="reports-header"><button id="tab">Net Worth</button></div>
    `;
    const navLink = document.querySelector<HTMLElement>('.navlink-reports a')!;
    navLink.click = jest.fn();
    const unrelatedButton = document.querySelector<HTMLElement>('#unrelated')!;
    unrelatedButton.click = jest.fn();
    const reflectTab = document.querySelector<HTMLElement>('#tab')!;
    reflectTab.click = jest.fn();
    const navigator = new CommandPaletteNavigator({ isCurrentRouteReportPage: () => true });

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Net Worth' });
    jest.runAllTimers();

    expect(navLink.click).toHaveBeenCalled();
    expect(reflectTab.click).toHaveBeenCalled();
    expect(unrelatedButton.click).not.toHaveBeenCalled();
  });

  it('waits for the report route and skips hidden decoys before clicking a Reflect tab', () => {
    document.body.innerHTML = `
      <li class="navlink-reports"><a href="#"></a></li>
      <div class="reports-header" style="display: none"><button>Net Worth</button></div>
    `;
    const decoy = document.querySelector<HTMLElement>('button')!;
    decoy.click = jest.fn();
    let onReportRoute = false;
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteReportPage: () => onReportRoute,
    });

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Net Worth' });
    // Off the report route and only a hidden same-label button exists: no click,
    // still polling.
    jest.advanceTimersByTime(200);
    expect(decoy.click).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(1);

    // Route settles and the real, visible tab renders.
    onReportRoute = true;
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="reports-header"><button>Net Worth</button></div>',
    );
    const tab = document.querySelectorAll<HTMLElement>('button')[1];
    tab.click = jest.fn();
    jest.advanceTimersByTime(50);

    expect(tab.click).toHaveBeenCalled();
    expect(decoy.click).not.toHaveBeenCalled();
  });

  it('retries until the Reflect tab renders', () => {
    document.body.innerHTML = `<li class="navlink-reports"><a href="#"></a></li>`;
    const navigator = new CommandPaletteNavigator({ isCurrentRouteReportPage: () => true });

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Age of Money' });
    jest.advanceTimersByTime(0);
    expect(jest.getTimerCount()).toBe(1);

    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="reports-header"><button>Age of Money</button></div>',
    );
    const tab = document.querySelector<HTMLElement>('button:not([data-report-key])')!;
    tab.click = jest.fn();
    jest.advanceTimersByTime(50);

    expect(tab.click).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('opens a new transaction on a specific account register', () => {
    document.body.innerHTML = `
      <div class="nav-account-row" data-account-id="checking"><a href="#"></a></div>
      <button class="ghost-button add-transaction">Add Transaction</button>
    `;
    const accountLink = document.querySelector<HTMLElement>('.nav-account-row a')!;
    accountLink.click = jest.fn();
    const addButton = document.querySelector<HTMLElement>('button.add-transaction')!;
    addButton.click = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getSelectedAccountId: () => 'checking',
    });

    navigator.activate({ type: 'add-transaction', accountId: 'checking' });
    jest.runAllTimers();

    expect(accountLink.click).toHaveBeenCalled();
    expect(addButton.click).toHaveBeenCalled();
  });

  it('does not click the origin register button before the target register is selected', () => {
    document.body.innerHTML = `
      <div class="nav-account-row" data-account-id="target"><a href="#"></a></div>
      <button class="add-transaction">Add Transaction</button>
    `;
    const addButton = document.querySelector<HTMLElement>('button.add-transaction')!;
    addButton.click = jest.fn();
    const navigator = new CommandPaletteNavigator({
      // The transition never completes: the origin register stays selected.
      getSelectedAccountId: () => 'origin',
    });

    navigator.activate({ type: 'add-transaction', accountId: 'target' });
    jest.runAllTimers();

    expect(addButton.click).not.toHaveBeenCalled();
  });

  it('opens a new transaction from All Accounts when no account is chosen', () => {
    document.body.innerHTML = `
      <li class="navlink-accounts"><a href="#"></a></li>
      <button class="add-transaction">Add Transaction</button>
    `;
    const navLink = document.querySelector<HTMLElement>('.navlink-accounts a')!;
    navLink.click = jest.fn();
    const addButton = document.querySelector<HTMLElement>('button.add-transaction')!;
    addButton.click = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getSelectedAccountId: () => null,
      isCurrentRouteAccountsPage: () => true,
    });

    navigator.activate({ type: 'add-transaction' });
    jest.runAllTimers();

    expect(navLink.click).toHaveBeenCalled();
    expect(addButton.click).toHaveBeenCalled();
  });

  it('falls back to the router when the matching account row is hidden', () => {
    document.body.innerHTML = `
      <div style="display: none">
        <div class="nav-account-row" data-account-id="checking"><a href="#"></a></div>
      </div>
    `;
    const hiddenRowLink = document.querySelector<HTMLElement>('.nav-account-row a')!;
    hiddenRowLink.click = jest.fn();
    const transitionTo = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getRouter: () => ({ currentRouteName: 'budget.index', transitionTo }),
      getAccountsSelectRoute: () => 'accounts.select',
    });

    navigator.activate({ type: 'account', accountId: 'checking' });

    expect(hiddenRowLink.click).not.toHaveBeenCalled();
    expect(transitionTo).toHaveBeenCalledWith('accounts.select', 'checking');
  });

  it('tears down the Toolkit Reports overlay before router-fallback account navigation', () => {
    document.body.innerHTML = `
      <li class="tk-react-reports-link active"><a href="#"></a></li>
      <li class="navlink-accounts"><a href="#"></a></li>
    `;
    const accountsNavLink = document.querySelector<HTMLElement>('.navlink-accounts a')!;
    accountsNavLink.click = jest.fn();
    const transitionTo = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getRouter: () => ({ currentRouteName: 'budget.index', transitionTo }),
      getAccountsSelectRoute: () => 'accounts.select',
    });

    navigator.activate({ type: 'account', accountId: 'collapsed-account' });

    expect(accountsNavLink.click).toHaveBeenCalled();
    expect(transitionTo).toHaveBeenCalledWith('accounts.select', 'collapsed-account');
  });

  it('cancels pending Reflect tab polling when destroyed', () => {
    document.body.innerHTML = `<li class="navlink-reports"><a href="#"></a></li>`;
    const navigator = new CommandPaletteNavigator({ isCurrentRouteReportPage: () => true });

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Age of Money' });
    expect(jest.getTimerCount()).toBe(1);

    navigator.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('highlights the category row after scrolling and clears it after the flash', () => {
    document.body.innerHTML = `
      <div class="budget-table-row is-sub-category" data-entity-id="category-id"></div>
    `;
    const row = document.querySelector<HTMLElement>('[data-entity-id="category-id"]')!;
    row.scrollIntoView = jest.fn();
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteBudgetPage: () => true,
    });

    navigator.activate({
      type: 'category',
      categoryId: 'category-id',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    jest.advanceTimersByTime(100);

    expect(row.classList.contains('tk-command-palette-highlighted-row')).toBe(true);

    jest.runAllTimers();
    expect(row.classList.contains('tk-command-palette-highlighted-row')).toBe(false);
  });

  it('clicks a page destination by selector', () => {
    document.body.innerHTML = `
      <li class="navlink-budget"><a href="#"></a></li>
    `;
    const link = document.querySelector<HTMLElement>('.navlink-budget a')!;
    link.click = jest.fn();
    const navigator = new CommandPaletteNavigator();

    navigator.activate({ type: 'page', selector: '.navlink-budget' });

    expect(link.click).toHaveBeenCalled();
  });

  it('clicks the sidebar row for a rendered account', () => {
    document.body.innerHTML = `
      <div class="nav-account-row" data-account-id="account-1"><a href="#"></a></div>
    `;
    const link = document.querySelector<HTMLElement>('.nav-account-row a')!;
    link.click = jest.fn();
    const transitionTo = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getRouter: () => ({ currentRouteName: 'budget.index', transitionTo }),
      getAccountsSelectRoute: () => 'accounts.select',
    });

    navigator.activate({ type: 'account', accountId: 'account-1' });

    expect(link.click).toHaveBeenCalled();
    expect(transitionTo).not.toHaveBeenCalled();
  });

  it('falls back to the router for accounts without a sidebar row', () => {
    const transitionTo = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getRouter: () => ({ currentRouteName: 'budget.index', transitionTo }),
      getAccountsSelectRoute: () => 'accounts.select',
    });

    navigator.activate({ type: 'account', accountId: 'collapsed-account' });

    expect(transitionTo).toHaveBeenCalledWith('accounts.select', 'collapsed-account');
  });

  it('stores the report key and clicks the toolkit reports navlink when not on that page', () => {
    document.body.innerHTML = `
      <li class="tk-react-reports-link"><a href="#"></a></li>
    `;
    const navLink = document.querySelector<HTMLElement>('.tk-react-reports-link a')!;
    navLink.click = jest.fn();
    const setToolkitStorageKey = jest.fn();
    const navigator = new CommandPaletteNavigator({ setToolkitStorageKey });

    navigator.activate({ type: 'toolkit-report', reportKey: 'net-worth' });

    expect(setToolkitStorageKey).toHaveBeenCalledWith('active-report', 'net-worth');
    expect(navLink.click).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('switches reports through the real picker when toolkit reports is already mounted', () => {
    // Re-clicking the navlink would only re-render the mounted root, which never
    // re-reads the stored key, so the picker must be opened and the item clicked.
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = `
      <li class="tk-react-reports-link active"><a href="#"></a></li>
      <div id="picker"></div>
    `;
    const navLink = document.querySelector<HTMLElement>('.tk-react-reports-link a')!;
    navLink.click = jest.fn();
    const setActiveReportKey = jest.fn();
    const root = createRoot(document.querySelector('#picker')!);
    act(() =>
      root.render(
        React.createElement(ReportSelectorComponent, {
          activeReportKey: 'net-worth',
          setActiveReportKey,
        }),
      ),
    );
    const setToolkitStorageKey = jest.fn();
    const navigator = new CommandPaletteNavigator({ setToolkitStorageKey });

    navigator.activate({ type: 'toolkit-report', reportKey: 'balance-over-time' });
    act(() => {
      jest.advanceTimersByTime(0);
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(setToolkitStorageKey).toHaveBeenCalledWith('active-report', 'balance-over-time');
    expect(setActiveReportKey).toHaveBeenCalledTimes(1);
    expect(setActiveReportKey).toHaveBeenCalledWith('balance-over-time');
    expect(navLink.click).not.toHaveBeenCalled();
    act(() => root.unmount());
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  });

  it('does not open the picker when the mounted page already shows the requested report', () => {
    document.body.innerHTML = `
      <li class="tk-react-reports-link active"><a href="#"></a></li>
      <button class="tk-report-selector__trigger" data-report-key="net-worth" aria-expanded="false">
        Net Worth
      </button>
    `;
    const trigger = document.querySelector<HTMLElement>('.tk-report-selector__trigger')!;
    trigger.click = jest.fn();
    const navigator = new CommandPaletteNavigator({ setToolkitStorageKey: jest.fn() });

    navigator.activate({ type: 'toolkit-report', reportKey: 'net-worth' });
    jest.runAllTimers();

    expect(trigger.click).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('does not touch the stored report when the toolkit reports navlink is absent', () => {
    const setToolkitStorageKey = jest.fn();
    const navigator = new CommandPaletteNavigator({ setToolkitStorageKey });

    navigator.activate({ type: 'toolkit-report', reportKey: 'net-worth' });

    expect(setToolkitStorageKey).not.toHaveBeenCalled();
  });

  it('expands a collapsed group whose category row is not rendered yet', () => {
    // Collapsed groups do not render their category rows at all; the group row
    // carries is-collapsed / aria-expanded="false" (verified live 2026-09-01).
    document.body.innerHTML = `
      <div class="budget-table-row is-master-category is-collapsed" aria-expanded="false">
        <div class="budget-table-cell-name">Living Costs</div>
        <div class="budget-table-cell-collapse"><button class="js-budget-table-cell-collapse"></button></div>
      </div>
    `;
    const collapse = document.querySelector<HTMLElement>('.budget-table-cell-collapse')!;
    const expand = jest.fn(() => {
      const group = document.querySelector<HTMLElement>('.is-master-category')!;
      group.classList.remove('is-collapsed');
      group.setAttribute('aria-expanded', 'true');
      group.insertAdjacentHTML(
        'afterend',
        '<div class="budget-table-row is-sub-category" data-entity-id="category-id"></div>',
      );
      document.querySelector<HTMLElement>('[data-entity-id="category-id"]')!.scrollIntoView =
        scrollIntoView;
    });
    const scrollIntoView = jest.fn();
    collapse.click = expand;
    const navigator = new CommandPaletteNavigator({ isCurrentRouteBudgetPage: () => true });

    navigator.activate({
      type: 'category',
      categoryId: 'category-id',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    jest.runAllTimers();

    expect(expand).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('expands the right group when several share its name', () => {
    document.body.innerHTML = `
      <div class="budget-table-row is-master-category is-collapsed" aria-expanded="false">
        <div class="budget-table-cell-name">Bills</div>
        <div class="budget-table-cell-collapse" id="first"></div>
      </div>
      <div class="budget-table-row is-master-category is-collapsed" aria-expanded="false">
        <div class="budget-table-cell-name">Bills</div>
        <div class="budget-table-cell-collapse" id="second"></div>
      </div>
    `;
    const first = document.getElementById('first')!;
    const second = document.getElementById('second')!;
    first.click = jest.fn();
    second.click = jest.fn();
    const navigator = new CommandPaletteNavigator({ isCurrentRouteBudgetPage: () => true });

    navigator.activate({
      type: 'category',
      categoryId: 'never-renders',
      categoryGroupName: 'Bills',
      categoryGroupNameIndex: 1,
    });
    jest.runAllTimers();

    expect(first.click).not.toHaveBeenCalled();
    expect(second.click).toHaveBeenCalledTimes(1);
  });

  it('does not expand a group that is already open when its row is merely missing', () => {
    document.body.innerHTML = `
      <div class="budget-table-row is-master-category" aria-expanded="true">
        <div class="budget-table-cell-name">Living Costs</div>
        <div class="budget-table-cell-collapse"></div>
      </div>
    `;
    const collapse = document.querySelector<HTMLElement>('.budget-table-cell-collapse')!;
    collapse.click = jest.fn();
    const navigator = new CommandPaletteNavigator({ isCurrentRouteBudgetPage: () => true });

    navigator.activate({
      type: 'category',
      categoryId: 'never-renders',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    jest.runAllTimers();

    expect(collapse.click).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('gives up polling after the retry limit without clicking anything', () => {
    document.body.innerHTML = `<li class="navlink-reports"><a href="#"></a></li>`;
    const navigator = new CommandPaletteNavigator({ isCurrentRouteReportPage: () => true });

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Age of Money' });
    // 1 immediate attempt + 60 retries at 50ms.
    jest.advanceTimersByTime(60 * 50);
    expect(jest.getTimerCount()).toBe(0);

    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="reports-header"><button>Age of Money</button></div>',
    );
    const tab = document.querySelector<HTMLElement>('button')!;
    tab.click = jest.fn();
    jest.advanceTimersByTime(1000);
    expect(tab.click).not.toHaveBeenCalled();
  });

  it('cancels an in-flight poll when a new destination is activated', () => {
    document.body.innerHTML = `
      <li class="navlink-reports"><a href="#"></a></li>
      <li class="navlink-budget"><a href="#"></a></li>
    `;
    const navigator = new CommandPaletteNavigator({ isCurrentRouteReportPage: () => true });

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Age of Money' });
    expect(jest.getTimerCount()).toBe(1);

    navigator.activate({ type: 'page', selector: '.navlink-budget' });
    expect(jest.getTimerCount()).toBe(0);

    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="reports-header"><button>Age of Money</button></div>',
    );
    const tab = document.querySelector<HTMLElement>('button')!;
    tab.click = jest.fn();
    jest.runAllTimers();
    expect(tab.click).not.toHaveBeenCalled();
  });

  it.each([
    ['the account service is unavailable', undefined, ''],
    ['another account is still selected', 'origin', ''],
    ['the button is hidden', null, 'display: none'],
  ])('does not add a transaction from All Accounts when %s', (_, selected, style) => {
    document.body.innerHTML = `
      <li class="navlink-accounts"><a href="#"></a></li>
      <div style="${style}"><button class="add-transaction">Add Transaction</button></div>
    `;
    const addButton = document.querySelector<HTMLElement>('button.add-transaction')!;
    addButton.click = jest.fn();
    const navigator = new CommandPaletteNavigator({
      getSelectedAccountId: () => selected,
      isCurrentRouteAccountsPage: () => true,
    });

    navigator.activate({ type: 'add-transaction' });
    jest.runAllTimers();

    expect(addButton.click).not.toHaveBeenCalled();
  });

  it('drops a pending navigation once the user clicks elsewhere', () => {
    let selected = 'origin';
    document.body.innerHTML = `
      <div class="nav-account-row" data-account-id="target"><a href="#"></a></div>
      <button class="add-transaction">Add Transaction</button>
    `;
    const addButton = document.querySelector<HTMLElement>('button.add-transaction')!;
    addButton.click = jest.fn();
    const navigator = new CommandPaletteNavigator({ getSelectedAccountId: () => selected });

    navigator.activate({ type: 'add-transaction', accountId: 'target' });
    jest.advanceTimersByTime(100);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    selected = 'target';
    jest.runAllTimers();

    expect(addButton.click).not.toHaveBeenCalled();
  });

  it('clears the category filter only once while waiting for a row', () => {
    document.body.innerHTML = '<input id="tk-categories-filter-input" value="old" />';
    const input = document.querySelector<HTMLInputElement>('#tk-categories-filter-input')!;
    const navigator = new CommandPaletteNavigator({ isCurrentRouteBudgetPage: () => true });

    navigator.activate({
      type: 'category',
      categoryId: 'missing',
      categoryGroupName: 'Living Costs',
      categoryGroupNameIndex: 0,
    });
    jest.advanceTimersByTime(100);
    expect(input.value).toBe('');

    input.value = 'typed since';
    jest.runAllTimers();
    expect(input.value).toBe('typed since');
  });

  it("recognises Reflect by YNAB's own route name", () => {
    jest
      .spyOn(emberUtils, 'getRouter')
      .mockReturnValue({ currentRouteName: 'reflect.spending-breakdown' } as any);
    document.body.innerHTML = '<div class="reports-header"><button>Age of Money</button></div>';
    const tab = document.querySelector<HTMLElement>('button')!;
    tab.click = jest.fn();

    new CommandPaletteNavigator().activate({ type: 'reflect-tab', tabLabel: 'Age of Money' });
    jest.runAllTimers();

    expect(tab.click).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});
