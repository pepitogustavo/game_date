import { useState } from 'react';
import { api } from '../api.js';

const CLASSES = [
  { id: 'charmer', label: 'Charmer', stats: 'Charm 8 · Wit 6 · Adventure 5', blurb: 'Chemistry comes easily. Legendary matches notice you first.' },
  { id: 'tactician', label: 'Tactician', stats: 'Wit 8 · Charm 6 · Adventure 5', blurb: 'You read the room, pick the line, and win the match.' },
  { id: 'explorer', label: 'Explorer', stats: 'Adventure 8 · Charm 6 · Wit 5', blurb: 'You turn a plan into a story worth telling.' },
];

const HIGHLIGHTS = ['Live world map of real activities', 'Verified photos only — no AI, no avatars', 'Meetups you both plan and confirm'];

export default function AuthScreen({ onAuthed, toast, onExplore }) {
  const [mode, setMode] = useState('signup');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [archetype, setArchetype] = useState('charmer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const path = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body = mode === 'signup' ? { name, code, archetype } : { name, code };
      const data = await api(path, { method: 'POST', body });
      toast?.(`Welcome, ${data.player.name}!`, 'level');
      await onAuthed(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function startDemo() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/demo/start', { method: 'POST', body: { archetype } });
      toast?.('Demo pass active — every screen is unlocked.', 'level');
      await onAuthed(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <header className="auth-hero">
        <p className="auth-kicker">Membership dating</p>
        <h1 className="auth-logo">
          Heart<span>Quest</span>
        </h1>
        <p className="auth-sub">
          Meet people through things you actually want to do. Pick a quest, see who chose the
          same one, and plan a real date in a real place.
        </p>
        <ul className="auth-features">
          {HIGHLIGHTS.map((item) => (
            <li key={item}>
              <span className="auth-check" aria-hidden="true">✓</span>
              {item}
            </li>
          ))}
        </ul>
      </header>

      <div className="auth-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          className={`chip ${mode === 'signup' ? 'is-active' : ''}`}
          onClick={() => { setMode('signup'); setError(''); }}
        >
          Create account
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={`chip ${mode === 'login' ? 'is-active' : ''}`}
          onClick={() => { setMode('login'); setError(''); }}
        >
          Sign in
        </button>
      </div>

      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Display name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your first name"
            maxLength={16}
            autoComplete="username"
            required
          />
        </label>

        <label className="field">
          <span className="field-label">Secret code (4–8 digits)</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder="1234"
            inputMode="numeric"
            autoComplete="current-password"
            required
          />
        </label>

        {mode === 'signup' && (
          <>
            <div className="field">
              <span className="field-label">Your photo</span>
              <p className="editor-hint">
                No avatars and no AI images. Right after you sign up you take one photo with your
                camera, and it is reviewed before anyone can see it.
              </p>
            </div>

            <div className="field">
              <span className="field-label">Playing style</span>
              <div className="class-list">
                {CLASSES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`class-card ${archetype === c.id ? 'is-active' : ''}`}
                    onClick={() => setArchetype(c.id)}
                    aria-pressed={archetype === c.id}
                  >
                    <span className="class-mark" aria-hidden="true">{c.label.slice(0, 1)}</span>
                    <span className="class-info">
                      <strong>{c.label}</strong>
                      <em>{c.stats}</em>
                      <span>{c.blurb}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <button type="submit" className="btn btn--primary btn--wide" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>

        <p className="auth-price">
          <strong>$12.99</strong> / month after your 7-day trial · cancel anytime
        </p>
      </form>

      <p className="auth-hint">
        {mode === 'signup'
          ? 'Your secret code is your key to this account. Keep it somewhere safe — you need it to sign back in.'
          : 'Enter the same name and code you used when you created your account.'}
      </p>

      {onExplore && (
        <button type="button" className="world-ghost auth-explore" onClick={onExplore}>
          See the live world map
        </button>
      )}

      <button type="button" className="world-ghost auth-demo" onClick={startDemo} disabled={busy}>
        Explore with a free demo pass
      </button>
    </div>
  );
}
