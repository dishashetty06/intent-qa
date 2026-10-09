import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ChangeEvent, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import type { Run } from '@/api/runs'
import { useServices } from '@/api/services-context'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RUNS_QUERY_KEY } from '@/features/runs/queries'
import { checkUpload } from './check-upload'
import type { Pipeline } from './pipelines'
import type { ValidationIssue, ValidationResult } from './validation'
import { WarningsDialog } from './WarningsDialog'

type UploadState =
  | { kind: 'idle' }
  | { kind: 'rejected'; errors: ValidationIssue[] }
  | { kind: 'reviewing'; fileName: string; result: ValidationResult }
  | { kind: 'done'; run: Run }

interface CheckedFile {
  fileName: string
  result: ValidationResult
}

export function UploadForm({ pipeline }: { pipeline: Pipeline }) {
  const { runs } = useServices()
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [state, setState] = useState<UploadState>({ kind: 'idle' })
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadButtonRef = useRef<HTMLButtonElement>(null)

  const createRun = useMutation({
    mutationFn: ({ fileName, result }: CheckedFile) =>
      runs.createRun({
        pipelineId: pipeline.id,
        pipelineName: pipeline.name,
        fileName,
        status:
          result.warnings.length > 0 ? 'Succeeded with warnings' : 'Succeeded',
        rowCount: result.rowCount,
        warningCount: result.warnings.length,
      }),
    onSuccess: (run) => {
      // Put the new run into any cached history at once, so the Runs page
      // never shows a stale list first. Then refetch in the background.
      queryClient.setQueryData<Run[]>(
        RUNS_QUERY_KEY,
        (cached) => cached && [run, ...cached],
      )
      void queryClient.invalidateQueries({ queryKey: RUNS_QUERY_KEY })
      setState({ kind: 'done', run })
    },
  })

  const upload = useMutation({
    mutationFn: async (selected: File): Promise<CheckedFile> => ({
      fileName: selected.name,
      result: await checkUpload(pipeline, selected),
    }),
    onSuccess: (checked) => {
      if (checked.result.errors.length > 0) {
        setState({ kind: 'rejected', errors: checked.result.errors })
      } else if (checked.result.warnings.length > 0) {
        setState({ kind: 'reviewing', ...checked })
      } else {
        createRun.mutate(checked)
      }
    },
  })

  const isBusy = upload.isPending || createRun.isPending
  const unexpectedError = upload.error ?? createRun.error

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null)
    setFileError(null)
    setState({ kind: 'idle' })
    upload.reset()
    createRun.reset()
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) {
      setFileError('Choose a CSV file')
      fileInputRef.current?.focus()
      return
    }
    upload.mutate(file)
  }

  return (
    <div className="mt-6 grid max-w-xl gap-6">
      <form noValidate onSubmit={handleSubmit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="upload-file">CSV file</Label>
          <Input
            ref={fileInputRef}
            id="upload-file"
            name="file"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={
              fileError
                ? 'upload-file-hint upload-file-error'
                : 'upload-file-hint'
            }
            data-testid="upload-file-input"
          />
          <p id="upload-file-hint" className="text-sm text-muted-foreground">
            CSV files up to 1 MB.
          </p>
          {fileError && (
            <p id="upload-file-error" className="text-sm text-destructive">
              {fileError}
            </p>
          )}
        </div>
        <div>
          <Button
            ref={uploadButtonRef}
            type="submit"
            disabled={isBusy}
            data-testid="upload-submit"
          >
            {isBusy ? 'Uploading…' : 'Upload'}
          </Button>
        </div>
      </form>

      {unexpectedError && (
        <Alert variant="destructive">
          <AlertDescription>Upload failed. Try again.</AlertDescription>
        </Alert>
      )}

      {state.kind === 'reviewing' && (
        <WarningsDialog
          open
          fileName={state.fileName}
          warnings={state.result.warnings}
          isRunning={createRun.isPending}
          returnFocusRef={uploadButtonRef}
          onCancel={() => {
            setState({ kind: 'idle' })
          }}
          onRunAnyway={() => {
            createRun.mutate(state)
          }}
        />
      )}

      {state.kind === 'rejected' && (
        <Alert variant="destructive" data-testid="upload-errors">
          <AlertTitle>The file was rejected</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5">
              {state.errors.map((error) => (
                <li key={error.message}>{error.message}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {state.kind === 'done' && <RunResult run={state.run} />}
    </div>
  )
}

function RunResult({ run }: { run: Run }) {
  const rows = `${String(run.rowCount)} rows from ${run.fileName} were processed.`
  const warnings =
    run.warningCount > 0
      ? ` ${String(run.warningCount)} warnings were accepted.`
      : ''

  return (
    <Alert data-testid="upload-success">
      <AlertTitle>
        {run.status === 'Succeeded'
          ? 'Run succeeded'
          : 'Run succeeded with warnings'}
      </AlertTitle>
      <AlertDescription>
        <p>
          {rows}
          {warnings}
        </p>
        <Link to="/runs">View runs</Link>
      </AlertDescription>
    </Alert>
  )
}
