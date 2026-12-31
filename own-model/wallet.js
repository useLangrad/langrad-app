// Wallets on langrad.com/own-model: finds the ones installed in this browser,
// connects one, and lets it pay the contract Orders. No key is ever seen here:
// the wallet shows every payment and the person says yes there.
const NODE = "https://rpc.mainnet.chain.robinhood.com";
const SCAN = "https://robinhoodchain.blockscout.com";

/// The wallets that said they are here, by their own id.
export const wallets = new Map();

/// Asks the wallets of this browser to name themselves. `changed` runs each
/// time one more answers. An older wallet that only sets `window.ethereum`
/// is taken when no other one answered.
export const look = (changed) => {
  addEventListener("eip6963:announceProvider", (e) => {
    const { info, provider } = e.detail ?? {};
    if (!info?.uuid || !provider?.request) return;
    wallets.set(info.uuid, { name: String(info.name ?? "Wallet").slice(0, 40), provider });
    changed();
  });
  dispatchEvent(new Event("eip6963:requestProvider"));
  setTimeout(() => {
    if (wallets.size || !window.ethereum?.request) return;
    wallets.set("browser", { name: "Wallet of this browser", provider: window.ethereum });
    changed();
  }, 400);
};

/// The first account the person allows. The wallet asks them.
export const connect = async (provider) => {
  const [account] = await provider.request({ method: "eth_requestAccounts" });
  if (!/^0x[0-9a-fA-F]{40}$/.test(account ?? "")) throw new Error("The wallet named no account.");
  return account;
};

/// Changes the wallet to the chain of the contract, and adds it when the
/// wallet does not know it yet.
export const toChain = async (provider, chain) => {
  const chainId = "0x" + chain.toString(16);
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (e) {
    if (e?.code !== 4902 && !/unrecognized|not been added|unknown chain/i.test(e?.message ?? "")) throw e;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId, chainName: "Robinhood Chain", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: [NODE], blockExplorerUrls: [SCAN] }],
    });
  }
  if (BigInt(await provider.request({ method: "eth_chainId" })) !== BigInt(chain)) throw new Error("The wallet is on another network.");
};

const word = (value) => BigInt(value).toString(16).padStart(64, "0");
const place = (address) => address.slice(2).toLowerCase().padStart(64, "0");
const hex = (value) => "0x" + BigInt(value).toString(16);
const ask = async (provider, to, data) => BigInt(await provider.request({ method: "eth_call", params: [{ to, data }, "latest"] }));

/// Waits until a transaction is in a block. True when it went through.
export const done = async (provider, hash) => {
  for (let n = 0; n < 150; n++) {
    const receipt = await provider.request({ method: "eth_getTransactionReceipt", params: [hash] }).catch(() => null);
    if (receipt?.blockNumber) return BigInt(receipt.status ?? 1) === 1n;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("The chain has not confirmed it yet. Look at your orders below in a minute.");
};

/// Pays an order with ETH. `said(text)` tells the person what happens.
/// Returns the hash of the payment.
export const payEth = async (provider, from, order, said) => {
  const balance = BigInt(await provider.request({ method: "eth_getBalance", params: [from, "latest"] }));
  if (balance <= BigInt(order.amount)) throw new Error("This wallet has too little ETH on Robinhood Chain for the price and the fee of the chain.");
  said("Say yes in your wallet.");
  return provider.request({
    method: "eth_sendTransaction",
    params: [{ from, to: order.orders, value: hex(order.amount), data: "0xd0ee4de0" + order.id.slice(2) + word(order.expiry) }],
  });
};

/// Pays an order with GRAD: first the wallet allows the contract to take
/// exactly the price, then it pays. Two times yes, or one if it was allowed before.
export const payGrad = async (provider, from, order, said) => {
  const has = await ask(provider, order.token, "0x70a08231" + place(from));
  if (has < BigInt(order.amount)) throw new Error("This wallet holds too little GRAD for the price.");
  const allowed = await ask(provider, order.token, "0xdd62ed3e" + place(from) + place(order.orders));
  if (allowed < BigInt(order.amount)) {
    said("Say yes in your wallet: it allows the contract to take exactly the price.");
    const first = await provider.request({
      method: "eth_sendTransaction",
      params: [{ from, to: order.token, data: "0x095ea7b3" + place(order.orders) + word(order.amount) }],
    });
    said("Waiting for the chain …");
    if (!(await done(provider, first))) throw new Error("The chain refused it. Nothing was paid.");
  }
  said("Say yes in your wallet once more, for the payment itself.");
  return provider.request({
    method: "eth_sendTransaction",
    params: [{ from, to: order.orders, data: "0x1d74d0c0" + order.id.slice(2) + word(order.amount) + word(order.expiry) }],
  });
};

/// Lets the wallet sign a text. It moves nothing.
export const signText = (provider, account, text) =>
  provider.request({ method: "personal_sign", params: ["0x" + [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join(""), account] });

/// What only the builder's wallet may do with an order, and taking out what
/// the contract owes somebody. Returns the hash.
const call = (provider, from, to, data) => provider.request({ method: "eth_sendTransaction", params: [{ from, to, data }] });
export const deliver = (provider, from, orders, o) => call(provider, from, orders, "0x362f80fe" + place(o.wallet) + o.id.slice(2) + o.work.file.sha256);
export const refund = (provider, from, orders, o) => call(provider, from, orders, "0x37b6ee7e" + place(o.wallet) + o.id.slice(2));
export const withdraw = (provider, from, orders, to, grad) => call(provider, from, orders, (grad ? "0x49df728c" : "0x51cff8d9") + place(to));

export const link = (hash) => `${SCAN}/tx/${hash}`;
export const short = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;
