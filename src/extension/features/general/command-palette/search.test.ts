import { buildCommandDestinations } from './destinations';
import { searchDestinations } from './search';

describe('searchDestinations', () => {
  const destinations = buildCommandDestinations({
    pages: [{ id: 'budget', name: 'Budget', selector: '.navlink-budget' }],
    accounts: [{ id: 'checking', name: 'Checking' }],
    categoryGroups: [
      {
        id: 'living',
        name: 'Living Costs',
        categories: [
          { id: 'rent', name: 'Rent' },
          { id: 'groceries', name: 'Groceries' },
        ],
      },
    ],
    nativeReports: [{ id: 'spending', name: 'Spending' }],
  });

  it('groups an empty query by kind using source order', () => {
    expect(searchDestinations('', destinations).map(({ id }) => id)).toEqual([
      'action:add-transaction',
      'page:budget',
      'account:checking',
      'category:rent',
      'category:groceries',
      'native-report:spending',
    ]);
  });

  it('supports fuzzy abbreviations', () => {
    expect(searchDestinations('grc', destinations)[0].id).toBe('category:groceries');
  });

  it('prefers direct name matches over contextual matches', () => {
    const results = searchDestinations('budget', [
      ...destinations,
      ...buildCommandDestinations({
        categoryGroups: [
          {
            id: 'budget-group',
            name: 'Budget',
            categories: [{ id: 'utilities', name: 'Utilities' }],
          },
        ],
      }),
    ]);

    expect(results[0].id).toBe('page:budget');
  });

  it('ranks exact, then prefix, then substring name matches regardless of source order', () => {
    const list = buildCommandDestinations({
      categoryGroups: [
        {
          id: 'g',
          name: 'Group',
          categories: [
            { id: 'substring', name: 'Parent Loan', sortOrder: 0 },
            { id: 'prefix', name: 'Rental Income', sortOrder: 1 },
            { id: 'exact', name: 'Rent', sortOrder: 2 },
          ],
        },
      ],
    });

    expect(searchDestinations('rent', list).map(({ id }) => id)).toEqual([
      'category:exact',
      'category:prefix',
      'category:substring',
    ]);
  });

  it('breaks full ties by source order', () => {
    const groups = (firstSortOrder: number, secondSortOrder: number) =>
      buildCommandDestinations({
        categoryGroups: [
          {
            id: 'first',
            name: 'Home',
            sortOrder: firstSortOrder,
            categories: [{ id: 'first-rent', name: 'Rent' }],
          },
          {
            id: 'second',
            name: 'Home',
            sortOrder: secondSortOrder,
            categories: [{ id: 'second-rent', name: 'Rent' }],
          },
        ],
      });

    // Identical name, context and kind → identical score; only order differs.
    expect(searchDestinations('rent', groups(0, 1)).map(({ id }) => id)).toEqual([
      'category:first-rent',
      'category:second-rent',
    ]);
    expect(searchDestinations('rent', groups(1, 0)).map(({ id }) => id)).toEqual([
      'category:second-rent',
      'category:first-rent',
    ]);
  });

  it('matches reports by their parent page name', () => {
    expect(searchDestinations('reflect spending', destinations)[0]?.id).toBe(
      'native-report:spending',
    );
  });

  it('returns no results for an unrelated query', () => {
    expect(searchDestinations('zzzzzz', destinations)).toEqual([]);
  });

  it('searches a realistically large category list', () => {
    const largeList = buildCommandDestinations({
      categoryGroups: [
        {
          id: 'large',
          name: 'Large Budget',
          categories: Array.from({ length: 150 }, (_, index) => ({
            id: `category-${index}`,
            name: index === 137 ? 'Special Groceries' : `Category ${index}`,
            sortOrder: index,
          })),
        },
      ],
    });

    expect(searchDestinations('spgrc', largeList)[0].id).toBe('category:category-137');
  });

  it('matches names regardless of accents', () => {
    const cafe = {
      id: 'category:cafe',
      kind: 'category' as const,
      name: 'Café & Pão',
      context: 'Living',
      target: { type: 'page' as const, selector: '' },
      searchText: 'Café & Pão Living category',
      order: 0,
    };

    expect(searchDestinations('cafe', [cafe])).toEqual([cafe]);
    expect(searchDestinations('PÃO', [cafe])).toEqual([cafe]);
    expect(
      searchDestinations('café', [{ ...cafe, name: 'Cafe', searchText: 'Cafe' }]),
    ).toHaveLength(1);
  });
});
