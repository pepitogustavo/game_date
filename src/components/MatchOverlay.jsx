import { RARITY_LABEL } from '../api.js';

export default function MatchOverlay({ payload, onClose, onMessage }) {
  const character = payload.character;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="It's a match">
      <div className="overlay-card" data-rarity={character.rarity}>
        <p className="pixel overlay-kicker">CHEMISTRY CRITICAL</p>
        <h2 className="pixel overlay-title">IT’S A MATCH!</h2>

        <div className="overlay-avatars">
          <span className="overlay-emoji" aria-hidden="true">{character.emoji}</span>
        </div>

        <p className="overlay-name">
          {character.name}, {character.age}
          <span className={`rarity rarity--${character.rarity}`}>{RARITY_LABEL[character.rarity]}</span>
        </p>
        <p className="overlay-line">{character.tagline}</p>

        <div className="overlay-rewards">
          <span>+{payload.chance}% chemistry</span>
          <span>+{payload.matched ? 20 : 0} 🪙</span>
          <span>+40 XP</span>
        </div>

        <div className="overlay-actions">
          <button type="button" className="btn btn--primary btn--wide" onClick={() => onMessage(payload.matchId)}>
            💬 SAY HI
          </button>
          <button type="button" className="btn btn--ghost btn--wide" onClick={onClose}>
            KEEP SWIPING
          </button>
        </div>
      </div>
    </div>
  );
}
