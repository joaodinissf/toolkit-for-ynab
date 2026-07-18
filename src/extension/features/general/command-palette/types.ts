export type DestinationKind = 'page' | 'account' | 'category' | 'report';

export type NavigationTarget =
  | { type: 'page'; selector: string }
  | { type: 'account'; accountId: string }
  | {
      type: 'category';
      categoryId: string;
      categoryGroupId: string;
      categoryGroupName: string;
    }
  | { type: 'native-report'; routeName: string }
  | { type: 'toolkit-report'; reportKey: string };

export interface CommandDestination {
  id: string;
  kind: DestinationKind;
  name: string;
  context: string;
  target: NavigationTarget;
  searchText: string;
  order: number;
}

export interface PageSource {
  id: string;
  name: string;
  selector: string;
  order?: number;
}

export interface AccountSource {
  id: string;
  name: string;
  isClosed?: boolean;
  isVisible?: boolean;
  order?: number;
}

export interface CategorySource {
  id: string;
  name: string;
  isInternal?: boolean;
  isTombstone?: boolean;
  sortOrder?: number;
}

export interface CategoryGroupSource {
  id: string;
  name: string;
  categories: CategorySource[];
  isDebtPayment?: boolean;
  isHidden?: boolean;
  isInternal?: boolean;
  isTombstone?: boolean;
  sortOrder?: number;
}

export interface ReportSource {
  id: string;
  name: string;
  routeName?: string;
  reportKey?: string;
  order?: number;
}

export interface DestinationSources {
  pages?: PageSource[];
  accounts?: AccountSource[];
  categoryGroups?: CategoryGroupSource[];
  nativeReports?: ReportSource[];
  /** Pass an empty list when the Toolkit Reports feature is disabled. */
  toolkitReports?: ReportSource[];
}
