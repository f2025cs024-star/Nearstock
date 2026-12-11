// NearStock AI Shopping Concierge & Seller Co-Pilot Engine
// Open-Source Multi-Provider Failover (Groq Llama 3.3 70B -> Cerebras -> OpenRouter Qwen3/Llama -> Ollama)
// + Zero-Quota Deterministic Grounded Engine (Trie + AVL + Dijkstra + Merge Sort + Basket Optimizer)

const RECIPE_BASKETS = [
  { pattern: /\b(karahi|chicken\s+karahi|handi)\b/i, label: 'Chicken Karahi essentials', items: ['Chicken', 'Tomato', 'Onion', 'Cooking Oil', 'Garlic', 'Ginger'] },
  { pattern: /\b(biryani|pulao|pulav)\b/i, label: 'Biryani / Pulao essentials', items: ['Rice', 'Chicken', 'Onion', 'Tomato', 'Cooking Oil', 'Yogurt'] },
  { pattern: /\b(breakfast|nashta|naashta|subah)\b/i, label: 'Breakfast essentials', items: ['Milk', 'Bread', 'Eggs', 'Black Tea', 'Sugar'] },
  { pattern: /\b(chai|tea|doodh\s+patti)\b/i, label: 'Chai essentials', items: ['Milk', 'Black Tea', 'Sugar'] },
  { pattern: /\b(fever|bukhar|headache|sar\s*dard|pain|flu|cold|zukam|medicine|dawai|sick|bemar)\b/i, label: 'Fever & first-aid essentials', items: ['Paracetamol', 'First Aid Kit', 'Bandages'] },
  { pattern: /\b(load\s*shedding|blackout|power\s*cut|light\s*gayi|bijli)\b/i, label: 'Power-outage essentials', items: ['AA Batteries', 'LED Bulb', 'Power Bank'] },
  { pattern: /\b(baby|newborn|bacha|diaper)\b/i, label: 'Baby care essentials', items: ['Baby Diapers', 'Baby Wipes', 'Baby Soap'] },
  { pattern: /\b(clean|cleaning|safai|laundry|kapray|bartan)\b/i, label: 'Home cleaning essentials', items: ['Laundry Detergent', 'Dishwashing Liquid', 'Broom'] },
  { pattern: /\b(exam|school|study|college|parhai|stationery)\b/i, label: 'Study & stationery essentials', items: ['Notebook', 'Ballpoint Pen', 'A4 Paper'] },
];

function normText(s) {
  return String(s ?? '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function formatPkr(paisa) {
  const rs = Math.round(Number(paisa || 0) / 100);
  return `Rs ${rs.toLocaleString('en-PK')}`;
}

function formatDist(meters) {
  const m = Math.round(Number(meters || 0));
  return m < 1000 ? `${m} m` : `${+(m / 1000).toFixed(2)} km`;
}

function resolveStartNode(market, areaQuery, fallbackNodeId) {
  if (areaQuery) {
    const q = normText(areaQuery);
    let exactArea = null;
    let partialArea = null;
    let partialNode = null;
    for (const node of market.nodes.values()) {
      if (!node.selectable) continue;
      const a = normText(node.area);
      const n = normText(node.name);
      if (a === q || n === q) { exactArea = node; break; }
      if (!partialArea && (a.includes(q) || q.includes(a)) && a.length >= 3) partialArea = node;
      if (!partialNode && (n.includes(q) || q.includes(n)) && n.length >= 4) partialNode = node;
    }
    const chosen = exactArea || partialArea || partialNode;
    if (chosen) return chosen;
  }
  const fb = market.nodes.get(Number(fallbackNodeId));
  return fb || market.nodes.get(market.area.defaultNode) || [...market.nodes.values()][0];
}

const AREA_ALIASES = [
  ['gulberg', 'Gulberg III'],
  ['liberty', 'Gulberg III'],
  ['dha 3', 'DHA Phase 3'],
  ['dha 5', 'DHA Phase 5'],
  ['dha 6', 'DHA Phase 6'],
  ['dha', 'DHA Phase 5'],
  ['cantt', 'Lahore Cantt'],
  ['iqbal town', 'Allama Iqbal Town'],
  ['bahria', 'Bahria Town'],
  ['pcsir', 'PCSIR Phase II'],
  ['nfc', 'NFC Society'],
  ['askari', 'Askari X'],
  ['wapda', 'WAPDA Town'],
  ['johar', 'Johar Town'],
  ['model town', 'Model Town'],
  ['garden town', 'Garden Town'],
  ['faisal town', 'Faisal Town'],
];

function extractAreaFromMessage(market, message) {
  const lower = normText(message);
  const areas = [...new Set([...market.nodes.values()].map(n => n.area).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  for (const area of areas) {
    if (lower.includes(normText(area))) return area;
  }
  for (const [alias, canonical] of AREA_ALIASES) {
    if (lower.includes(alias)) return canonical;
  }
  for (const node of market.nodes.values()) {
    const n = normText(node.name);
    if (n.length >= 6 && lower.includes(n)) return node.area || node.name;
  }
  return '';
}

function resolveProduct(market, query) {
  const q = normText(query);
  if (!q) return null;
  const suggestions = market.suggest(q, 5);
  if (!suggestions.length) return null;
  return suggestions.find(p => normText(p.name) === q)
    || suggestions.find(p => Array.isArray(p.keywords) && p.keywords.includes(q))
    || suggestions[0];
}

function buildShopCard(market, match, product) {
  const node = market.nodes.get(match.shop.node);
  return {
    type: 'shop',
    shopId: match.shop.id,
    shopName: match.shop.name,
    shopCategory: match.shop.category,
    shopNode: match.shop.node,
    area: node?.area || '',
    address: node ? `${node.name}${node.area ? ', ' + node.area : ''}` : '',
    lat: node?.lat ?? null,
    lng: node?.lng ?? null,
    productId: product.id,
    productName: product.name,
    price: match.listing.price,
    priceText: formatPkr(match.listing.price),
    quantity: match.listing.quantity,
    distance: match.distance,
    distanceText: formatDist(match.distance),
    acceptMinutes: Number(match.shop.acceptMinutes) || 10,
  };
}

// ---------- 5 Live Grounded NearStock DSA Tools ----------

function toolSearchProduct(market, args, ctx, collector) {
  const startNode = resolveStartNode(market, args.area, ctx.startNode);
  const product = resolveProduct(market, args.query);
  if (!product) {
    return {
      found: false,
      message: `No product matching "${args.query}" found in the 214-item Lahore catalog.`,
    };
  }
  const sortBy = String(args.sortBy || 'closest').toLowerCase();
  const radius = Math.min(10000, Math.max(1000, Number(args.radius) || 3000));
  const res = market.search(product.id, startNode.id, radius, 6);
  const stocked = (res.available || []).slice();
  if (sortBy === 'price' || sortBy === 'cheapest') {
    stocked.sort((a, b) => a.listing.price - b.listing.price || a.distance - b.distance);
  } else if (sortBy === 'fastest') {
    stocked.sort((a, b) => (a.shop.acceptMinutes || 10) - (b.shop.acceptMinutes || 10) || a.distance - b.distance);
  }

  const cards = stocked.slice(0, 3).map(m => buildShopCard(market, m, product));
  for (const c of cards) collector.cards.push(c);

  return {
    found: stocked.length > 0,
    area: startNode.area || startNode.name,
    startNodeId: startNode.id,
    product: { id: product.id, name: product.name, category: product.category },
    nearestWasOutOfStock: Boolean(res.nearest && !(res.nearest.listing.quantity > 0)),
    nearestOutShop: res.nearest && !(res.nearest.listing.quantity > 0) ? res.nearest.shop.name : null,
    shops: cards,
  };
}

function toolCompareBasket(market, args, ctx, collector) {
  const startNode = resolveStartNode(market, args.area, ctx.startNode);
  const rawItems = Array.isArray(args.items) ? args.items.slice(0, 8) : [];
  const budgetPKR = Number(args.budgetPKR) > 0 ? Number(args.budgetPKR) : null;
  const resolved = [];
  const seenProd = new Set();
  for (const q of rawItems) {
    const p = resolveProduct(market, q);
    if (p && !seenProd.has(p.id)) {
      seenProd.add(p.id);
      resolved.push(p);
    }
  }
  if (!resolved.length) {
    return { found: false, message: 'No matching catalog items found in the basket.' };
  }

  const perProduct = new Map();
  const shopBaskets = new Map(); // shopId -> { shop, distance, items: [] }

  for (const product of resolved) {
    const res = market.search(product.id, startNode.id, 3000, 8);
    const stocked = res.available || [];
    perProduct.set(product.id, { product, matches: stocked });
    for (const m of stocked) {
      if (!shopBaskets.has(m.shop.id)) {
        shopBaskets.set(m.shop.id, { shop: m.shop, distance: m.distance, items: [], totalPaisa: 0 });
      }
      const entry = shopBaskets.get(m.shop.id);
      entry.items.push({ product, listing: m.listing, match: m });
      entry.totalPaisa += m.listing.price;
    }
  }

  // Best 1-stop shop (most requested items covered -> lowest total -> shortest distance -> fastest accept)
  const rankedOneStop = [...shopBaskets.values()].sort((a, b) =>
    b.items.length - a.items.length
    || a.totalPaisa - b.totalPaisa
    || a.distance - b.distance
    || (a.shop.acceptMinutes || 10) - (b.shop.acceptMinutes || 10)
  );
  const bestOneStop = rankedOneStop[0] || null;

  // Cheapest split plan across nearby stores
  const cheapestPicks = [];
  let splitTotalPaisa = 0;
  for (const { product, matches } of perProduct.values()) {
    if (!matches.length) continue;
    const cheapest = [...matches].sort((a, b) => a.listing.price - b.listing.price || a.distance - b.distance)[0];
    splitTotalPaisa += cheapest.listing.price;
    cheapestPicks.push({
      productId: product.id,
      productName: product.name,
      shopId: cheapest.shop.id,
      shopName: cheapest.shop.name,
      price: cheapest.listing.price,
      priceText: formatPkr(cheapest.listing.price),
      distance: cheapest.distance,
      distanceText: formatDist(cheapest.distance),
      quantity: cheapest.listing.quantity,
      card: buildShopCard(market, cheapest, product),
    });
  }

  const oneStopSummary = bestOneStop ? {
    shopId: bestOneStop.shop.id,
    shopName: bestOneStop.shop.name,
    area: market.nodes.get(bestOneStop.shop.node)?.area || startNode.area,
    distanceText: formatDist(bestOneStop.distance),
    acceptMinutes: Number(bestOneStop.shop.acceptMinutes) || 10,
    matchedCount: bestOneStop.items.length,
    requestedCount: resolved.length,
    totalPaisa: bestOneStop.totalPaisa,
    totalText: formatPkr(bestOneStop.totalPaisa),
    items: bestOneStop.items.map(it => ({
      productId: it.product.id,
      productName: it.product.name,
      priceText: formatPkr(it.listing.price),
      quantity: it.listing.quantity,
    })),
  } : null;

  const uniqueSplitShops = new Set(cheapestPicks.map(p => p.shopId)).size;
  const savingsPaisa = oneStopSummary && oneStopSummary.matchedCount === cheapestPicks.length
    ? Math.max(0, oneStopSummary.totalPaisa - splitTotalPaisa)
    : 0;

  const basketPlan = {
    area: startNode.area || startNode.name,
    requestedItems: resolved.map(p => p.name),
    oneStop: oneStopSummary,
    split: {
      shopCount: uniqueSplitShops,
      totalPaisa: splitTotalPaisa,
      totalText: formatPkr(splitTotalPaisa),
      savingsPaisa,
      savingsText: formatPkr(savingsPaisa),
      picks: cheapestPicks.map(({ card, ...rest }) => rest),
    },
    budgetPKR,
    withinBudget: budgetPKR ? (splitTotalPaisa / 100 <= budgetPKR) : null,
  };
  collector.basketPlan = basketPlan;

  // Also attach up to 3 top clickable reserve cards from the basket
  const cardSource = bestOneStop
    ? bestOneStop.items.slice(0, 3).map(it => buildShopCard(market, it.match, it.product))
    : cheapestPicks.slice(0, 3).map(p => p.card);
  for (const c of cardSource) collector.cards.push(c);

  return { found: true, ...basketPlan };
}

function toolTrackOrder(market, localDelta, args, collector) {
  const raw = String(args.code ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const code = /^\d{4,}$/.test(raw) ? `NS-${raw}` : /^NS\d{4,}$/.test(raw) ? `NS-${raw.slice(2)}` : raw;
  const all = Array.isArray(localDelta?.orders) ? localDelta.orders : [];
  const order = [...all].reverse().find(o => String(o.code).toUpperCase() === code);
  if (!order) return { found: false, code, message: `No pickup order found with code ${code || '(blank)'}.` };
  collector.orderStatus = order;
  return { found: true, order };
}

function toolSellerInsights(market, localDelta, args, ctx) {
  const shopId = Number(args.shopId || ctx.sellerShopId || 0);
  const shop = market.shops.get(shopId);
  if (!shop) {
    return { found: false, message: 'Open a specific store inside Seller Hub first to get live store analytics.' };
  }
  const shopArea = market.nodes.get(shop.node)?.area || '';
  const rows = [];
  for (const [pid, shopMap] of market.byProduct) {
    const listing = shopMap.get(shopId);
    if (listing) rows.push({ product: market.products.get(pid), listing });
  }
  const outOfStock = rows.filter(r => r.listing.quantity === 0).map(r => r.product.name);
  const lowStock = rows.filter(r => r.listing.quantity > 0 && r.listing.quantity <= 5)
    .map(r => ({ name: r.product.name, qty: r.listing.quantity }));
  const pendingOrders = (localDelta?.orders || [])
    .filter(o => Number(o.shop) === shopId && (o.status === 'reserved' || o.status === 'accepted'))
    .map(o => ({ code: o.code, product: o.productName, qty: o.quantity, status: o.status, buyer: o.buyerName }));

  // Compare key staples against rival shops in the same area
  const sameAreaShopIds = [...market.shops.values()]
    .filter(s => s.id !== shopId && market.nodes.get(s.node)?.area === shopArea)
    .map(s => s.id);
  const priceComparisons = [];
  for (const r of rows) {
    if (priceComparisons.length >= 6) break;
    const rivals = [];
    for (const rid of sameAreaShopIds) {
      const rl = market.byProduct.get(r.product.id)?.get(rid);
      if (rl && (rl.quantity || 0) > 0) rivals.push({ shop: market.shops.get(rid).name, price: rl.price });
    }
    if (!rivals.length) continue;
    const avg = Math.round(rivals.reduce((s, x) => s + x.price, 0) / rivals.length);
    const diffPaisa = r.listing.price - avg;
    if (Math.abs(diffPaisa) >= 500) {
      priceComparisons.push({
        product: r.product.name,
        yourPrice: formatPkr(r.listing.price),
        areaAvg: formatPkr(avg),
        verdict: diffPaisa > 0 ? `${formatPkr(diffPaisa)} higher than local average` : `${formatPkr(-diffPaisa)} cheaper than local average`,
      });
    }
  }

  return {
    found: true,
    shopName: shop.name,
    area: shopArea,
    acceptMinutes: shop.acceptMinutes || 10,
    totalListed: rows.length,
    outOfStockCount: outOfStock.length,
    outOfStock: outOfStock.slice(0, 8),
    lowStock: lowStock.slice(0, 8),
    pendingOrders,
    priceComparisons,
  };
}

function toolListAreaShops(market, args, ctx) {
  const startNode = resolveStartNode(market, args.area, ctx.startNode);
  const areaName = startNode.area || startNode.name;
  const areaShops = [...market.shops.values()]
    .filter(s => market.nodes.get(s.node)?.area === areaName)
    .map(s => ({
      id: s.id,
      name: s.name,
      category: s.category,
      location: market.nodes.get(s.node)?.name || '',
      acceptMinutes: s.acceptMinutes || 10,
    }));
  return { area: areaName, count: areaShops.length, shops: areaShops };
}

const TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'search_product',
      description: 'Search live stock, PKR prices, road distances, and seller acceptance timers for a single product near a Lahore area. Understands English and Roman Urdu product names.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Product name or keyword, e.g. Milk, Paracetamol, Onion, AA Batteries, Soap' },
          area: { type: 'string', description: 'Lahore neighborhood or landmark if mentioned, e.g. Johar Town, Gulberg III, DHA Phase 5' },
          sortBy: { type: 'string', enum: ['closest', 'price', 'fastest'], description: 'User priority: closest, cheapest price, or fastest seller acceptance' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_basket',
      description: 'Compare a multi-item shopping list or recipe across nearby Lahore shops to find the best 1-stop store vs cheapest split plan and check against a PKR budget.',
      parameters: {
        type: 'object',
        properties: {
          items: { type: 'array', items: { type: 'string' }, description: 'List of product names to check (2 to 8 items)' },
          area: { type: 'string', description: 'Lahore neighborhood or landmark if mentioned' },
          budgetPKR: { type: 'number', description: 'Optional user budget in Pakistani Rupees (PKR)' },
        },
        required: ['items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'track_order',
      description: 'Check live status of a buyer pickup reservation using its pickup code (e.g. NS-1001 or 1001).',
      parameters: {
        type: 'object',
        properties: { code: { type: 'string', description: 'Pickup code like NS-1001 or 1001' } },
        required: ['code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'seller_insights',
      description: 'Get live analytics for the active Seller Hub store: out-of-stock items, low-stock alerts, pending pickup orders, and competitor price comparisons in that Lahore area.',
      parameters: {
        type: 'object',
        properties: { shopId: { type: 'number', description: 'Optional shop ID; defaults to active Seller Hub store' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_area_shops',
      description: 'List all registered local neighborhood shops in a specific Lahore area.',
      parameters: {
        type: 'object',
        properties: { area: { type: 'string', description: 'Lahore area name, e.g. Model Town, Bahria Town, Johar Town' } },
      },
    },
  },
];

function executeTool(name, args, market, localDelta, ctx, collector) {
  if (name === 'search_product') return toolSearchProduct(market, args || {}, ctx, collector);
  if (name === 'compare_basket') return toolCompareBasket(market, args || {}, ctx, collector);
  if (name === 'track_order') return toolTrackOrder(market, localDelta, args || {}, collector);
  if (name === 'seller_insights') return toolSellerInsights(market, localDelta, args || {}, ctx);
  if (name === 'list_area_shops') return toolListAreaShops(market, args || {}, ctx);
  return { error: 'Unknown tool' };
}

// ---------- Open-Source Multi-Provider Failover Chain ----------

function getOpenSourceProviders() {
  const providers = [];
  if (process.env.GROQ_API_KEY) {
    const groqHeaders = { Authorization: `Bearer ${process.env.GROQ_API_KEY}` };
    const groqModels = process.env.GROQ_MODEL
      ? [[`${process.env.GROQ_MODEL} · Groq`, process.env.GROQ_MODEL]]
      : [
          ['Qwen 3.8 27B · Groq', 'qwen/qwen3.8-27b'],
          ['GPT-OSS 120B · Groq', 'openai/gpt-oss-120b'],
          ['GPT-OSS 20B · Groq', 'openai/gpt-oss-20b'],
        ];
    for (const [label, model] of groqModels) {
      providers.push({
        label,
        url: 'https://api.groq.com/openai/v1/chat/completions',
        model,
        headers: groqHeaders,
      });
    }
  }
  if (process.env.CEREBRAS_API_KEY) {
    providers.push({
      label: 'Llama 3.3 70B · Cerebras',
      url: 'https://api.cerebras.ai/v1/chat/completions',
      model: process.env.CEREBRAS_MODEL || 'llama-3.3-70b',
      headers: { Authorization: `Bearer ${process.env.CEREBRAS_API_KEY}` },
    });
  }
  if (process.env.GEMINI_API_KEY) {
    const geminiHeaders = { Authorization: `Bearer ${process.env.GEMINI_API_KEY}` };
    for (const [label, model] of [
      ['Gemini 2.5 Flash · Google', 'gemini-2.5-flash'],
      ['Gemma 4 31B · Open Weights', 'gemma-4-31b-it'],
    ]) {
      providers.push({
        label,
        url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
        model,
        headers: geminiHeaders,
      });
    }
  }
  if (process.env.OPENROUTER_API_KEY) {
    providers.push({
      label: 'Qwen 3 32B · OpenRouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      model: process.env.OPENROUTER_MODEL || 'qwen/qwen3-32b:free',
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'https://nearstock-sigma.vercel.app',
        'X-Title': 'NearStock Lahore AI',
      },
    });
    providers.push({
      label: 'Llama 3.3 70B · OpenRouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': 'https://nearstock-sigma.vercel.app',
        'X-Title': 'NearStock Lahore AI',
      },
    });
  }
  if (process.env.OLLAMA_URL) {
    providers.push({
      label: `${process.env.OLLAMA_MODEL || 'Qwen 2.5'} · Ollama`,
      url: `${process.env.OLLAMA_URL.replace(/\/+$/, '')}/v1/chat/completions`,
      model: process.env.OLLAMA_MODEL || 'qwen2.5:7b',
      headers: {},
    });
  }
  return providers;
}

async function callOpenAICompatible(provider, messages, tools) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(provider.url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...provider.headers },
      body: JSON.stringify({
        model: provider.model,
        messages,
        tools,
        tool_choice: 'auto',
        temperature: 0.65,
        max_tokens: 650,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const choice = data.choices?.[0]?.message;
    if (!choice) throw new Error('Empty LLM response');
    return choice;
  } finally {
    clearTimeout(timer);
  }
}

async function runOpenSourceLLM(market, localDelta, message, history, ctx, collector) {
  const providers = getOpenSourceProviders();
  if (!providers.length) return null;

  const startNode = resolveStartNode(market, ctx.area, ctx.startNode);
  const activeShop = ctx.sellerShopId ? market.shops.get(Number(ctx.sellerShopId)) : null;

  const systemPrompt = [
    'You are NearStock AI — a warm, sharp, genuinely human-sounding local shopping companion & store co-pilot in Lahore, Pakistan.',
    'STRICT LANGUAGE & PERSONALITY RULES:',
    '1. ALWAYS MATCH THE USER\'S EXACT LANGUAGE AND SCRIPT:',
    '   - If the user writes in Urdu script (اردو), reply in natural, warm Pakistani Urdu script.',
    '   - If the user writes in Roman Urdu (e.g. "salam", "bhai", "doodh chahiye", "sasta kahan milega", "kya haal hai"), reply in natural, conversational Lahori Roman Urdu — NEVER switch to English unless they write in English!',
    '   - If the user writes in English, reply in warm, natural conversational English.',
    '   - If the user mixes Urdu and English naturally, match their exact blend.',
    '2. SOUND REALISTIC & HUMAN — NEVER ROBOTIC OR REPETITIVE:',
    '   - Vary your tone and wording naturally every reply. Respond genuinely to greetings (e.g. "Walaikum Assalam!"), casual chat, follow-ups ("is se sasta?", "aur koi shop?"), cooking ideas, or urgent needs.',
    '   - Give honest, practical local advice (e.g., if splitting saves only Rs 15 but requires going 2 km farther, tell them honestly that the nearby 1-stop store is smarter).',
    '   - Never repeat the same template sentence structure across turns.',
    '3. GROUNDING & ACCURACY:',
    '   - NEVER invent shop names, PKR prices, stock counts, distances, or order statuses — ALWAYS call a live tool first whenever the user asks about products, prices, recipes, shops, or orders.',
    '   - Understand local terms seamlessly (doodh=Milk, piyaz=Onion, aloo=Potato, tamatar=Tomato, anda=Eggs, sabun=Soap, atta=Flour, chawal=Rice, chini=Sugar, bukhar/sar dard=Paracetamol, etc.).',
    '   - For multi-item lists, recipes, or meals, call compare_basket to compare the best 1-stop store vs cheapest split.',
    '   - Never mention internal backend wording like "deduct stock" or "stock restored" to buyers.',
    '   - Keep replies concise, friendly, and easy to read (2–5 natural sentences), since clickable shop cards appear right under your reply.',
    `Live context: role=${ctx.role || 'buyer'}, current_area="${startNode.area || startNode.name}" (landmark: "${startNode.name}")${activeShop ? `, activeSellerShop="${activeShop.name}" (id=${activeShop.id})` : ''}.`,
  ].join('\n');

  const safeHistory = (Array.isArray(history) ? history : [])
    .slice(-10)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, 700) }));

  for (const provider of providers) {
    try {
      const convo = [
        { role: 'system', content: systemPrompt },
        ...safeHistory,
        { role: 'user', content: message.slice(0, 800) },
      ];
      for (let round = 0; round < 3; round++) {
        const replyMsg = await callOpenAICompatible(provider, convo, TOOL_SCHEMAS);
        if (!replyMsg.tool_calls || !replyMsg.tool_calls.length) {
          const clean = String(replyMsg.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
          if (clean) return { reply: clean, engine: provider.label };
          break;
        }
        convo.push({
          role: 'assistant',
          content: replyMsg.content || '',
          tool_calls: replyMsg.tool_calls,
        });
        for (const call of replyMsg.tool_calls.slice(0, 4)) {
          let parsedArgs = {};
          try { parsedArgs = JSON.parse(call.function.arguments || '{}'); } catch {}
          const toolOutput = executeTool(call.function.name, parsedArgs, market, localDelta, ctx, collector);
          convo.push({
            role: 'tool',
            tool_call_id: call.id,
            content: JSON.stringify(toolOutput),
          });
        }
      }
    } catch {
      // Automatically fail over to the next open-source provider
      collector.cards = [];
      collector.basketPlan = null;
      collector.orderStatus = null;
    }
  }
  return null;
}

// ---------- Built-In Zero-Quota Smart Concierge Engine (NEVER Exhausts!) ----------

function extractCatalogProductsFromText(market, text) {
  const lower = normText(text);
  const matched = [];
  const seen = new Set();

  // Check exact multi-word & single-word catalog names + keywords (longest first)
  const candidates = [];
  for (const prod of market.products.values()) {
    candidates.push({ term: normText(prod.name), prod });
    for (const kw of (prod.keywords || [])) {
      const n = normText(kw);
      if (n.length >= 3) candidates.push({ term: n, prod });
    }
  }
  candidates.sort((a, b) => b.term.length - a.term.length);

  for (const { term, prod } of candidates) {
    if (seen.has(prod.id)) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(lower)) {
      seen.add(prod.id);
      matched.push(prod);
      if (matched.length >= 7) break;
    }
  }
  return matched;
}

function runZeroQuotaEngine(market, localDelta, message, ctx, collector) {
  const text = String(message || '').trim();
  const lower = normText(text);
  const detectedArea = extractAreaFromMessage(market, text) || ctx.area || '';
  const startNode = resolveStartNode(market, detectedArea, ctx.startNode);
  const areaLabel = startNode.area || startNode.name;

  // 1) Pickup code tracking
  const codeMatch = text.match(/\bNS[-\s]?(\d{4,})\b/i)
    || (/\b(order|status|track|code|accepted|pickup)\b/i.test(lower) ? text.match(/\b(\d{4,})\b/) : null);
  if (codeMatch) {
    const code = `NS-${codeMatch[1]}`;
    const res = toolTrackOrder(market, localDelta, { code }, collector);
    if (!res.found) {
      return {
        reply: `I could not find any pickup order matching **${code}**. Double-check your code or open **Track Order** in the top bar.`,
        engine: 'NearStock Smart Engine',
      };
    }
    const o = res.order;
    const statusText = o.status === 'accepted'
      ? `**accepted by ${o.shopName}** and ready for pickup`
      : o.status === 'picked_up'
        ? `**completed** (picked up)`
        : o.status === 'cancelled'
          ? `**cancelled** by the seller`
          : o.status === 'expired'
            ? `**expired** (not accepted in time)`
            : `**waiting for ${o.shopName}** to accept`;
    return {
      reply: `Your order **${o.code}** (${o.productName} × ${o.quantity}, ${formatPkr(o.totalPrice)}) is currently ${statusText}.`,
      engine: 'NearStock Smart Engine',
    };
  }

  // 2) Seller Hub Co-Pilot queries
  const isSellerIntent = ctx.role === 'seller'
    && /\b(restock|low stock|out of stock|my shop|my store|my price|compare|competitor|pending|order|inventory|analytics|missing)\b/i.test(lower);
  if (isSellerIntent) {
    const res = toolSellerInsights(market, localDelta, { shopId: ctx.sellerShopId }, ctx);
    if (!res.found) {
      return {
        reply: 'Select your store inside **Seller Hub** first, then ask me about low-stock items, competitor prices, or pending pickup orders!',
        engine: 'NearStock Smart Engine',
      };
    }
    const parts = [`Here is the live status for **${res.shopName}** (${res.area}, accept timer: **${res.acceptMinutes} min**):`];
    if (res.pendingOrders.length) {
      parts.push(`• **Pending orders (${res.pendingOrders.length}):** ${res.pendingOrders.slice(0, 3).map(o => `${o.code} (${o.product} × ${o.qty})`).join(', ')}.`);
    } else {
      parts.push('• **Pending orders:** None right now.');
    }
    if (res.outOfStockCount) {
      parts.push(`• **Out of stock (${res.outOfStockCount}):** ${res.outOfStock.slice(0, 5).join(', ')} — tap **Restock** in your dashboard to update.`);
    } else if (res.lowStock.length) {
      parts.push(`• **Low stock:** ${res.lowStock.slice(0, 4).map(x => `${x.name} (${x.qty} left)`).join(', ')}.`);
    } else {
      parts.push('• **Stock health:** All listed items are well-stocked!');
    }
    if (res.priceComparisons.length) {
      const topComp = res.priceComparisons[0];
      parts.push(`• **Local price insight:** Your **${topComp.product}** (${topComp.yourPrice}) is ${topComp.verdict} (area avg ${topComp.areaAvg}).`);
    }
    return { reply: parts.join('\n'), engine: 'NearStock Smart Engine' };
  }

  // 3) Budget & sorting preference detection
  const budgetMatch = text.match(/\b(?:under|within|below|budget|max)\s*(?:rs\.?|pkr)?\s*(\d{2,6})\b/i)
    || text.match(/\b(?:rs\.?|pkr)\s*(\d{2,6})\b/i);
  const budgetPKR = budgetMatch ? Number(budgetMatch[1]) : null;
  const sortBy = /\b(cheap|cheapest|lowest|sasta|sasti|kam\s+qeemat|budget|save)\b/i.test(lower)
    ? 'price'
    : /\b(fast|fastest|urgent|quick|jaldi|foran|accept)\b/i.test(lower)
      ? 'fastest'
      : 'closest';

  // 4) Recipe / Goal-based basket (e.g. chicken karahi, breakfast, fever, baby care)
  const matchedProducts = extractCatalogProductsFromText(market, text);
  const recipe = RECIPE_BASKETS.find(r => r.pattern.test(lower));
  if (recipe && matchedProducts.length <= 1) {
    const res = toolCompareBasket(market, { items: recipe.items, area: areaLabel, budgetPKR }, ctx, collector);
    if (res.found && res.oneStop) {
      const budgetNote = budgetPKR
        ? (res.withinBudget ? ` Fits comfortably within your **Rs ${budgetPKR}** budget!` : ` That is slightly over Rs ${budgetPKR} — splitting across shops brings it to **${res.split.totalText}**.`)
        : '';
      const splitNote = res.split.savingsPaisa > 0
        ? ` If you want maximum savings, splitting across ${res.split.shopCount} nearby shops totals **${res.split.totalText}** (saves **${res.split.savingsText}**).`
        : '';
      return {
        reply: `For **${recipe.label}** in **${res.area}**, your best one-stop shop is **${res.oneStop.shopName}** (${res.oneStop.distanceText}, **${res.oneStop.acceptMinutes} min** accept timer) with **${res.oneStop.matchedCount}/${res.oneStop.requestedCount}** items in stock for **${res.oneStop.totalText}**.${splitNote}${budgetNote}`,
        engine: 'NearStock Smart Engine',
      };
    }
  }

  // 5) Multi-item basket comparison
  if (matchedProducts.length >= 2) {
    const res = toolCompareBasket(market, { items: matchedProducts.map(p => p.name), area: areaLabel, budgetPKR }, ctx, collector);
    if (res.found && res.oneStop) {
      const splitLine = res.split.savingsPaisa > 0
        ? ` Or split across **${res.split.shopCount} nearby stores** for **${res.split.totalText}** to save **${res.split.savingsText}**.`
        : '';
      const budgetLine = budgetPKR
        ? (res.withinBudget ? ` Well within your **Rs ${budgetPKR}** budget.` : ` Note: lowest total is **${res.split.totalText}** vs your Rs ${budgetPKR} budget.`)
        : '';
      return {
        reply: `Checked **${res.requestedItems.join(', ')}** in **${res.area}**. Best one-stop choice is **${res.oneStop.shopName}** (${res.oneStop.distanceText}, accepts in **${res.oneStop.acceptMinutes} min**) — ${res.oneStop.matchedCount}/${res.oneStop.requestedCount} items ready for **${res.oneStop.totalText}**.${splitLine}${budgetLine}`,
        engine: 'NearStock Smart Engine',
      };
    }
  }

  // 6) Single product search with smart explanation
  if (matchedProducts.length === 1) {
    const target = matchedProducts[0];
    const res = toolSearchProduct(market, { query: target.name, area: areaLabel, sortBy }, ctx, collector);
    if (res.found && res.shops.length) {
      const top = res.shops[0];
      const reason = sortBy === 'price'
        ? `lowest price at **${top.priceText}**`
        : sortBy === 'fastest'
          ? `fastest **${top.acceptMinutes}-min** acceptance timer`
          : `closest stocked option at **${top.distanceText}**`;
      const altNote = res.shops.length > 1
        ? ` Another option is **${res.shops[1].shopName}** (${res.shops[1].priceText}, ${res.shops[1].distanceText}).`
        : '';
      const outNote = res.nearestWasOutOfStock && res.nearestOutShop
        ? ` (${res.nearestOutShop} is currently out of stock, so I skipped it for you.)`
        : '';
      return {
        reply: `Best match for **${target.name}** in **${res.area}** is **${top.shopName}** — ${reason} with **${top.quantity} in stock** and a **${top.acceptMinutes} min** acceptance window.${outNote}${altNote}`,
        engine: 'NearStock Smart Engine',
      };
    }
    return {
      reply: `I couldn't find **${target.name}** in stock near **${areaLabel}** right now. Try expanding your radius on the Find Stock map or checking a neighboring Lahore area.`,
      engine: 'NearStock Smart Engine',
    };
  }

  // 7) Area shops directory query
  if (/\b(shops|stores|markets|dukan|available|near|area)\b/i.test(lower) && detectedArea) {
    const res = toolListAreaShops(market, { area: areaLabel }, ctx);
    if (res.shops.length) {
      const list = res.shops.map(s => `**${s.name}** (${s.category}, ${s.acceptMinutes}m accept)`).join(', ');
      return {
        reply: `In **${res.area}**, NearStock tracks ${res.count} verified neighborhood stores: ${list}. Ask me for any item (e.g. *milk, soap, onions, Paracetamol, or AA batteries*) to compare live prices and reserve!`,
        engine: 'NearStock Smart Engine',
      };
    }
  }

  // 8) Friendly conversational greeting / help
  return {
    reply: `Hi! I'm **NearStock AI** for **${areaLabel}** and all 34 Lahore areas. Tell me what you need — like *"Cheapest milk, bread & eggs nearby"*, *"I have a fever in Gulberg"*, *"Chicken karahi under Rs 2000"*, or *"Track order NS-1001"* — and I'll compare live shops for you!`,
    engine: 'NearStock Smart Engine',
  };
}

export async function handleChatRequest(market, localDelta, body) {
  const message = String(body?.message ?? '').trim();
  if (!message) throw new Error('Type a message to ask NearStock AI.');
  if (message.length > 1000) throw new Error('Message is too long.');

  const ctx = {
    role: body?.role === 'seller' ? 'seller' : 'buyer',
    startNode: Number.isFinite(Number(body?.startNode)) ? Number(body.startNode) : market.area.defaultNode,
    area: String(body?.area ?? '').trim(),
    sellerShopId: Number.isFinite(Number(body?.sellerShopId)) ? Number(body.sellerShopId) : null,
  };
  const history = Array.isArray(body?.history) ? body.history : [];
  const collector = { cards: [], basketPlan: null, orderStatus: null };

  // Try Open-Source LLM Failover Chain first (Groq -> Cerebras -> OpenRouter -> Ollama)
  let result = await runOpenSourceLLM(market, localDelta, message, history, ctx, collector);

  // Seamless zero-quota fallback so chat NEVER exhausts or errors out
  if (!result) {
    result = runZeroQuotaEngine(market, localDelta, message, ctx, collector);
  }

  // Deduplicate shop action cards
  const uniqueCards = [];
  const seenCardKey = new Set();
  for (const card of collector.cards) {
    const key = `${card.shopId}:${card.productId}`;
    if (!seenCardKey.has(key)) {
      seenCardKey.add(key);
      uniqueCards.push(card);
    }
  }

  return {
    reply: result.reply,
    engine: result.engine,
    cards: uniqueCards.slice(0, 4),
    basketPlan: collector.basketPlan,
    orderStatus: collector.orderStatus,
  };
}
