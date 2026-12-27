import type {
  AccountSource,
  CategoryGroupSource,
  CommandDestination,
  DestinationSources,
  PageSource,
  ReportSource,
} from './types';

function createDestination(
  destination: Omit<CommandDestination, 'searchText'> & { searchText?: string },
): CommandDestination {
  return {
    searchText: `${destination.name} ${destination.context} ${destination.kind}`,
    ...destination,
  };
}

function sourceOrder<T extends { order?: number }>(source: T, fallback: number) {
  return source.order ?? fallback;
}

function buildActions() {
  return [
    createDestination({
      id: 'action:add-transaction',
      kind: 'action',
      name: 'Add Transaction',
      context: 'Action',
      target: { type: 'add-transaction' },
      order: 0,
      searchText: 'Add Transaction new action',
    }),
  ];
}

function buildPages(pages: PageSource[]) {
  return pages.map((page, index) =>
    createDestination({
      id: `page:${page.id}`,
      kind: 'page',
      name: page.name,
      context: 'Page',
      target: { type: 'page', selector: page.selector },
      order: sourceOrder(page, index),
    }),
  );
}

function buildAccounts(accounts: AccountSource[]) {
  return accounts
    .filter(({ isClosed, isVisible = true, name }) => !isClosed && isVisible && name.trim())
    .map((account, index) =>
      createDestination({
        id: `account:${account.id}`,
        kind: 'account',
        name: account.name.trim(),
        context: 'Account',
        target: { type: 'account', accountId: account.id, isLoan: account.isLoan },
        order: sourceOrder(account, index),
      }),
    );
}

function validCategoryGroup(group: CategoryGroupSource) {
  return (
    !group.isTombstone && !group.isHidden && (!group.isInternal || Boolean(group.isDebtPayment))
  );
}

function buildCategories(categoryGroups: CategoryGroupSource[]) {
  const destinations: CommandDestination[] = [];
  const sortedGroups = [...categoryGroups].sort(
    (left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0),
  );

  const groupNameCounts = new Map<string, number>();
  sortedGroups.filter(validCategoryGroup).forEach((group, groupIndex) => {
    const categoryGroupNameIndex = groupNameCounts.get(group.name) ?? 0;
    groupNameCounts.set(group.name, categoryGroupNameIndex + 1);
    const sortedCategories = [...group.categories].sort(
      (left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0),
    );

    sortedCategories.forEach((category, categoryIndex) => {
      const isVisibleInternalCategory = group.isDebtPayment && category.isInternal;
      if (
        category.isTombstone ||
        category.isHidden ||
        (category.isInternal && !isVisibleInternalCategory) ||
        !category.name.trim()
      ) {
        return;
      }

      destinations.push(
        createDestination({
          id: `category:${category.id}`,
          kind: 'category',
          name: category.name.trim(),
          context: group.name,
          target: {
            type: 'category',
            categoryId: category.id,
            categoryGroupName: group.name,
            categoryGroupNameIndex,
          },
          order: groupIndex * 10000 + categoryIndex,
        }),
      );
    });
  });

  return destinations;
}

function buildNativeReports(reports: ReportSource[]) {
  return reports.map((report, index) =>
    createDestination({
      id: `native-report:${report.id}`,
      kind: 'report',
      name: report.name,
      context: 'Reflect ›',
      target: { type: 'reflect-tab', tabLabel: report.name },
      order: sourceOrder(report, index),
      // Parent-first so queries like "reflect net worth" match as a subsequence.
      searchText: `Reflect › ${report.name} report`,
    }),
  );
}

function buildToolkitReports(reports: ReportSource[]) {
  return reports
    .filter((report): report is ReportSource & { reportKey: string } => Boolean(report.reportKey))
    .map((report, index) =>
      createDestination({
        id: `toolkit-report:${report.id}`,
        kind: 'report',
        name: report.name,
        context: 'Toolkit Reports ›',
        target: { type: 'toolkit-report', reportKey: report.reportKey },
        order: 10000 + sourceOrder(report, index),
        // Parent-first so queries like "toolkit net worth" match as a subsequence.
        searchText: `Toolkit Reports › ${report.name} report`,
      }),
    );
}

export function buildCommandDestinations({
  pages = [],
  accounts = [],
  categoryGroups = [],
  nativeReports = [],
  toolkitReports = [],
}: DestinationSources): CommandDestination[] {
  return [
    ...buildActions(),
    ...buildPages(pages),
    ...buildAccounts(accounts),
    ...buildCategories(categoryGroups),
    ...buildNativeReports(nativeReports),
    ...buildToolkitReports(toolkitReports),
  ];
}
