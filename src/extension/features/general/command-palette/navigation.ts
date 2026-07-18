import { getRouter } from 'toolkit/extension/utils/ember';
import { setToolkitStorageKey } from 'toolkit/extension/utils/toolkit';
import { isCurrentRouteBudgetPage } from 'toolkit/extension/utils/ynab';
import {
  ACTIVE_REPORT_KEY,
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
  isCurrentRouteBudgetPage: typeof isCurrentRouteBudgetPage;
  setToolkitStorageKey: typeof setToolkitStorageKey;
}

const defaultDependencies: NavigationDependencies = {
  getRouter,
  getAccountsSelectRoute: () => ynab.constants.RouteNames.AccountsSelect,
  isCurrentRouteBudgetPage,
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

function isMasterCategoryCollapsed(masterCategory: HTMLElement) {
  const collapseButton = masterCategory.querySelector<HTMLElement>('.budget-table-cell-collapse');
  const iconReference = collapseButton?.querySelector('use')?.getAttribute('href');
  return (
    masterCategory.classList.contains('is-collapsed') ||
    masterCategory.classList.contains('collapsed') ||
    masterCategory.getAttribute('aria-expanded') === 'false' ||
    collapseButton?.getAttribute('aria-expanded') === 'false' ||
    Boolean(iconReference?.includes('caret_right'))
  );
}

function isCategoryFilterHidden(element: HTMLElement) {
  return Boolean(element.closest('.tk-categories-filter-hidden'));
}

// Reflect's tab buttons carry no stable classes (verified 2026-07-18), so the tab
// is found by its visible label. Toolkit-report tabs are excluded via
// [data-report-key] so an identically-named toolkit tab can never be mis-clicked.
function findReflectTab(tabLabel: string) {
  return Array.from(document.querySelectorAll<HTMLElement>('button')).find(
    (button) =>
      !button.dataset.reportKey &&
      !button.closest('[data-report-key]') &&
      button.textContent?.trim() === tabLabel,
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
      case 'add-transaction':
        // Navigate to the chosen register (or All Accounts) and click YNAB's own
        // Add Transaction button; YNAB creates the row and focuses its first
        // field, and single-account registers pre-populate the account.
        if (target.accountId) {
          this.navigateToAccount(target.accountId);
        } else {
          clickNavigationElement(document.querySelector<HTMLElement>('.navlink-accounts'));
        }
        this.clickWhenRendered(() => document.querySelector<HTMLElement>('button.add-transaction'));
        break;
    }
  }

  // The sidebar row is missing when its section is collapsed; fall back to the
  // router so those accounts stay reachable.
  private navigateToAccount(accountId: string) {
    const row = document.querySelector<HTMLElement>(
      `.nav-account-row[data-account-id="${escapeSelectorValue(accountId)}"]`,
    );
    if (!clickNavigationElement(row)) {
      this.dependencies
        .getRouter()
        ?.transitionTo(this.dependencies.getAccountsSelectRoute(), accountId);
    }
  }

  destroy() {
    this.cancelPendingNavigation();
    this.clearHighlight();
  }

  private navigateToToolkitReport(reportKey: string) {
    this.dependencies.setToolkitStorageKey(ACTIVE_REPORT_KEY, reportKey);

    const renderedReport = document.querySelector<HTMLElement>(
      `[data-report-key="${escapeSelectorValue(reportKey)}"]`,
    );
    if (renderedReport) {
      renderedReport.click();
      return;
    }

    clickNavigationElement(
      document.querySelector<HTMLElement>(`.${TOOLKIT_REPORTS_NAVLINK_CLASS}`),
    );
  }

  private navigateToReflectTab(tabLabel: string) {
    // Clicking the navlink is idempotent when already on Reflect and also tears
    // down the Toolkit Reports overlay when that is what's on screen.
    clickNavigationElement(document.querySelector<HTMLElement>('.navlink-reports'));
    this.clickWhenRendered(() => findReflectTab(tabLabel));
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
