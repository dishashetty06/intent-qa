import type { ValidationIssue } from './validation'

export const MAX_FILE_SIZE_BYTES = 1024 * 1024

/**
 * Checks what can be known before reading the file. The extension is used
 * instead of the MIME type, because browsers report CSV files inconsistently
 * (Windows often reports `application/vnd.ms-excel`).
 */
export function validateFileMetadata(file: {
  name: string
  size: number
}): ValidationIssue[] {
  if (!file.name.toLowerCase().endsWith('.csv')) {
    return [{ message: 'Only .csv files are accepted' }]
  }
  if (file.size === 0) {
    return [{ message: 'The file is empty' }]
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return [{ message: 'The file is larger than 1 MB' }]
  }
  return []
}
