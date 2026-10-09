# Locator Inventory

This file lists every locator in the two baseline suites and what each one depends on. After the mutation experiment, it explains why each test broke or survived.

## Dependency Types

| Type      | Meaning                                                         |
| --------- | --------------------------------------------------------------- |
| role      | The ARIA role of the element, such as `button` or `alertdialog` |
| text      | Visible text or an accessible name, such as a label or a title  |
| test ID   | A `data-testid` attribute                                       |
| id        | An `id` attribute                                               |
| attribute | Another attribute, such as `type`, `href` or `role`             |
| class     | A CSS class                                                     |
| structure | The position of the element in the DOM tree                     |

## Locators

| Page object method         | Best-practice locator                                              | Depends on | Legacy locator                                          | Depends on           |
| -------------------------- | ------------------------------------------------------------------ | ---------- | ------------------------------------------------------- | -------------------- |
| `login.heading`            | `getByRole('heading', { level: 1 })`                               | role       | `main h1`                                               | structure            |
| `login.signIn` email       | `getByLabel('Email')`                                              | text       | `#login-email`                                          | id                   |
| `login.signIn` password    | `getByLabel('Password')`                                           | text       | `#login-password`                                       | id                   |
| `login.signIn` submit      | `getByRole('button', { name: 'Sign in' })`                         | role, text | `button[type="submit"]`                                 | attribute            |
| `login.errorMessage`       | `getByRole('alert')`                                               | role       | `form > div.text-destructive`                           | structure, class     |
| `header.goTo`              | `navigation 'Main'` then `link` by section name                    | role, text | `nav a[href="/runs"]`                                   | structure, attribute |
| `header.signedInEmail`     | `getByTestId('signed-in-email')`                                   | test ID    | `header span.text-muted-foreground`                     | structure, class     |
| `header.signOut`           | `getByRole('button', { name: 'Sign out' })`                        | role, text | `header button`                                         | structure            |
| `pipelines.heading`        | `getByRole('heading', { level: 1 })`                               | role       | `main h1`                                               | structure            |
| `pipelines.requiredColumn` | `listitem` with `heading` name, `table 'Required columns'`, `cell` | role, text | `//h2[text()=…]/ancestor::li//tbody/tr/td[1][text()=…]` | text, structure      |
| `pipelines.openUpload`     | `listitem` with `heading` name, `link 'Upload data'`               | role, text | `//h2[text()=…]/ancestor::li//a`                        | text, structure      |
| `upload.heading`           | `getByRole('heading', { level: 1 })`                               | role       | `main h1`                                               | structure            |
| `upload.upload` file       | `getByLabel('CSV file')`                                           | text       | `#upload-file`                                          | id                   |
| `upload.upload` submit     | `getByRole('button', { name: 'Upload', exact: true })`             | role, text | `button[type="submit"]`                                 | attribute            |
| `upload.result`            | `getByRole('alert')`                                               | role       | `form ~ div`                                            | structure            |
| `upload.viewRuns`          | `getByRole('link', { name: 'View runs' })`                         | role, text | `//a[text()="View runs"]`                               | text                 |
| `warnings.dialog`          | `getByRole('alertdialog', { name: 'Pipeline warnings' })`          | role, text | `div[role="alertdialog"]`                               | attribute            |
| `warnings.warnings`        | `list 'Warnings'` then `listitem`                                  | role, text | `div[role="alertdialog"] ul > li`                       | attribute, structure |
| `warnings.cancel`          | `button 'Cancel'` in the dialog                                    | role, text | `//button[text()="Cancel"]`                             | text                 |
| `warnings.runAnyway`       | `button 'Run anyway'` in the dialog                                | role, text | `//button[text()="Run anyway"]`                         | text                 |
| `runs.heading`             | `getByRole('heading', { level: 1 })`                               | role       | `main h1`                                               | structure            |
| `runs.runRows`             | `table` then `row` that has a `cell`                               | role       | `main table tbody tr`                                   | structure            |
| `runs.emptyMessage`        | `getByText('No runs yet')`                                         | text       | `main div.mt-6 > p`                                     | structure, class     |

## Summary

| Depends on | Best-practice locators | Legacy locators |
| ---------- | ---------------------- | --------------- |
| role       | 18                     | 0               |
| text       | 15                     | 5               |
| test ID    | 1                      | 0               |
| id         | 0                      | 3               |
| attribute  | 0                      | 5               |
| class      | 0                      | 3               |
| structure  | 0                      | 14              |

A locator can depend on more than one type, so the columns add up to more than 23.

## Predictions for the Mutation Experiment

These predictions follow from the table. The mutation experiment in step 9 tests them.

| Mutation        | Expected effect on the best-practice suite           | Expected effect on the legacy suite          |
| --------------- | ---------------------------------------------------- | -------------------------------------------- |
| Rename ids      | No effect                                            | Breaks the 3 id locators                     |
| Rename classes  | No effect                                            | Breaks the 3 class locators                  |
| Reorder the DOM | Little effect, because roles and names do not change | Breaks structure locators                    |
| Retext labels   | Breaks the locators that match the changed text      | Breaks the XPath text locators               |
| Restyle         | No effect                                            | Breaks class locators, if class names change |

The agent reads the page through the accessibility tree, as the best-practice suite does. The agent stores no locators. It finds each element again from the intent at every step, so it can still act when a name changes and the new name still fits the intent. Step 9 measures how often this happens.
