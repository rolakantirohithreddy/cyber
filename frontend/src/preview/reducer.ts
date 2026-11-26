import { workspaceSchema } from '../api/schema'
import type {
  WorkspaceData,
  ResponseStatus,
  IncidentStatus,
} from '../data/types'
const transitions: Record<string, [ResponseStatus, ResponseStatus]> = {
  approve: ['Awaiting approval', 'Approved'],
  reject: ['Awaiting approval', 'Rejected'],
  execute: ['Approved', 'Applied'],
  rollback: ['Applied', 'Rolled back'],
}
export function changePreview(
  current: WorkspaceData,
  op: string,
  body: Record<string, unknown>,
  author: string,
): WorkspaceData {
  const d = structuredClone(current),
    id = body.id
  const item = d.incidents.find((i) => i.id === id),
    rec = d.recommendations.find((i) => i.id === id)
  const incidentId = item?.id || rec?.incidentId || null
  const uid = crypto.randomUUID(),
    time = d.asOf
  const note = () => {
    const text = String(body.text || '').trim()
    if (!text || text.length > 4000)
      throw Error('Enter a note of 1–4,000 characters.')
    return { id: uid, text, author, time }
  }
  let detail = ''
  switch (op) {
    case 'incidentNote':
      if (!item) throw Error('Incident not found.')
      item.notes.push(note())
      detail = 'Added investigation note'
      break
    case 'responseNote':
      if (!rec) throw Error('Recommendation not found.')
      rec.notes.push(note())
      detail = 'Added response note'
      break
    case 'incidentStatus':
      if (
        !item ||
        !['Open', 'Investigating', 'Resolved'].includes(String(body.status))
      )
        throw Error('Invalid incident transition.')
      item.status = body.status as IncidentStatus
      detail = 'Set incident to ' + item.status
      item.timeline.push({
        time,
        title: detail,
        detail: 'Local preview change by ' + author,
      })
      break
    case 'responseAction': {
      const pair = transitions[String(body.action)]
      if (
        !pair ||
        !rec ||
        rec.status !== pair[0] ||
        (body.action === 'execute' && rec.scope !== 'Laboratory')
      )
        throw Error(
          'This action is unavailable for the current recommendation.',
        )
      rec.status = pair[1]
      detail = 'Sample response ' + rec.status.toLowerCase()
      break
    }
    case 'previewPairDevice': {
      const device = workspaceSchema.shape.devices.element.parse(body.device)
      if (d.devices.some((existing) => existing.id === device.id))
        throw Error('The device is already paired.')
      d.devices.push(device)
      detail = 'Paired sample device ' + device.name
      break
    }
    case 'previewMonitor':
      d.vitals.monitoring =
        body.running === true ? 'Running (sample)' : 'Stopped'
      detail = 'Sample monitoring ' + d.vitals.monitoring.toLowerCase()
      break
    case 'markRead':
      d.notices.forEach((n) => {
        if (n.id === id || id === 'all') n.read = true
      })
      return d
    default:
      throw Error('Unsupported preview operation.')
  }
  d.logs.unshift({
    id: uid,
    time,
    actor: author,
    kind: op.startsWith('response') ? 'Response' : 'Activity',
    incidentId,
    message: detail,
  })
  return d
}
