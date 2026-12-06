// Generates SYNTHETIC statement fixtures (fictional data) for browser tests.
// Run: node scripts/make-fixtures.mjs
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { zipSync, strToU8 } from 'fflate'

const out = new URL('../tests/fixtures/', import.meta.url)

const rows = [
  ['02/01/2026', 'SALARY JAN - SYNTHETIC EMPLOYER', '', '300,000.00', '300,000.00'],
  ['04/01/2026', 'MTN DATA BUNDLE', '2,000.00', '', '298,000.00'],
  ['09/01/2026', 'TRF TO SYNTH PERSON ALPHA', '25,000.00', '', '273,000.00'],
  ['15/01/2026', 'NETFLIX.COM', '7,000.00', '', '266,000.00'],
  ['20/01/2026', 'SMS ALERT CHARGES', '100.00', '', '265,900.00'],
  ['03/02/2026', 'SALARY FEB - SYNTHETIC EMPLOYER', '', '300,000.00', '565,900.00'],
  ['10/02/2026', 'CHOWDECK FOOD ORDER', '8,500.50', '', '557,399.50'],
]
// Expected: in 600,000.00 ; out 42,600.50

// ---------- PDF: hand-built, text-based, one page (optionally password-protected) ----------
// Encryption follows the PDF 1.7 Standard Security Handler, revision 3 (RC4, 128-bit),
// algorithms 3.2–3.5. Passwords below are fake test values for a fictional statement.
const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex')
const md5 = (...b) => createHash('md5').update(Buffer.concat(b)).digest()
function rc4(key, data) {
  const S = [...Array(256).keys()]
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 255
    ;[S[i], S[j]] = [S[j], S[i]]
  }
  const out = Buffer.alloc(data.length)
  let i = 0
  j = 0
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255
    j = (j + S[i]) & 255
    ;[S[i], S[j]] = [S[j], S[i]]
    out[k] = data[k] ^ S[(S[i] + S[j]) & 255]
  }
  return out
}
const padPw = (pw) => {
  const b = Buffer.from(pw, 'latin1').subarray(0, 32)
  return Buffer.concat([b, PAD.subarray(0, 32 - b.length)])
}
const xorKey = (key, i) => Buffer.from(key.map((x) => x ^ i))

function securityHandler(userPw, ownerPw, id0) {
  const n = 16
  let h = md5(padPw(ownerPw))
  for (let i = 0; i < 50; i++) h = md5(h)
  const okey = h.subarray(0, n)
  let O = rc4(okey, padPw(userPw))
  for (let i = 1; i <= 19; i++) O = rc4(xorKey(okey, i), O)
  const P = -3904
  const pbuf = Buffer.alloc(4)
  pbuf.writeInt32LE(P)
  let k = md5(padPw(userPw), O, pbuf, id0)
  for (let i = 0; i < 50; i++) k = md5(k.subarray(0, n))
  const key = k.subarray(0, n)
  let U = rc4(key, md5(PAD, id0))
  for (let i = 1; i <= 19; i++) U = rc4(xorKey(key, i), U)
  U = Buffer.concat([U, Buffer.alloc(16)])
  const objKey = (num, gen) => md5(key, Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255])).subarray(0, Math.min(n + 5, 16))
  return { O, U, P, objKey }
}

function pdf(encrypt) {
  const lines = []
  const t = (x, y, s, size = 9) => lines.push(`BT /F1 ${size} Tf ${x} ${y} Td (${s.replace(/[()\\]/g, '\\$&')}) Tj ET`)
  t(40, 800, 'SYNTHETIC TEST BANK - FICTIONAL STATEMENT', 12)
  t(40, 784, 'Statement period: 01/01/2026 to 28/02/2026')
  const cols = [40, 110, 330, 410, 490]
  ;['Date', 'Narration', 'Debit', 'Credit', 'Balance'].forEach((h, i) => t(cols[i], 750, h))
  rows.forEach((r, k) => r.forEach((c, i) => c && t(cols[i], 732 - k * 16, c)))
  let stream = Buffer.from(lines.join('\n'), 'latin1')
  const id0 = md5(Buffer.from('owowrapped-synthetic-fixture'))
  const sec = encrypt ? securityHandler(encrypt.user, encrypt.owner, id0) : null
  if (sec) stream = rc4(sec.objKey(4, 0), stream)
  const objs = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from('\nendstream')]),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  ]
  if (sec) objs.push(Buffer.from(`<< /Filter /Standard /V 2 /R 3 /Length 128 /P ${sec.P} /O <${sec.O.toString('hex')}> /U <${sec.U.toString('hex')}> >>`))
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')]
  const offsets = []
  let len = parts[0].length
  objs.forEach((o, i) => {
    offsets.push(len)
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n')])
    parts.push(b)
    len += b.length
  })
  const xref = len
  const idHex = id0.toString('hex')
  parts.push(
    Buffer.from(
      `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
        offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
        `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /ID [<${idHex}> <${idHex}>]${sec ? ' /Encrypt 6 0 R' : ''} >>\nstartxref\n${xref}\n%%EOF\n`,
    ),
  )
  return Buffer.concat(parts)
}
writeFileSync(new URL('synthetic-statement.pdf', out), pdf(null))
// Fake test password for a fictional statement: owo-test-1234
writeFileSync(new URL('synthetic-statement-locked.pdf', out), pdf({ user: 'owo-test-1234', owner: 'fixture-owner-only' }))

// ---------- XLSX: minimal workbook with inline strings and numbers ----------
function xlsx() {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const header = ['Transaction Date', 'Description', 'Money Out', 'Money In', 'Balance']
  const data = [['SYNTHETIC WALLET EXPORT'], [], header, ...rows.map((r) => [r[0], r[1], r[2] ? Number(r[2].replace(/,/g, '')) : '', r[3] ? Number(r[3].replace(/,/g, '')) : '', Number(r[4].replace(/,/g, ''))])]
  const col = (i) => String.fromCharCode(65 + i)
  const sheetRows = data
    .map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => (v === '' ? '' : typeof v === 'number' ? `<c r="${col(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`)).join('') + '</row>')
    .join('')
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
}
writeFileSync(new URL('synthetic-wallet.xlsx', out), xlsx())

// ---------- CSV that needs manual mapping (unrecognised headers) ----------
writeFileSync(
  new URL('synthetic-unmapped.csv', out),
  'When,What happened,Outgoing,Incoming\n05/03/2026,SYNTH SHOP PURCHASE,1500.00,\n06/03/2026,SYNTH REFUND OF SOMETHING,,700.00\n',
)
console.log('fixtures written')
