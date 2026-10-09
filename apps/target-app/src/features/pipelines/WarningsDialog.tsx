import type { MouseEvent, RefObject } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { ValidationIssue } from './validation'

interface WarningsDialogProps {
  open: boolean
  fileName: string
  warnings: ValidationIssue[]
  isRunning: boolean
  /** Receives focus when the dialog closes (AC-4.4). */
  returnFocusRef: RefObject<HTMLButtonElement | null>
  onCancel: () => void
  onRunAnyway: () => void
}

function describeWarning({ row, message }: ValidationIssue): string {
  return row === undefined ? message : `Row ${String(row)}: ${message}`
}

/**
 * "Pipeline warnings" modal (US-4). Radix traps focus, closes on Escape
 * (treated as Cancel) and focuses Cancel when it opens.
 */
export function WarningsDialog({
  open,
  fileName,
  warnings,
  isRunning,
  returnFocusRef,
  onCancel,
  onRunAnyway,
}: WarningsDialogProps) {
  function handleRunAnyway(event: MouseEvent<HTMLButtonElement>) {
    // Keep the dialog open until the run exists; the parent closes it then.
    event.preventDefault()
    onRunAnyway()
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onCancel()
        }
      }}
    >
      <AlertDialogContent
        data-testid="warnings-dialog"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusRef.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Pipeline warnings</AlertDialogTitle>
          <AlertDialogDescription>
            {fileName} has {String(warnings.length)} warnings. Review them
            before you run the pipeline.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <ul
          aria-label="Warnings"
          data-testid="warnings-list"
          className="max-h-64 list-disc overflow-y-auto pl-5 text-sm"
        >
          {warnings.map((warning, index) => (
            <li key={index}>{describeWarning(warning)}</li>
          ))}
        </ul>

        <AlertDialogFooter>
          <AlertDialogCancel data-testid="warnings-cancel">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleRunAnyway}
            disabled={isRunning}
            data-testid="warnings-run-anyway"
          >
            {isRunning ? 'Running…' : 'Run anyway'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
