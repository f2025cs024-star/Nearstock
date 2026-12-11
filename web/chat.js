import { icon } from './icons.js';
import { createAiOrb } from './ai-orb.js';

const safe = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function formatMarkdownLight(text) {
  return safe(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

export function initAiAssistant({ getContext, onShowOnMap, onReserveCard, buildMapsUrl }) {
  if (document.querySelector('#ai-fab')) return;

  const fab = document.createElement('button');
  fab.id = 'ai-fab';
  fab.type = 'button';
  fab.className = 'ai-fab';
  fab.setAttribute('aria-label', 'Open NearStock AI Assistant');
  fab.innerHTML = `<span class="ai-fab-orb" id="ai-fab-orb"></span>
    <span class="ai-fab-label"><strong>Ask NearStock AI</strong><small>Live 3D Assistant</small></span>`;

  const drawer = document.createElement('aside');
  drawer.id = 'ai-drawer';
  drawer.className = 'ai-drawer';
  drawer.setAttribute('aria-label', 'NearStock AI Shopping Assistant');
  drawer.hidden = true;
  drawer.innerHTML = `
    <div class="ai-drawer-head" id="ai-drawer-head">
      <div class="ai-head-left">
        <div class="ai-hero-orb" id="ai-hero-orb"></div>
        <div class="ai-head-copy">
          <div class="ai-head-title-row">
            <h2>NearStock AI</h2>
            <span class="ai-engine-pill" id="ai-engine-pill">Open-Source AI</span>
          </div>
          <p id="ai-context-line">Live Lahore stock &amp; smart shop finder</p>
        </div>
      </div>
      <div class="ai-head-actions">
        <button type="button" class="icon-button" id="ai-reset-btn" title="New conversation" aria-label="New conversation">${icon('RefreshCw')}</button>
        <button type="button" class="icon-button" id="ai-close-btn" title="Close assistant" aria-label="Close assistant">${icon('X')}</button>
      </div>
    </div>
    <div class="ai-messages" id="ai-messages" aria-live="polite"></div>
    <div class="ai-prompts" id="ai-prompts"></div>
    <form class="ai-composer" id="ai-composer">
      <input id="ai-input" type="text" maxlength="600" autocomplete="off"
        placeholder="Ask for any item, recipe, budget, or shop…" aria-label="Message NearStock AI">
      <button type="button" class="icon-button ai-mic-btn" id="ai-mic-btn" title="Speak with voice" aria-label="Voice input" hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
      </button>
      <button type="submit" class="primary ai-send-btn" id="ai-send-btn" aria-label="Send message">${icon('ArrowRight')}</button>
    </form>`;

  document.body.appendChild(fab);
  document.body.appendChild(drawer);

  const fabOrb = createAiOrb(fab.querySelector('#ai-fab-orb'), { size: 38, detail: 3, particles: 36 });
  const heroOrb = createAiOrb(drawer.querySelector('#ai-hero-orb'), { size: 58, detail: 4, particles: 72 });
  heroOrb.setActive(false);

  const messagesEl = drawer.querySelector('#ai-messages');
  const promptsEl = drawer.querySelector('#ai-prompts');
  const form = drawer.querySelector('#ai-composer');
  const input = drawer.querySelector('#ai-input');
  const sendBtn = drawer.querySelector('#ai-send-btn');
  const micBtn = drawer.querySelector('#ai-mic-btn');
  const enginePill = drawer.querySelector('#ai-engine-pill');
  const contextLine = drawer.querySelector('#ai-context-line');

  const history = [];
  let isOpen = false;
  let busy = false;
  const cardRegistry = new Map();
  let cardSeq = 0;

  // Interactive 3D parallax on drawer header
  drawer.querySelector('#ai-drawer-head').addEventListener('pointermove', event => {
    const r = event.currentTarget.getBoundingClientRect();
    heroOrb.setPointer(((event.clientX - r.left) / r.width) * 2 - 1, ((event.clientY - r.top) / r.height) * 2 - 1);
  });
  drawer.querySelector('#ai-drawer-head').addEventListener('pointerleave', () => heroOrb.setPointer(0, 0));

  function renderStarterPrompts() {
    const ctx = getContext();
    const area = ctx.area || 'Lahore';
    contextLine.textContent = ctx.role === 'seller' && ctx.sellerShopName
      ? `Seller Co-Pilot · ${ctx.sellerShopName}`
      : `Buyer Concierge · ${area}`;

    const chips = ctx.role === 'seller'
      ? [
          'What items should I restock?',
          'Compare my prices nearby',
          'Show my pending pickup orders',
        ]
      : [
          `Cheapest milk, bread & eggs in ${area}`,
          `Make chicken karahi under Rs 2000`,
          `I have a fever — fastest medicine`,
          `Best shop for AA batteries nearby`,
        ];
    promptsEl.innerHTML = chips.map(q =>
      `<button type="button" class="ai-prompt-chip" data-ai-prompt="${safe(q)}">${safe(q)}</button>`).join('');
    promptsEl.querySelectorAll('[data-ai-prompt]').forEach(btn => btn.addEventListener('click', () => {
      sendMessage(btn.dataset.aiPrompt);
    }));
  }

  function renderWelcome() {
    const ctx = getContext();
    const area = ctx.area || 'Lahore';
    messagesEl.innerHTML = '';
    appendBubble('assistant', ctx.role === 'seller'
      ? `Hi! I'm your **NearStock Seller Co-Pilot**. Ask me which items are out of stock, how your prices compare in **${area}**, or check pending pickup orders.`
      : `Hi! I'm **NearStock AI** for **${area}**. Tell me what you need — a single item, a recipe, a budget, or a pickup code — and I'll recommend the best live shop for you.`, {});
  }

  function renderBasketHtml(plan) {
    if (!plan || !plan.oneStop) return '';
    const hasSplitSavings = plan.split && plan.split.savingsPaisa > 0;
    return `<div class="ai-basket-card">
      <div class="ai-basket-head">
        <span>Smart Basket · ${safe(plan.area)}</span>
        <strong>${plan.oneStop.matchedCount}/${plan.oneStop.requestedCount} items ready</strong>
      </div>
      <div class="ai-basket-grid">
        <div class="ai-basket-col best">
          <small>Best 1-Stop Shop</small>
          <strong>${safe(plan.oneStop.shopName)}</strong>
          <div class="ai-basket-price">${safe(plan.oneStop.totalText)}</div>
          <span>${safe(plan.oneStop.distanceText)} · ${plan.oneStop.acceptMinutes}m accept</span>
        </div>
        ${hasSplitSavings ? `<div class="ai-basket-col split">
          <small>Cheapest Split (${plan.split.shopCount} shops)</small>
          <strong>Save ${safe(plan.split.savingsText)}</strong>
          <div class="ai-basket-price">${safe(plan.split.totalText)}</div>
          <span>Lowest price per item</span>
        </div>` : ''}
      </div>
    </div>`;
  }

  function renderShopCardsHtml(cards) {
    if (!Array.isArray(cards) || !cards.length) return '';
    return `<div class="ai-cards-stack">${cards.map(card => {
      const id = `c${++cardSeq}`;
      cardRegistry.set(id, card);
      const mapsUrl = buildMapsUrl?.(card) || '';
      return `<div class="ai-shop-card">
        <div class="ai-shop-top">
          <div>
            <strong>${safe(card.shopName)}</strong>
            <small>${safe(card.productName)} · ${safe(card.address || card.area)}</small>
          </div>
          <span class="ai-shop-price">${safe(card.priceText)}</span>
        </div>
        <div class="ai-shop-meta">
          <span class="badge in">${card.quantity} in stock</span>
          <span>${safe(card.distanceText)}</span>
          <span>${card.acceptMinutes}m accept</span>
        </div>
        <div class="ai-shop-actions">
          <button type="button" class="buy-pill-btn" data-ai-reserve="${id}">${icon('ShoppingBasket')} Reserve</button>
          <button type="button" class="mini-pill" data-ai-map="${id}">${icon('MapPin')} Show on map</button>
          ${mapsUrl ? `<a class="mini-pill" href="${safe(mapsUrl)}" target="_blank" rel="noopener noreferrer">${icon('ExternalLink')} Maps</a>` : ''}
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function renderOrderCardHtml(order) {
    if (!order) return '';
    const statusLabel = order.status === 'accepted' ? 'Accepted — Ready for pickup'
      : order.status === 'picked_up' ? 'Completed — Picked up'
      : order.status === 'cancelled' ? 'Cancelled by seller'
      : order.status === 'expired' ? 'Expired — Not accepted in time'
      : 'Waiting for seller to accept';
    const cls = order.status === 'accepted' || order.status === 'picked_up' ? 'in'
      : (order.status === 'cancelled' || order.status === 'expired') ? 'out' : 'low';
    return `<div class="ai-order-card">
      <div class="ai-shop-top">
        <span class="order-code">${safe(order.code)}</span>
        <span class="badge ${cls}">${safe(statusLabel)}</span>
      </div>
      <small>${safe(order.productName)} × ${order.quantity} · ${safe(order.shopName)}</small>
    </div>`;
  }

  function appendBubble(role, text, extras = {}) {
    const wrap = document.createElement('div');
    wrap.className = `ai-msg ${role}`;
    wrap.innerHTML = `<div class="ai-bubble" dir="auto">${formatMarkdownLight(text)}</div>
      ${renderBasketHtml(extras.basketPlan)}
      ${renderOrderCardHtml(extras.orderStatus)}
      ${renderShopCardsHtml(extras.cards)}`;
    messagesEl.appendChild(wrap);

    wrap.querySelectorAll('[data-ai-reserve]').forEach(btn => btn.addEventListener('click', () => {
      const card = cardRegistry.get(btn.dataset.aiReserve);
      if (card) {
        setOpen(false);
        onReserveCard?.(card);
      }
    }));
    wrap.querySelectorAll('[data-ai-map]').forEach(btn => btn.addEventListener('click', () => {
      const card = cardRegistry.get(btn.dataset.aiMap);
      if (card) {
        setOpen(false);
        onShowOnMap?.(card);
      }
    }));

    messagesEl.scrollTop = messagesEl.scrollHeight;
    return wrap;
  }

  async function sendMessage(rawText) {
    const text = String(rawText ?? '').trim();
    if (!text || busy) return;
    busy = true;
    input.value = '';
    sendBtn.disabled = true;
    promptsEl.hidden = true;

    appendBubble('user', text);
    const thinkingEl = document.createElement('div');
    thinkingEl.className = 'ai-msg assistant is-thinking';
    thinkingEl.innerHTML = '<div class="ai-bubble ai-typing"><span></span><span></span><span></span></div>';
    messagesEl.appendChild(thinkingEl);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    heroOrb.setMode('thinking');
    fabOrb.setMode('thinking');

    try {
      const ctx = getContext();
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: history.slice(-10),
          role: ctx.role,
          startNode: ctx.startNode,
          area: ctx.area,
          sellerShopId: ctx.sellerShopId,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Could not reach NearStock AI.');
      thinkingEl.remove();

      if (payload.engine) enginePill.textContent = payload.engine;
      heroOrb.setMode('speaking');
      fabOrb.setMode('speaking');
      appendBubble('assistant', payload.reply || 'Here is what I found nearby.', {
        cards: payload.cards,
        basketPlan: payload.basketPlan,
        orderStatus: payload.orderStatus,
      });
      history.push({ role: 'user', content: text }, { role: 'assistant', content: payload.reply || '' });
      setTimeout(() => {
        if (!busy) {
          heroOrb.setMode('idle');
          fabOrb.setMode('idle');
        }
      }, 1800);
    } catch (err) {
      thinkingEl.remove();
      heroOrb.setMode('idle');
      fabOrb.setMode('idle');
      appendBubble('assistant', `I'm running in local mode — try searching directly in **Find Stock** or deploy to Vercel for full live AI recommendations. (${err.message})`);
    } finally {
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    drawer.hidden = !isOpen;
    drawer.classList.toggle('is-open', isOpen);
    fab.classList.toggle('is-hidden', isOpen);
    heroOrb.setActive(isOpen);
    fabOrb.setActive(!isOpen);
    if (isOpen) {
      renderStarterPrompts();
      if (!messagesEl.children.length) renderWelcome();
      requestAnimationFrame(() => input.focus());
    }
  }

  fab.addEventListener('click', () => setOpen(true));
  drawer.querySelector('#ai-close-btn').addEventListener('click', () => setOpen(false));
  drawer.querySelector('#ai-reset-btn').addEventListener('click', () => {
    history.length = 0;
    promptsEl.hidden = false;
    renderStarterPrompts();
    renderWelcome();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    sendMessage(input.value);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isOpen) setOpen(false);
  });

  // Free browser Web Speech API voice input
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    micBtn.hidden = false;
    let listening = false;
    let rec = null;
    micBtn.addEventListener('click', () => {
      if (listening && rec) { rec.stop(); return; }
      rec = new SpeechRec();
      rec.lang = 'en-PK';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      listening = true;
      micBtn.classList.add('is-listening');
      heroOrb.setMode('listening');
      rec.onresult = e => {
        const spoken = e.results?.[0]?.[0]?.transcript || '';
        if (spoken.trim()) sendMessage(spoken.trim());
      };
      rec.onerror = () => {};
      rec.onend = () => {
        listening = false;
        micBtn.classList.remove('is-listening');
        if (!busy) heroOrb.setMode('idle');
      };
      try { rec.start(); } catch { listening = false; micBtn.classList.remove('is-listening'); }
    });
  }
}
