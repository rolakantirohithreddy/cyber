import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import './exhibits.css'

type SymbolName =
  | 'wave'
  | 'layers'
  | 'branch'
  | 'cube'
  | 'book'
  | 'dots'
  | 'terminal'
  | 'lock'
  | 'check'
  | 'target'
const shapes: Record<SymbolName, ReactNode> = {
  wave: <path d="M2 12h4l3-7 5 15 3-11 2 3h3" />,
  layers: (
    <>
      <path d="M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  branch: (
    <>
      <path d="M6 5v9a4 4 0 004 4h6M7 12h4a5 5 0 005-5" />
      <circle cx="6" cy="4" r="2" />
      <circle cx="17" cy="5" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  cube: (
    <>
      <path d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10" />
    </>
  ),
  book: (
    <>
      <path d="M3 4h5a5 5 0 014 2 5 5 0 014-2h5v15h-5a5 5 0 00-4 2 5 5 0 00-4-2H3zM12 6v14" />
    </>
  ),
  dots: (
    <>
      <circle cx="5" cy="5" r="2.5" />
      <circle cx="19" cy="7" r="2.5" />
      <circle cx="11" cy="18" r="2.5" />
      <path d="M8 5l8 2m2 3l-5 6m-4 0L6 8" />
    </>
  ),
  terminal: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="3" />
      <path d="M6 9l3 3-3 3m6 0h5" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 018 0v3M12 14v3" />
    </>
  ),
  check: <path d="m5 12 4 4 10-10" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 1v4m0 14v4M1 12h4m14 0h4" />
    </>
  ),
}
function Symbol({ name, size = 21 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[name]}
    </svg>
  )
}
function Caption({
  children,
  icon,
}: {
  children: ReactNode
  icon: SymbolName
}) {
  return (
    <span className="kx-caption">
      <Symbol name={icon} size={15} />
      {children}
    </span>
  )
}
const stages: {
  name: string
  icon: SymbolName
  action: string
  detail: string
  input: string
  output: string
}[] = [
  {
    name: 'IoT devices',
    icon: 'cube',
    action: 'Start at the device.',
    detail:
      'Cameras, sensors and gateways exchange data as part of their normal work. A device identity helps investigators connect a network observation to the equipment involved.',
    input: 'Configured or observed devices',
    output: 'Device context',
  },
  {
    name: 'Network monitoring',
    icon: 'wave',
    action: 'Observe the conversation.',
    detail:
      'A monitoring source records traffic from an available interface. Its source label tells an analyst whether they are looking at live traffic, a replay or an offline capture.',
    input: 'Interface or capture',
    output: 'Traffic observations',
  },
  {
    name: 'Feature extraction',
    icon: 'layers',
    action: 'Turn traffic into a model input.',
    detail:
      'The feature pipeline describes each observation with 39 inputs. The order and preprocessing must match the trained model for a prediction to be meaningful.',
    input: 'Flow observations',
    output: '39 ordered features',
  },
  {
    name: 'Two-stage XGBoost',
    icon: 'branch',
    action: 'Ask two different questions.',
    detail:
      'The first model separates benign and suspicious observations. The second assigns an attack class to observations routed to it.',
    input: 'Feature vector',
    output: 'Gate and class predictions',
  },
  {
    name: 'TreeSHAP',
    icon: 'target',
    action: 'See what moved the prediction.',
    detail:
      'TreeSHAP assigns feature contributions relative to a model baseline. Read them for the output and class being explained.',
    input: 'Model and observation',
    output: 'Feature contributions',
  },
  {
    name: 'Multi-agent intelligence',
    icon: 'dots',
    action: 'Collect different kinds of evidence.',
    detail:
      'Specialized roles connect the prediction to knowledge, risk, evidence and response options. Investigators can inspect findings and identify gaps.',
    input: 'Detection and context',
    output: 'Investigation findings',
  },
  {
    name: 'Incident response',
    icon: 'lock',
    action: 'Put a person in control.',
    detail:
      'An analyst reviews the proposed defensive action, supporting evidence and affected device. Authorization and execution belong to the backend.',
    input: 'Findings and recommendations',
    output: 'Reviewed response',
  },
  {
    name: 'Reports',
    icon: 'book',
    action: 'Keep the investigation together.',
    detail:
      'A report collects the classification, explanation, timeline and response record so another analyst can follow the decision.',
    input: 'Incident record',
    output: 'Investigation report',
  },
]
const roles = [
  [
    'Threat intelligence',
    'Looks up relevant threat knowledge and returns the references used.',
  ],
  [
    'Risk assessment',
    'Considers the device, severity and available evidence to prioritize review.',
  ],
  [
    'Evidence',
    'Links observations, model outputs and timestamps to the same incident.',
  ],
  [
    'Response planning',
    'Proposes defensive next steps and records the reason for each one.',
  ],
  [
    'Validation',
    'Checks that a recommendation fits the evidence and the permitted scope.',
  ],
  [
    'Reporting',
    'Brings findings, approvals and remaining questions into one incident record.',
  ],
]
const sources = [
  {
    title: 'CICIoT2023',
    publisher: 'Canadian Institute for Cybersecurity',
    url: 'https://www.unb.ca/cic/datasets/iotdataset-2023.html',
    detail:
      'Documented IoT network traffic and attack categories for studying detection.',
  },
  {
    title: 'TreeExplainer',
    publisher: 'SHAP documentation',
    url: 'https://shap.readthedocs.io/en/latest/generated/shap.TreeExplainer.html',
    detail:
      'Tree-based feature attribution, background data and model output units.',
  },
  {
    title: 'XGBoost',
    publisher: 'XGBoost documentation',
    url: 'https://xgboost.readthedocs.io/en/stable/',
    detail:
      'Gradient-boosted trees and the model parameters used for prediction.',
  },
]
function CapabilityArt({ kind }: { kind: number }) {
  const gridId = 'kx-grid-' + kind
  return (
    <svg viewBox="0 0 320 132" className="kx-cap-art" aria-hidden="true">
      <defs>
        <pattern
          id={gridId}
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M16 0H0v16"
            fill="none"
            stroke="currentColor"
            opacity=".11"
          />
        </pattern>
      </defs>
      <rect width="320" height="132" fill={'url(#' + gridId + ')'} />
      {kind === 0 ? (
        <g fill="none" stroke="currentColor">
          <g opacity=".4">
            <ellipse cx="160" cy="70" rx="111" ry="39" />
            <ellipse cx="160" cy="70" rx="81" ry="29" />
            <ellipse cx="160" cy="70" rx="48" ry="17" />
            <path d="m63 45 196 50M71 100l177-61" />
          </g>
          <path
            d="M42 81h39l12-5 12 2 14-21 13 22 12-42 16 55 19-27 11 4 11-12 10 10h65"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="144" cy="37" r="5" fill="currentColor" stroke="none" />
          <circle cx="144" cy="37" r="11" opacity=".5" />
        </g>
      ) : kind === 1 ? (
        <g stroke="currentColor" strokeLinejoin="round">
          <path d="m62 82 87-35 108 39-87 35z" fill="#b6e2d9" />
          <path d="m62 67 87-35 108 39-87 35z" fill="#9ed9c8" />
          <path d="m62 52 87-35 108 39-87 35z" fill="#d9f5e9" />
          <g strokeWidth="5" strokeLinecap="round">
            <path d="m105 51 42-17m-28 22 52-21m-39 26 27-11" />
            <path d="m147 66 48-19" opacity=".55" />
          </g>
        </g>
      ) : (
        <g fill="none" stroke="currentColor">
          <g strokeWidth="2">
            <path d="M51 64h49c16 0 11-24 33-24h36M100 64c16 0 14 28 33 28h38m-1-52h24c16 0 14 25 35 25h35m-94 27h23c17 0 17-27 36-27" />
          </g>
          <circle cx="50" cy="64" r="11" fill="#ffcfac" />
          <rect x="141" y="25" width="29" height="29" rx="7" fill="#ffd5b5" />
          <path d="m149 40 5 5 9-11" strokeWidth="2.5" />
          <rect x="141" y="78" width="29" height="29" rx="7" fill="#ffe4cd" />
          <path d="M150 92h11" strokeWidth="2.5" />
          <circle cx="266" cy="65" r="11" fill="#ffd5b5" />
        </g>
      )}
    </svg>
  )
}
function Capabilities() {
  return (
    <section id="platform" className="kx-section kx-capabilities">
      <div className="kx-heading">
        <div>
          <Caption icon="layers">The platform</Caption>
          <h2>Detect. Understand. Respond.</h2>
        </div>
        <p>
          A camera sends a burst of traffic. Is it uploading a recording, or is
          something wrong? KRONOS helps you work through that question.
        </p>
      </div>
      <div className="kx-cap-grid">
        {[
          [
            'Detect',
            'Find unusual traffic',
            'Look across connected devices for network patterns that deserve a closer look.',
          ],
          [
            'Understand',
            'Read the evidence',
            'See the network features behind a prediction and the context gathered by the agents.',
          ],
          [
            'Respond',
            'Choose a safe action',
            'Review the evidence, decide on containment and keep a record of who approved the response.',
          ],
        ].map(([tag, title, desc], i) => (
          <article key={tag} className={'kx-cap kx-cap-' + i}>
            <CapabilityArt kind={i} />
            <div>
              <span>{tag}</span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
const incidentQuestions = [
  {
    title: 'What changed?',
    fact: 'The camera began opening connections more often.',
    explanation:
      'As more devices join a network, a change on one camera can disappear among ordinary traffic. A per-device observation narrows the search.',
  },
  {
    title: 'Why was it flagged?',
    fact: 'Short flows and packet bursts influenced the example prediction.',
    explanation:
      'An alert label alone gives an analyst little to check. Feature contributions connect the model output to details in the traffic record.',
  },
  {
    title: 'What happens next?',
    fact: 'The analyst checks the maintenance schedule before taking action.',
    explanation:
      'Device context, timestamps and response approvals can live in different systems. Collecting them in one investigation helps the team make a timely decision.',
  },
]
function Problem() {
  const [focus, setFocus] = useState(0)
  return (
    <section className="kx-section" aria-labelledby="kx-problem-title">
      <div className="kx-case">
        <div>
          <Caption icon="wave">The IoT challenge</Caption>
          <h2 id="kx-problem-title">One device can change the picture.</h2>
          <p>
            A building camera sends a sudden burst of traffic overnight. Follow
            the questions an analyst has to answer.
          </p>
        </div>
        <div className="kx-case-reader">
          <span>Illustrative investigation</span>
          <div className="kx-case-choices">
            {incidentQuestions.map((q, i) => (
              <button
                key={q.title}
                onClick={() => setFocus(i)}
                aria-pressed={focus === i}
              >
                {q.title}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            <h3>{incidentQuestions[focus].fact}</h3>
            <p>{incidentQuestions[focus].explanation}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
function Architecture() {
  const [index, setIndex] = useState(0)
  const stage = stages[index]
  return (
    <section className="kx-section" id="how-it-works">
      <div className="kx-heading">
        <div>
          <Caption icon="branch">How it works</Caption>
          <h2>From device to decision.</h2>
        </div>
        <p>
          Follow one observation through the system. Select a stage to inspect
          its inputs and outputs.
        </p>
      </div>
      <div className="kx-pipeline">
        <div className="kx-stage-board" aria-label="Architecture stages">
          {stages.map((s, i) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setIndex(i)}
              aria-pressed={i === index}
              className={i === index ? 'is-chosen' : ''}
            >
              <Symbol name={s.icon} />
              <span>{s.name}</span>
            </button>
          ))}
        </div>
        <div className="kx-stage-detail" aria-live="polite">
          <span>Architecture illustration · Stage {index + 1} of 8</span>
          <h3>{stage.action}</h3>
          <p>{stage.detail}</p>
          <dl>
            <div>
              <dt>Input</dt>
              <dd>{stage.input}</dd>
            </div>
            <div>
              <dt>Output</dt>
              <dd>{stage.output}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
const examples = [
  {
    name: 'Packet rate',
    value: 0.62,
    description:
      'A burst of packets contributes +0.62 to the sample attack-class score. The device and time of day can help explain the burst.',
  },
  {
    name: 'SYN count',
    value: 0.36,
    description:
      'The number of connection starts contributes +0.36 to this example score. An analyst can check whether those connections completed.',
  },
  {
    name: 'Flow duration',
    value: -0.24,
    description:
      'The observed duration contributes −0.24. In this example it pulls the model away from the attack class.',
  },
]
function Explanation() {
  const [choice, setChoice] = useState(0)
  return (
    <div className="kx-explain">
      <Caption icon="layers">Explainable AI</Caption>
      <h3>What influenced this prediction?</h3>
      <p>Select a feature to read its contribution.</p>
      <div
        className="kx-contributions"
        aria-label="Illustrative TreeSHAP feature contributions"
      >
        {examples.map((e, i) => (
          <button
            className={choice === i ? 'is-chosen' : ''}
            key={e.name}
            aria-pressed={choice === i}
            onClick={() => setChoice(i)}
          >
            <span>{e.name}</span>
            <b className="kx-track">
              <i
                style={{
                  left: e.value < 0 ? 'auto' : '50%',
                  right: e.value < 0 ? '50%' : 'auto',
                  width: Math.abs(e.value) * 68 + '%',
                  background: e.value < 0 ? '#49a79a' : '#8965dc',
                }}
              />
            </b>
            <strong>
              {e.value > 0 ? '+' : '−'}
              {Math.abs(e.value).toFixed(2)}
            </strong>
          </button>
        ))}
      </div>
      <p aria-live="polite" className="kx-shap-sentence">
        {examples[choice].description}
      </p>
      <small>
        Illustrative model-score units. These values are sample attributions.
      </small>
    </div>
  )
}
function Technology() {
  const [stage, setStage] = useState(0)
  return (
    <section id="technology" className="kx-section">
      <div className="kx-heading">
        <div>
          <Caption icon="target">Technology</Caption>
          <h2>Look inside the model.</h2>
        </div>
        <Link className="kx-text-link" to="/technology">
          Explore the technology
        </Link>
      </div>
      <div className="kx-tech-grid">
        <div className="kx-model">
          <Caption icon="branch">Machine learning</Caption>
          <h3>
            Two questions.
            <br />
            Two stages.
          </h3>
          <div className="kx-segment" aria-label="Classification stage">
            {['Binary gate', 'Attack class'].map((s, i) => (
              <button
                key={s}
                onClick={() => setStage(i)}
                aria-pressed={stage === i}
              >
                {s}
              </button>
            ))}
          </div>
          <p aria-live="polite">
            {stage === 0
              ? 'Is this flow suspicious? The first XGBoost model reads the flow features and decides whether it should move to the attack classifier.'
              : 'Which known class best fits? For flows passed by the gate, the second XGBoost model assigns an attack label for investigation.'}
          </p>
          <details>
            <summary>What limits a prediction?</summary>
            <p>
              Unfamiliar devices, different traffic patterns and missing
              features can change a result. Confidence describes a model output.
              Review the evidence before choosing a response.
            </p>
          </details>
        </div>
        <Explanation />
      </div>
    </section>
  )
}
function AgentExhibit() {
  const [active, setActive] = useState(0)
  return (
    <section className="kx-section">
      <div className="kx-agents">
        <div className="kx-agent-copy">
          <Caption icon="dots">Multi-agent intelligence</Caption>
          <h2>Six perspectives on one incident.</h2>
          <p>
            Explore the roles that carry an observation from threat knowledge to
            a reviewable report.
          </p>
          <div className="kx-agent-current" aria-live="polite">
            <strong>{roles[active][0]}</strong>
            <p>{roles[active][1]}</p>
          </div>
        </div>
        <div className="kx-orbit">
          <svg
            viewBox="0 0 400 228"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <g fill="none" stroke="currentColor" strokeDasharray="3 6">
              {[40, 114, 188].map((y) => (
                <g key={y}>
                  <path d={'M200 114Q140 ' + y + ' 78 ' + y} />
                  <path d={'M200 114Q260 ' + y + ' 322 ' + y} />
                </g>
              ))}
            </g>
          </svg>
          <div className="kx-core" aria-hidden="true">
            <Symbol name="cube" size={36} />
          </div>
          {roles.map(([name], i) => (
            <button
              className={'kx-node kx-node-' + i}
              key={name}
              onClick={() => setActive(i)}
              aria-pressed={active === i}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
const previewTabs = [
  'Overview',
  'Topology',
  'Investigation',
  'AI intelligence',
  'Response',
]
const previewDescriptions = [
  'An overview brings traffic patterns, open incidents and device context into one place.',
  'A map shows configured relationships. Select a device in the workspace to inspect its context.',
  'An investigation keeps the prediction and its supporting observations together.',
  'Agent findings explain which evidence supports a recommendation and where uncertainty remains.',
  'An analyst reviews the proposed response and its evidence before authorizing a change.',
]
function ConsoleExhibit() {
  const [view, setView] = useState(0)
  return (
    <section id="console-preview" className="kx-section">
      <div className="kx-heading">
        <div>
          <Caption icon="terminal">Console preview</Caption>
          <h2>Inside the workspace.</h2>
        </div>
        <p>
          A closer look at the tools an analyst uses during an investigation.
        </p>
      </div>
      <div className="kx-showcase">
        <div className="kx-preview-menu">
          <b>Workspace views</b>
          {previewTabs.map((t, i) => (
            <button
              key={t}
              onClick={() => setView(i)}
              aria-pressed={view === i}
            >
              <Symbol
                name={
                  (
                    ['layers', 'dots', 'target', 'cube', 'lock'] as SymbolName[]
                  )[i]
                }
                size={17}
              />
              {t}
            </button>
          ))}
        </div>
        <div className="kx-mini" aria-live="polite">
          <div className="kx-mini-head">
            <h3>{previewTabs[view]}</h3>
            <span>Illustrative sample</span>
          </div>
          {view === 0 ? (
            <div className="kx-console-bars">
              <b>Traffic observations</b>
              <div>
                {[9, 15, 12, 21, 16, 20, 28, 23, 26, 32, 18, 24].map((n, i) => (
                  <i
                    key={i}
                    title={n + ' observations'}
                    style={{ height: n * 2.2 + '%' }}
                  />
                ))}
              </div>
              <small>Hourly sample · 00:00–12:00 UTC</small>
            </div>
          ) : view === 1 ? (
            <div className="kx-preview-chain">
              {['IoT camera', 'Branch gateway', 'Monitoring agent'].map(
                (s, i) => (
                  <div key={s}>
                    <Symbol
                      name={(['cube', 'branch', 'wave'] as SymbolName[])[i]}
                    />
                    <strong>{s}</strong>
                  </div>
                ),
              )}
            </div>
          ) : (
            <div className="kx-brief">
              <Caption
                icon={view === 2 ? 'target' : view === 3 ? 'dots' : 'lock'}
              >
                {view === 2
                  ? 'Evidence record'
                  : view === 3
                    ? 'Agent finding'
                    : 'Pending review'}
              </Caption>
              <strong>
                {view === 2
                  ? 'An unusual traffic burst'
                  : view === 3
                    ? 'Evidence agent'
                    : 'Review the affected device'}
              </strong>
              <p>
                {view === 2
                  ? 'A camera produced more short-lived connections than the illustrative baseline.'
                  : view === 3
                    ? 'A single flow and its device timestamp agree. A maintenance record would help explain the change.'
                    : 'Check maintenance activity and compare nearby flows before approving temporary containment.'}
              </p>
            </div>
          )}
          <p className="kx-mini-desc">{previewDescriptions[view]}</p>
        </div>
      </div>
    </section>
  )
}
function Research() {
  return (
    <section id="research" className="kx-section kx-research">
      <div className="kx-heading">
        <div>
          <Caption icon="book">Research and engineering</Caption>
          <h2>Trace the foundations.</h2>
        </div>
        <Link className="kx-text-link" to="/research">
          Open research notes
        </Link>
      </div>
      <div className="kx-source-grid">
        {sources.map((s) => (
          <a key={s.title} href={s.url} target="_blank" rel="noreferrer">
            <span>{s.publisher}</span>
            <h3>{s.title}</h3>
            <p>{s.detail}</p>
          </a>
        ))}
      </div>
    </section>
  )
}
export function Exhibits() {
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!container.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('kx-entered')
            observer.unobserve(e.target)
          }
        }),
      { threshold: 0.06 },
    )
    container.current
      .querySelectorAll('.kx-section')
      .forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
  return (
    <div className="kx-exhibits" ref={container}>
      <Capabilities />
      <Problem />
      <Architecture />
      <Technology />
      <AgentExhibit />
      <ConsoleExhibit />
      <Research />
    </div>
  )
}

type Reading = { heading: string; body: string }
type ArticleContent = {
  title: string
  summary: string
  icon: SymbolName
  sections: Reading[]
}
const articleContent: Record<string, ArticleContent> = {
  '/technology': {
    title: 'Technology',
    summary: 'How a network observation becomes an explainable classification.',
    icon: 'layers',
    sections: [
      {
        heading: 'Flow features',
        body: 'KRONOS represents an observation with 39 model inputs. A backend integration must preserve the trained feature names, order, units and preprocessing. The input vector gives both classification stages the same view of the observation.',
      },
      {
        heading: 'A gated prediction',
        body: 'The binary stage decides whether an observation should enter the attack classifier. The multiclass stage selects an attack category from its learned labels. The two stages answer different questions, so their scores should stay separate.',
      },
      {
        heading: 'An explanation for one output',
        body: 'TreeSHAP compares a prediction with a model baseline. Each feature contributes a signed value in the units of the selected output. A large contribution points an analyst toward evidence worth checking.',
      },
      {
        heading: 'From context to a decision',
        body: 'Investigators combine the observation, prediction, feature attributions and retrieved knowledge. A defensive plan passes through human review before a supported backend action can proceed.',
      },
      {
        heading: 'Confidence and limitations',
        body: 'A confident model can still give a wrong answer. New device types, unusual legitimate activity and data drift can produce unfamiliar patterns. Check the capture source, model version and available evidence when interpreting a detection.',
      },
    ],
  },
  '/research': {
    title: 'Research notes',
    summary:
      'A reading guide to the dataset, learning method and explanations behind KRONOS.',
    icon: 'book',
    sections: [
      {
        heading: 'Learning from IoT traffic',
        body: 'CICIoT2023 provides a documented environment for studying benign behavior and attack traffic from connected devices. Results from that environment need separate validation on the devices and conditions where a model will be used.',
      },
      {
        heading: 'Reading an evaluation',
        body: 'For the binary stage, examine missed attacks and false alarms. For the multiclass stage, examine per-class counts, recall and confusion between labels. Record the split, feature preprocessing and model version alongside every metric. No project evaluation artifacts were supplied with this frontend.',
      },
      {
        heading: 'Explainability in context',
        body: 'An attribution describes how one feature contributes to a model output in a given explanation. Compare it with the observed flow and device history before drawing a conclusion about the cause of an incident.',
      },
      {
        heading: 'Coordinated investigation',
        body: 'Knowledge retrieval adds reference material to the evidence record. Role-specific findings help an analyst follow the reasoning from classification to response. Retain confidence, uncertainty and the references used at each stage.',
      },
      {
        heading: 'Human-controlled response',
        body: 'Defensive recommendations need an affected device, evidence, scope and a named approval decision. A report should distinguish a proposed action, a laboratory simulation and a physical action confirmed by the backend.',
      },
    ],
  },
  '/documentation': {
    title: 'Documentation',
    summary:
      'Get started with the KRONOS security console, detection pipeline and REST/SSE APIs.',
    icon: 'terminal',
    sections: [
      {
        heading: 'Create an account and verify email',
        body: 'Select Get Started to register an account, verify your email with the one-time code issued by the backend, and sign in to access the authenticated KRONOS workspace.',
      },
      {
        heading: 'Investigate an incident',
        body: 'Open Threats & Incidents and select a record. Review its source, detection time, device and confidence. The TreeSHAP explanation describes which features moved the model score, alongside multi-agent findings before opening Response Center.',
      },
      {
        heading: 'Review a defensive action',
        body: 'In Response Center, inspect the proposed action, evidence and required approval. A backend confirmation is required before an action is recorded as applied, and simulated versus host firewall scope is always shown explicitly.',
      },
      {
        heading: 'Understand data sources',
        body: 'Live monitoring observes an available interface. The virtual IP camera lab produces controlled laboratory observations. Dataset replay runs recorded examples, and offline capture analyzes uploaded PCAP/PCAPNG files.',
      },
      {
        heading: 'Backend API integration',
        body: 'All dashboard modules connect through a typed API adapter to the FastAPI backend using JWT Bearer authentication, SSE event streams and WebSocket channels for real-time telemetry and lab output.',
      },
      {
        heading: 'Platform architecture',
        body: 'KRONOS pairs a two-stage calibrated XGBoost detector across 39 flow features and 33 attack classes with TreeSHAP explanations, MITRE threat intelligence and six coordinated investigation agents.',
      },
    ],
  },
  '/privacy': {
    title: 'Privacy information',
    summary:
      'Understand how KRONOS processes account, telemetry and session information.',
    icon: 'lock',
    sections: [
      {
        heading: 'Public pages',
        body: 'The public site explains the KRONOS platform and shows interactive architectural diagrams and illustrations. Public documentation pages can be read without signing in.',
      },
      {
        heading: 'Workspace preferences',
        body: 'Browser storage keeps lightweight interface preferences such as light or dark theme and view selections, alongside your active session token when signed in.',
      },
      {
        heading: 'Connected backend records',
        body: 'Authenticated workspace actions send requests to the configured KRONOS backend. That service controls authentication, email verification, incident records, audit logs and role-based access permissions.',
      },
      {
        heading: 'External references',
        body: 'Research links open external publisher websites. Those publishers control the data they collect when you visit them.',
      },
    ],
  },
  '/project': {
    title: 'About KRONOS',
    summary:
      'An explainable, multi-agent intelligence platform for connected IoT environments.',
    icon: 'cube',
    sections: [
      {
        heading: 'The question',
        body: 'A growing network can generate more suspicious observations than a person can review individually. An analyst needs to know which device was involved, why traffic looked unusual and what evidence supports a safe next step.',
      },
      {
        heading: 'The platform',
        body: 'KRONOS combines flow-based detection, TreeSHAP explanations, threat knowledge and coordinated investigation. The application brings those outputs together through device context, incident history, response review and reporting.',
      },
      {
        heading: 'The KRONOS interface',
        body: 'The public site introduces the technology through architectural illustrations, while the authenticated KRONOS workspace connects every operational console to live detection, explainability, monitoring and response workflows.',
      },
    ],
  },
}
export function Article() {
  const { pathname } = useLocation()
  const page = articleContent[pathname] ?? articleContent['/documentation']
  const [search, setSearch] = useState('')
  const [filterPath, setFilterPath] = useState(pathname)
  const query = filterPath === pathname ? search : ''
  const sections = page.sections.filter((s) =>
    (s.heading + ' ' + s.body)
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  )
  return (
    <div className="kx-exhibits kx-article">
      <div className="kx-article-hero">
        <div>
          <Link className="kx-breadcrumb" to="/">
            KRONOS home
          </Link>
          <h1>{page.title}</h1>
          <p>{page.summary}</p>
        </div>
        <div className="kx-article-emblem" aria-hidden="true">
          <Symbol size={55} name={page.icon} />
        </div>
      </div>
      <div className="kx-article-body">
        <nav aria-label="Public resources">
          {Object.entries(articleContent).map(([path, info]) => (
            <Link
              key={path}
              className={path === pathname ? 'is-chosen' : ''}
              to={path}
              aria-current={path === pathname ? 'page' : undefined}
            >
              <Symbol name={info.icon} size={17} />
              {info.title}
            </Link>
          ))}
        </nav>
        <div className="kx-article-read">
          {pathname === '/documentation' && (
            <label className="kx-doc-filter">
              Find a topic
              <input
                type="search"
                placeholder="Search documentation"
                value={query}
                onChange={(e) => {
                  setFilterPath(pathname)
                  setSearch(e.target.value)
                }}
              />
            </label>
          )}
          {sections.length === 0 ? (
            <p role="status">No topics match “{query}”.</p>
          ) : (
            sections.map((s) => (
              <section key={s.heading}>
                <h2>{s.heading}</h2>
                <p>{s.body}</p>
              </section>
            ))
          )}
          {pathname === '/technology' && <Explanation />}
          {pathname === '/research' && (
            <section>
              <h2>Primary references</h2>
              <ul>
                {sources.map((s) => (
                  <li key={s.title}>
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.publisher} · {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
