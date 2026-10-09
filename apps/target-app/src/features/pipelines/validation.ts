export interface ValidationIssue {
  message: string
  /** Row as a user counts it: the header is row 1, blank lines are skipped. */
  row?: number
  column?: string
}

export interface ValidationResult {
  /** Problems that reject the upload. */
  errors: ValidationIssue[]
  /** Problems the user can accept with "Run anyway". */
  warnings: ValidationIssue[]
  /** Number of data rows, not counting the header. */
  rowCount: number
}
