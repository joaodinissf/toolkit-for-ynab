import { getRouter } from 'toolkit/extension/utils/ember';
import { setToolkitStorageKey } from 'toolkit/extension/utils/toolkit';
import {
  getAccountsService,
  isCurrentRouteAccountsPage,
  isCurrentRouteBudgetPage,
  isCurrentRouteReportPage,
} from 'toolkit/extension/utils/ynab';
import {
  ACTIVE_REPORT_KEY,
  REPORT_SELECTOR_ITEM_CLASS,
  REPORT_SELECTOR_TRIGGER_CLASS,
  TOOLKIT_REPORTS_NAVLINK_CLASS,
} from 'toolkit/extension/features/toolkit-reports/common/constants/report-types';
import { escapeSelectorValue, hasHiddenAncestor } from './dom';
import type { NavigationTarget } from './types';

type CategoryNavigationTarget = Extract<NavigationTarget, { type: 'category' }>;

const RETRY_DELAY = 50;
const RETRY_LIMIT = 60;
const CATEGORY_HIGHLIGHT_CLASS = 'tk-command-palette-highlighted-row';
const CATEGORY_HIGHLIGHT_DURATION = 2000;

interface NavigationDependencies {
  getRouter: typeof getRouter;
  getAccountsSelectRoute: () => string;
  getSelectedAccountId: () => string | null;
  isCurrentRouteAccountsPage: typeof isCurrentRouteAccountsPage;
  isCurrentRouteBudgetPage: typeof isCurrentRouteBudgetPage;
  isCurrentRouteReportPage: () => boolean;
  setToolkitStorageKey: typeof setToolkitStorageKey;
}

const defaultDependencies: NavigationDependencies = {
  getRouter,
  getAccountsSelectRoute: () => ynab.constants.RouteNames.AccountsSelect,
  getSelectedAccountId: () => getAccountsService()?.selectedAccountId ?? null,
  isCurrentRouteAccountsPage,
  isCurrentRouteBudgetPage,
  isCurrentRouteReportPage: () => Boolean(isCurrentRouteReportPage()),
  setToolkitStorageKey,
};

function clickNavigationElement(element: HTMLElement | null) {
  if (!element) {
    return false;
  }

  const clickable = element.matches('a, button')
    ? element
    : element.querySelector<HTMLElement>('a, button');
  (clickable ?? element).click();
  return true;
}

function clearCategoryFilter() {
  const input = document.querySelector<HTMLInputElement>('#tk-categories-filter-input');
  if (!input?.value) {
    return;
  }

  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  valueSetter?.call(input, '');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function findCategoryRow(categoryId: string) {
  const escapedId = escapeSelectorValue(categoryId);
  return document.querySelector<HTMLElement>(
    `.budget-table-row[data-entity-id="${escapedId}"], .js-budget-table-row[data-entity-id="${escapedId}"]`,
  );
}

function findContainingMasterCategory(row: HTMLElement) {
  let previousRow = row.previousElementSibling as HTMLElement | null;
  while (previousRow) {
    if (previousRow.classList.contains('is-master-category')) {
      return previousRow;
    }

    previousRow = previousRow.previousElementSibling as HTMLElement | null;
  }

  return null;
}

function findMasterCategory(target: CategoryNavigationTarget) {
  return Array.from(
    document.querySelectorAll<HTMLElement>('.budget-table-row.is-master-category'),
  ).find((masterCategory) => {
    if (masterCategory.dataset.entityId === target.categoryGroupId) {
      return true;
    }

    const nameElement = masterCategory.querySelector<HTMLElement>('.budget-table-cell-name');
    const title = nameElement?.querySelector<HTMLElement>('button[title]')?.title;
    return (
      title === target.categoryGroupName ||
      nameElement?.textContent?.trim() === target.categoryGroupName
    );
  });
}

// A collapsed group row carries both `is-collapsed` and `aria-expanded="false"`
// (verified live 2026-09-01); either one is enough.
function isMasterCategoryCollapsed(masterCategory: HTMLElement) {
  return (
    masterCategory.classList.contains('is-collapsed') ||
    masterCategory.getAttribute('aria-expanded') === 'false'
  );
}

function isCategoryFilterHidden(element: HTMLElement) {
  return Boolean(element.closest('.tk-categories-filter-hidden'));
}

// Reflect's tab buttons carry no stable classes (verified 2026-07-18), so the tab
// is found by its visible label. The toolkit's own report picker renders a button
// labelled with the active report name (e.g. "Net Worth"); it and its menu items
// carry [data-report-key], so they are excluded and can never be mis-clicked.
function findReflectTab(tabLabel: string) {
  return Array.from(document.querySelectorAll<HTMLElement>('button')).find(
    (button) =>
      button.textContent?.trim() === tabLabel &&
      !button.dataset.reportKey &&
      !button.closest('[data-report-key]') &&
      // Never click a hidden decoy (e.g. outgoing-page leftovers).
      !hasHiddenAncestor(button),
  );
}

function isElementHidden(element: HTMLElement) {
  return isCategoryFilterHidden(element) || hasHiddenAncestor(element);
}

export class CommandPaletteNavigator {
  private dependencies: NavigationDependencies;

  private categoryTimer: number | null = null;

  private pollTimer: number | null = null;

  private highlightTimer: number | null = null;

  private highlightedRow: HTMLElement | null = null;

  private expandedMasterCategories = new WeakSet<HTMLElement>();

  constructor(dependencies: Partial<NavigationDependencies> = {}) {
    this.dependencies = { ...defaultDependencies, ...dependencies };
  }

  activate(target: NavigationTarget) {
    this.cancelPendingNavigation();

    switch (target.type) {
      case 'page':
        clickNavigationElement(document.querySelector<HTMLElement>(target.selector));
        break;
      case 'account':
        this.navigateToAccount(target.accountId);
        break;
      case 'category':
        this.navigateToCategory(target);
        break;
      case 'reflect-tab':
        this.navigateToReflectTab(target.tabLabel);
        break;
      case 'toolkit-report':
        this.navigateToToolkitReport(target.reportKey);
        break;
      case 'add-transaction': {
        // Navigate to the chosen register (or All Accounts) and click YNAB's own
        // Add Transaction button; YNAB creates the row and focuses its first
        // field, and single-account registers pre-populate the account.
        const { accountId } = target;
        if (accountId) {
          this.navigateToAccount(accountId);
        } else {
          clickNavigationElement(document.querySelector<HTMLElement>('.navlink-accounts'));
        }
        // The origin register's own button would satisfy an unguarded query
        // before the transition completes, adding the transaction to the wrong
        // account — wait until the target register is the selected one.
        this.clickWhenRendered(() => {
          const onTargetRegister = accountId
            ? this.dependencies.getSelectedAccountId() === accountId
            : this.dependencies.isCurrentRouteAccountsPage() &&
              !this.dependencies.getSelectedAccountId();
          return onTargetRegister
            ? document.querySelector<HTMLElement>('button.add-transaction')
            : null;
        });
        break;
      }
    }
  }

  // The sidebar row is missing when its section is collapsed; fall back to the
  // router so those accounts stay reachable.
  private navigateToAccount(accountId: string) {
    const row = document.querySelector<HTMLElement>(
      `.nav-account-row[data-account-id="${escapeSelectorValue(accountId)}"]`,
    );
    // A CSS-hidden row (e.g. collapsed sidebar) would click as a false success;
    // treat it as absent so the router fallback below still runs.
    if (row && !hasHiddenAncestor(row) && clickNavigationElement(row)) {
      return;
    }

    // The Toolkit Reports overlay only tears down on nav clicks, never on route
    // changes — click through the Accounts navlink first so the register isn't
    // left hidden underneath it.
    if (document.querySelector(`.${TOOLKIT_REPORTS_NAVLINK_CLASS}.active`)) {
      clickNavigationElement(document.querySelector<HTMLElement>('.navlink-accounts'));
    }
    this.dependencies
      .getRouter()
      ?.transitionTo(this.dependencies.getAccountsSelectRoute(), accountId);
  }

  destroy() {
    this.cancelPendingNavigation();
    this.clearHighlight();
  }

  private navigateToToolkitReport(reportKey: string) {
    const navLink = document.querySelector<HTMLElement>(`.${TOOLKIT_REPORTS_NAVLINK_CLASS}`);
    if (!navLink) {
      // Nothing to click — don't silently change the persisted default tab.
      return;
    }

    this.dependencies.setToolkitStorageKey(ACTIVE_REPORT_KEY, reportKey);

    if (!navLink.classList.contains('active')) {
      // Mounting the reports page reads the key we just stored.
      clickNavigationElement(navLink);
      return;
    }

    // Already on the reports page: re-clicking the navlink only re-renders the
    // mounted root, which never re-reads the stored key. Drive the report picker
    // instead — open it, then click the matching item once it renders.
    const findTrigger = () =>
      document.querySelector<HTMLElement>(`.${REPORT_SELECTOR_TRIGGER_CLASS}`);
    if (findTrigger()?.dataset.reportKey === reportKey) {
      return;
    }

    const escapedKey = escapeSelectorValue(reportKey);
    this.clickWhenRendered(() => {
      const item = document.querySelector<HTMLElement>(
        `.${REPORT_SELECTOR_ITEM_CLASS}[data-report-key="${escapedKey}"]`,
      );
      if (item) {
        return item;
      }

      const trigger = findTrigger();
      if (trigger && trigger.getAttribute('aria-expanded') !== 'true') {
        trigger.click();
      }
      return null;
    });
  }

  private navigateToReflectTab(tabLabel: string) {
    // Clicking the navlink is idempotent when already on Reflect and also tears
    // down the Toolkit Reports overlay when that is what's on screen.
    clickNavigationElement(document.querySelector<HTMLElement>('.navlink-reports'));
    // Route-gated: a same-label button elsewhere (e.g. a budget category named
    // "Net Worth") must not be clicked while the transition is still in flight.
    this.clickWhenRendered(() =>
      this.dependencies.isCurrentRouteReportPage() ? findReflectTab(tabLabel) : null,
    );
  }

  // Polls for an element that renders after navigation and clicks it once found;
  // gives up quietly after the retry limit.
  private clickWhenRendered(find: () => HTMLElement | null | undefined, attempt = 0) {
    this.pollTimer = window.setTimeout(
      () => {
        this.pollTimer = null;
        const element = find();
        if (element) {
          element.click();
          return;
        }

        if (attempt < RETRY_LIMIT) {
          this.clickWhenRendered(find, attempt + 1);
        }
      },
      attempt === 0 ? 0 : RETRY_DELAY,
    );
  }

  private navigateToCategory(target: CategoryNavigationTarget) {
    this.expandedMasterCategories = new WeakSet<HTMLElement>();

    const toolkitReportsAreActive = Boolean(
      document.querySelector(`.${TOOLKIT_REPORTS_NAVLINK_CLASS}.active`),
    );
    if (!this.dependencies.isCurrentRouteBudgetPage() || toolkitReportsAreActive) {
      clickNavigationElement(document.querySelector<HTMLElement>('.navlink-budget'));
    }

    this.scheduleCategoryAttempt(target, 0);
  }

  private scheduleCategoryAttempt(target: CategoryNavigationTarget, attempt: number) {
    this.categoryTimer = window.setTimeout(
      () => {
        this.categoryTimer = null;
        this.scrollToCategory(target, attempt);
      },
      attempt === 0 ? 0 : RETRY_DELAY,
    );
  }

  private scrollToCategory(target: CategoryNavigationTarget, attempt: number) {
    clearCategoryFilter();
    const row = findCategoryRow(target.categoryId);
    if (!row) {
      const masterCategory = findMasterCategory(target);
      if (masterCategory && isMasterCategoryCollapsed(masterCategory)) {
        this.expandMasterCategoryOnce(masterCategory);
      }

      if (attempt < RETRY_LIMIT) {
        this.scheduleCategoryAttempt(target, attempt + 1);
      }
      return;
    }

    if (isElementHidden(row) && attempt < RETRY_LIMIT) {
      if (!isCategoryFilterHidden(row)) {
        const masterCategory = findContainingMasterCategory(row);
        if (masterCategory) {
          this.expandMasterCategoryOnce(masterCategory);
        }
      }

      this.scheduleCategoryAttempt(target, attempt + 1);
      return;
    }

    row.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    this.highlightRow(row);
  }

  private expandMasterCategoryOnce(masterCategory: HTMLElement) {
    if (this.expandedMasterCategories.has(masterCategory)) {
      return;
    }

    this.expandedMasterCategories.add(masterCategory);
    masterCategory.querySelector<HTMLElement>('.budget-table-cell-collapse')?.click();
  }

  private highlightRow(row: HTMLElement) {
    this.clearHighlight();
    row.classList.add(CATEGORY_HIGHLIGHT_CLASS);
    this.highlightedRow = row;
    this.highlightTimer = window.setTimeout(() => {
      this.highlightTimer = null;
      this.clearHighlight();
    }, CATEGORY_HIGHLIGHT_DURATION);
  }

  private clearHighlight() {
    if (this.highlightTimer !== null) {
      window.clearTimeout(this.highlightTimer);
      this.highlightTimer = null;
    }
    this.highlightedRow?.classList.remove(CATEGORY_HIGHLIGHT_CLASS);
    this.highlightedRow = null;
  }

  private cancelPendingNavigation() {
    if (this.categoryTimer !== null) {
      window.clearTimeout(this.categoryTimer);
      this.categoryTimer = null;
    }
    if (this.pollTimer !== null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
