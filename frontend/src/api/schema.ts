import { z } from 'zod'
const s = z.string(),
  n = z.number().finite(),
  time = z.iso.datetime({ offset: true }),
  id = s.min(1)
const source = z.enum([
  'Virtual device',
  'Dataset replay',
  'Offline capture',
  'Live monitoring',
])
const note = z.object({ id, text: s, author: s, time })
const state = z.enum(['Open', 'Investigating', 'Resolved'])
const agentRun = z.object({
  agentId: id,
  status: z.enum(['Complete', 'Pending', 'Running', 'Failed', 'Skipped']),
  durationMs: n.nonnegative().nullable(),
  finding: s,
  evidence: z.array(s),
  error: s.nullable(),
})
export const incident = z.object({
  id,
  title: s,
  deviceId: id,
  time,
  severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
  status: state,
  source,
  summary: s,
  confidence: n.min(0).max(1).nullable(),
  risk: n.min(0).max(100).nullable(),
  stage1: s,
  stage2: s,
  uncertainty: s,
  timeline: z.array(z.object({ time, title: s, detail: s })),
  shap: z.array(z.object({ feature: s, value: n, explanation: s })),
  shapState: z.enum([
    'Available',
    'Pending',
    'Unavailable',
    'Failed',
    'Not applicable',
  ]),
  shapOutput: s.nullable(),
  agentRuns: z.array(agentRun),
  knowledgeIds: z.array(id),
  notes: z.array(note),
})
export const workspaceSchema = z.object({
  asOf: time,
  devices: z.array(
    z.object({
      id,
      name: s,
      type: z.enum([
        'Gateway',
        'Camera',
        'Sensor',
        'Controller',
        'Hub',
        'Meter',
      ]),
      ip: s.nullable(),
      status: z.enum(['Online', 'Offline']),
      lastSeen: time,
      source,
      location: s,
      x: n,
      y: n,
    }),
  ),
  links: z.array(
    z.object({
      source: id,
      target: id,
      basis: z.enum(['Configured', 'Observed']),
    }),
  ),
  incidents: z.array(incident),
  agents: z.array(z.object({ id, name: s, role: s, dependsOn: z.array(id) })),
  recommendations: z.array(
    z.object({
      id,
      incidentId: id,
      category: z.enum([
        'Immediate containment',
        'Investigation',
        'Recovery',
        'Prevention',
      ]),
      title: s,
      reason: s,
      evidence: z.array(s),
      status: z.enum([
        'Awaiting approval',
        'Approved',
        'Rejected',
        'Applied',
        'Rolled back',
      ]),
      scope: z.enum(['Laboratory', 'Physical network']),
      requiresApproval: z.boolean(),
      notes: z.array(note),
    }),
  ),
  knowledge: z.array(
    z.object({
      id,
      title: s,
      category: s,
      description: s,
      defense: s,
      source: s,
      url: z.url({ protocol: /^https?$/ }),
    }),
  ),
  traffic: z.array(
    z.object({ time, benign: n.nonnegative(), threats: n.nonnegative() }),
  ),
  flows: z.array(
    z.object({
      id,
      time,
      deviceId: id,
      src: s,
      dst: s,
      protocol: s,
      packets: n.nonnegative(),
      bytes: n.nonnegative(),
      source,
      incidentId: s.nullable(),
    }),
  ),
  logs: z.array(
    z.object({
      id,
      time,
      kind: z.enum(['Activity', 'Response', 'Audit']),
      actor: s,
      message: s,
      incidentId: id.nullable(),
    }),
  ),
  notices: z.array(
    z.object({
      id,
      time,
      title: s,
      detail: s,
      incidentId: id.nullable(),
      read: z.boolean(),
    }),
  ),
  reports: z.array(z.object({ id, incidentId: id, title: s, time })),
  models: z.array(
    z.object({
      id,
      name: s,
      stage: s,
      purpose: s,
      version: s.nullable(),
      readiness: s,
      features: n.nonnegative(),
      dataset: s,
      evaluation: s.nullable(),
      inferenceMs: n.nullable(),
      limitation: s,
    }),
  ),
  vitals: z.object({
    cpu: n.min(0).max(100).nullable(),
    ram: n.min(0).max(100).nullable(),
    backend: s,
    database: s,
    model: s,
    monitoring: s,
    provider: s,
  }),
  interfaces: z.array(
    z.object({ id, name: s, source, available: z.boolean() }),
  ),
})
export const sessionSchema = z.object({
  id,
  name: s,
  email: s,
  role: z.enum(['analyst', 'developer', 'admin', 'viewer']),
  labEnabled: z.boolean(),
  labAuthorized: z.boolean().optional(),
})
export type User = z.infer<typeof sessionSchema>
