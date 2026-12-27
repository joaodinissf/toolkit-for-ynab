import { Feature } from 'toolkit/extension/features/feature';
import { getCurrentRouteName } from 'toolkit/extension/utils/ynab';

const TABLE_WIDTH_PROPERTY = '--tk-compact-income-expense-width';
const FIRST_COLUMN_WIDTH = 200;
const NUMBER_COLUMN_WIDTH = 115;
const TABLE_PADDING = 32;

export class CompactIncomeVsExpense extends Feature {
  injectCSS() {
    return require('./index.css');
  }

  shouldInvoke() {
    return !!getCurrentRouteName()?.includes('reflect.income-expense');
  }

  destroy() {
    document.querySelector('.income-expense-table')?.style.removeProperty(TABLE_WIDTH_PROPERTY);
  }

  invoke() {
    const columnCount = document.querySelectorAll(
      '.income-expense-column.income-expense-column-header',
    ).length;
    const tableWidth = columnCount * NUMBER_COLUMN_WIDTH + FIRST_COLUMN_WIDTH + TABLE_PADDING;

    // YNAB sets its own inline `width` on the table and only rewrites it when the number of
    // months changes, so pass ours to index.css rather than overwriting theirs.
    document
      .querySelector('.income-expense-table')
      ?.style.setProperty(TABLE_WIDTH_PROPERTY, `${tableWidth}px`);
  }

  observe(changedNodes) {
    if (!this.shouldInvoke()) return;

    if (
      changedNodes.has('income-expense-row') ||
      changedNodes.has('income-expense-column income-expense-number') ||
      changedNodes.has('income-expense-header')
    ) {
      this.invoke();
    }
  }

  onRouteChanged() {
    if (this.shouldInvoke()) {
      this.invoke();
    }
  }
}
