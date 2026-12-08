import { useState } from 'react';
import { api } from '../api.js';

const FEATURES = [
  ['🃏', 'Full 16-card roster', 'Every character, every rarity — including legendaries.'],
  ['💞', 'Unlimited matches & chat', 'Date them all, keep every conversation.'],
  ['❤️', 'Hearts that refill', '20 hearts with a 90s refill timer.'],
  ['📜', 'Daily quests & badges', 'Coin and XP rewards every single day.'],
  ['🚫', 'Photo-free profiles', 'No uploads, no AI images — just words and chemistry.'],
];

export default function Paywall({ me, busy, onCheckout, onLogout, toast, refreshMe }) {
  const billing = me.billing;
  const [refreshing, setRefreshing] = useState(false);
  const price = billing.priceLabel;
  const interval = billing.interval;

  async function recheck() {
    setRefreshing(true);
    try {
      await api('/api/billing/refresh', { method: 'POST', body: {} });
      const data = await refreshMe();
      if (data?.billing?.entitled) toast('Subscription active — welcome back!', 'level');
      else toast('No active subscription found yet.', 'error');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="paywall">
      <div className="paywall-head">
        <span className="paywall-heart" aria-hidden="true">💗</span>
        <h1 className="pixel paywall-title">HEART QUEST</h1>
        <p className="paywall-sub">Your free trial is over, {me.player.name}.</p>
      </div>

      <div className="plan-card">
        <div className="plan-top">
          <div>
            <span className="plan-name pixel">UNLIMITED</span>
            <p className="plan-desc">Everything in Heart Quest, billed monthly.</p>
          </div>
          <div className="plan-price">
            <span className="plan-amount pixel">{price}</span>
            <span className="plan-per">/ {interval}</span>
          </div>
        </div>

        <ul className="plan-list">
          {FEATURES.map(([icon, title, desc]) => (
            <li key={title}>
              <span aria-hidden="true">{icon}</span>
              <div>
                <strong>{title}</strong>
                <em>{desc}</em>
              </div>
            </li>
          ))}
        </ul>

        {billing.configured ? (
          <button type="button" className="btn btn--primary btn--wide" onClick={onCheckout} disabled={busy}>
            {busy ? 'OPENING CHECKOUT…' : `SUBSCRIBE — ${price}/${interval.toUpperCase()}`}
          </button>
        ) : (
          <div className="plan-offline">
            <strong>Payments are not connected yet.</strong>
            <p>
              This deployment has no Stripe keys, so nobody can be charged {price}/{interval} yet and play
              stays open. Add the Stripe keys in Settings → Environment variables and the subscription gate
              starts enforcing automatically.
            </p>
          </div>
        )}

        <p className="plan-fine">
          Cancel anytime from the billing portal. Renews at {price}/{interval} until cancelled.
        </p>

        <div className="paywall-actions">
          <button type="button" className="btn btn--ghost" onClick={recheck} disabled={refreshing}>
            {refreshing ? 'CHECKING…' : 'I ALREADY SUBSCRIBED'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={onLogout}>
            SIGN OUT
          </button>
        </div>
      </div>

      <p className="paywall-foot">
        Photo-free by design — profiles use a text avatar and a short bio, never uploaded or AI-generated
        images.
      </p>
    </div>
  );
}
