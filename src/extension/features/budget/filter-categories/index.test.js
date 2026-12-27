import { FilterCategories } from './index';

const mockCategories = {
  groceries: 'Groceries',
  coffee: 'Coffee Out',
  rent: 'Rent',
};

let mockAvailable = {};

jest.mock('toolkit/extension/utils/react', () => ({ componentPrepend: jest.fn() }));
jest.mock('toolkit/extension/features/feature', () => ({ Feature: class {} }));
jest.mock('../utils', () => ({
  getBudgetMonthDisplaySubCategory: (id) =>
    mockCategories[id]
      ? { displayName: mockCategories[id], available: mockAvailable[id] ?? 0 }
      : null,
}));

describe('FilterCategories', () => {
  const visibleRows = (text) => {
    new FilterCategories().applySearch(text);
    return [...document.querySelectorAll('li:not(.tk-categories-filter-hidden)')].map(
      (row) => row.id,
    );
  };

  beforeEach(() => {
    document.body.innerHTML = `
      <ul class="budget-table-container">
        <li id="food" class="is-master-category"></li>
        <li id="groceries" class="is-sub-category" data-entity-id="groceries"></li>
        <li id="coffee" class="is-sub-category" data-entity-id="coffee"></li>
        <li id="bills" class="is-master-category"></li>
        <li id="rent" class="is-sub-category" data-entity-id="rent"></li>
      </ul>`;
  });

  it.each([
    ['groceries', 'food'],
    ['coffee', 'food'],
    ['rent', 'bills'],
  ])('shows %s under its group', (category, group) => {
    expect(visibleRows(category)).toEqual([group, category]);
  });

  it('shows everything again once the text is cleared', () => {
    visibleRows('coffee');
    expect(visibleRows('')).toEqual(['food', 'groceries', 'coffee', 'bills', 'rent']);
  });

  it.each([
    ['the first category has nothing', { coffee: 5 }, ['food', 'coffee']],
    ['the last category has nothing', { groceries: 5 }, ['food', 'groceries']],
    ['a whole group has nothing', { rent: 5 }, ['bills', 'rent']],
    [
      'every category has something',
      { groceries: 5, coffee: 5, rent: 5 },
      ['food', 'groceries', 'coffee', 'bills', 'rent'],
    ],
    ['no category has anything', {}, []],
  ])('shows only the groups with a match when %s', (_, available, expected) => {
    mockAvailable = available;
    expect(visibleRows('available')).toEqual(expected);
    expect(visibleRows('-available')).toEqual(expected);
  });

  it('keeps overspent categories and their group under -available only', () => {
    mockAvailable = { rent: -5 };
    expect(visibleRows('available')).toEqual([]);
    expect(visibleRows('-available')).toEqual(['bills', 'rent']);
  });

  it('keeps the heading of a collapsed group, whose categories are not rendered', () => {
    mockAvailable = {};
    document.querySelector('#rent').remove();
    expect(visibleRows('available')).toEqual(['bills']);
  });
});
