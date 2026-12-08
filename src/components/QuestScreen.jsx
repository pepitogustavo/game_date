import { useState } from 'react';
import { api, formatSeconds } from '../api.js';

export default function QuestScreen({ me, applyState, toast }) {
  const [busy, setBusy] = useState('');
  const { player, quests = [], achievements = [], shop, dailyTasks } = me;
  const energyFull = player.energy >= player.energyMax;

  async function claim(quest) {
    if (busy) return;
    setBusy(quest.id);
    try {
      const res = await api('/api/quests/claim', { method: 'POST', body: { id: quest.id } });
      applyState(res);
      toast(`Quest complete: +${res.claimed.coins} 🪙 +${res.claimed.xp} XP`, 'level');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function buy(item) {
    if (busy) return;
    setBusy(item);
    try {
      const res = await api('/api/shop', { method: 'POST', body: { item } });
      applyState(res);
      toast(item === 'energy_refill' ? 'Hearts refilled ❤️‍🔥' : 'Deck reshuffled 🔀', 'badge');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="quests">
      {dailyTasks?.tasks?.length ? (
        <>
          <div className="section-head">
            <h2 className="pixel">TODAY'S TASKS</h2>
            <span className="section-meta">
              {dailyTasks.forYouCount} FOR YOU · {dailyTasks.date}
            </span>
          </div>
          <ul className="daily-list">
            {dailyTasks.tasks.map((task) => (
              <li key={task.id} className={`daily-task ${task.forYou ? 'is-foryou' : ''}`}>
                <span className="daily-icon" aria-hidden="true">{task.icon}</span>
                <div className="daily-body">
                  <div className="daily-title">
                    <strong>{task.title}</strong>
                    {task.forYou && <span className="for-you">For you</span>}
                  </div>
                  <span className="daily-venue">
                    {task.venue ? `${task.venue.name} · ${task.venue.city}` : 'Pick a venue on the map'}
                  </span>
                  <span className="daily-reason">{task.reason}</span>
                </div>
                <span className="daily-state">
                  {task.completed ? 'DONE' : task.forYou ? 'YOURS' : 'OPEN'}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="section-head">
        <h2 className="pixel">DAILY QUESTS</h2>
        <span className="section-meta">🔥 streak {player.streak}</span>
      </div>

      <ul className="quest-list">
        {quests.map((q) => {
          const pct = Math.round((q.progress / q.target) * 100);
          return (
            <li key={q.id} className={`quest ${q.claimable ? 'is-claimable' : ''} ${q.claimed ? 'is-claimed' : ''}`}>
              <span className="quest-icon" aria-hidden="true">{q.icon}</span>
              <div className="quest-body">
                <div className="quest-title">
                  <strong>{q.title}</strong>
                  <span className="quest-reward">+{q.reward.coins} 🪙 · +{q.reward.xp} XP</span>
                </div>
                <div className="quest-bar">
                  <div className="quest-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="quest-progress">{q.progress}/{q.target}</span>
              </div>
              <button
                type="button"
                className="btn btn--small btn--primary"
                disabled={!q.claimable || busy === q.id}
                onClick={() => claim(q)}
              >
                {q.claimed ? 'DONE' : q.claimable ? 'CLAIM' : 'LOCKED'}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="section-head">
        <h2 className="pixel">SHOP</h2>
        <span className="section-meta">{player.coins} 🪙</span>
      </div>

      <div className="shop-grid">
        <button
          type="button"
          className="shop-item"
          onClick={() => buy('energy_refill')}
          disabled={busy === 'energy_refill' || player.coins < shop.energyRefill.cost || energyFull}
        >
          <span className="shop-icon">{shop.energyRefill.icon}</span>
          <strong>{shop.energyRefill.label}</strong>
          <em>{shop.energyRefill.desc}</em>
          <span className="shop-cost">
            {energyFull ? 'HEARTS FULL' : `${shop.energyRefill.cost} 🪙`}
          </span>
        </button>

        <button
          type="button"
          className="shop-item"
          onClick={() => buy('reshuffle')}
          disabled={busy === 'reshuffle' || player.coins < shop.reshuffle.cost}
        >
          <span className="shop-icon">{shop.reshuffle.icon}</span>
          <strong>{shop.reshuffle.label}</strong>
          <em>{shop.reshuffle.desc}</em>
          <span className="shop-cost">{shop.reshuffle.cost} 🪙</span>
        </button>

        <div className="shop-item shop-item--static">
          <span className="shop-icon">{shop.gift.icon}</span>
          <strong>{shop.gift.label}</strong>
          <em>{shop.gift.desc}</em>
          <span className="shop-cost">{shop.gift.cost} 🪙 in chat</span>
        </div>

        <div className="shop-item shop-item--static">
          <span className="shop-icon">{shop.superLike.icon}</span>
          <strong>{shop.superLike.label}</strong>
          <em>{shop.superLike.desc}</em>
          <span className="shop-cost">{shop.superLike.cost} 🪙 per swipe</span>
        </div>
      </div>

      <p className="hint-line">
        Hearts refill +1 every {formatSeconds((shop.energyRegenSeconds || 90) * 1000)} · max {shop.energyMax}
      </p>

      <div className="section-head">
        <h2 className="pixel">ACHIEVEMENTS</h2>
        <span className="section-meta">
          {achievements.filter((a) => a.unlocked).length}/{achievements.length}
        </span>
      </div>

      <ul className="badge-grid">
        {achievements.map((a) => (
          <li key={a.id} className={`badge ${a.unlocked ? 'is-unlocked' : ''}`} title={a.desc}>
            <span className="badge-icon" aria-hidden="true">{a.unlocked ? a.icon : '🔒'}</span>
            <strong>{a.name}</strong>
            <em>{a.desc}</em>
            <span className="badge-reward">+{a.reward.coins} 🪙</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
