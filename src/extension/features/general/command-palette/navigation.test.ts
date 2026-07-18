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
      categoryGroupId: 'group-id',
      categoryGroupName: 'Living Costs',
    });
    jest.runAllTimers();

    expect(document.querySelector<HTMLInputElement>('#tk-categories-filter-input')?.value).toBe('');
    expect(row.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
  });

  it('expands a collapsed category group before scrolling', () => {
    document.body.innerHTML = `
      <div class="budget-table-row is-master-category">
        <button class="budget-table-cell-collapse"></button>
      </div>
      <div class="budget-table-row is-sub-category" data-entity-id="category-id" style="display: none"></div>
    `;
    const row = document.querySelector<HTMLElement>('[data-entity-id="category-id"]')!;
    row.scrollIntoView = jest.fn();
    document
      .querySelector<HTMLElement>('.budget-table-cell-collapse')!
      .addEventListener('click', () => {
        row.style.display = 'block';
      });
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteBudgetPage: () => true,
    });

    navigator.activate({
      type: 'category',
      categoryId: 'category-id',
      categoryGroupId: 'group-id',
      categoryGroupName: 'Living Costs',
    });
    jest.runAllTimers();

    expect(row.scrollIntoView).toHaveBeenCalled();
  });

  it('cancels pending category navigation when destroyed', () => {
    const navigator = new CommandPaletteNavigator({
      isCurrentRouteBudgetPage: () => true,
    });

    navigator.activate({
      type: 'category',
      categoryId: 'missing',
      categoryGroupId: 'group-id',
      categoryGroupName: 'Living Costs',
    });
    expect(jest.getTimerCount()).toBe(1);

    navigator.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('clicks the Reflect navlink and then the tab matching the label', () => {
    document.body.innerHTML = `
      <li class="navlink-reports"><a href="#"></a></li>
      <button data-report-key="net-worth">Net Worth</button>
      <button>Net Worth</button>
    `;
    const navLink = document.querySelector<HTMLElement>('.navlink-reports a')!;
    navLink.click = jest.fn();
    const toolkitTab = document.querySelector<HTMLElement>('[data-report-key]')!;
    toolkitTab.click = jest.fn();
    const reflectTab = document.querySelector<HTMLElement>('button:not([data-report-key])')!;
    reflectTab.click = jest.fn();
    const navigator = new CommandPaletteNavigator();

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Net Worth' });
    jest.runAllTimers();

    expect(navLink.click).toHaveBeenCalled();
    expect(reflectTab.click).toHaveBeenCalled();
    expect(toolkitTab.click).not.toHaveBeenCalled();
  });

  it('retries until the Reflect tab renders', () => {
    document.body.innerHTML = `<li class="navlink-reports"><a href="#"></a></li>`;
    const navigator = new CommandPaletteNavigator();

    navigator.activate({ type: 'reflect-tab', tabLabel: 'Age of Money' });
    jest.advanceTimersByTime(0);
    expect(jest.getTimerCount()).toBe(1);

    document.body.insertAdjacentHTML('beforeend', '<button>Age of Money</button>');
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
    const navigator = new CommandPaletteNavigator();

    navigator.activate({ type: 'add-transaction', accountId: 'checking' });
    jest.runAllTimers();

    expect(accountLink.click).toHaveBeenCalled();
    expect(addButton.click).toHaveBeenCalled();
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
    const navigator = new CommandPaletteNavigator();

    navigator.activate({ type: 'add-transaction' });
    jest.runAllTimers();

    expect(navLink.click).toHaveBeenCalled();
    expect(addButton.click).toHaveBeenCalled();
  });

  it('cancels pending Reflect tab polling when destroyed', () => {
    document.body.innerHTML = `<li class="navlink-reports"><a href="#"></a></li>`;
    const navigator = new CommandPaletteNavigator();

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
      categoryGroupId: 'group-id',
      categoryGroupName: 'Living Costs',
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

  it('clicks a rendered toolkit-report selector and stores the active report', () => {
    document.body.innerHTML = `
      <button data-report-key="net-worth"></button>
      <li class="tk-react-reports-link"><a href="#"></a></li>
    `;
    const reportTab = document.querySelector<HTMLElement>('[data-report-key]')!;
    reportTab.click = jest.fn();
    const navLink = document.querySelector<HTMLElement>('.tk-react-reports-link a')!;
    navLink.click = jest.fn();
    const setToolkitStorageKey = jest.fn();
    const navigator = new CommandPaletteNavigator({ setToolkitStorageKey });

    navigator.activate({ type: 'toolkit-report', reportKey: 'net-worth' });

    expect(setToolkitStorageKey).toHaveBeenCalledWith('active-report', 'net-worth');
    expect(reportTab.click).toHaveBeenCalled();
    expect(navLink.click).not.toHaveBeenCalled();
  });

  it('falls back to the toolkit reports navlink when no report tab is rendered', () => {
    document.body.innerHTML = `
      <li class="tk-react-reports-link"><a href="#"></a></li>
    `;
    const navLink = document.querySelector<HTMLElement>('.tk-react-reports-link a')!;
    navLink.click = jest.fn();
    const navigator = new CommandPaletteNavigator({
      setToolkitStorageKey: jest.fn(),
    });

    navigator.activate({ type: 'toolkit-report', reportKey: 'net-worth' });

    expect(navLink.click).toHaveBeenCalled();
  });
});
