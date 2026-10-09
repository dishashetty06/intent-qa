import type { Locator } from '@playwright/test'

// The page-object contract that both suites implement. Scenarios use only
// these methods, so the two suites run identical steps and assertions and
// differ only in how each method finds its elements.

export interface LoginPage {
  open(): Promise<void>
  heading(): Locator
  signIn(email: string, password: string): Promise<void>
  errorMessage(): Locator
}

export type Section = 'Pipelines' | 'Runs'

export interface AppHeader {
  goTo(section: Section): Promise<void>
  signedInEmail(): Locator
  signOut(): Promise<void>
}

export interface PipelinesPage {
  heading(): Locator
  /** The cell that names `column` in the pipeline's required-columns table. */
  requiredColumn(pipelineName: string, column: string): Locator
  openUpload(pipelineName: string): Promise<void>
}

export interface UploadPage {
  heading(): Locator
  /** Chooses the file and presses Upload. */
  upload(filePath: string): Promise<void>
  /** The rejection or success message shown below the form. */
  result(): Locator
  viewRuns(): Promise<void>
}

export interface WarningsDialog {
  dialog(): Locator
  /** One item per warning. */
  warnings(): Locator
  cancel(): Promise<void>
  runAnyway(): Promise<void>
}

export interface RunsPage {
  heading(): Locator
  /** One row per run, without the header row. */
  runRows(): Locator
  emptyMessage(): Locator
}

export interface AppPages {
  login: LoginPage
  header: AppHeader
  pipelines: PipelinesPage
  upload: UploadPage
  warnings: WarningsDialog
  runs: RunsPage
}
