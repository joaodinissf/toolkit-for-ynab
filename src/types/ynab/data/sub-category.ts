export interface YNABSubCategory {
  entityId?: string;
  masterCategoryId?: string;
  note: string;
  sortableIndex: number;
  goalTargetAmount?: number;
  isHidden: boolean;
  isTombstone: boolean;
  internalName: string;
  name: string;
}
