/**
 * Read a ZIP (XLSX) central directory and return the total *uncompressed* size
 * of its entries, without decompressing anything. Returns null when the
 * archive is malformed or uses ZIP64 (not expected for a bank statement).
 * Used to refuse decompression bombs before handing the file to the parser.
 */
export const MAX_XLSX_UNCOMPRESSED = 120 * 1024 * 1024
export const MAX_XLSX_ENTRIES = 2000

export function zipUncompressedSize(buf: Uint8Array): { bytes: number; entries: number } | null {
  if (buf.length < 22) return null
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  // End of central directory: signature 0x06054b50, within the last 65,557 bytes.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return null
  const entries = view.getUint16(eocd + 10, true)
  const cdSize = view.getUint32(eocd + 12, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  if (entries === 0xffff || cdOffset === 0xffffffff || cdOffset + cdSize > buf.length) return null
  let p = cdOffset
  let total = 0
  for (let n = 0; n < entries; n++) {
    if (p + 46 > buf.length || view.getUint32(p, true) !== 0x02014b50) return null
    const size = view.getUint32(p + 24, true)
    if (size === 0xffffffff) return null
    total += size
    p += 46 + view.getUint16(p + 28, true) + view.getUint16(p + 30, true) + view.getUint16(p + 32, true)
  }
  return { bytes: total, entries }
}
