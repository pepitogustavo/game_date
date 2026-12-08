import { useCallback, useEffect, useState } from 'react';
import { api, RARITY_LABEL } from '../api.js';

export default function MatchesScreen({ onOpen, toast, playerName }) {
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/matches');
      setMatches(data.matches);
      setError('');
    } catch (err) {
      setError(err.message);
      setMatches([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (matches === null) {
    return (
      <div className="deck-loading">
        <p className="pixel">LOADING MATCHES…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state">
        <p className="pixel">ERROR</p>
        <p>{error}</p>
        <button type="button" className="btn btn--primary" onClick={load}>RETRY</button>
      </div>
    );
  }

  if (!matches.length) {
    return (
      <div className="empty-state">
        <p className="pixel">NO MATCHES YET</p>
        <p>
          {playerName}, your match log is empty. Go swipe some cards — characters with your ideal stats
          match back far more often.
        </p>
      </div>
    );
  }

  return (
    <div className="matches">
      <div className="section-head">
        <h2 className="pixel">MATCH LOG</h2>
        <span className="section-meta">{matches.length} active</span>
      </div>

      <ul className="match-list">
        {matches.map((m) => (
          <li key={m.id}>
            <button type="button" className="match-row" onClick={() => onOpen(m.id)}>
              <span className={`match-avatar art--${m.character.rarity}`} aria-hidden="true">
                {m.character.emoji}
              </span>
              <span className="match-info">
                <span className="match-name">
                  {m.character.name}
                  <span className={`rarity rarity--${m.character.rarity}`}>{RARITY_LABEL[m.character.rarity]}</span>
                </span>
                <span className="match-last">{m.lastMessage ? m.lastMessage.text : 'Say hi first!'}</span>
                <span className="match-affinity">
                  <span className="mini-bar">
                    <span className="mini-fill" style={{ width: `${m.affinity}%` }} />
                  </span>
                  {m.affinity}% chemistry
                </span>
              </span>
              {m.unread > 0 && <span className="unread" aria-label={`${m.unread} unread messages`}>{m.unread}</span>}
            </button>
          </li>
        ))}
      </ul>

      <p className="hint-line">Tip: chemistry rises with good messages and gifts. Above 70% they start flirting back.</p>
    </div>
  );
}
