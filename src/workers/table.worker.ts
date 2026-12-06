/// <reference lib="webworker" />
// Parses CSV / XLSX off the main thread. Nothing here touches the network,
// storage or the console: data only flows back to the page via postMessage.
import readSheets from 'read-excel-file/web-worker'
import { cellsToTable, csvToTable } from '../lib/parsers/extractCsv'
import { detectHeader } from '../lib/parsers/tabular'
import { MAX_XLSX_ENTRIES, MAX_XLSX_UNCOMPRESSED, zipUncompressedSize } from '../lib/parsers/zipGuard'

type Req = { id: number; kind: 'csv' | 'xlsx'; buffer: ArrayBuffer }

self.onmessage = async (ev: MessageEvent<Req>) => {
  const { id, kind, buffer } = ev.data
  try {
    if (kind === 'csv') {
      const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength))
      const encoding = head[0] === 0xff && head[1] === 0xfe ? 'utf-16le' : head[0] === 0xfe && head[1] === 0xff ? 'utf-16be' : 'utf-8'
      const text = new TextDecoder(encoding, { fatal: false }).decode(buffer)
      ;(self as unknown as Worker).postMessage({ id, ok: true, table: csvToTable(text) })
      return
    }
    const size = zipUncompressedSize(new Uint8Array(buffer))
    if (!size) throw new Error('invalid zip')
    if (size.bytes > MAX_XLSX_UNCOMPRESSED || size.entries > MAX_XLSX_ENTRIES) {
      ;(self as unknown as Worker).postMessage({ id, ok: false, error: 'This Excel file expands to an unusually large size, so it was not opened. Please export a shorter period or use CSV.' })
      return
    }
    const sheets = await readSheets(buffer)
    // Prefer the first sheet that has a recognisable transaction header.
    let chosen = sheets[0]
    for (const s of sheets) {
      if (detectHeader(cellsToTable(s.data as unknown[][]))) {
        chosen = s
        break
      }
    }
    if (!chosen) throw new Error('The workbook has no sheets.')
    ;(self as unknown as Worker).postMessage({ id, ok: true, table: cellsToTable(chosen.data as unknown[][]) })
  } catch (e) {
    const message = e instanceof Error && /zip|xml|invalid|corrupt/i.test(e.message)
      ? 'This Excel file could not be read. It may be corrupted, password-protected, or an old .xls file.'
      : 'This file could not be read.'
    ;(self as unknown as Worker).postMessage({ id, ok: false, error: message })
  }
}
