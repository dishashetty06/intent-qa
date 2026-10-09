import { Link, useParams } from 'react-router'
import { DocumentTitle } from '@/components/DocumentTitle'
import { findPipeline } from '@/features/pipelines/pipelines'
import { UploadForm } from '@/features/pipelines/UploadForm'
import { NotFoundPage } from './NotFoundPage'

export function UploadPage() {
  const { pipelineId = '' } = useParams()
  const pipeline = findPipeline(pipelineId)

  if (!pipeline) {
    return <NotFoundPage />
  }

  const title = `Upload data to ${pipeline.name}`

  return (
    <>
      <DocumentTitle title={title} />
      <Link
        to="/pipelines"
        className="text-sm text-muted-foreground underline underline-offset-4"
      >
        Back to Pipelines
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
      <UploadForm key={pipeline.id} pipeline={pipeline} />
    </>
  )
}
