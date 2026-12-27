import { Collections } from 'toolkit/extension/utils/collections';
import { isFeatureEnabled } from 'toolkit/extension/utils/feature';
import {
  REPORT_TYPES,
  TOOLKIT_REPORTS_NAVLINK_CLASS,
} from 'toolkit/extension/features/toolkit-reports/common/constants/report-types';
import type { YNABMasterCategory } from 'toolkit/types/ynab/data/master-category';
import { buildCommandDestinations } from './destinations';
import { escapeSelectorValue, hasHiddenAncestor } from './dom';
import type { AccountSource, CategoryGroupSource, CommandDestination, PageSource } from './types';

const NAVIGATION_LABEL_SELECTOR = '.navlink-label, .tk-navlink__label';

interface AccountEntity {
  entityId?: string;
  accountName?: string;
}

interface AccountsCollection {
  getCashAccounts(): AccountEntity[] | null;
  getCreditAccounts(): AccountEntity[] | null;
  getTrackingAccounts(): AccountEntity[] | null;
  getLoanAccounts(): AccountEntity[] | null;
  getClosedAccounts(): AccountEntity[] | null;
}

interface MasterCategoriesCollection {
  forEach(callback: (masterCategory: YNABMasterCategory) => void): void;
}

type ErrorReporter = (exception: Error) => void;

const reportToConsole: ErrorReporter = (exception) => console.error(exception);

// YNAB removes internals without notice. Each read is guarded on its own so one
// missing method costs only the entries that needed it, never the whole palette.
function guarded<T>(read: () => T, fallback: T, onError: ErrorReporter): T {
  try {
    return read();
  } catch (exception) {
    onError(exception instanceof Error ? exception : new Error(String(exception)));
    return fallback;
  }
}

function isElementVisible(element: HTMLElement) {
  return element.getAttribute('aria-hidden') !== 'true' && !hasHiddenAncestor(element);
}

function getPageIdentity(element: HTMLElement, index: number) {
  if (element.classList.contains(TOOLKIT_REPORTS_NAVLINK_CLASS)) {
    return {
      id: 'toolkit-reports',
      selector: `.nav-main .${TOOLKIT_REPORTS_NAVLINK_CLASS}`,
    };
  }

  const stableClass = Array.from(element.classList).find(
    (className) => className.startsWith('navlink-') && className !== 'navlink',
  );

  return {
    id: stableClass ?? `primary-${index}`,
    // nth-of-type: the index comes from a li-only NodeList, and :nth-child
    // would miscount if .nav-main ever contains non-li children.
    selector: stableClass
      ? `.nav-main .${escapeSelectorValue(stableClass)}`
      : `.nav-main > li:nth-of-type(${index + 1})`,
  };
}

// The toolkit's own readiness check (`.ember-view.is-loading`) no longer fires
// during YNAB's data load (verified live 2026-09-01): the palette can mount about
// a second before the sidebar exists. Pages, accounts and categories all come
// from the sidebar and the loaded budget, so judge readiness by the sidebar.
export function isYNABNavigationReady(documentRef = document) {
  return documentRef.querySelectorAll('.nav-main > li').length > 0;
}

export function collectPageSources(documentRef = document): PageSource[] {
  const pages: PageSource[] = [];
  const seenIds = new Set<string>();

  documentRef.querySelectorAll<HTMLElement>('.nav-main > li').forEach((element, index) => {
    if (!isElementVisible(element)) {
      return;
    }

    const name = element.querySelector(NAVIGATION_LABEL_SELECTOR)?.textContent?.trim();
    if (!name) {
      return;
    }

    const { id, selector } = getPageIdentity(element, index);
    if (seenIds.has(id)) {
      return;
    }

    seenIds.add(id);
    pages.push({ id, name, selector, order: index });
  });

  return pages;
}

export function collectAccountSources(
  documentRef = document,
  accountsCollection: AccountsCollection | null = Collections.accountsCollection,
  onError = reportToConsole,
): AccountSource[] {
  const readAccounts = (method: keyof AccountsCollection) =>
    guarded(() => accountsCollection?.[method]() ?? [], [] as AccountEntity[], onError);
  const accounts: AccountSource[] = [];
  const seenAccountIds = new Set<string>();
  // Loan registers have "Add Activity" instead of Add Transaction (verified live
  // 2026-09-26); sidebar rows carry no account type, so flag them from the model.
  const loanAccounts = readAccounts('getLoanAccounts');
  const loanAccountIds = new Set(loanAccounts.map((account) => account?.entityId));
  const closedAccountIds = new Set(
    readAccounts('getClosedAccounts').map((account) => account?.entityId),
  );

  documentRef
    .querySelectorAll<HTMLElement>('.nav-account-row[data-account-id]')
    .forEach((element, index) => {
      const id = element.dataset.accountId;
      const name = element.querySelector('.nav-account-name')?.textContent?.trim();
      if (!id || !name || seenAccountIds.has(id)) {
        return;
      }

      const isClosed =
        closedAccountIds.has(id) || Boolean(element.closest('.closed, [data-closed="true"]'));
      const isVisible = isElementVisible(element);
      // Only offered rows claim their id: a present-but-hidden row (e.g. the
      // whole sidebar CSS-collapsed) must not block the model-layer fallback
      // below from supplying a navigable entry.
      if (isVisible && !isClosed) {
        seenAccountIds.add(id);
      }
      accounts.push({
        id,
        name,
        isClosed,
        isLoan: loanAccountIds.has(id),
        isVisible,
        order: index,
      });
    });

  // Accounts inside collapsed sidebar sections have no rendered row; append them
  // from the model layer so they stay reachable (navigation falls back to the
  // router for these).
  [
    readAccounts('getCashAccounts'),
    readAccounts('getCreditAccounts'),
    readAccounts('getTrackingAccounts'),
    loanAccounts,
  ]
    .flat()
    .forEach((account) => {
      const id = account?.entityId;
      const name = account?.accountName?.trim();
      if (!id || !name || closedAccountIds.has(id) || seenAccountIds.has(id)) {
        return;
      }

      seenAccountIds.add(id);
      accounts.push({
        id,
        name,
        isLoan: loanAccountIds.has(id),
        isVisible: true,
        order: accounts.length,
      });
    });

  return accounts;
}

export function collectCategoryGroupSources(
  masterCategoriesCollection: MasterCategoriesCollection = Collections.masterCategoriesCollection,
  onError = reportToConsole,
): CategoryGroupSource[] {
  const categoryGroups: CategoryGroupSource[] = [];

  const collectGroup = (masterCategory: YNABMasterCategory) => {
    categoryGroups.push({
      id: masterCategory.entityId,
      name: masterCategory.name ?? '',
      sortOrder: masterCategory.sortableIndex,
      isTombstone: Boolean(masterCategory.isTombstone),
      // isHiddenMasterCategory() only identifies YNAB's special "Hidden Categories"
      // group; groups and categories the user hid carry isHidden (verified live
      // 2026-12-27).
      isHidden: Boolean(masterCategory.isHidden || masterCategory.isHiddenMasterCategory()),
      isInternal: Boolean(masterCategory.isInternalMasterCategory()),
      isDebtPayment: Boolean(masterCategory.isDebtPaymentMasterCategory()),
      categories: Array.from(masterCategory.subCategories ?? [])
        .filter((category) => Boolean(category.entityId))
        .map((category) => ({
          id: category.entityId as string,
          name: category.name ?? '',
          sortOrder: category.sortableIndex,
          isTombstone: Boolean(category.isTombstone),
          isHidden: Boolean(category.isHidden),
          isInternal: Boolean(category.internalName),
        })),
    });
  };
  masterCategoriesCollection.forEach((masterCategory) =>
    guarded(() => collectGroup(masterCategory), undefined, onError),
  );

  return categoryGroups;
}

export function collectCommandDestinations(
  documentRef = document,
  masterCategoriesCollection?: MasterCategoriesCollection,
  onError = reportToConsole,
): CommandDestination[] {
  const accountsCollection = guarded(() => Collections.accountsCollection, null, onError);
  return buildCommandDestinations({
    pages: guarded(() => collectPageSources(documentRef), [], onError),
    accounts: guarded(
      () => collectAccountSources(documentRef, accountsCollection, onError),
      [],
      onError,
    ),
    categoryGroups: guarded(
      () => collectCategoryGroupSources(masterCategoriesCollection, onError),
      [],
      onError,
    ),
    // The five Reflect tabs. YNAB's legacy report route constants no longer exist
    // at runtime (verified 2026-07-18), so these navigate by clicking the tab
    // whose label matches. Hardcoded English labels are safe: YNAB ships an
    // English-only UI (the old "localized YNAB" was this toolkit's own string
    // patching, removed in 2021).
    nativeReports: [
      { id: 'reflect-spending-breakdown', name: 'Spending Breakdown' },
      { id: 'reflect-spending-trends', name: 'Spending Trends' },
      { id: 'reflect-net-worth', name: 'Net Worth' },
      { id: 'reflect-income-v-expense', name: 'Income v Expense' },
      { id: 'reflect-age-of-money', name: 'Age of Money' },
    ],
    toolkitReports: isFeatureEnabled(ynabToolKit.options.ToolkitReports)
      ? REPORT_TYPES.map(({ key, name }, order) => ({ id: key, name, reportKey: key, order }))
      : [],
  });
}
