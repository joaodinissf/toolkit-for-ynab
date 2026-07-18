import { collectAccountSources, collectPageSources } from './sources';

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
