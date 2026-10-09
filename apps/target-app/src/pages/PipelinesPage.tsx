import { Link } from 'react-router'
import { DocumentTitle } from '@/components/DocumentTitle'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { PIPELINES } from '@/features/pipelines/pipelines'

export function PipelinesPage() {
  return (
    <>
      <DocumentTitle title="Pipelines" />
      <h1 className="text-2xl font-semibold">Pipelines</h1>
      <p className="mt-1 text-muted-foreground">
        Choose a pipeline to upload data into.
      </p>

      <ul className="mt-6 grid gap-6 md:grid-cols-2">
        {PIPELINES.map((pipeline) => (
          <li key={pipeline.id}>
            <Card
              className="h-full"
              data-testid={`pipeline-card-${pipeline.id}`}
            >
              <CardHeader>
                <CardTitle>
                  <h2 className="text-lg font-semibold">{pipeline.name}</h2>
                </CardTitle>
                <CardDescription>{pipeline.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <caption className="mb-2 text-left font-medium">
                    Required columns
                  </caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Column</th>
                      <th scope="col">Rule</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipeline.columns.map((column) => (
                      <tr key={column.name} className="border-t">
                        <td className="py-1.5 pr-3 font-mono text-xs">
                          {column.name}
                        </td>
                        <td className="py-1.5 text-muted-foreground">
                          {column.rule}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
              <CardFooter>
                <Button asChild>
                  <Link
                    to={`/pipelines/${pipeline.id}/upload`}
                    data-testid={`upload-link-${pipeline.id}`}
                  >
                    Upload data
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          </li>
        ))}
      </ul>
    </>
  )
}
