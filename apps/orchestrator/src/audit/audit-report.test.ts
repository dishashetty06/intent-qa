import { describe, expect, it } from 'vitest'
import {
  auditMarkdown,
  countByImpact,
  summarizeIssues,
  type AuditedState,
} from './audit-report.ts'
import type { Issue } from './page-audit.ts'

const UNNAMED_BUTTON: Issue = {
  source: 'tree',
  rule: 'unnamed-control',
  impact: 'serious',
  help: 'Controls must have an accessible name',
  element: 'button',
}

const MISSING_LABEL: Issue = {
  source: 'axe',
  rule: 'label',
  impact: 'critical',
  help: 'Form elements must have labels',
  element: '#email',
}

const SAME_LINKS: Issue = {
  source: 'tree',
  rule: 'ambiguous-name',
  impact: 'moderate',
  help: 'Controls with the same role should have different names',
  element: 'link "Upload data" (2 on the page)',
}

const STATES: AuditedState[] = [
  {
    label: 'before step 1',
    url: 'http://localhost:5181/login',
    issues: [UNNAMED_BUTTON, MISSING_LABEL],
  },
  {
    label: 'before step 2',
    url: 'http://localhost:5181/login',
    issues: [UNNAMED_BUTTON, MISSING_LABEL],
  },
  {
    label: 'before step 3',
    url: 'http://localhost:5181/pipelines',
    issues: [UNNAMED_BUTTON, SAME_LINKS],
  },
]

describe('summarizeIssues', () => {
  it('counts the same issue once and lists its pages', () => {
    expect(summarizeIssues(STATES)).toEqual([
      { ...MISSING_LABEL, pages: ['/login'] },
      { ...UNNAMED_BUTTON, pages: ['/login', '/pipelines'] },
      { ...SAME_LINKS, pages: ['/pipelines'] },
    ])
  })

  it('returns nothing when no state has issues', () => {
    expect(
      summarizeIssues([{ label: 'start', url: 'about:blank', issues: [] }]),
    ).toEqual([])
  })
})

describe('countByImpact', () => {
  it('counts issues by source and impact', () => {
    const counts = countByImpact(summarizeIssues(STATES))

    expect(counts.axe).toEqual({
      critical: 1,
      serious: 0,
      moderate: 0,
      minor: 0,
    })
    expect(counts.tree).toEqual({
      critical: 0,
      serious: 1,
      moderate: 1,
      minor: 0,
    })
  })
})

describe('auditMarkdown', () => {
  it('writes the counts and one row for each issue', () => {
    const markdown = auditMarkdown(STATES, 'http://localhost:5181')

    expect(markdown).toContain('It checked 3 page states')
    expect(markdown).toContain('| axe | 1 | 0 | 0 | 0 |')
    expect(markdown).toContain('| tree | 0 | 1 | 1 | 0 |')
    expect(markdown).toContain(
      '| serious | tree | unnamed-control | `button` | Controls must have an accessible name | /login, /pipelines |',
    )
  })

  it('lists the replays that stopped early', () => {
    const markdown = auditMarkdown(STATES, 'http://localhost:5181', [
      'S1: Step 1 failed: fill textbox "Email".',
    ])

    expect(markdown).toContain('- S1: Step 1 failed: fill textbox "Email".')
  })

  it('says so when there are no issues', () => {
    expect(auditMarkdown([], 'http://localhost:5181')).toContain(
      'No issues found.',
    )
  })
})
