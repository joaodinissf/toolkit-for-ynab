jest.mock('toolkit/extension/features/feature');
import { ViewZeroAsEmpty } from './index';
import * as ynabUtils from 'toolkit/extension/utils/ynab';

describe('ViewZeroAsEmpty', () => {
  let feature;
  let routeName;
  const isHidden = (id) => document.getElementById(id).classList.contains('tk-hidden');

  beforeEach(() => {
    routeName = jest
      .spyOn(ynabUtils, 'getCurrentRouteName')
      .mockReturnValue('reflect.income-expense');
    document.body.innerHTML = `
      <div class="income-expense-level2">
        <span id="zero" class="user-data currency zero"></span>
        <span id="nonzero" class="user-data currency positive"></span>
      </div>
      <div class="income-expense-totals"><span id="total" class="user-data currency zero"></span></div>`;
    feature = new ViewZeroAsEmpty();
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

  it('hides only zero category cells, and restores them on destroy', () => {
    feature.invoke();
    expect(isHidden('zero')).toBe(true);
    expect(isHidden('nonzero')).toBe(false);
    expect(isHidden('total')).toBe(false);

    feature.destroy();
    expect(isHidden('zero')).toBe(false);
  });

  it.each(['income-expense-row', 'zero'])('hides zeros again when %s changes', (className) => {
    feature.observe(new Set([className]));
    expect(isHidden('zero')).toBe(true);
  });

  it('does not touch the DOM again once zeros are hidden, so observe() cannot loop', () => {
    feature.invoke();
    const observer = new MutationObserver(() => {});
    observer.observe(document.body, { subtree: true, attributes: true, childList: true });
    feature.observe(new Set(['zero']));
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  });

  it('ignores unrelated changes and other pages', () => {
    feature.observe(new Set(['modal']));
    routeName.mockReturnValue('budget.index');
    feature.observe(new Set(['income-expense-row']));
    feature.onRouteChanged();
    expect(isHidden('zero')).toBe(false);
  });
});
