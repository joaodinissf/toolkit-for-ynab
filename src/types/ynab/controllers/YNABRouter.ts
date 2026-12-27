export interface YNABRouter {
  currentRouteName: string;
  transitionTo(routeName: string, ...models: unknown[]): unknown;
}
