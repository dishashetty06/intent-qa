import { CsvError, parse } from 'csv-parse/browser/esm/sync'
import type { Pipeline } from './pipelines'
import type { ValidationIssue, ValidationResult } from './validation'

const FIRST_DATA_ROW = 2

function rejected(errors: ValidationIssue[], rowCount = 0): ValidationResult {
  return { errors, warnings: [], rowCount }
}

/**
 * Validates CSV text against a pipeline's columns (target app spec, §3).
 * Structural problems are errors; problems in individual rows are warnings.
 */
export function validateCsv(
  pipeline: Pipeline,
  text: string,
): ValidationResult {
  let rows: string[][]
  try {
    rows = parse(text, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
    })
  } catch (error) {
    if (error instanceof CsvError) {
      return rejected([
        { message: `The file is not valid CSV: ${error.message}` },
      ])
    }
    throw error
  }

  const [header, ...dataRows] = rows
  if (!header) {
    return rejected([{ message: 'The file is empty' }])
  }

  const columnNames = header.map((name) => name.trim())
  const missingColumns = pipeline.columns.filter(
    (column) => !columnNames.includes(column.name),
  )
  if (missingColumns.length > 0) {
    return rejected(
      missingColumns.map((column) => ({
        message: `Missing required column "${column.name}"`,
        column: column.name,
      })),
      dataRows.length,
    )
  }
  if (dataRows.length === 0) {
    return rejected([{ message: 'The file has no data rows' }])
  }

  const warnings: ValidationIssue[] = []
  const firstRowById = new Map<string, number>()

  dataRows.forEach((cells, index) => {
    const row = index + FIRST_DATA_ROW

    if (cells.length !== columnNames.length) {
      warnings.push({
        row,
        message: `Expected ${String(columnNames.length)} values but found ${String(cells.length)}`,
      })
    }

    for (const column of pipeline.columns) {
      const value = (cells[columnNames.indexOf(column.name)] ?? '').trim()
      if (value === '') {
        warnings.push({
          row,
          column: column.name,
          message: `Empty value in "${column.name}"`,
        })
        continue
      }

      const problem = column.check?.(value)
      if (problem) {
        warnings.push({ row, column: column.name, message: problem })
      }

      if (column.name === pipeline.idColumn) {
        const firstRow = firstRowById.get(value)
        if (firstRow === undefined) {
          firstRowById.set(value, row)
        } else {
          warnings.push({
            row,
            column: column.name,
            message: `Duplicate ${column.name} "${value}" (first in row ${String(firstRow)})`,
          })
        }
      }
    }
  })

  return { errors: [], warnings, rowCount: dataRows.length }
}
