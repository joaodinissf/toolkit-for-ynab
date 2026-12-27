jest.mock('toolkit/extension/features/feature');
import { CompactIncomeVsExpense } from './index';
import * as ynabUtils from 'toolkit/extension/utils/ynab';

const WIDTH = '--tk-compact-income-expense-width';

function renderReport(columnCount) {
  document.body.innerHTML = `
    <div class="income-expense-table" style="width: 810%;">
      <div class="income-expense-header">
        ${'<div class="income-expense-column income-expense-column-header"></div>'.repeat(
          columnCount,
        )}
      </div>
    </div>`;
  return document.querySelector('.income-expense-table');
}

describe('CompactIncomeVsExpense', () => {
  let feature;
  let routeName;

  beforeEach(() => {
    routeName = jest
      .spyOn(ynabUtils, 'getCurrentRouteName')
      .mockReturnValue('reflect.income-expense');
    feature = new CompactIncomeVsExpense();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it.each([
    ['reflect.income-expense', true],
    ['reflect.spending-breakdown', false],
    ['reflect.net-worth', false],
    ['budget.index', false],
    [undefined, false],
  ])('shouldInvoke() on route %s is %s', (route, expected) => {
    routeName.mockReturnValue(route);
    expect(feature.shouldInvoke()).toBe(expected);
  });

  it("sizes the table by its column count and leaves YNAB's inline width alone", () => {
    const table = renderReport(6);
    feature.invoke();
    expect(table.style.getPropertyValue(WIDTH)).toBe('922px');
    expect(table.style.width).toBe('810%');
  });

  it('resizes when the report re-renders', () => {
    const table = renderReport(6);
    feature.observe(new Set(['income-expense-row']));
    expect(table.style.getPropertyValue(WIDTH)).toBe('922px');
  });

  it('does nothing when another page changes', () => {
    const table = renderReport(6);
    routeName.mockReturnValue('budget.index');
    feature.observe(new Set(['income-expense-row']));
    feature.onRouteChanged();
    expect(table.style.getPropertyValue(WIDTH)).toBe('');
  });

  it('removes its width on destroy', () => {
    const table = renderReport(6);
    feature.invoke();
    feature.destroy();
    expect(table.style.getPropertyValue(WIDTH)).toBe('');
    expect(table.style.width).toBe('810%');
  });

  it('does not throw when the report is not rendered', () => {
    expect(() => {
      feature.invoke();
      feature.destroy();
    }).not.toThrow();
  });
});
