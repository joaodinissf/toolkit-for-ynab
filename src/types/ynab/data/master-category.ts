import { YNABSubCategory } from './sub-category';

export interface YNABMasterCategory {
  entityId: string;
  sortableIndex: number;
  subCategories: Array<YNABSubCategory>;
  isHidden: boolean;
  isHiddenMasterCategory(): boolean;
  isTombstone: boolean;
  internalName: string;
  isDebtPaymentMasterCategory(): boolean;
  isInternalMasterCategory(): boolean;
  name: string;
}
