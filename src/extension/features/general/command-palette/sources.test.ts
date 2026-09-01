import { REPORT_TYPES } from 'toolkit/extension/features/toolkit-reports/common/constants/report-types';
import {
  collectAccountSources,
  collectCategoryGroupSources,
  collectCommandDestinations,
  collectPageSources,
  isYNABNavigationReady,
} from './sources';

// Neither collection can be built in jsdom (they instantiate YNAB classes); the
// tests that need them inject fakes.
jest.mock('toolkit/extension/utils/collections', () => ({
  Collections: {
    get accountsCollection() {
      return null;
    },
    get masterCategoriesCollection() {
      return { forEach: () => {} };
    },
  },
}));

const masterCategory = (overrides: Record<string, unknown> = {}) => ({
  entityId: 'group',
  name: 'Group',
  sortableIndex: 0,
  isTombstone: false,
  internalName: '',
  isHiddenMasterCategory: () => false,
  isInternalMasterCategory: () => false,
  isDebtPaymentMasterCategory: () => false,
  subCategories: [],
  ...overrides,
});

const fakeCollection = (items: ReturnType<typeof masterCategory>[]) => ({
  forEach: (callback: (item: any) => void) => items.forEach(callback),
});

describe('command palette model sources', () => {
  it('maps master categories and their sub-categories from the collection', () => {
    const groups = collectCategoryGroupSources(
      fakeCollection([
        masterCategory({
          entityId: 'living',
          name: 'Living',
          sortableIndex: 2,
          isHiddenMasterCategory: () => true,
          subCategories: [
            {
              entityId: 'rent',
              name: 'Rent',
              sortableIndex: 1,
              isTombstone: false,
              internalName: '',
            },
            {
              entityId: 'gone',
              name: 'Gone',
              sortableIndex: 2,
              isTombstone: true,
              internalName: '',
            },
            {
              entityId: 'sys',
              name: 'Sys',
              sortableIndex: 3,
              isTombstone: false,
              internalName: 'x',
            },
            { name: 'No id', sortableIndex: 4, isTombstone: false, internalName: '' },
          ],
        }),
        masterCategory({
          entityId: 'cc',
          name: 'Credit Card Payments',
          isInternalMasterCategory: () => true,
          isDebtPaymentMasterCategory: () => true,
        }),
      ]),
    );

    expect(groups).toEqual([
      {
        id: 'living',
        name: 'Living',
        sortOrder: 2,
        isTombstone: false,
        isHidden: true,
        isInternal: false,
        isDebtPayment: false,
        categories: [
          { id: 'rent', name: 'Rent', sortOrder: 1, isTombstone: false, isInternal: false },
          { id: 'gone', name: 'Gone', sortOrder: 2, isTombstone: true, isInternal: false },
          { id: 'sys', name: 'Sys', sortOrder: 3, isTombstone: false, isInternal: true },
        ],
      },
      {
        id: 'cc',
        name: 'Credit Card Payments',
        sortOrder: 0,
        isTombstone: false,
        isHidden: false,
        isInternal: true,
        isDebtPayment: true,
        categories: [],
      },
    ]);
  });

  it('offers toolkit reports only while the Toolkit Reports feature is enabled', () => {
    document.body.innerHTML = '';
    const toolkitReportIds = () =>
      collectCommandDestinations(document, fakeCollection([]))
        .filter(({ id }) => id.startsWith('toolkit-report:'))
        .map(({ id }) => id);

    (global as any).ynabToolKit.options.ToolkitReports = true;
    expect(toolkitReportIds()).toEqual(REPORT_TYPES.map(({ key }) => `toolkit-report:${key}`));

    (global as any).ynabToolKit.options.ToolkitReports = false;
    expect(toolkitReportIds()).toEqual([]);
  });

  it('always offers the five native Reflect tabs', () => {
    document.body.innerHTML = '';
    const names = collectCommandDestinations(document, fakeCollection([]))
      .filter(({ id }) => id.startsWith('native-report:'))
      .map(({ name }) => name);

    expect(names).toEqual([
      'Spending Breakdown',
      'Spending Trends',
      'Net Worth',
      'Income v Expense',
      'Age of Money',
    ]);
  });
});

describe('isYNABNavigationReady', () => {
  it('is false until the sidebar has rendered its primary entries', () => {
    document.body.innerHTML = '';
    expect(isYNABNavigationReady()).toBe(false);

    document.body.innerHTML = '<ul class="nav-main"></ul>';
    expect(isYNABNavigationReady()).toBe(false);

    document.body.innerHTML =
      '<ul class="nav-main"><li class="navlink navlink-budget"><a><span class="navlink-label">Budget</span></a></li></ul>';
    expect(isYNABNavigationReady()).toBe(true);
  });
});

describe('command palette DOM sources', () => {
  it('collects visible primary navigation entries including the toolkit reports link', () => {
    document.body.innerHTML = `
      <ul class="nav-main">
        <li class="navlink navlink-budget"><a><span class="navlink-label">Budget</span></a></li>
        <li class="navlink navlink-reports"><a><span class="navlink-label">Reports</span></a></li>
        <li class="navlink tk-react-reports-link"><a><span class="tk-navlink__label">Toolkit Reports</span></a></li>
      </ul>
    `;

    expect(collectPageSources()).toEqual([
      { id: 'navlink-budget', name: 'Budget', selector: '.nav-main .navlink-budget', order: 0 },
      { id: 'navlink-reports', name: 'Reports', selector: '.nav-main .navlink-reports', order: 1 },
      {
        id: 'toolkit-reports',
        name: 'Toolkit Reports',
        selector: '.nav-main .tk-react-reports-link',
        order: 2,
      },
    ]);
  });

  it('collects only visible, open account rows', () => {
    document.body.innerHTML = `
      <a class="nav-account-row" data-account-id="checking"><span class="nav-account-name">Checking</span></a>
      <div class="closed"><a class="nav-account-row" data-account-id="closed"><span class="nav-account-name">Closed</span></a></div>
      <div style="display: none"><a class="nav-account-row" data-account-id="hidden"><span class="nav-account-name">Hidden</span></a></div>
    `;

    expect(
      collectAccountSources(document, null)
        .filter(({ isClosed, isVisible }) => !isClosed && isVisible)
        .map(({ id }) => id),
    ).toEqual(['checking']);
  });

  it('lets the model layer supply accounts whose DOM rows are hidden', () => {
    document.body.innerHTML = `
      <div style="display: none">
        <a class="nav-account-row" data-account-id="checking"><span class="nav-account-name">Checking</span></a>
      </div>
    `;
    const accountsCollection = {
      getOnBudgetAccounts: () => [{ entityId: 'checking', accountName: 'Checking' }],
      getTrackingAccounts: () => [],
      getLoanAccounts: () => [],
      getClosedAccounts: () => [],
    };

    const offered = collectAccountSources(document, accountsCollection as any).filter(
      ({ isClosed, isVisible }) => !isClosed && isVisible,
    );

    expect(offered.map(({ id }) => id)).toEqual(['checking']);
  });

  it('appends open model-layer accounts missing from the sidebar DOM', () => {
    document.body.innerHTML = `
      <a class="nav-account-row" data-account-id="checking"><span class="nav-account-name">Checking</span></a>
    `;
    const accountsCollection = {
      getOnBudgetAccounts: () => [
        { entityId: 'checking', accountName: 'Checking' },
        { entityId: 'collapsed-savings', accountName: 'Savings' },
      ],
      getTrackingAccounts: () => [{ entityId: 'brokerage', accountName: 'Brokerage' }],
      getLoanAccounts: () => null,
      getClosedAccounts: () => [{ entityId: 'old-card' }],
    };

    const sources = collectAccountSources(document, accountsCollection as any);

    expect(sources.map(({ id }) => id)).toEqual(['checking', 'collapsed-savings', 'brokerage']);
    expect(sources[1]).toMatchObject({ name: 'Savings', isVisible: true });
  });
});
