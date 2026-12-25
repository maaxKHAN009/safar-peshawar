import { AgentTraceStep } from '@shared/types';

interface AgentTracePanelProps {
  trace: AgentTraceStep[];
  mode: string;
  modelUsed: string;
}

export function AgentTracePanel({ trace, mode, modelUsed }: AgentTracePanelProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <h3>How Safar built and checked your plan</h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <span className="tag tag--accent">
            {mode === 'vertex-ai' ? 'Google Cloud Vertex AI' : 'Local verification mode'}
          </span>
          <span className="tag">{modelUsed}</span>
        </div>
      </div>

      <div className="clean-list">
        {trace.map((step) => {
          const badgeClass =
            step.phase === 'approval_gate'
              ? 'tag tag--warn'
              : step.phase === 'self_correction'
                ? 'tag tag--error'
                : 'tag tag--accent';

          return (
            <div key={`${step.step}-${step.title}`} className="trace-item">
              <span className="num" style={{ fontWeight: 600, color: 'var(--color-muted)' }}>
                {step.step}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong>{step.title}</strong>
                  <span className={badgeClass}>{step.phase.replace('_', ' ')}</span>
                </div>
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)' }}>
                  {step.outputSummary}
                </span>
                {step.toolName && <span className="mono-note">{step.toolName}</span>}
              </div>
              <span className="mono-note num">
                {typeof step.durationMs === 'number' ? `${step.durationMs} ms` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
