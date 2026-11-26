import type { Incident, WorkspaceData } from '../data/types'
import { request } from './client'
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
export async function exportIncident(
  i: Incident,
  d: WorkspaceData,
  mode: 'connected' | 'preview',
) {
  if (mode === 'connected') {
    saveFile(await request<Blob>('incidentPdf', { id: i.id }), i.id + '.pdf')
    return
  }
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold)
  let page = doc.addPage(),
    y = 780
  function line(text: string, head = false) {
    const f = head ? bold : font,
      size = head ? 14 : 11,
      words = text
        .normalize('NFKD')
        .replace(/[^\x20-\x7E]/g, ' ')
        .split(/\s+/)
    let row = ''
    const draw = () => {
      if (y < 65) {
        page = doc.addPage()
        y = 780
      }
      page.drawText(row, {
        x: 48,
        y,
        size,
        font: f,
        color: rgb(0.16, 0.13, 0.25),
      })
      y -= size + 6
      row = ''
    }
    for (const word of words) {
      if (f.widthOfTextAtSize(row + ' ' + word, size) > 490 && row) draw()
      row += (row ? ' ' : '') + word
    }
    draw()
    y -= 4
  }
  line('KRONOS | Illustrative incident report', true)
  line(i.id + ' | ' + i.title, true)
  line(
    'Source: ' +
      i.source +
      ' | Device: ' +
      (d.devices.find((x) => x.id === i.deviceId)?.name || i.deviceId),
  )
  line(i.time + ' | ' + i.severity + ' | ' + i.status)
  line(i.summary)
  line('Classification', true)
  line(i.stage1 + ' / ' + i.stage2)
  line(i.uncertainty)
  line('Explanation: ' + i.shapState, true)
  i.shap.forEach((x) =>
    line(x.feature + ' (' + x.value + '): ' + x.explanation),
  )
  line('Incident timeline', true)
  i.timeline.forEach((x) => line(x.time + ' - ' + x.title + '. ' + x.detail))
  line('Response recommendations', true)
  d.recommendations
    .filter((r) => r.incidentId === i.id)
    .forEach((r) => line(r.title + ' | ' + r.status + ' | ' + r.reason))
  if (i.notes.length) {
    line('Analyst notes', true)
    i.notes.forEach((v) => line(v.time + ' ' + v.text))
  }
  saveFile(
    new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
    i.id + '-preview.pdf',
  )
}
export async function exportSessionSummaryPdf() {
  saveFile(
    await request<Blob>('sessionSummaryPdf'),
    'kronos-session-summary.pdf',
  )
}
