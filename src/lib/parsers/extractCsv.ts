import Papa from 'papaparse'
import type { Table } from './tabular'

/** Parse CSV text into a table of trimmed strings. Pure; safe in workers and tests. */
export function csvToTable(text: string): Table {
  const clean = text.replace(/^﻿/, '')
  const result = Papa.parse<string[]>(clean, { skipEmptyLines: 'greedy', dynamicTyping: false })
  return (result.data as unknown[][]).map((row) => row.map((c) => (c === null || c === undefined ? '' : String(c).trim())))
}

/** Convert spreadsheet cells (strings, numbers, dates) to strings. */
export function cellsToTable(rows: unknown[][]): Table {
  return rows.map((row) =>
    row.map((c) => {
      if (c === null || c === undefined || typeof c === 'boolean') return ''
      if (c instanceof Date) {
        if (Number.isNaN(c.getTime())) return ''
        return c.toISOString().slice(0, 10)
      }
      return String(c).trim()
    }),
  )
}
