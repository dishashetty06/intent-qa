import type { Issue } from './api.ts'
import { countByImpact, IMPACTS, type RunState } from './run-state.ts'

const SOURCE_LABEL: Record<Issue['source'], string> = {
  axe: 'axe-core',
  tree: 'Agent view',
}

const SOURCE_HINT: Record<Issue['source'], string> = {
  axe: 'A WCAG 2.2 A or AA rule of axe-core',
  tree: 'Found in the accessibility tree that the agent reads',
}

export function AccessibilityPanel({
  audit,
  running,
}: {
  audit: NonNullable<RunState['accessibility']>
  running: boolean
}) {
  const { issues, states } = audit
  const counts = countByImpact(issues)
  const pages = `${String(states)} page ${states === 1 ? 'state' : 'states'}`

  return (
    <section className="a11y" aria-labelledby="a11y-title">
      <header className="a11y-head">
        <h3 id="a11y-title">Accessibility</h3>
        <p>
          {issues.length === 0
            ? `No issues in ${pages}${running ? ' so far' : ''}.`
            : `${String(issues.length)} ${issues.length === 1 ? 'issue' : 'issues'} in ${pages}${running ? ' so far' : ''}.`}{' '}
          A control that is hard for the agent to find is usually hard for a
          screen reader user too.
        </p>
        <ul className="impact-counts" aria-label="Issues by impact">
          {IMPACTS.map((impact) => (
            <li key={impact} className={`impact ${impact}`}>
              {counts[impact]} {impact}
            </li>
          ))}
        </ul>
      </header>

      {issues.length > 0 && (
        <table className="issues">
          <thead>
            <tr>
              <th scope="col">Impact</th>
              <th scope="col">Found by</th>
              <th scope="col">Problem</th>
              <th scope="col">Element</th>
              <th scope="col">Pages</th>
            </tr>
          </thead>
          <tbody>
            {issues.map((issue) => (
              <tr key={`${issue.source}|${issue.rule}|${issue.element}`}>
                <td>
                  <span className={`impact ${issue.impact}`}>
                    {issue.impact}
                  </span>
                </td>
                <td title={SOURCE_HINT[issue.source]}>
                  {SOURCE_LABEL[issue.source]}
                </td>
                <td>
                  {issue.help} <code className="rule">{issue.rule}</code>
                </td>
                <td>
                  <code>{issue.element}</code>
                </td>
                <td>{issue.pages.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
