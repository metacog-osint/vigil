/**
 * Rows of a CSV file as objects keyed by its header line. Quoted fields may
 * hold commas, line breaks and doubled quotes. An empty cell is left out of
 * its row, so it reads as undefined.
 */
export function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const endCell = () => {
    row.push(cell)
    cell = ''
  }
  const endRow = () => {
    endCell()
    if (row.some((c) => c !== '')) rows.push(row)
    row = []
  }
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (s[i + 1] === '"') {
        cell += '"'
        i += 1
      } else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === ',') endCell()
    else if (c === '\n') endRow()
    else if (c !== '\r') cell += c
  }
  if (quoted) throw new Error('CSV ends inside a quoted field')
  if (cell !== '' || row.length) endRow()

  const [header = [], ...body] = rows
  const names = header.map((h) => h.trim())
  return body.map((cells) =>
    Object.fromEntries(names.map((name, i) => [name, cells[i]]).filter(([name, v]) => name && v))
  )
}

/** A date cell as YYYY-MM-DD: ISO, or month/day/year as Excel writes it in US English. Null otherwise. */
export function csvDate(value) {
  const text = String(value ?? '').trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (iso) return iso[0]
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text)
  return us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : null
}
