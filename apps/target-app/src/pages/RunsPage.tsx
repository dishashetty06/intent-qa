import { DocumentTitle } from '@/components/DocumentTitle'

export function RunsPage() {
  return (
    <>
      <DocumentTitle title="Runs" />
      <h1 className="text-2xl font-semibold">Runs</h1>
      <p className="mt-1 text-muted-foreground">
        History of pipeline runs, newest first.
      </p>
    </>
  )
}
