import { DocumentTitle } from '@/components/DocumentTitle'

export function PipelinesPage() {
  return (
    <>
      <DocumentTitle title="Pipelines" />
      <h1 className="text-2xl font-semibold">Pipelines</h1>
      <p className="mt-1 text-muted-foreground">
        Choose a pipeline to upload data into.
      </p>
    </>
  )
}
