import * as emberUtils from 'toolkit/extension/utils/ember';
import { isCurrentRouteReportPage } from './ynab';

describe('isCurrentRouteReportPage', () => {
  const onRoute = (currentRouteName?: string) =>
    jest.spyOn(emberUtils, 'getRouter').mockReturnValue({ currentRouteName } as any);

  afterEach(() => jest.restoreAllMocks());

  it('recognises the Reflect routes', () => {
    onRoute('reflect.income-expense');

    expect(isCurrentRouteReportPage()).toBe(true);
    expect(isCurrentRouteReportPage('any')).toBe(true);
    expect(isCurrentRouteReportPage('income-expense')).toBe(true);
    expect(isCurrentRouteReportPage('net-worth')).toBe(false);
  });

  it.each(['budget.index', 'accounts.select', undefined])('is false on %s', (route) => {
    onRoute(route);

    expect(isCurrentRouteReportPage()).toBe(false);
  });
});
