import { mapHeaderRow, normaliseHeader, type Table } from './tabular'

/** A positioned text fragment from a PDF page (pdf.js TextItem, reduced). */
export interface TextFrag {
  str: string
  x: number
  y: number
  width: number
  page: number
}

interface Line {
  page: number
  y: number
  cells: { text: string; x0: number; x1: number }[]
}

/** Group fragments into visual lines, then merge fragments that touch into cells. */
export function groupLines(frags: TextFrag[], yTolerance = 2.5, gap = 4): Line[] {
  const byPage = new Map<number, TextFrag[]>()
  for (const f of frags) {
    if (!f.str.trim()) continue
    const list = byPage.get(f.page) ?? []
    list.push(f)
    byPage.set(f.page, list)
  }
  const lines: Line[] = []
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    const items = byPage.get(page)!.sort((a, b) => b.y - a.y || a.x - b.x)
    const pageLines: { y: number; items: TextFrag[] }[] = []
    for (const it of items) {
      const line = pageLines.find((l) => Math.abs(l.y - it.y) <= yTolerance)
      if (line) line.items.push(it)
      else pageLines.push({ y: it.y, items: [it] })
    }
    pageLines.sort((a, b) => b.y - a.y)
    for (const l of pageLines) {
      l.items.sort((a, b) => a.x - b.x)
      const cells: Line['cells'] = []
      for (const it of l.items) {
        const last = cells[cells.length - 1]
        const x1 = it.x + it.width
        if (last && it.x - last.x1 <= gap) {
          last.text += (it.x - last.x1 > 0.8 ? ' ' : '') + it.str
          last.x1 = Math.max(last.x1, x1)
        } else {
          cells.push({ text: it.str, x0: it.x, x1 })
        }
      }
      lines.push({ page, y: l.y, cells: cells.map((c) => ({ ...c, text: c.text.trim() })) })
    }
  }
  return lines
}

/**
 * Reconstruct a table from positioned PDF text.
 * Finds the transaction header line, uses the header cells' horizontal
 * positions as column anchors, and assigns every later cell to the column
 * whose span it overlaps most (falling back to nearest centre).
 * Lines above the header are returned as single-cell rows so the caller can
 * read bank names and statement periods from them.
 */
export function pdfLinesToTable(lines: Line[]): { table: Table; headerIndex: number } | null {
  let headerLine = -1
  for (let i = 0; i < lines.length; i++) {
    if (mapHeaderRow(lines[i].cells.map((c) => c.text))) {
      headerLine = i
      break
    }
  }
  if (headerLine < 0) return null

  let anchors = lines[headerLine].cells.map((c) => ({ x0: c.x0, x1: c.x1, c: (c.x0 + c.x1) / 2 }))
  const headerText = lines[headerLine].cells.map((c) => c.text)
  const signature = headerText.map(normaliseHeader).join('|')
  const table: Table = []
  for (let i = 0; i < headerLine; i++) table.push([lines[i].cells.map((c) => c.text).join(' ')])
  const headerIndex = table.length
  table.push(headerText)

  const n = anchors.length
  // Column boundaries: midpoints between neighbouring header cells.
  const bounds = () =>
    anchors.map((a, idx) => ({
      lo: idx === 0 ? -Infinity : (anchors[idx - 1].x1 + a.x0) / 2,
      hi: idx === n - 1 ? Infinity : (a.x1 + anchors[idx + 1].x0) / 2,
    }))
  let b = bounds()

  for (let i = headerLine + 1; i < lines.length; i++) {
    const line = lines[i]
    const texts = line.cells.map((c) => c.text)
    if (texts.map(normaliseHeader).join('|') === signature) {
      // Header repeated on a new page; re-anchor in case layout shifted.
      anchors = line.cells.map((c) => ({ x0: c.x0, x1: c.x1, c: (c.x0 + c.x1) / 2 }))
      b = bounds()
      continue
    }
    const row: string[] = new Array(n).fill('')
    for (const cell of line.cells) {
      let best = -1
      let bestOverlap = 0
      for (let k = 0; k < n; k++) {
        const overlap = Math.min(cell.x1, b[k].hi) - Math.max(cell.x0, b[k].lo)
        if (overlap > bestOverlap) {
          bestOverlap = overlap
          best = k
        }
      }
      if (best < 0) {
        const cx = (cell.x0 + cell.x1) / 2
        best = anchors.reduce((acc, a, k) => (Math.abs(a.c - cx) < Math.abs(anchors[acc].c - cx) ? k : acc), 0)
      }
      row[best] = row[best] ? row[best] + ' ' + cell.text : cell.text
    }
    table.push(row)
  }
  return { table, headerIndex }
}
