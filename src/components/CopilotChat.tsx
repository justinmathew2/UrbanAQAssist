import { KeyRound, Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type {
  AssistantPlan,
  ChatMessage,
  CopilotResponse,
  HouseholdProfile,
  LocationInfo,
} from '@shared/types';
import { askCopilotApi } from '../api/client';

interface CopilotChatProps {
  location: LocationInfo;
  profile: HouseholdProfile;
  plan: AssistantPlan;
  simulateSevereSmog: boolean;
}

interface RichTurn {
  role: 'user' | 'assistant';
  content: string;
  meta?: CopilotResponse;
}

const QUICK_PROMPTS = [
  'Is it safe for my child or elderly parents to walk outside today, and when?',
  'Should I open windows right now, and how do I clean indoor air cheaply?',
  'What is the biggest weekly emission & health impact my family can make?',
];

export function CopilotChat({
  location,
  profile,
  plan,
  simulateSevereSmog,
}: CopilotChatProps) {
  const [turns, setTurns] = useState<RichTurn[]>([
    {
      role: 'assistant',
      content: `Hello! I am monitoring ${location.name} (US AQI ${plan.snapshot.current.usAqi}, ${plan.classification.label}). Ask me anything about safe outdoor timing, indoor air hacks, or the direct impact of your choices.`,
    },
  ]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [optionalKey, setOptionalKey] = useState('');

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 2 || loading) return;

    const history: ChatMessage[] = turns.slice(-6).map((t) => ({
      role: t.role,
      content: t.content,
    }));

    setTurns((prev) => [...prev, { role: 'user', content: trimmed }]);
    setQuestion('');
    setError(null);
    setLoading(true);

    try {
      const reply = await askCopilotApi({
        location,
        profile,
        question: trimmed,
        history,
        simulateSevereSmog,
        optionalApiKey: optionalKey || undefined,
      });

      setTurns((prev) => [
        ...prev,
        { role: 'assistant', content: reply.answer, meta: reply },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <div className="stack">
      <div className="item-card" style={{ background: 'var(--surface-muted)' }}>
        <div className="item-header">
          <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Sparkles size={18} aria-hidden="true" />
            Grounded GenAI Smog Copilot
          </h3>
          <button
            type="button"
            className="btn"
            onClick={() => setShowKeyBox((v) => !v)}
            aria-expanded={showKeyBox}
          >
            <KeyRound size={14} aria-hidden="true" />
            {optionalKey ? 'Session Gemini Key Active' : 'Optional Gemini Key'}
          </button>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Answers are strictly grounded in {location.name}&apos;s live telemetry, your household profile, and computed impact numbers.
        </p>

        {showKeyBox && (
          <div className="field-group" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="optional-gemini-key">
              Optional Gemini API Key (kept in memory for this session only, never stored)
            </label>
            <input
              id="optional-gemini-key"
              type="password"
              className="input"
              value={optionalKey}
              onChange={(e) => setOptionalKey(e.target.value)}
              placeholder="Paste AIza... to use live Gemini 2.5 Flash (leave blank for built-in grounded engine)"
            />
          </div>
        )}
      </div>

      <div className="preset-chips" role="group" aria-label="Suggested questions">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="chip"
            onClick={() => void submitQuestion(prompt)}
            disabled={loading}
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="chat-log" role="log" aria-live="polite" aria-label="Copilot conversation">
        {turns.map((turn, index) => (
          <div
            key={`${turn.role}-${index}`}
            className={`chat-bubble ${
              turn.role === 'user' ? 'chat-user' : 'chat-assistant'
            }`}
          >
            <div style={{ whiteSpace: 'pre-line', fontSize: '0.92rem' }}>{turn.content}</div>
            {turn.meta && (
              <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {turn.meta.highlights.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.84rem' }}>
                    {turn.meta.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                )}
                <div className="impact-pill" style={{ alignSelf: 'flex-start' }}>
                  {turn.meta.directImpactNote}
                </div>
                <span className="muted" style={{ fontSize: '0.75rem' }}>
                  Engine: {turn.meta.model}
                </span>
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="chat-bubble chat-assistant muted">
            Analyzing live dispersion window and household impact...
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="muted" style={{ color: '#991b1b', margin: 0 }}>
          {error}
        </p>
      )}

      <form className="search-row" onSubmit={handleFormSubmit}>
        <div className="search-input-wrap">
          <input
            type="text"
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about school walks, cooking smoke, N95 masks, or CO2e savings..."
            aria-label="Ask the UrbanAQ copilot"
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading || question.trim().length < 2}>
          <Send size={16} aria-hidden="true" />
          Ask Copilot
        </button>
      </form>
    </div>
  );
}

