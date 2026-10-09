import { describe, expect, it } from 'vitest'
import { MAX_FILE_SIZE_BYTES, validateFileMetadata } from './validate-file'

describe('validateFileMetadata', () => {
  it('accepts a non-empty .csv file within the size limit', () => {
    expect(validateFileMetadata({ name: 'data.csv', size: 100 })).toEqual([])
  })

  it('accepts an upper-case extension', () => {
    expect(validateFileMetadata({ name: 'DATA.CSV', size: 100 })).toEqual([])
  })

  it('accepts a file of exactly 1 MB', () => {
    expect(
      validateFileMetadata({ name: 'data.csv', size: MAX_FILE_SIZE_BYTES }),
    ).toEqual([])
  })

  it.each(['data.xlsx', 'data.txt', 'data.csv.exe', 'csv'])(
    'rejects %s as not CSV',
    (name) => {
      expect(validateFileMetadata({ name, size: 100 })).toEqual([
        { message: 'Only .csv files are accepted' },
      ])
    },
  )

  it('rejects an empty file', () => {
    expect(validateFileMetadata({ name: 'data.csv', size: 0 })).toEqual([
      { message: 'The file is empty' },
    ])
  })

  it('rejects a file larger than 1 MB', () => {
    expect(
      validateFileMetadata({ name: 'data.csv', size: MAX_FILE_SIZE_BYTES + 1 }),
    ).toEqual([{ message: 'The file is larger than 1 MB' }])
  })
})
