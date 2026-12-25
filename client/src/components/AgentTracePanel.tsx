import { AgentTraceStep } from '@shared/types';

interface AgentTracePanelProps {
  trace: AgentTraceStep[];
  title: string;
  mode: string;
  modelUsed: string;
}

export function AgentTracePanel({ trace, title, mode, modelUsed }: AgentTracePanelProps) {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div>
          <h3>{title}</h3>
          <p className="sub-note--paper">
            Every planning step, tool call, offer verification, self-correction, and human approval gate executed by the agent.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <span className="status-tag status-tag--cobalt">Engine: {mode}</span>
          <span className="status-tag">Model: {modelUsed}</span>
        </div>
      </div>

      <div className="trace-list">
        {trace.map((step) => {
          const tagClass =
            step.phase === 'self_correction'
              ? 'status-tag--error'
              : step.phase === 'approval_gate'
                ? 'status-tag--amber'
                : step.phase === 'tool_result'
                  ? 'status-tag--green'
                  : 'status-tag--cobalt';

          return (
            <div key={`${step.step}-${step.title}`} className="trace-row">
              <div className="trace-step-num num">#{String(step.step).padStart(2, '0')}</div>
              <div>
                <span className={`status-tag ${tagClass}`}>{step.phase.replace('_', ' ')}</span>
                {step.toolName && <div className="trace-code">{step.toolName}</div>}
              </div>
              <div>
                <strong>{step.title}</strong>
                <div style={{ marginTop: '4px', fontSize: 'var(--text-sm)' }}>{step.outputSummary}</div>
                {step.inputSummary && <div className="trace-code">Input: {step.inputSummary}</div>}
                {step.reasoning && <div className="trace-code">Reason: {step.reasoning}</div>}
              </div>
              <div className="num" style={{ textAlign: 'end', fontSize: 'var(--text-xs)' }}>
                {typeof step.durationMs === 'number' ? `${step.durationMs} ms` : '—'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
