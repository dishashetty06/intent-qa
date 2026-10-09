import type { Page } from '@playwright/test'
import type { LocatorStyle } from '../locator-style.ts'
import { BestPracticeAppHeader } from './best-practice/app-header.ts'
import { BestPracticeLoginPage } from './best-practice/login-page.ts'
import { BestPracticePipelinesPage } from './best-practice/pipelines-page.ts'
import { LegacyAppHeader } from './legacy/app-header.ts'
import { LegacyLoginPage } from './legacy/login-page.ts'
import { LegacyPipelinesPage } from './legacy/pipelines-page.ts'
import type { AppPages } from './types.ts'

export function createPages(page: Page, style: LocatorStyle): AppPages {
  switch (style) {
    case 'best-practice':
      return {
        login: new BestPracticeLoginPage(page),
        header: new BestPracticeAppHeader(page),
        pipelines: new BestPracticePipelinesPage(page),
      }
    case 'legacy':
      return {
        login: new LegacyLoginPage(page),
        header: new LegacyAppHeader(page),
        pipelines: new LegacyPipelinesPage(page),
      }
  }
}
