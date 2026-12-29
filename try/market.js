// Live prices for questions about the crypto market. The server (apps/answers)
// and the page use the same code: it finds the coins in a question and writes
// what is known about them as text, so that no model has to remember a number.

const WORDS = /(?<![\p{L}\p{M}])(prices?|pricing|worth|rates?|markets?|marketcap|mcap|crypto\p{L}*|coins?|tokens?|altcoins?|trad(?:e|es|er|ers|ing)|invest\p{L}*|buy|buying|sell|selling|hold|hodl|bull\p{L}*|bear(?:ish)?|pump\p{L}*|dump\p{L}*|crash\p{L}*|rally|charts?|rsi|macd|support|resistance|dominance|gainers?|losers?|fear|greed|ath|predict\p{L}*|forecast|analysis|analy[sz]e|kimat|keemat|qeemat|bhav|bhaav|daam|kharid\p{L}*|bech\p{L}*|precios?|mercado|preço|preis|kurs|markt|prix|marché|harga|pasar|कीमत|क़ीमत|भाव|दाम|बाज़ार|बाजार|मार्केट|क्रिप्टो|खरीद\p{L}*)(?![\p{L}\p{M}])|价格|行情|市场|币|価格|相場|市場|仮想通貨|가격|시세|시장|코인/iu;
// These mean the coin even when nothing else speaks of a market.
const FAMOUS = { bitcoin: "BTC", btc: "BTC", "बिटकॉइन": "BTC", "比特币": "BTC", "ビットコイン": "BTC", "비트코인": "BTC", ethereum: "ETH", ether: "ETH", etherium: "ETH", etherum: "ETH", eth: "ETH", "इथेरियम": "ETH", "以太坊": "ETH", "イーサリアム": "ETH", "이더리움": "ETH", solana: "SOL", dogecoin: "DOGE", doge: "DOGE", xrp: "XRP", ripple: "XRP", bnb: "BNB", cardano: "ADA", litecoin: "LTC", ltc: "LTC", "shiba inu": "SHIB", shib: "SHIB", polkadot: "DOT", monero: "XMR", chainlink: "LINK", hyperliquid: "HYPE", usdt: "USDT", usdc: "USDC", tether: "USDT" };
// Short names of coins that are words of a language, or of the trade itself.
const PLAIN = new Set("a ai all an and any api are arc ark ath atom ban beam beat ben big book can cat chat coin cow crypto dash deep dog elf etf eur for fun gas get go gold gpu grass has high hot how id in inr is it just kab kar ke ki ko kya low m mai main mana me meme more move near neo net new nft not now of ok on one op open or people pi play pro river rsi s safe sand say sc she sky so spark stable sun super t the time to top trump uk up us usd use w was we what who why win you".split(" "));
const STEADY = /USD|^DAI$|^FRAX$|^GHO$|EUR|GOLD|^XAUT$|^PAXG$|^W(BTC|ETH|BNB|BETH|STETH)$|STETH|SOL$(?<!^SOL)|^CBETH$/i;
const MONEY = [["INR", /₹|(?<!\p{L})(inr|rupees?|rupaya|rupaye|rupay|rupiya|rs)(?!\p{L})|रुप/iu], ["EUR", /€|(?<!\p{L})(eur|euros?)(?!\p{L})/iu], ["GBP", /£|(?<!\p{L})(gbp|pounds?)(?!\p{L})/iu], ["JPY", /(?<!\p{L})(jpy|yen)(?!\p{L})|円/iu], ["CNY", /(?<!\p{L})(cny|yuan|rmb)(?!\p{L})|人民币/iu], ["KRW", /₩|(?<!\p{L})krw(?!\p{L})|원/iu], ["IDR", /(?<!\p{L})(idr|rupiah)(?!\p{L})/iu]];

const has = (text, name) => {
  const at = text.indexOf(name);
  if (at < 0) return false;
  // Chinese, Japanese and Korean are written without spaces between words.
  if (/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(name)) return true;
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{M}\\p{N}])`, "u").test(text);
};
const speaks = (text) => WORDS.test(text) || Object.keys(FAMOUS).some((n) => has(text.toLowerCase(), n)) || /\$[a-z]{2,10}\b/i.test(text) || /\b(SOL|ADA|DOT|AVAX|SUI|LINK|TRX|HYPE|PEPE)\b/.test(text);

const goesOn = (q) => q.length < 60 && /^\W*(and|aur|or|then|why|kyu|kyon|kyun|phir|to|toh|what about|how about|und|et|y|e)(?!\p{L})|(?<!\p{L})(it|its|this|that|now|today|abhi|aaj|iska|iski|uska|uski|yeh|ye|lena|le|better|more|risky|safe)(?!\p{L})/iu.test(q);
/// Whether live data belongs to a question. A short one may go on from the last.
export const concerns = (question, last = "") => speaks(question) || (goesOn(question) && speaks(last));

const named = (text, coins) => {
  const small = text.toLowerCase();
  const loud = text !== text.toUpperCase(); // capitals mean something only next to small letters
  const market = WORDS.test(text);
  const found = new Map();
  const add = (coin, at) => { if (coin && !found.has(coin.symbol)) found.set(coin.symbol, { coin, at }); };
  const by = (symbol) => coins.find((c) => c.symbol.toUpperCase() === symbol);
  for (const [name, symbol] of Object.entries(FAMOUS)) if (has(small, name)) add(by(symbol), small.indexOf(name));
  for (const m of text.matchAll(/(\$?)([\p{L}\p{N}]{2,10})/gu)) {
    const word = m[2], plain = PLAIN.has(word.toLowerCase());
    const capital = loud && word === word.toUpperCase() && /\p{L}/u.test(word);
    if (/^\d+$/.test(word)) continue;
    if (m[1] || (capital && !plain) || (market && !plain && word.length > 2)) {
      const coin = by(word.toUpperCase());
      if (m[1] || market || (coin && coin.rank <= 100)) add(coin, m.index);
    }
  }
  if (market) for (const c of coins) {
    const name = c.name.toLowerCase().replace(/ (network|protocol|token|coin)$/, "");
    if (name.length > 3 && !PLAIN.has(name) && !WORDS.test(name) && has(small, name)) add(c, small.indexOf(name));
  }
  return [...found.values()].sort((a, b) => a.at - b.at).map((f) => f.coin);
};

/// The coins a question is about, at most three.
export const coinsIn = (question, last, coins) => {
  const now = named(question, coins);
  return (now.length || !goesOn(question) ? now : named(last, coins)).slice(0, 3);
};

const round = (n, digits) => n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const price = (n) => (n >= 1000 ? round(n, 0) : n >= 1 ? round(n, 2) : n > 0 ? n.toLocaleString("en-US", { maximumSignificantDigits: 4, maximumFractionDigits: 20 }) : "0");
const big = (n) => (n >= 1e12 ? `$${round(n / 1e12, 2)} trillion` : n >= 1e9 ? `$${round(n / 1e9, 1)} billion` : `$${round(n / 1e6, 1)} million`);
const change = (n) => (n == null ? "unknown" : `${n < 0 ? "down" : "up"} ${round(Math.abs(n), 1)}%`);
const clean = (name) => name.replace(/[^\p{L}\p{N} .'()&-]/gu, "").slice(0, 40);

/// What is known, as text for a model.
export const facts = (market, question, last = "", looks = {}, simple = false) => {
  const coins = coinsIn(question, last, market.coins);
  // The whole market follows Bitcoin, so its levels belong to that answer
  if (!coins.length && /market|crypto|baz+a+r|analy|मार्केट|बाज|क्रिप्टो|市场|行情|市場|시장/iu.test(question)) coins.push(...market.coins.filter((c) => c.symbol === "BTC").slice(0, 1));
  const money = MONEY.filter(([code, words]) => words.test(question) && market.money[code]).map(([code]) => code);
  const lines = [`Live crypto market data, ${new Date(market.at).toISOString().slice(0, 16).replace("T", " ")} UTC:`];
  for (const c of coins) {
    const others = money.map((code) => ` = ${price(c.price * market.money[code])} ${code}`).join("");
    lines.push(`${clean(c.name)} (${clean(c.symbol)}): $${price(c.price)}${others}; 1 hour ${change(c.hour)}, 24 hours ${change(c.day)}, 7 days ${change(c.week)}; market value ${big(c.cap)}, rank ${c.rank}; traded in 24 hours ${big(c.volume)}.`);
    const amount = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${[c.symbol, c.name, ...Object.keys(FAMOUS).filter((n) => FAMOUS[n] === c.symbol)].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?!\\p{L})`, "iu").exec(question);
    if (amount) lines.push(`${amount[1]} ${clean(c.symbol)} = $${price(c.price * amount[1])}${money.map((code) => ` = ${price(c.price * amount[1] * market.money[code])} ${code}`).join("")}.`);
    const l = looks[c.id] ?? market.looks[c.id];
    if (!l || simple) continue; // a small model mixes up many numbers
    const side = (average) => `${c.price < average ? "below" : "above"} its $${price(average)}`;
    const parts = [
      l.month != null && `30 days ${change(l.month)}`, l.year != null && `1 year ${change(l.year)}`, l.top != null && `${round(Math.abs(l.top), 0)}% below its highest price ever`,
      l.low && `lowest in 30 days $${price(l.low)} (support)`, l.high && `highest in 30 days $${price(l.high)} (resistance)`,
      l.average50 && `${side(l.average50)} average of 50 days`, l.average200 && `${side(l.average200)} average of 200 days`,
      l.rsi != null && `RSI ${round(l.rsi, 0)} (${l.rsi >= 70 ? "overbought" : l.rsi <= 30 ? "oversold" : "neutral"})`,
    ].filter(Boolean);
    if (parts.length) lines.push(`${clean(c.symbol)} in detail: ${parts.join("; ")}.`);
  }
  lines.push(`Whole market: ${big(market.total)}, 24 hours ${change(market.change)}; Bitcoin has ${round(market.bitcoin, 1)}% of it, Ethereum ${round(market.ether, 1)}%.${market.fear ? ` Fear and Greed index: ${market.fear.value} of 100, ${market.fear.name}.` : ""}`);
  if (!coins.length || /gain|los(er|ing)|top|best|worst|market|bazaar|मार्केट|बाज/i.test(question)) {
    const real = market.coins.filter((c) => c.rank <= 100 && !STEADY.test(c.symbol) && c.volume > 5e6 && c.day != null);
    const short = (c) => `${clean(c.symbol)} $${price(c.price)} ${change(c.day)}`;
    lines.push(`Largest, 24 hours: ${real.slice(0, 7).map(short).join(", ")}.`);
    const order = [...real].sort((a, b) => b.day - a.day);
    lines.push(`Most up of the top 100: ${order.slice(0, 4).map(short).join(", ")}. Most down: ${order.slice(-4).reverse().map(short).join(", ")}.`);
  }
  return lines.join("\n");
};

/// How a model is to use them.
export const RULES = `Use only the numbers in the live data, never remembered ones, and copy them exactly. Lead with what was asked. For an analysis or "how is the market", give in about five sentences the price and its change, the trend against the averages, RSI, support and resistance, the mood, and what would make it better or worse. Nobody knows future prices: give no promised price and do not tell anyone to buy or sell; when asked for that, show both sides and add that it is not financial advice. If a coin that was asked for is not in the data, say that you have no price for it. News and stocks are not in it either.`;
