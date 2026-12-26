import { useEffect, useState } from 'react';
import {
  Check,
  CloudRain,
  Copy,
  Mic,
  MicOff,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  ItineraryPlan,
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

const PLAN_PROGRESS_STEPS = [
  'Checking live Peshawar weather',
  'Finding easy-walk family places',
  'Checking active local offers',
  'Calculating Peshawar drive times',
  'Checking Plan A & Plan B budgets',
  'Writing your comparison',
];

const REPLAN_PROGRESS_STEPS = [
  'Checking midday rain & early closure',
  'Keeping finished morning stops locked',
  'Finding nearby indoor replacements',
  'Verifying afternoon offers',
  'Checking remaining budget & times',
];

type ViewMode = 'plan' | 'how' | 'places';

function formatPlanForWhatsApp(plan: ItineraryPlan, budgetPkr: number): string {
  const lines = [
    `*Safar Peshawar — ${plan.label}*`,
    `Total: Rs ${plan.totalNetCostPkr.toLocaleString()} (Budget: Rs ${budgetPkr.toLocaleString()} | Saved Rs ${plan.totalOfferSavingsPkr.toLocaleString()} with offers)`,
    '',
  ];
  for (const s of plan.stops) {
    const offerNote = s.offerApplied ? ` [Saved Rs ${s.offerApplied.savingsPkr}]` : '';
    const statusNote =
      s.status === 'completed' ? ' (Done)' : s.status === 'replaced' ? ' (Updated)' : '';
    lines.push(
      `${s.stopNumber}. ${s.arrivalTime}–${s.departureTime} | ${s.venueName} (${s.zone}) — Rs ${s.netCostPkr.toLocaleString()}${offerNote}${statusNote}`
    );
  }
  lines.push('', `Car rides total: Rs ${plan.totalTransportPkr.toLocaleString()} (${plan.totalTravelMins} min)`);
  lines.push(`Money left under budget: Rs ${plan.budgetRemainingPkr.toLocaleString()}`);
  return lines.join('\n');
}

export function App() {
  const [lang, setLang] = useState<SupportedLanguage>('en');
  const copy = COPY[lang];

  // Light / Dark Mode
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('safar-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    try {
      localStorage.setItem('safar-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const [liveWeather, setLiveWeather] = useState<WeatherSnapshot | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [offers, setOffers] = useState<LocalOffer[]>([]);

  // Simple Planner Inputs
  const [prompt, setPrompt] = useState(OFFICIAL_PROMPTS.en);
  const [showDetails, setShowDetails] = useState(false);
  const [budgetPkr, setBudgetPkr] = useState(8000);
  const [dayOfWeek, setDayOfWeek] = useState('Saturday');
  const [dateIso, setDateIso] = useState('2026-12-26');
  const [startZone, setStartZone] = useState<PeshawarZone>('University Town');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('18:30');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(2);
  const [seniors, setSeniors] = useState(1);

  // Voice & Copy
  const [recording, setRecording] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  // Results & Interactive Map Focus
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [loadingReplan, setLoadingReplan] = useState(false);
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [lastRequest, setLastRequest] = useState<PlanRequest | null>(null);
  const [planResult, setPlanResult] = useState<PlanResponse | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<'planA' | 'planB'>('planA');
  const [confirmedPlanId, setConfirmedPlanId] = useState<'planA' | 'planB' | null>(null);
  const [focusedStopNumber, setFocusedStopNumber] = useState<number | null>(null);

  // Midday Change Controls
  const [showCustomDisruption, setShowCustomDisruption] = useState(false);
  const [disruptionTime, setDisruptionTime] = useState('12:45');
  const [completedStopCount, setCompletedStopCount] = useState(2);
  const [rainStarted, setRainStarted] = useState(true);
  const [earlyClosureVenueId, setEarlyClosureVenueId] = useState('');
  const [earlyClosureTime, setEarlyClosureTime] = useState('13:00');
  const [replanResult, setReplanResult] = useState<ReplanResponse | null>(null);
  const [replanConfirmed, setReplanConfirmed] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('plan');

  useEffect(() => {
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

  // Live elapsed timer + smooth paced progress while Gemini calls tools
  useEffect(() => {
    if (!loadingPlan && !loadingReplan) {
      setElapsedSecs(0);
      return;
    }
    setElapsedSecs(0);
    const id = window.setInterval(() => {
      setElapsedSecs((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [loadingPlan, loadingReplan]);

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
      setErrorMsg('Voice input is not supported in this browser. Please type your request.');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = lang === 'en' ? 'en-PK' : 'ur-PK';
    recognition.interimResults = false;
    setRecording(true);
    setErrorMsg(null);

    recognition.onresult = (event: { results: { 0: { 0: { transcript: string } } } }) => {
      setPrompt(event.results[0][0].transcript);
      setRecording(false);
    };
    recognition.onerror = () => setRecording(false);
    recognition.onend = () => setRecording(false);
    recognition.start();
  }

  async function runPlan(override?: PlanRequest) {
    setLoadingPlan(true);
    setErrorMsg(null);
    setReplanResult(null);
    setReplanConfirmed(false);
    setConfirmedPlanId(null);
    setFocusedStopNumber(null);

    const payload: PlanRequest = override ?? {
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
      if (!res.ok) throw new Error(data.error || 'Could not create plan.');

      const typed = data as PlanResponse;
      setLastRequest(payload);
      setPlanResult(typed);
      setLiveWeather(typed.weather);
      setSelectedPlanId(typed.comparison.recommendedPlanId);

      const recPlan = typed.comparison.recommendedPlanId === 'planA' ? typed.planA : typed.planB;
      if (recPlan.stops[2]) setEarlyClosureVenueId(recPlan.stops[2].venueId);
      setViewMode('plan');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoadingPlan(false);
    }
  }

  function handleFamilyDemo() {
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

    runPlan({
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

  function handleConfirmPlan() {
    setConfirmedPlanId(selectedPlanId);
    if (planResult) {
      const picked = selectedPlanId === 'planA' ? planResult.planA : planResult.planB;
      if (picked.stops[2]) setEarlyClosureVenueId(picked.stops[2].venueId);
    }
  }

  async function handleReplan(useDefaultMiddayTest: boolean) {
    if (!planResult || !lastRequest) return;
    const activeId = confirmedPlanId ?? selectedPlanId;
    const chosenPlan = activeId === 'planA' ? planResult.planA : planResult.planB;

    const targetVenue = useDefaultMiddayTest
      ? chosenPlan.stops[2]?.venueId ?? earlyClosureVenueId
      : earlyClosureVenueId;

    if (useDefaultMiddayTest) {
      setConfirmedPlanId(activeId);
      setDisruptionTime('12:45');
      setCompletedStopCount(2);
      setRainStarted(true);
      setEarlyClosureVenueId(targetVenue);
      setEarlyClosureTime('13:00');
    }

    setLoadingReplan(true);
    setErrorMsg(null);
    setReplanConfirmed(false);
    setFocusedStopNumber(null);

    try {
      const res = await fetch('/api/replan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalRequest: lastRequest,
          approvedPlan: chosenPlan,
          disruption: {
            currentTime: useDefaultMiddayTest ? '12:45' : disruptionTime,
            completedStopCount: useDefaultMiddayTest ? 2 : completedStopCount,
            rainStarted: useDefaultMiddayTest ? true : rainStarted,
            earlyClosureVenueId: targetVenue || undefined,
            earlyClosureTime: targetVenue
              ? useDefaultMiddayTest
                ? '13:00'
                : earlyClosureTime
              : undefined,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not rebuild plan.');

      const typed = data as ReplanResponse;
      setReplanResult(typed);
      setLiveWeather(typed.weather);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoadingReplan(false);
    }
  }

  async function handleCopyWhatsApp() {
    if (!displayedPlan) return;
    const text = formatPlanForWhatsApp(displayedPlan, lastRequest?.budgetPkr ?? budgetPkr);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhatsApp(true);
      window.setTimeout(() => setCopiedWhatsApp(false), 2200);
    } catch {
      setErrorMsg('Could not copy automatically — please copy from your plan details.');
    }
  }

  const totalPeople = Number(adults) + Number(children) + Number(seniors);
  const displayedPlan = replanResult
    ? replanResult.replannedItinerary
    : planResult
      ? selectedPlanId === 'planA'
        ? planResult.planA
        : planResult.planB
      : null;

  const combinedTrace = replanResult
    ? [
        ...(planResult?.trace ?? []),
        ...replanResult.trace.map((t, idx) => ({
          ...t,
          step: (planResult?.trace.length ?? 0) + idx + 1,
        })),
      ]
    : planResult?.trace ?? [];

  const activeProgressSteps = loadingReplan ? REPLAN_PROGRESS_STEPS : PLAN_PROGRESS_STEPS;
  const currentStepIdx = Math.min(activeProgressSteps.length - 1, Math.floor(elapsedSecs / 2.6));
  // Asymptotic curve so the bar smoothly approaches 92% while Gemini finishes without ever appearing frozen at 100%
  const progressRatio = Math.min(0.92, 0.14 + (1 - Math.exp(-elapsedSecs / 9)) * 0.8);

  return (
    <div className="app-shell" dir={copy.dir}>
      <header className="topbar">
        <div className="container topbar-inner">
          <a href="#top" className="brand-mark">
            <span>{copy.brand}</span>
          </a>

          <div className="topbar-right">
            {liveWeather && (
              <div className={`weather-pill ${liveWeather.isRaining ? 'weather-pill--rain' : ''}`}>
                {liveWeather.isRaining ? (
                  <CloudRain size={15} aria-hidden="true" />
                ) : (
                  <Sun size={15} aria-hidden="true" />
                )}
                <span className="num">{liveWeather.temperatureC}°C</span>
                <span>{liveWeather.condition}</span>
              </div>
            )}

            <button
              type="button"
              className="theme-toggle"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
            >
              {darkMode ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>

            <div className="lang-switch" role="group" aria-label="Language">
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

      <main id="top" className="container main-wrap">
        <section className="hero-split">
          <div className="hero-left">
            <div className="hero-heading-group">
              <h1 className="hero-title">{copy.heroTitle}</h1>
              <p className="hero-sub">{copy.heroSub}</p>
            </div>

            {errorMsg && (
              <div className="error-alert" role="alert">
                {errorMsg}
              </div>
            )}

            {(loadingPlan || loadingReplan) && (
              <div className="progress-card" role="status" aria-live="polite">
                <div className="progress-head">
                  <span>{activeProgressSteps[currentStepIdx]}...</span>
                  <span className="quiet-meta num">
                    {elapsedSecs}s
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ transform: `scaleX(${progressRatio})` }}
                  />
                </div>
                <div className="progress-steps">
                  {activeProgressSteps.map((label, i) => (
                    <span
                      key={label}
                      className={`tag ${i <= currentStepIdx ? 'tag--accent' : ''}`}
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="card request-card">
              <div className="prompt-field">
                <label htmlFor="plan-prompt">{copy.promptLabel}</label>
                <div className="prompt-input-wrap">
                  <textarea
                    id="plan-prompt"
                    className="prompt-textarea"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                  <button
                    type="button"
                    className={`mic-btn ${recording ? 'mic-btn--active' : ''}`}
                    onClick={handleVoiceInput}
                    aria-label={recording ? 'Stop voice input' : 'Speak your plan'}
                  >
                    {recording ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>
                </div>
              </div>

              <div className="summary-chips">
                <span className="info-chip num">Rs {budgetPkr.toLocaleString()}</span>
                <span className="info-chip num">{totalPeople} people</span>
                <span className="info-chip">{dayOfWeek}</span>
                <span className="info-chip">{startZone}</span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setShowDetails((v) => !v)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  {showDetails ? copy.hideDetails : copy.editDetails}
                </button>
              </div>

              {showDetails && (
                <div className="details-drawer">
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
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="zone-select">{copy.startAreaLabel}</label>
                    <select
                      id="zone-select"
                      value={startZone}
                      onChange={(e) => setStartZone(e.target.value as PeshawarZone)}
                    >
                      {ZONES.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                  </div>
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
                    <label htmlFor="seniors-input">{copy.eldersLabel}</label>
                    <input
                      id="seniors-input"
                      type="number"
                      min={0}
                      max={6}
                      value={seniors}
                      onChange={(e) => setSeniors(Number(e.target.value))}
                    />
                  </div>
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
              )}

              <div className="action-row">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => runPlan()}
                  disabled={loadingPlan}
                >
                  {loadingPlan ? copy.planningBtn : copy.planBtn}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={handleFamilyDemo}
                  disabled={loadingPlan}
                >
                  {copy.demoBtn}
                </button>
              </div>
            </div>
          </div>

          <PeshawarMap
            stops={displayedPlan?.stops ?? []}
            allVenues={venues}
            planTitle={displayedPlan ? displayedPlan.label : 'Peshawar map'}
            isRaining={Boolean(liveWeather?.isRaining)}
            darkMode={darkMode}
            focusedStopNumber={focusedStopNumber}
            onSelectStop={(num) => setFocusedStopNumber(num)}
          />
        </section>

        {(planResult || viewMode !== 'plan') && (
          <section className="results-section">
            <div className="view-bar">
              <div className="view-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'plan'}
                  className={`view-tab ${viewMode === 'plan' ? 'view-tab--active' : ''}`}
                  onClick={() => setViewMode('plan')}
                >
                  {copy.tabPlan}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'how'}
                  className={`view-tab ${viewMode === 'how' ? 'view-tab--active' : ''}`}
                  onClick={() => setViewMode('how')}
                >
                  {copy.tabHow}
                  {combinedTrace.length > 0 && (
                    <span className="quiet-meta num">({combinedTrace.length})</span>
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'places'}
                  className={`view-tab ${viewMode === 'places' ? 'view-tab--active' : ''}`}
                  onClick={() => setViewMode('places')}
                >
                  {copy.tabPlaces}
                </button>
              </div>

              {displayedPlan && viewMode === 'plan' && (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={handleCopyWhatsApp}
                >
                  {copiedWhatsApp ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copiedWhatsApp ? copy.copiedWhatsApp : copy.copyWhatsApp}
                </button>
              )}
            </div>

            {viewMode === 'plan' && planResult && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {!replanResult && (
                  <>
                    <div className="plan-choice-grid" role="tablist" aria-label="Choose a plan">
                      {(['planA', 'planB'] as const).map((pid) => {
                        const p = pid === 'planA' ? planResult.planA : planResult.planB;
                        const isRecommended = planResult.comparison.recommendedPlanId === pid;
                        const isSelected = selectedPlanId === pid;

                        return (
                          <button
                            key={pid}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            className={`plan-choice-card ${isSelected ? 'plan-choice-card--active' : ''}`}
                            onClick={() => {
                              setSelectedPlanId(pid);
                              setConfirmedPlanId(null);
                              setFocusedStopNumber(null);
                            }}
                          >
                            <div className="plan-choice-top">
                              <strong>{p.label}</strong>
                              {isRecommended && <span className="tag tag--green">Best match</span>}
                            </div>
                            <span className="plan-choice-price num">
                              Rs {p.totalNetCostPkr.toLocaleString()}
                            </span>
                            <span className="quiet-meta num">
                              Saves Rs {p.totalOfferSavingsPkr.toLocaleString()} · {p.totalTravelMins} min drive
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <p className="quiet-meta">{planResult.comparison.headline}</p>

                    {!confirmedPlanId ? (
                      <div className="action-banner">
                        <div className="action-banner-text">
                          <span className="action-banner-title">{copy.confirmQuestion}</span>
                          <span className="action-banner-sub">
                            {planResult.approvalGate.actionSummary}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn--primary"
                          onClick={handleConfirmPlan}
                        >
                          <Check size={16} aria-hidden="true" />
                          {copy.confirmBtn}
                        </button>
                      </div>
                    ) : (
                      <div className="action-banner action-banner--warn">
                        <div className="action-banner-text">
                          <span className="action-banner-title">
                            {copy.confirmedTitle} — {copy.rainQuestion}
                          </span>
                          <span className="action-banner-sub">
                            Keep your morning stops locked and rebuild the afternoon within your remaining budget.
                          </span>
                        </div>
                        <div className="action-row">
                          <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => handleReplan(true)}
                            disabled={loadingReplan}
                          >
                            <CloudRain size={16} aria-hidden="true" />
                            {loadingReplan ? copy.replanningBtn : copy.rainBtn}
                          </button>
                          <button
                            type="button"
                            className="text-link-btn"
                            onClick={() => setShowCustomDisruption((v) => !v)}
                          >
                            {copy.customDisruption}
                          </button>
                        </div>
                      </div>
                    )}

                    {confirmedPlanId && showCustomDisruption && (
                      <div className="card">
                        <div className="details-drawer" style={{ borderTop: 0, paddingTop: 0 }}>
                          <div className="field">
                            <label htmlFor="disruption-time">Time of change</label>
                            <input
                              id="disruption-time"
                              type="time"
                              value={disruptionTime}
                              onChange={(e) => setDisruptionTime(e.target.value)}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor="completed-stops">Stops already done</label>
                            <select
                              id="completed-stops"
                              value={completedStopCount}
                              onChange={(e) => setCompletedStopCount(Number(e.target.value))}
                            >
                              <option value={1}>Stop 1 done</option>
                              <option value={2}>Stops 1 & 2 done</option>
                              <option value={3}>Stops 1–3 done</option>
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="early-close-venue">Place closing early</label>
                            <select
                              id="early-close-venue"
                              value={earlyClosureVenueId}
                              onChange={(e) => setEarlyClosureVenueId(e.target.value)}
                            >
                              {(confirmedPlanId === 'planB' ? planResult.planB : planResult.planA).stops.map((s) => (
                                <option key={s.venueId} value={s.venueId}>
                                  {s.stopNumber}. {s.venueName}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="action-row" style={{ marginTop: '16px' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={rainStarted}
                              onChange={(e) => setRainStarted(e.target.checked)}
                            />
                            Heavy rain started
                          </label>
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => handleReplan(false)}
                            disabled={loadingReplan}
                          >
                            Rebuild afternoon
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {replanResult && (
                  <>
                    <div
                      className={`action-banner ${replanConfirmed ? 'action-banner--success' : 'action-banner--warn'}`}
                    >
                      <div className="action-banner-text">
                        <span className="action-banner-title">
                          {replanConfirmed ? copy.replanConfirmed : replanResult.approvalGate.actionTitle}
                        </span>
                        <span className="action-banner-sub">{replanResult.explanation}</span>
                      </div>
                      <div className="action-row">
                        {!replanConfirmed && (
                          <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => setReplanConfirmed(true)}
                          >
                            <Check size={16} aria-hidden="true" />
                            {copy.confirmReplanBtn}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => {
                            setReplanResult(null);
                            setReplanConfirmed(false);
                            setFocusedStopNumber(null);
                          }}
                        >
                          Back to original plans
                        </button>
                      </div>
                    </div>

                    <div className="diff-list">
                      {replanResult.diff.map((d) => (
                        <div key={d.stopNumber} className="diff-row">
                          <span
                            className={`tag ${
                              d.changeType === 'completed_locked'
                                ? 'tag--green'
                                : d.changeType === 'replaced'
                                  ? 'tag--warn'
                                  : 'tag--accent'
                            }`}
                          >
                            Stop {d.stopNumber}:{' '}
                            {d.changeType === 'completed_locked'
                              ? 'Done'
                              : d.changeType === 'replaced'
                                ? 'Swapped'
                                : 'Kept'}
                          </span>
                          <span style={{ fontSize: 'var(--text-sm)' }}>
                            {d.changeType === 'replaced'
                              ? `${d.previousVenueName} → ${d.newVenueName}`
                              : d.newVenueName}
                          </span>
                          <span className="quiet-meta num">{d.newTime}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {displayedPlan && (
                  <PlanBoard
                    plan={displayedPlan}
                    budgetPkr={lastRequest?.budgetPkr ?? budgetPkr}
                    language={lang}
                    focusedStopNumber={focusedStopNumber}
                    onFocusStop={(num) => setFocusedStopNumber(num)}
                  />
                )}
              </div>
            )}

            {viewMode === 'how' && (
              <AgentTracePanel
                trace={combinedTrace}
                mode={replanResult?.mode ?? planResult?.mode ?? 'vertex-ai'}
                modelUsed={replanResult?.modelUsed ?? planResult?.modelUsed ?? 'gemini-3.5-flash-lite'}
              />
            )}

            {viewMode === 'places' && <DataExplorer venues={venues} offers={offers} />}
          </section>
        )}

        {!planResult && viewMode === 'plan' && (
          <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-start' }}>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => setViewMode('places')}
            >
              Browse local Peshawar places & active offers ({venues.length})
            </button>
          </div>
        )}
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
