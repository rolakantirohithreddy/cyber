import { afterEach, describe, expect, it, vi } from 'vitest'
import { sample } from '../src/data/sample'
import { sessionSchema, workspaceSchema } from '../src/api/schema'
import { canLab, previewUser } from '../src/state'
import { changePreview } from '../src/preview/reducer'
import { count, date, hour, readLocal, saveLocal, within } from '../src/util'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('workspace records', () => {
  it('accepts every preview record under the same schema used for backend responses', () => {
    expect(workspaceSchema.parse(sample)).toEqual(sample)
  })
  it('resolves incident, device, flow, response, report and knowledge links', () => {
    const devices = new Set(sample.devices.map((d) => d.id)),
      cases = new Set(sample.incidents.map((i) => i.id))
    const agents = new Set(sample.agents.map((a) => a.id)),
      knowledge = new Set(sample.knowledge.map((k) => k.id))
    for (const d of sample.links) {
      expect(devices.has(d.source)).toBe(true)
      expect(devices.has(d.target)).toBe(true)
    }
    for (const i of sample.incidents) {
      expect(devices.has(i.deviceId)).toBe(true)
      expect(
        i.timeline.every(
          (event) => event.time >= i.time && event.time <= sample.asOf,
        ),
      ).toBe(true)
      expect(i.knowledgeIds.every((id) => knowledge.has(id))).toBe(true)
      expect(i.agentRuns.every((run) => agents.has(run.agentId))).toBe(true)
      expect(i.shapState === 'Available').toBe(i.shap.length > 0)
    }
    for (const row of [
      ...sample.flows,
      ...sample.logs,
      ...sample.notices,
      ...sample.reports,
      ...sample.recommendations,
    ]) {
      if (row.incidentId) expect(cases.has(row.incidentId)).toBe(true)
    }
    expect(sample.flows.every((f) => devices.has(f.deviceId))).toBe(true)
    expect(
      sample.agents.every((a) => a.dependsOn.every((id) => agents.has(id))),
    ).toBe(true)
  })
  it('rejects an out-of-range probability without treating missing model evidence as zero', () => {
    const invalid = structuredClone(sample)
    invalid.incidents[0].confidence = 94.2
    expect(workspaceSchema.safeParse(invalid).success).toBe(false)
    expect(
      sample.models.every(
        (m) => m.inferenceMs === null && m.evaluation === null,
      ),
    ).toBe(true)
    invalid.incidents[0].confidence = null
    expect(workspaceSchema.safeParse(invalid).success).toBe(true)
  })
})

describe('date, count and preference formatting', () => {
  it('uses UTC even for timestamps that cross a calendar day locally', () => {
    expect(date('2026-11-25T00:15:00+05:30')).toBe('24 Nov')
    expect(hour('2026-11-25T00:15:00+05:30')).toBe('18:45')
    expect(count(12_340)).toBe('12.3K')
  })
  it('limits a trailing range to observations at or before the reference clock', () => {
    expect(within(sample.asOf, sample.asOf, 1)).toBe(true)
    expect(within('2026-11-24T12:00:01Z', sample.asOf, 1)).toBe(true)
    expect(within('2026-11-24T12:00:00Z', sample.asOf, 1)).toBe(false)
    expect(within('2026-11-25T12:00:01Z', sample.asOf, 1)).toBe(false)
  })
  it('persists a theme across reads and recovers from invalid stored JSON', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    })
    expect(readLocal<string>('theme', 'light')).toBe('light')
    saveLocal('theme', 'dark')
    expect(readLocal<string>('theme', 'light')).toBe('dark')
    store.set('prism:theme', 'corrupt!')
    expect(readLocal<string>('theme', 'light')).toBe('light')
  })
})

describe('session and laboratory eligibility', () => {
  it('starts a preview persona as analyst with laboratory pages hidden', () => {
    expect(previewUser().role).toBe('analyst')
    expect(canLab(previewUser())).toBe(false)
    expect(canLab(null)).toBe(false)
  })
  it('requires both the role and the laboratory flag', () => {
    for (const role of ['admin', 'developer'] as const) {
      expect(canLab(previewUser(role))).toBe(true)
      expect(canLab({ ...previewUser(role), labEnabled: false })).toBe(false)
    }
    expect(canLab({ ...previewUser(), labEnabled: true })).toBe(false)
  })
  it('rejects malformed backend role claims and nonboolean feature flags', () => {
    expect(
      sessionSchema.safeParse({ ...previewUser(), role: 'owner' }).success,
    ).toBe(false)
    expect(
      sessionSchema.safeParse({
        ...previewUser('developer'),
        labEnabled: 'false',
      }).success,
    ).toBe(false)
  })
})

describe('local preview decisions', () => {
  const operator = 'Preview analyst',
    rec = sample.recommendations[0]
  const action = (state: typeof sample, verb: string) =>
    changePreview(
      state,
      'responseAction',
      { id: rec.id, action: verb },
      operator,
    )
  it('requires approval before simulated application and allows rollback only once', () => {
    expect(() => action(sample, 'execute')).toThrow(/unavailable/)
    const approved = action(sample, 'approve'),
      applied = action(approved, 'execute'),
      reversed = action(applied, 'rollback')
    expect([
      rec.status,
      approved.recommendations[0].status,
      applied.recommendations[0].status,
      reversed.recommendations[0].status,
    ]).toEqual(['Awaiting approval', 'Approved', 'Applied', 'Rolled back'])
    expect(() => action(applied, 'execute')).toThrow(/unavailable/)
    expect(() => action(reversed, 'rollback')).toThrow(/unavailable/)
    expect(
      reversed.logs
        .slice(0, 3)
        .every(
          (l) =>
            l.actor === operator &&
            l.incidentId === rec.incidentId &&
            l.kind === 'Response',
        ),
    ).toBe(true)
  })
  it('keeps rejected and physical network actions from being applied in preview', () => {
    const rejected = action(sample, 'reject')
    expect(() => action(rejected, 'execute')).toThrow(/unavailable/)
    const physical = action(sample, 'approve')
    physical.recommendations[0].scope = 'Physical network'
    expect(() => action(physical, 'execute')).toThrow(/unavailable/)
  })
  it('records a trimmed note without exposing its contents in event history', () => {
    const incident = sample.incidents[0],
      text = 'Owner review scheduled.'
    const result = changePreview(
      sample,
      'incidentNote',
      { id: incident.id, text: ' ' + text + ' ' },
      operator,
    )
    expect(result.incidents[0].notes.at(-1)).toMatchObject({
      text,
      author: operator,
    })
    expect(result.logs[0].message).not.toContain(text)
    expect(incident.notes).toHaveLength(0)
    expect(() =>
      changePreview(
        sample,
        'incidentNote',
        { id: incident.id, text: ' ' },
        operator,
      ),
    ).toThrow(/note/)
  })
  it('updates incident status, timeline and history together', () => {
    const incident = sample.incidents[0]
    const result = changePreview(
      sample,
      'incidentStatus',
      { id: incident.id, status: 'Investigating' },
      operator,
    )
    expect(result.incidents[0].status).toBe('Investigating')
    expect(result.incidents[0].timeline.at(-1)?.title).toContain(
      'Investigating',
    )
    expect(result.logs[0].incidentId).toBe(incident.id)
    expect(() =>
      changePreview(
        sample,
        'incidentStatus',
        { id: incident.id, status: 'invalid' },
        operator,
      ),
    ).toThrow()
  })
})

async function clientFor(mode: string) {
  vi.stubEnv('VITE_WORKSPACE_MODE', mode)
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.invalid')
  vi.resetModules()
  return await import('../src/api/client')
}

describe('preview and backend boundaries', () => {
  it('rejects unrecognized configuration instead of silently entering preview', async () => {
    const { parseMode } = await clientFor('preview')
    expect(parseMode(undefined)).toBe('connected')
    expect(parseMode('preview')).toBe('preview')
    expect(parseMode('connected')).toBe('connected')
    expect(() => parseMode('conected')).toThrow()
  })
  it('blocks backend actions even if an operation has a mapping during preview', async () => {
    const { request } = await clientFor('preview')
    const { mappings } = await import('../src/api/mappings')
    mappings.login = { method: 'POST', path: 'verified-login', run: undefined }
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    await expect(
      request('login', { email: 'preview@example.invalid' }),
    ).rejects.toMatchObject({ code: 'PREVIEW_ONLY' })
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('requires explicit verified mappings in connected mode', async () => {
    const { request } = await clientFor('connected')
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    await expect(request('missing-contract')).rejects.toMatchObject({
      code: 'UNMAPPED',
    })
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('sends Bearer authorization to a mapped endpoint and surfaces transport failures', async () => {
    const { request, setToken } = await clientFor('connected')
    const { mappings } = await import('../src/api/mappings')
    mappings.devices = { method: 'GET', path: '/verified-devices' }
    setToken('jwt-test-token')
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(new Response('[]'))
    vi.stubGlobal('fetch', fetcher)
    await expect(request('devices')).rejects.toThrow(/could not be reached/)
    await expect(request('devices')).resolves.toEqual([])
    expect(fetcher.mock.calls[1][0].href).toBe(
      'https://api.example.invalid/verified-devices',
    )
    expect(fetcher.mock.calls[1][1]).toMatchObject({
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
    expect(fetcher.mock.calls[1][1].headers).toMatchObject({
      Authorization: 'Bearer jwt-test-token',
    })
    setToken(null)
  })
  it('preserves backend error status and terminates an expired protected session', async () => {
    const { request } = await clientFor('connected')
    const { mappings } = await import('../src/api/mappings')
    mappings.devices = { method: 'GET', path: '/verified-devices' }
    const dispatch = vi.fn()
    vi.stubGlobal('window', { dispatchEvent: dispatch })
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ detail: 'Sign in again', code: 'EXPIRED' }),
            { status: 401 },
          ),
        ),
    )
    await expect(request('devices')).rejects.toMatchObject({
      message: 'Sign in again',
      code: 'EXPIRED',
      status: 401,
    })
    expect(dispatch.mock.calls[0][0].type).toBe('prism-session-ended')
  })
  it('reports malformed backend JSON and rejects a PDF with the wrong media type', async () => {
    const { request } = await clientFor('connected')
    const { mappings } = await import('../src/api/mappings')
    mappings.devices = { method: 'GET', path: '/devices' }
    mappings.incidentPdf = { method: 'GET', path: '/report', format: 'pdf' }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('invalid JSON'))
        .mockResolvedValueOnce(
          new Response('sign in', { headers: { 'Content-Type': 'text/html' } }),
        ),
    )
    await expect(request('devices')).rejects.toThrow(/invalid JSON/)
    await expect(request('incidentPdf')).rejects.toThrow(/PDF/)
  })
  it('normalizes naive FastAPI timestamps and incident records into valid workspace schema', async () => {
    const { normalizeWorkspaceBundle, ensureIsoUtc } = await import(
      '../src/api/normalizers'
    )
    expect(ensureIsoUtc('2026-11-25T16:13:16')).toBe('2026-11-25T16:13:16.000Z')
    const bundle = normalizeWorkspaceBundle({
      devicesRaw: [
        {
          id: 'dev-1',
          ip: '192.168.1.1',
          vendor: 'Gateway',
          device_type: 'gateway',
          is_gateway: true,
        },
      ],
      remoteNodesRaw: [],
      incidentsRaw: [
        {
          id: 42,
          timestamp: '2026-11-25T16:13:16',
          source_ip: '127.0.0.1',
          destination_ip: '192.168.1.1',
          protocol: 'TCP',
          attack_type: 'DDoS-SYN_Flood',
          risk_label: 'Critical',
          risk_score: 92,
          confidence: 0.96,
          status: 'Awaiting Review',
          mitigated: false,
          source: 'virtual_camera',
          evidence_summary: 'Synthetic flood test',
        },
      ],
      incidentDetails: new Map([
        [
          '42',
          {
            detail: {
              stage1_probability: 0.99,
              stage2_probability: 0.96,
              top_features: [
                {
                  feature: 'syn_flag_number',
                  value: 1.0,
                  shap_value: 2.15,
                  direction: 'positive',
                  deviation_sigmas: 3.1,
                },
              ],
              notes: [],
              mitigation_actions: [],
            },
            traces: [
              {
                agent_name: 'rag',
                status: 'completed',
                latency_ms: 12,
                input_summary: 'DDoS-SYN_Flood',
                output_summary: 'Matched MITRE T1498',
              },
            ],
          },
        ],
      ]),
      knowledgeRaw: {
        entries: [
          {
            attack_type: 'DDoS-SYN_Flood',
            category: 'DDoS',
            mitre_technique: 'T1498',
            description: 'SYN flood DoS',
            recommended_mitigation: 'SYN cookies and block source',
            source_url: 'https://attack.mitre.org/techniques/T1498/',
          },
        ],
      },
      timelineRaw: {
        samples: [
          {
            id: 1,
            timestamp: '2026-11-25T16:13:00',
            source_ip: '127.0.0.1',
            packet_rate: 120,
            prediction: 'DDoS-SYN_Flood',
          },
        ],
      },
      logsRaw: [
        {
          id: 1,
          timestamp: '2026-11-25T16:13:17',
          actor_email: 'admin@example.com',
          action: 'mitigate',
          category: 'mitigation',
          target_type: 'incident',
          target_id: '42',
          details: 'Queued',
        },
      ],
      noticesRaw: [
        {
          id: 5,
          title: 'Alert',
          message: 'Critical SYN flood',
          incident_id: 42,
          is_read: false,
          created_at: '2026-11-25T16:13:18',
        },
      ],
      modelInfoRaw: { model_version: 'XGBoost-2stage', n_features: 39, n_attack_classes: 33, dataset: 'CICIoT2023' },
      vitalsRaw: {
        host: { cpu_percent: 21, memory_percent: 44 },
        database: { status: 'connected', avg_pipeline_latency_ms: 18 },
        ml_engine: { loaded: true },
        monitoring: { monitoring_active: false },
      },
      providerStatusRaw: { provider: 'offline_fallback', status: 'fallback' },
      interfacesRaw: [{ name: 'Loopback', ip: '127.0.0.1', is_up: true, is_loopback: true }],
    })
    expect(workspaceSchema.safeParse(bundle).success).toBe(true)
    expect(bundle.incidents[0].shapState).toBe('Available')
    expect(bundle.recommendations[0].id).toBe('rec-42')
  })
})
