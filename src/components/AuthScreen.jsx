import { useState } from 'react';
import { api } from '../api.js';

const AVATARS = ['🦊', '🐼', '🐸', '🦉', '🐯', '🐙', '🦄', '🐨', '🐺', '🐳', '🦖', '🐝', '🦋', '🐰'];

const CLASSES = [
  { id: 'charmer', label: 'Charmer', emoji: '💖', stats: 'Charm 8 · Wit 6 · Adventure 5', blurb: 'Chemistry comes easy. Legendary cards notice you.' },
  { id: 'tactician', label: 'Tactician', emoji: '🧠', stats: 'Wit 8 · Charm 6 · Adventure 5', blurb: 'Read the card, pick the line, win the match.' },
  { id: 'explorer', label: 'Explorer', emoji: '🧭', stats: 'Adventure 8 · Charm 6 · Wit 5', blurb: 'Adventurous hearts always swipe back.' },
];

const HIGHLIGHTS = ['🌍 Worldwide map', '📸 Photo-free profiles', '📅 Real meetups'];

export default function AuthScreen({ onAuthed, toast }) {
  const [mode, setMode] = useState('signup');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [avatar, setAvatar] = useState('🦊');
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
      const body = mode === 'signup' ? { name, code, avatar, archetype } : { name, code };
      const data = await api(path, { method: 'POST', body });
      toast?.(`Welcome, ${data.player.name}!`, 'level');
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
        <p className="auth-kicker">INSERT HEART TO PLAY</p>
        <h1 className="auth-logo">
          HEART<span>QUEST</span>
        </h1>
        <p className="auth-sub">
          Turn your dating life into an adventure. Meet new people worldwide through interactive
          challenges, personality-driven mini-games, and immersive social quests designed to spark
          real connections.
        </p>
        <ul className="auth-features">
          {HIGHLIGHTS.map((item) => (
            <li key={item}>{item}</li>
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
          NEW PLAYER
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={`chip ${mode === 'login' ? 'is-active' : ''}`}
          onClick={() => { setMode('login'); setError(''); }}
        >
          CONTINUE
        </button>
      </div>

      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">PLAYER NAME</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="SwipeMaster"
            maxLength={16}
            autoComplete="username"
            required
          />
        </label>

        <label className="field">
          <span className="field-label">SECRET CODE (4–8 DIGITS)</span>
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
              <span className="field-label">PICK YOUR AVATAR</span>
              <div className="avatar-grid">
                {AVATARS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`avatar-opt ${avatar === a ? 'is-active' : ''}`}
                    onClick={() => setAvatar(a)}
                    aria-label={`Avatar ${a}`}
                    aria-pressed={avatar === a}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">CHOOSE YOUR CLASS</span>
              <div className="class-list">
                {CLASSES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`class-card ${archetype === c.id ? 'is-active' : ''}`}
                    onClick={() => setArchetype(c.id)}
                    aria-pressed={archetype === c.id}
                  >
                    <span className="class-emoji">{c.emoji}</span>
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
          {busy ? 'LOADING…' : mode === 'signup' ? 'START GAME' : 'CONTINUE GAME'}
        </button>
      </form>

      <p className="auth-hint">
        {mode === 'signup'
          ? 'Your secret code is your save file. Write it down — you need it to continue.'
          : 'Enter the same name and code you used when you created your player.'}
      </p>
    </div>
  );
}
