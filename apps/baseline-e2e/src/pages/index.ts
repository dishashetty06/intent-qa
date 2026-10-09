import type { Page } from '@playwright/test'
import type { LocatorStyle } from '../locator-style.ts'
import { BestPracticeAppHeader } from './best-practice/app-header.ts'
import { BestPracticeLoginPage } from './best-practice/login-page.ts'
import { BestPracticePipelinesPage } from './best-practice/pipelines-page.ts'
import { BestPracticeRunsPage } from './best-practice/runs-page.ts'
import { BestPracticeUploadPage } from './best-practice/upload-page.ts'
import { BestPracticeWarningsDialog } from './best-practice/warnings-dialog.ts'
import { LegacyAppHeader } from './legacy/app-header.ts'
import { LegacyLoginPage } from './legacy/login-page.ts'
import { LegacyPipelinesPage } from './legacy/pipelines-page.ts'
import { LegacyRunsPage } from './legacy/runs-page.ts'
import { LegacyUploadPage } from './legacy/upload-page.ts'
import { LegacyWarningsDialog } from './legacy/warnings-dialog.ts'
import type { AppPages } from './types.ts'

export function createPages(page: Page, style: LocatorStyle): AppPages {
  switch (style) {
    case 'best-practice':
      return {
        login: new BestPracticeLoginPage(page),
        header: new BestPracticeAppHeader(page),
        pipelines: new BestPracticePipelinesPage(page),
        upload: new BestPracticeUploadPage(page),
        warnings: new BestPracticeWarningsDialog(page),
        runs: new BestPracticeRunsPage(page),
      }
    case 'legacy':
      return {
        login: new LegacyLoginPage(page),
        header: new LegacyAppHeader(page),
        pipelines: new LegacyPipelinesPage(page),
        upload: new LegacyUploadPage(page),
        warnings: new LegacyWarningsDialog(page),
        runs: new LegacyRunsPage(page),
      }
  }
}
