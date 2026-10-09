/**
 * The two baseline suites run the same scenarios and differ only in how their
 * page objects locate elements (see the baseline test plan, §2).
 */
export type LocatorStyle = 'best-practice' | 'legacy'

export interface LocatorStyleOptions {
  locatorStyle: LocatorStyle
}
