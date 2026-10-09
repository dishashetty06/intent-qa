import { describe, expect, it } from 'vitest'
import { createMockRunsService, type NewRun } from './runs'

const newRun: NewRun = {
  pipelineId: 'customer-import',
  pipelineName: 'Customer Import',
  fileName: 'customers-clean.csv',
  status: 'Succeeded',
  rowCount: 6,
  warningCount: 0,
}

describe('mock runs service', () => {
  it('starts with no runs', async () => {
    const service = createMockRunsService({ delayMs: 0 })

    await expect(service.listRuns()).resolves.toEqual([])
  })

  it('creates runs with sequential IDs', async () => {
    const service = createMockRunsService({ delayMs: 0 })

    await expect(service.createRun(newRun)).resolves.toEqual({
      ...newRun,
      id: 'run-1',
    })
    await expect(service.createRun(newRun)).resolves.toMatchObject({
      id: 'run-2',
    })
  })

  it('lists runs newest first', async () => {
    const service = createMockRunsService({ delayMs: 0 })
    await service.createRun({ ...newRun, fileName: 'first.csv' })
    await service.createRun({ ...newRun, fileName: 'second.csv' })

    const runs = await service.listRuns()

    expect(runs.map((run) => run.fileName)).toEqual(['second.csv', 'first.csv'])
  })

  it('does not let callers change the stored runs', async () => {
    const service = createMockRunsService({ delayMs: 0 })
    await service.createRun(newRun)

    const runs = await service.listRuns()
    runs.pop()

    await expect(service.listRuns()).resolves.toHaveLength(1)
  })

  it('keeps runs separate between service instances', async () => {
    const first = createMockRunsService({ delayMs: 0 })
    const second = createMockRunsService({ delayMs: 0 })
    await first.createRun(newRun)

    await expect(second.listRuns()).resolves.toEqual([])
  })
})
