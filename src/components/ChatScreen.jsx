import { useCallback, useEffect, useRef, useState } from 'react';
import { api, formatClock } from '../api.js';

export default function ChatScreen({ matchId, onBack, applyState, toast, playerCoins, giftCost, refreshMe }) {
  const [data, setData] = useState(null);
  const [messages, setMessages] = useState([]);
  const [affinity, setAffinity] = useState(0);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const timers = useRef([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api(`/api/matches/${matchId}`);
        if (!alive) return;
        setData(res.match);
        setMessages(res.match.messages);
        setAffinity(res.match.affinity);
        applyState(res);
      } catch (err) {
        if (alive) setError(err.message);
      }
    })();
    return () => {
      alive = false;
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [matchId, applyState]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, typing]);

  const send = useCallback(
    async (event) => {
      event.preventDefault();
      const value = text.trim();
      if (!value || sending) return;
      setSending(true);
      setText('');
      try {
        const res = await api(`/api/matches/${matchId}/messages`, { method: 'POST', body: { text: value } });
        setMessages((prev) => [...prev, res.messages[0]]);
        setAffinity(res.affinity);
        setTyping(true);
        applyState(res);
        const timer = setTimeout(() => {
          setMessages((prev) => [...prev, res.reply]);
          setTyping(false);
        }, 850);
        timers.current.push(timer);
      } catch (err) {
        setText(value);
        toast(err.message, 'error');
      } finally {
        setSending(false);
      }
    },
    [applyState, matchId, sending, text, toast],
  );

  const gift = useCallback(async () => {
    if (playerCoins < giftCost) {
      toast(`Gifts cost ${giftCost} coins 🪙`, 'error');
      return;
    }
    try {
      const res = await api(`/api/matches/${matchId}/gift`, { method: 'POST' });
      setMessages((prev) => [...prev, res.message]);
      setAffinity(res.affinity);
      applyState(res);
      toast(`Gift sent 🎁 +12 chemistry`, 'badge');
    } catch (err) {
      toast(err.message, 'error');
      refreshMe?.();
    }
  }, [applyState, giftCost, matchId, playerCoins, refreshMe, toast]);

  if (error) {
    return (
      <div className="empty-state">
        <p className="pixel">CHAT ERROR</p>
        <p>{error}</p>
        <button type="button" className="btn btn--primary" onClick={onBack}>BACK</button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="deck-loading">
        <p className="pixel">OPENING CHAT…</p>
      </div>
    );
  }

  const character = data.character;

  return (
    <div className="chat">
      <header className="chat-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back to matches">←</button>
        <span className={`chat-avatar art--${character.rarity}`} aria-hidden="true">{character.emoji}</span>
        <div className="chat-who">
          <strong>{character.name}, {character.age}</strong>
          <span className={`chat-status ${typing ? 'is-typing' : ''}`}>
            {typing ? 'typing…' : affinity >= 70 ? 'flirting back 💗' : affinity >= 30 ? 'warming up' : 'playing it cool'}
          </span>
        </div>
        <button type="button" className="icon-btn gift-btn" onClick={gift} aria-label={`Send gift for ${giftCost} coins`}>
          🎁
        </button>
      </header>

      <div className="affinity-wrap">
        <div className="affinity-bar">
          <div className="affinity-fill" style={{ width: `${affinity}%` }} />
        </div>
        <span className="affinity-label">{affinity}% chemistry</span>
      </div>

      <div className="messages">
        {messages.map((m) => (
          <div key={m.id} className={`bubble-wrap ${m.from === 'me' ? 'is-mine' : 'is-theirs'}`}>
            <div className={`bubble ${m.from === 'me' ? 'bubble--me' : 'bubble--them'}`}>{m.text}</div>
            <span className="bubble-time">{formatClock(m.at)}</span>
          </div>
        ))}
        {typing && (
          <div className="bubble-wrap is-theirs">
            <div className="bubble bubble--them bubble--typing">
              <span /><span /><span />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form className="composer" onSubmit={send}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Message ${character.name}…`}
          maxLength={400}
          aria-label="Message"
        />
        <button type="submit" className="btn btn--primary" disabled={sending || !text.trim()}>
          SEND
        </button>
      </form>
    </div>
  );
}
