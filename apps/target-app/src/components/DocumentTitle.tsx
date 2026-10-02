const APP_NAME = 'Pipeline Console'

/**
 * Sets the browser tab title for the current page. React 19 hoists `<title>`
 * into `<head>` wherever it is rendered.
 */
export function DocumentTitle({ title }: { title: string }) {
  return <title>{`${title} · ${APP_NAME}`}</title>
}
