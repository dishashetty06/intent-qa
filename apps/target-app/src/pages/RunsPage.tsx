import type { Run } from '@/api/runs'
import { DocumentTitle } from '@/components/DocumentTitle'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useRunsQuery } from '@/features/runs/queries'

export function RunsPage() {
  const runsQuery = useRunsQuery()

  return (
    <>
      <DocumentTitle title="Runs" />
      <h1 className="text-2xl font-semibold">Runs</h1>
      <p className="mt-1 text-muted-foreground">
        History of pipeline runs, newest first.
      </p>

      <div className="mt-6">
        {runsQuery.isPending && <p role="status">Loading runs…</p>}

        {runsQuery.isError && (
          <Alert variant="destructive">
            <AlertDescription>Runs could not be loaded.</AlertDescription>
          </Alert>
        )}

        {runsQuery.isSuccess &&
          (runsQuery.data.length === 0 ? (
            <p data-testid="runs-empty">No runs yet</p>
          ) : (
            <RunsTable runs={runsQuery.data} />
          ))}
      </div>
    </>
  )
}

function RunsTable({ runs }: { runs: Run[] }) {
  return (
    <Table data-testid="runs-table">
      <TableCaption className="sr-only">
        Pipeline runs, newest first
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Pipeline</TableHead>
          <TableHead scope="col">File name</TableHead>
          <TableHead scope="col">Status</TableHead>
          <TableHead scope="col" className="text-right">
            Rows
          </TableHead>
          <TableHead scope="col" className="text-right">
            Warnings
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => (
          <TableRow key={run.id} data-testid={`run-row-${run.id}`}>
            <TableCell>{run.pipelineName}</TableCell>
            <TableCell>{run.fileName}</TableCell>
            <TableCell>{run.status}</TableCell>
            <TableCell className="text-right">{run.rowCount}</TableCell>
            <TableCell className="text-right">{run.warningCount}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
