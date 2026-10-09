import type { Pipeline } from './pipelines'
import { validateCsv } from './validate-csv'
import { validateFileMetadata } from './validate-file'
import type { ValidationResult } from './validation'

/**
 * Runs every check on an uploaded file: first what the browser knows about the
 * file (type and size), then its CSV content.
 */
export async function checkUpload(
  pipeline: Pipeline,
  file: File,
): Promise<ValidationResult> {
  const fileErrors = validateFileMetadata(file)
  if (fileErrors.length > 0) {
    return { errors: fileErrors, warnings: [], rowCount: 0 }
  }
  return validateCsv(pipeline, await file.text())
}
