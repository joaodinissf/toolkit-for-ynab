import { Feature } from 'toolkit/extension/features/feature';
import { getCurrentRouteName } from 'toolkit/extension/utils/ynab';

export class ViewZeroAsEmpty extends Feature {
  shouldInvoke() {
    return !!getCurrentRouteName()?.includes('reflect.income-expense');
  }

  destroy() {
    $('.income-expense-level2 .user-data.zero').removeClass('tk-hidden');
  }

  invoke() {
    // Skip cells already hidden: re-adding the class could trigger observe() again, forever.
    $('.income-expense-level2 .user-data.zero:not(.tk-hidden)').addClass('tk-hidden');
  }

  observe(changedNodes) {
    if (!this.shouldInvoke()) return;

    // Changing the report's filters re-renders the cells without a route change.
    if (changedNodes.has('income-expense-row') || changedNodes.has('zero')) {
      this.invoke();
    }
  }

  onRouteChanged() {
    if (!this.shouldInvoke()) return;

    this.invoke();
  }
}
