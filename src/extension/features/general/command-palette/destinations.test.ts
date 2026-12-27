import { buildCommandDestinations } from './destinations';

describe('buildCommandDestinations', () => {
  it('filters unavailable accounts and preserves their source order', () => {
    const destinations = buildCommandDestinations({
      accounts: [
        { id: 'checking', name: 'Checking', order: 2 },
        { id: 'closed', name: 'Old Checking', isClosed: true, order: 0 },
        { id: 'hidden', name: 'Hidden Account', isVisible: false, order: 1 },
        { id: 'savings', name: 'Savings', order: 3 },
      ],
    });

    expect(destinations.map(({ id }) => id)).toEqual([
      'action:add-transaction',
      'account:checking',
      'account:savings',
    ]);
  });

  it('filters hidden, internal, and tombstoned categories while retaining debt payments', () => {
    const destinations = buildCommandDestinations({
      categoryGroups: [
        {
          id: 'hidden',
          name: 'Hidden Categories',
          isHidden: true,
          categories: [{ id: 'hidden-category', name: 'Hidden' }],
        },
        {
          id: 'internal',
          name: 'Internal',
          isInternal: true,
          categories: [{ id: 'internal-category', name: 'Internal' }],
        },
        {
          id: 'living',
          name: 'Living Costs',
          sortOrder: 2,
          categories: [
            { id: 'tombstone', name: 'Deleted', isTombstone: true },
            { id: 'system', name: 'System', isInternal: true },
            { id: 'groceries', name: 'Groceries', sortOrder: 2 },
            { id: 'rent', name: 'Rent', sortOrder: 1 },
          ],
        },
        {
          id: 'credit-cards',
          name: 'Credit Card Payments',
          isDebtPayment: true,
          isInternal: true,
          sortOrder: 1,
          categories: [{ id: 'visa', name: 'Visa', isInternal: true }],
        },
      ],
    });

    expect(destinations.map(({ id, context }) => ({ id, context }))).toEqual([
      { id: 'action:add-transaction', context: 'Action' },
      { id: 'category:visa', context: 'Credit Card Payments' },
      { id: 'category:rent', context: 'Living Costs' },
      { id: 'category:groceries', context: 'Living Costs' },
    ]);
  });

  it('numbers same-named groups by their position among visible groups', () => {
    const destinations = buildCommandDestinations({
      categoryGroups: [
        { id: 'b3', name: 'Bills', sortOrder: 3, categories: [{ id: 'water', name: 'Water' }] },
        {
          id: 'b2',
          name: 'Bills',
          sortOrder: 2,
          isHidden: true,
          categories: [{ id: 'x', name: 'X' }],
        },
        { id: 'b1', name: 'Bills', sortOrder: 1, categories: [{ id: 'power', name: 'Power' }] },
      ],
    });

    expect(
      destinations
        .filter(({ target }) => target.type === 'category')
        .map(({ id, target }) => [id, target.type === 'category' && target.categoryGroupNameIndex]),
    ).toEqual([
      ['category:power', 0],
      ['category:water', 1],
    ]);
  });

  it('appends toolkit reports after native reports', () => {
    const sources = {
      nativeReports: [{ id: 'spending', name: 'Spending' }],
      toolkitReports: [{ id: 'forecast', name: 'Forecast', reportKey: 'forecast' }],
    };

    expect(
      buildCommandDestinations({ ...sources, toolkitReports: [] }).map(({ id }) => id),
    ).toEqual(['action:add-transaction', 'native-report:spending']);
    expect(buildCommandDestinations(sources).map(({ id }) => id)).toEqual([
      'action:add-transaction',
      'native-report:spending',
      'toolkit-report:forecast',
    ]);
  });
});
