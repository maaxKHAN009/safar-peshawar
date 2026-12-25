import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudRain,
  Compass,
  Cpu,
  Database,
  GitCompare,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  LocalOffer,
  PeshawarZone,
  PlanRequest,
  PlanResponse,
  ReplanResponse,
  SupportedLanguage,
  Venue,
  WeatherSnapshot,
} from '@shared/types';
import { COPY, OFFICIAL_PROMPTS } from './i18n';
import { PeshawarMap } from './components/PeshawarMap';
import { PlanBoard } from './components/PlanBoard';
import { AgentTracePanel } from './components/AgentTracePanel';
import { DataExplorer } from './components/DataExplorer';

const ZONES: PeshawarZone[] = [
  'University Town',
  'Hayatabad',
  'Saddar',
  'Qissa Khwani & Old City',
  'Warsak Road',
  'Ring Road & GT Road',
];

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

type ActiveTab = 'plans' | 'replan' | 'trace' | 'data';

export function App() {
  const [lang, setLang] = useState<SupportedLanguage>('en');
  const copy = COPY[lang];

  const [health, setHealth] = useState<{ aiMode: string; model: string; location: string } | null>(null);
  const [liveWeather, setLiveWeather] = useState<WeatherSnapshot | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [offers, setOffers] = useState<LocalOffer[]>([]);

  // Request Form State (pre-populated with official Category 4 Family Day values)
  const [prompt, setPrompt] = useState(OFFICIAL_PROMPTS.en);
  const [budgetPkr, setBudgetPkr] = useState(8000);
  const [dayOfWeek, setDayOfWeek] = useState('Saturday');
  const [dateIso, setDateIso] = useState('2026-12-26');
  const [startZone, setStartZone] = useState<PeshawarZone>('University Town');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('18:30');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(2);
  const [seniors, setSeniors] = useState(1);

  // Voice Input State (Web Speech API)
  const [recording, setRecording] = useState(false);

  // Agent Results & Workflow State
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [loadingReplan, setLoadingReplan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [lastRequest, setLastRequest] = useState<PlanRequest | null>(null);
  const [planResult, setPlanResult] = useState<PlanResponse | null>(null);
  const [viewingPlanId, setViewingPlanId] = useState<'planA' | 'planB'>('planA');
  const [approvedPlanId, setApprovedPlanId] = useState<'planA' | 'planB' | null>(null);

  // Midday Disruption Controls
  const [disruptionTime, setDisruptionTime] = useState('12:45');
  const [completedStopCount, setCompletedStopCount] = useState(2);
  const [rainStarted, setRainStarted] = useState(true);
  const [earlyClosureVenueId, setEarlyClosureVenueId] = useState('');
  const [earlyClosureTime, setEarlyClosureTime] = useState('13:00');
  const [replanResult, setReplanResult] = useState<ReplanResponse | null>(null);
  const [replanApproved, setReplanApproved] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('plans');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => {});

    fetch('/api/weather')
      .then((r) => r.json())
      .then((d) => setLiveWeather(d))
      .catch(() => {});

    fetch('/api/data')
      .then((r) => r.json())
      .then((d) => {
        setVenues(d.venues ?? []);
        setOffers(d.offers ?? []);
      })
      .catch(() => {});
  }, []);

  function handleLanguageSwitch(nextLang: SupportedLanguage) {
    setLang(nextLang);
    if (Object.values(OFFICIAL_PROMPTS).includes(prompt.trim())) {
      setPrompt(OFFICIAL_PROMPTS[nextLang]);
    }
  }

  function handleVoiceInput() {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg('Browser speech recognition is unavailable in this browser. Please type your request.');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = lang === 'en' ? 'en-PK' : 'ur-PK';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setRecording(true);
    setErrorMsg(null);

    recognition.onresult = (event: { results: { 0: { 0: { transcript: string } } } }) => {
      const transcript = event.results[0][0].transcript;
      setPrompt(transcript);
      setRecording(false);
    };
    recognition.onerror = () => {
      setRecording(false);
    };
    recognition.onend = () => {
      setRecording(false);
    };
    recognition.start();
  }

  async function executePlan(customReq?: PlanRequest) {
    setLoadingPlan(true);
    setErrorMsg(null);
    setReplanResult(null);
    setReplanApproved(false);
    setApprovedPlanId(null);

    const payload: PlanRequest = customReq ?? {
      prompt: prompt.trim() || OFFICIAL_PROMPTS[lang],
      language: lang,
      budgetPkr: Number(budgetPkr),
      dayOfWeek,
      dateIso,
      startTime,
      endTime,
      startZone,
      party: {
        adults: Number(adults),
        children: Number(children),
        seniorsWithLimitedWalking: Number(seniors),
        dietaryPreferences: ['halal', 'mild_for_kids'],
      },
      preferCoveredTransport: Number(seniors) > 0,
      simulateRain: false,
    };

    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const typed = data as PlanResponse;
      setLastRequest(payload);
      setPlanResult(typed);
      setLiveWeather(typed.weather);
      setViewingPlanId(typed.comparison.recommendedPlanId);

      // Pre-select Stop 3 as the early-closing venue for the official midday test
      const recPlan =
        typed.comparison.recommendedPlanId === 'planA' ? typed.planA : typed.planB;
      if (recPlan.stops[2]) {
        setEarlyClosureVenueId(recPlan.stops[2].venueId);
      }

      setActiveTab('plans');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run planning agent.');
    } finally {
      setLoadingPlan(false);
    }
  }

  function handleRunOfficialTest() {
    setBudgetPkr(8000);
    setDayOfWeek('Saturday');
    setDateIso('2026-12-26');
    setStartZone('University Town');
    setStartTime('09:30');
    setEndTime('18:30');
    setAdults(2);
    setChildren(2);
    setSeniors(1);
    setPrompt(OFFICIAL_PROMPTS[lang]);

    executePlan({
      prompt: OFFICIAL_PROMPTS[lang],
      language: lang,
      budgetPkr: 8000,
      dayOfWeek: 'Saturday',
      dateIso: '2026-12-26',
      startTime: '09:30',
      endTime: '18:30',
      startZone: 'University Town',
      party: {
        adults: 2,
        children: 2,
        seniorsWithLimitedWalking: 1,
        dietaryPreferences: ['halal', 'mild_for_kids'],
      },
      preferCoveredTransport: true,
      simulateRain: false,
    });
  }

  function handleApprovePlan(planId: 'planA' | 'planB') {
    setApprovedPlanId(planId);
    setViewingPlanId(planId);
    if (planResult) {
      const picked = planId === 'planA' ? planResult.planA : planResult.planB;
      if (picked.stops[2]) {
        setEarlyClosureVenueId(picked.stops[2].venueId);
      }
    }
    setActiveTab('replan');
  }

  async function handleRunReplan(overrideOfficial?: boolean) {
    if (!planResult || !lastRequest) return;
    const chosenId = approvedPlanId ?? viewingPlanId;
    const chosenPlan = chosenId === 'planA' ? planResult.planA : planResult.planB;

    const targetClosureId = overrideOfficial
      ? chosenPlan.stops[2]?.venueId ?? earlyClosureVenueId
      : earlyClosureVenueId;
    const targetClosureTime = overrideOfficial ? '13:00' : earlyClosureTime;
    const targetTime = overrideOfficial ? '12:45' : disruptionTime;
    const targetCompleted = overrideOfficial ? 2 : completedStopCount;
    const targetRain = overrideOfficial ? true : rainStarted;

    if (overrideOfficial) {
      setApprovedPlanId(chosenId);
      setDisruptionTime('12:45');
      setCompletedStopCount(2);
      setRainStarted(true);
      setEarlyClosureVenueId(targetClosureId);
      setEarlyClosureTime('13:00');
    }

    setLoadingReplan(true);
    setErrorMsg(null);
    setReplanApproved(false);

    try {
      const res = await fetch('/api/replan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalRequest: lastRequest,
          approvedPlan: chosenPlan,
          disruption: {
            currentTime: targetTime,
            completedStopCount: targetCompleted,
            rainStarted: targetRain,
            earlyClosureVenueId: targetClosureId || undefined,
            earlyClosureTime: targetClosureId ? targetClosureTime : undefined,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Replan failed (${res.status})`);
      }

      const typed = data as ReplanResponse;
      setReplanResult(typed);
      setLiveWeather(typed.weather);
      setActiveTab('replan');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run replan agent.');
    } finally {
      setLoadingReplan(false);
    }
  }

  const activePlanForMap =
    activeTab === 'replan' && replanResult
      ? replanResult.replannedItinerary
      : planResult
        ? viewingPlanId === 'planA'
          ? planResult.planA
          : planResult.planB
        : null;

  const activeTrace =
    replanResult && activeTab === 'replan'
      ? replanResult.trace
      : replanResult
        ? [...(planResult?.trace ?? []), ...replanResult.trace.map((t, idx) => ({ ...t, step: (planResult?.trace.length ?? 0) + idx + 1 }))]
        : planResult?.trace ?? [];

  return (
    <div className="app-shell" dir={copy.dir}>
      <header className="topbar">
        <div className="container topbar-inner">
          <a href="#top" className="brand-mark">
            <span className="brand-swatch" aria-hidden="true" />
            <span>{copy.brand}</span>
          </a>

          <div className="topbar-controls">
            {liveWeather && (
              <div
                className={`weather-plate ${liveWeather.isRaining ? 'weather-plate--rain' : ''}`}
                title={liveWeather.advisory}
              >
                {liveWeather.isRaining ? (
                  <CloudRain size={15} aria-hidden="true" />
                ) : (
                  <Sun size={15} aria-hidden="true" />
                )}
                <span className="num">{liveWeather.temperatureC}°C</span>
                <span>{liveWeather.condition}</span>
              </div>
            )}

            {health && (
              <div className="engine-badge" title={`Model: ${health.model} (${health.location})`}>
                <Cpu size={14} aria-hidden="true" />
                <span>{health.aiMode === 'vertex-ai' ? 'Vertex AI Live' : 'Local Tools Mode'}</span>
              </div>
            )}

            <div className="lang-group" role="group" aria-label="Language selector">
              {(['en', 'ur', 'ps'] as SupportedLanguage[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`lang-btn ${lang === code ? 'lang-btn--active' : ''}`}
                  onClick={() => handleLanguageSwitch(code)}
                >
                  {code === 'en' ? 'EN' : code === 'ur' ? 'اردو' : 'پښتو'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero-stage">
          <div className="container hero-grid">
            <div className="hero-copy">
              <h1 className="hero-title">{copy.heroTitle}</h1>
              <p className="hero-lead">{copy.heroLead}</p>

              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handleRunOfficialTest}
                  disabled={loadingPlan}
                >
                  <Play size={16} aria-hidden="true" />
                  {loadingPlan ? copy.planningLabel : copy.runTestBtn}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => executePlan()}
                  disabled={loadingPlan}
                >
                  <Compass size={16} aria-hidden="true" />
                  {copy.planCustomBtn}
                </button>
              </div>

              {errorMsg && (
                <div className="error-banner" role="alert">
                  {errorMsg}
                </div>
              )}

              <div className="planner-panel">
                <div className="field">
                  <label htmlFor="plan-prompt">{copy.promptLabel}</label>
                  <div className="prompt-row">
                    <textarea
                      id="plan-prompt"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                    />
                    <button
                      type="button"
                      className={`icon-btn ${recording ? 'icon-btn--recording' : ''}`}
                      onClick={handleVoiceInput}
                      aria-label={recording ? 'Stop voice input' : 'Speak request'}
                      title="Speak request (English / Urdu)"
                    >
                      {recording ? <MicOff size={18} /> : <Mic size={18} />}
                    </button>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="budget-input">{copy.budgetLabel}</label>
                    <input
                      id="budget-input"
                      type="number"
                      min={1500}
                      max={100000}
                      step={500}
                      value={budgetPkr}
                      onChange={(e) => setBudgetPkr(Number(e.target.value))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="day-select">{copy.dayLabel}</label>
                    <select
                      id="day-select"
                      value={dayOfWeek}
                      onChange={(e) => setDayOfWeek(e.target.value)}
                    >
                      {DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="zone-select">{copy.startZoneLabel}</label>
                    <select
                      id="zone-select"
                      value={startZone}
                      onChange={(e) => setStartZone(e.target.value as PeshawarZone)}
                    >
                      {ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="adults-input">{copy.adultsLabel}</label>
                    <input
                      id="adults-input"
                      type="number"
                      min={1}
                      max={12}
                      value={adults}
                      onChange={(e) => setAdults(Number(e.target.value))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="children-input">{copy.childrenLabel}</label>
                    <input
                      id="children-input"
                      type="number"
                      min={0}
                      max={12}
                      value={children}
                      onChange={(e) => setChildren(Number(e.target.value))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="seniors-input">{copy.seniorsLabel}</label>
                    <input
                      id="seniors-input"
                      type="number"
                      min={0}
                      max={6}
                      value={seniors}
                      onChange={(e) => setSeniors(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="form-grid form-grid--2">
                  <div className="field">
                    <label htmlFor="start-time">{copy.startTimeLabel}</label>
                    <input
                      id="start-time"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="end-time">{copy.endTimeLabel}</label>
                    <input
                      id="end-time"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <PeshawarMap
              stops={activePlanForMap?.stops ?? []}
              allVenues={venues}
              planTitle={activePlanForMap ? activePlanForMap.label : 'Peshawar Local Map'}
              isRaining={Boolean(liveWeather?.isRaining)}
            />
          </div>
        </section>

        <nav className="workspace-nav" aria-label="Agent workspace views">
          <div className="container tab-strip">
            <button
              type="button"
              className={`tab-cell ${activeTab === 'plans' ? 'tab-cell--active' : ''}`}
              onClick={() => setActiveTab('plans')}
            >
              <GitCompare size={16} aria-hidden="true" />
              <span>{copy.tabPlans}</span>
              {planResult && <span className="tab-count">2</span>}
            </button>
            <button
              type="button"
              className={`tab-cell ${activeTab === 'replan' ? 'tab-cell--active' : ''}`}
              onClick={() => setActiveTab('replan')}
            >
              <RefreshCw size={16} aria-hidden="true" />
              <span>{copy.tabReplan}</span>
              {replanResult && <span className="tab-count">Live</span>}
            </button>
            <button
              type="button"
              className={`tab-cell ${activeTab === 'trace' ? 'tab-cell--active' : ''}`}
              onClick={() => setActiveTab('trace')}
            >
              <Cpu size={16} aria-hidden="true" />
              <span>{copy.tabTrace}</span>
              {activeTrace.length > 0 && <span className="tab-count">{activeTrace.length}</span>}
            </button>
            <button
              type="button"
              className={`tab-cell ${activeTab === 'data' ? 'tab-cell--active' : ''}`}
              onClick={() => setActiveTab('data')}
            >
              <Database size={16} aria-hidden="true" />
              <span>{copy.tabData}</span>
            </button>
          </div>
        </nav>

        <section className="workspace-section">
          <div className="container">
            {activeTab === 'plans' && (
              <div>
                {!planResult ? (
                  <div className="planner-panel">
                    <h3>No itinerary generated yet</h3>
                    <p>
                      Click <strong>{copy.runTestBtn}</strong> above to launch the multi-step Peshawar agent, compare two complete 4-stop plans, verify local Bogo offers, and inspect the reasoning trace.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div
                      className={`approval-gate ${approvedPlanId ? 'approval-gate--approved' : ''}`}
                    >
                      <div className="approval-head">
                        <div>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                            {approvedPlanId ? (
                              <CheckCircle2 size={18} aria-hidden="true" />
                            ) : (
                              <ShieldCheck size={18} aria-hidden="true" />
                            )}
                            <span>
                              {approvedPlanId
                                ? `${copy.approvedBanner} (${approvedPlanId === 'planA' ? planResult.planA.label : planResult.planB.label})`
                                : planResult.approvalGate.actionTitle}
                            </span>
                          </div>
                          {!approvedPlanId && (
                            <p style={{ marginTop: '6px', fontSize: 'var(--text-sm)' }}>
                              {planResult.approvalGate.actionSummary}
                            </p>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => handleApprovePlan('planA')}
                          >
                            {copy.approvePlanA}
                          </button>
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => handleApprovePlan('planB')}
                          >
                            {copy.approvePlanB}
                          </button>
                        </div>
                      </div>
                      {!approvedPlanId && (
                        <ul className="approval-list">
                          {planResult.approvalGate.commitments.map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="comparison-plate">
                      <div>
                        <span className="status-tag status-tag--cobalt" style={{ marginBottom: '8px' }}>
                          Recommended: {planResult.comparison.recommendedPlanId === 'planA' ? 'Plan A' : 'Plan B'}
                        </span>
                        <h3>{planResult.comparison.headline}</h3>
                        <p style={{ marginTop: '8px', fontSize: 'var(--text-sm)' }}>
                          {planResult.comparison.reasoning}
                        </p>
                      </div>
                      <div>
                        <strong>Trade-offs & Rejected Options</strong>
                        <ul className="approval-list" style={{ marginTop: '8px' }}>
                          {planResult.comparison.tradeoffs.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                          {planResult.comparison.rejectedOptionsSummary.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="plan-switcher" role="tablist" aria-label="Compare Plan A and Plan B">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={viewingPlanId === 'planA'}
                        className={`plan-pick-btn ${viewingPlanId === 'planA' ? 'plan-pick-btn--active' : ''}`}
                        onClick={() => setViewingPlanId('planA')}
                      >
                        <strong>{planResult.planA.label}</strong>
                        <span className="plan-pick-figure num">
                          Rs {planResult.planA.totalNetCostPkr.toLocaleString()} net (saves Rs{' '}
                          {planResult.planA.totalOfferSavingsPkr.toLocaleString()})
                        </span>
                        <span style={{ fontSize: 'var(--text-xs)' }}>{planResult.planA.theme}</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={viewingPlanId === 'planB'}
                        className={`plan-pick-btn ${viewingPlanId === 'planB' ? 'plan-pick-btn--active' : ''}`}
                        onClick={() => setViewingPlanId('planB')}
                      >
                        <strong>{planResult.planB.label}</strong>
                        <span className="plan-pick-figure num">
                          Rs {planResult.planB.totalNetCostPkr.toLocaleString()} net (saves Rs{' '}
                          {planResult.planB.totalOfferSavingsPkr.toLocaleString()})
                        </span>
                        <span style={{ fontSize: 'var(--text-xs)' }}>{planResult.planB.theme}</span>
                      </button>
                    </div>

                    <PlanBoard
                      plan={viewingPlanId === 'planA' ? planResult.planA : planResult.planB}
                      budgetPkr={lastRequest?.budgetPkr ?? budgetPkr}
                      language={lang}
                    />
                  </div>
                )}
              </div>
            )}

            {activeTab === 'replan' && (
              <div>
                {!planResult ? (
                  <div className="planner-panel">
                    <h3>Generate and approve a morning plan first</h3>
                    <p>
                      Run the initial Family of 5 (Rs 8,000) plan first, then simulate midday rain and an early venue closure here.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="disruption-box">
                      <div className="approval-head">
                        <div>
                          <h3>{copy.disruptionTitle}</h3>
                          <p className="sub-note--paper">
                            Simulates midday changes halfway through the day while locking completed morning stops and recalculating remaining money & time.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn btn--amber"
                          onClick={() => handleRunReplan(true)}
                          disabled={loadingReplan}
                        >
                          <CloudRain size={16} aria-hidden="true" />
                          {loadingReplan ? copy.replanningLabel : copy.triggerOfficialTestBtn}
                        </button>
                      </div>

                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="disruption-time">Disruption time</label>
                          <input
                            id="disruption-time"
                            type="time"
                            value={disruptionTime}
                            onChange={(e) => setDisruptionTime(e.target.value)}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="completed-stops">Stops already completed (locked)</label>
                          <select
                            id="completed-stops"
                            value={completedStopCount}
                            onChange={(e) => setCompletedStopCount(Number(e.target.value))}
                          >
                            <option value={1}>Stop 1 completed</option>
                            <option value={2}>Stops 1 & 2 completed</option>
                            <option value={3}>Stops 1, 2 & 3 completed</option>
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="early-closure-venue">Venue closing early</label>
                          <select
                            id="early-closure-venue"
                            value={earlyClosureVenueId}
                            onChange={(e) => setEarlyClosureVenueId(e.target.value)}
                          >
                            {(approvedPlanId === 'planB' ? planResult.planB : planResult.planA).stops.map(
                              (s) => (
                                <option key={s.venueId} value={s.venueId}>
                                  Stop {s.stopNumber}: {s.venueName}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={rainStarted}
                            onChange={(e) => setRainStarted(e.target.checked)}
                          />
                          Midday heavy rain started
                        </label>

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <label htmlFor="early-close-time" style={{ fontSize: 'var(--text-xs)' }}>
                            Closes early at:
                          </label>
                          <input
                            id="early-close-time"
                            type="time"
                            value={earlyClosureTime}
                            onChange={(e) => setEarlyClosureTime(e.target.value)}
                            style={{
                              border: 'var(--rule-bar) solid var(--color-ink)',
                              padding: '6px 8px',
                              background: 'var(--color-paper)',
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => handleRunReplan(false)}
                          disabled={loadingReplan}
                        >
                          <RefreshCw size={14} aria-hidden="true" />
                          Run Custom Replan
                        </button>
                      </div>
                    </div>

                    {replanResult && (
                      <div>
                        <div
                          className={`approval-gate ${replanApproved ? 'approval-gate--approved' : ''}`}
                        >
                          <div className="approval-head">
                            <div>
                              <strong>
                                {replanApproved
                                  ? copy.replanApprovedBanner
                                  : replanResult.approvalGate.actionTitle}
                              </strong>
                              <p style={{ marginTop: '6px', fontSize: 'var(--text-sm)' }}>
                                {replanResult.explanation}
                              </p>
                            </div>
                            {!replanApproved && (
                              <button
                                type="button"
                                className="btn btn--primary btn--sm"
                                onClick={() => setReplanApproved(true)}
                              >
                                <CheckCircle2 size={15} aria-hidden="true" />
                                {copy.approveReplanBtn}
                              </button>
                            )}
                          </div>
                        </div>

                        <h3 style={{ marginBottom: '12px' }}>
                          Before vs. After Replan Diff (Spent so far: Rs{' '}
                          {replanResult.spentSoFarPkr.toLocaleString()} | Remaining budget before rebuild: Rs{' '}
                          {replanResult.remainingBudgetPkr.toLocaleString()})
                        </h3>

                        <div className="diff-table-wrap">
                          <table className="diff-table">
                            <thead>
                              <tr>
                                <th>Stop</th>
                                <th>Change</th>
                                <th>Previous Plan</th>
                                <th>Rebuilt Plan</th>
                                <th>Cost Delta</th>
                                <th>Reason</th>
                              </tr>
                            </thead>
                            <tbody>
                              {replanResult.diff.map((row) => (
                                <tr key={row.stopNumber}>
                                  <td className="num">#{row.stopNumber}</td>
                                  <td>
                                    <span
                                      className={`status-tag ${
                                        row.changeType === 'completed_locked'
                                          ? 'status-tag--green'
                                          : row.changeType === 'replaced'
                                            ? 'status-tag--amber'
                                            : 'status-tag--cobalt'
                                      }`}
                                    >
                                      {row.changeType.replace('_', ' ')}
                                    </span>
                                  </td>
                                  <td>
                                    <div>{row.previousVenueName}</div>
                                    <div className="sub-note--paper num">{row.previousTime}</div>
                                  </td>
                                  <td>
                                    <strong>{row.newVenueName}</strong>
                                    <div className="sub-note--paper num">{row.newTime}</div>
                                  </td>
                                  <td className="num">
                                    {row.costDeltaPkr > 0
                                      ? `+Rs ${row.costDeltaPkr}`
                                      : row.costDeltaPkr < 0
                                        ? `-Rs ${Math.abs(row.costDeltaPkr)}`
                                        : 'Rs 0'}
                                  </td>
                                  <td>{row.reason}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <PlanBoard
                          plan={replanResult.replannedItinerary}
                          budgetPkr={lastRequest?.budgetPkr ?? budgetPkr}
                          language={lang}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'trace' && (
              <div>
                {activeTrace.length === 0 ? (
                  <div className="planner-panel">
                    <h3>Agent reasoning trace will appear here</h3>
                    <p>
                      Run a plan to inspect each tool invocation, weather check, offer validation, self-correction, and human approval gate.
                    </p>
                  </div>
                ) : (
                  <AgentTracePanel
                    trace={activeTrace}
                    title="Autonomous Multi-Step Agent Trace"
                    mode={replanResult?.mode ?? planResult?.mode ?? 'vertex-ai'}
                    modelUsed={replanResult?.modelUsed ?? planResult?.modelUsed ?? 'gemini-2.5-flash'}
                  />
                )}
              </div>
            )}

            {activeTab === 'data' && <DataExplorer venues={venues} offers={offers} />}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>{copy.footerLeft}</span>
          <span>{copy.footerRight}</span>
        </div>
      </footer>
    </div>
  );
}
