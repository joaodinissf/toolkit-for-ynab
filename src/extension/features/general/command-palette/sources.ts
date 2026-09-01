import { Collections } from 'toolkit/extension/utils/collections';
import { isFeatureEnabled } from 'toolkit/extension/utils/feature';
import {
  REPORT_TYPES,
  TOOLKIT_REPORTS_NAVLINK_CLASS,
} from 'toolkit/extension/features/toolkit-reports/common/constants/report-types';
import type { YNABMasterCategory } from 'toolkit/types/ynab/data/master-category';
import { buildCommandDestinations } from './destinations';
import { hasHiddenAncestor } from './dom';
import type { AccountSource, CategoryGroupSource, CommandDestination, PageSource } from './types';

const NAVIGATION_LABEL_SELECTOR = '.navlink-label, .tk-navlink__label';

interface AccountEntity {
  entityId?: string;
  accountName?: string;
}

interface AccountsCollection {
  getOnBudgetAccounts(): AccountEntity[] | null;
  getTrackingAccounts(): AccountEntity[] | null;
  getLoanAccounts(): AccountEntity[] | null;
  getClosedAccounts(): AccountEntity[] | null;
}

interface MasterCategoriesCollection {
  forEach(callback: (masterCategory: YNABMasterCategory) => void): void;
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
      ? `.nav-main .${stableClass}`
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
): AccountSource[] {
  const accounts: AccountSource[] = [];
  const seenAccountIds = new Set<string>();

  documentRef
    .querySelectorAll<HTMLElement>('.nav-account-row[data-account-id]')
    .forEach((element, index) => {
      const id = element.dataset.accountId;
      const name = element.querySelector('.nav-account-name')?.textContent?.trim();
      if (!id || !name || seenAccountIds.has(id)) {
        return;
      }

      const isClosed = Boolean(element.closest('.closed, [data-closed="true"]'));
      const isVisible = isElementVisible(element);
      // Only offered rows claim their id: a present-but-hidden row (e.g. the
      // whole sidebar CSS-collapsed) must not block the model-layer fallback
      // below from supplying a navigable entry.
      if (isVisible && !isClosed) {
        seenAccountIds.add(id);
      }
      accounts.push({ id, name, isClosed, isVisible, order: index });
    });

  // Accounts inside collapsed sidebar sections have no rendered row; append them
  // from the model layer so they stay reachable (navigation falls back to the
  // router for these).
  if (accountsCollection) {
    const closedAccountIds = new Set(
      (accountsCollection.getClosedAccounts() ?? []).map(({ entityId }) => entityId),
    );

    [
      accountsCollection.getOnBudgetAccounts() ?? [],
      accountsCollection.getTrackingAccounts() ?? [],
      accountsCollection.getLoanAccounts() ?? [],
    ]
      .flat()
      .forEach((account) => {
        const id = account?.entityId;
        const name = account?.accountName?.trim();
        if (!id || !name || closedAccountIds.has(id) || seenAccountIds.has(id)) {
          return;
        }

        seenAccountIds.add(id);
        accounts.push({ id, name, isVisible: true, order: accounts.length });
      });
  }

  return accounts;
}

export function collectCategoryGroupSources(
  masterCategoriesCollection: MasterCategoriesCollection = Collections.masterCategoriesCollection,
): CategoryGroupSource[] {
  const categoryGroups: CategoryGroupSource[] = [];

  masterCategoriesCollection.forEach((masterCategory) => {
    categoryGroups.push({
      id: masterCategory.entityId,
      name: masterCategory.name,
      sortOrder: masterCategory.sortableIndex,
      isTombstone: Boolean(masterCategory.isTombstone),
      isHidden: Boolean(masterCategory.isHiddenMasterCategory()),
      isInternal: Boolean(masterCategory.isInternalMasterCategory()),
      isDebtPayment: Boolean(masterCategory.isDebtPaymentMasterCategory()),
      categories: Array.from(masterCategory.subCategories ?? [])
        .filter((category) => Boolean(category.entityId))
        .map((category) => ({
          id: category.entityId as string,
          name: category.name,
          sortOrder: category.sortableIndex,
          isTombstone: Boolean(category.isTombstone),
          isInternal: Boolean(category.internalName),
        })),
    });
  });

  return categoryGroups;
}

export function collectCommandDestinations(
  documentRef = document,
  masterCategoriesCollection?: MasterCategoriesCollection,
): CommandDestination[] {
  return buildCommandDestinations({
    pages: collectPageSources(documentRef),
    accounts: collectAccountSources(documentRef),
    categoryGroups: collectCategoryGroupSources(masterCategoriesCollection),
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
