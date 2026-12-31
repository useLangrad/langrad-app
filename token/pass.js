// What GRAD gives on langrad.com, and the text a wallet signs to show that it
// is the holder. The page and the server both read this file.
export const CHAIN = 4663;
export const TOKEN = "0xFEFC6652B039FE99046Fc07EF1B7B6DE9B99E883";
/// The contract Vault, which sends what is paid to the burn address. Empty
/// until it is on the main network: then nothing can be paid with GRAD here.
export const VAULT = "";
/// Whole GRAD a wallet has to hold for the level Holder.
export const LEVEL = 100_000;
/// How many times the free answers of a day a holder gets from Langrad Pro.
export const TIMES = 3;
/// Whole GRAD for one pack of extra answers, and how large a pack is: as much
/// as a visitor without the token gets in a day. A pack does not end with the day.
export const PACK = 10_000;
/// What a payment for extra answers is called in the Vault: "pro" as 32 bytes.
export const REASON = "0x70726f" + "0".repeat(58);
/// Days a signed pass stays valid at most.
export const DAYS = 30;

/// The text the wallet signs. It moves nothing and allows nothing on the chain.
export const passText = (wallet, until) =>
  `Langrad: this wallet is mine.\nIt holds my GRAD, and I use it for my answers on langrad.com.\nWallet: ${wallet.toLowerCase()}\nValid until: ${until}`;

/// The last day of a pass made today, as 2027-01-29.
export const untilFrom = (now = Date.now()) => new Date(now + DAYS * 86_400_000).toISOString().slice(0, 10);
