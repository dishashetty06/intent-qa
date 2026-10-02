import { Link } from 'react-router'
import { DocumentTitle } from '@/components/DocumentTitle'

export function NotFoundPage() {
  return (
    <>
      <DocumentTitle title="Page not found" />
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-1 text-muted-foreground">
        The page you are looking for does not exist.
      </p>
      <Link
        to="/pipelines"
        data-testid="not-found-home-link"
        className="mt-4 inline-block text-sm font-medium underline underline-offset-4"
      >
        Go to Pipelines
      </Link>
    </>
  )
}
