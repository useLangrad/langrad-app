// What can be ordered on langrad.com/own-model, and what makes an order valid.
// The page and the server (apps/answers) both read this file, so that they
// never disagree about a price or a rule.
import { barred } from "../try/limit.js";

/// False until payment and the builder are live. Until then the server checks
/// an order and names its price, and keeps nothing.
export const OPEN = true;

/// Shown with every type of the group, because people act on such answers.
const NO_ADVICE = "It explains and calculates. It does not tell you what to buy or sell, and it cannot foresee prices.";
const NOT_A_DOCTOR = "It gives general information. It is not a doctor and does not replace one.";
const NOT_A_LAWYER = "It explains and drafts. It is not a lawyer and does not replace one.";

/// The groups, each with its types as [id, name, what it is for].
export const GROUPS = [
  { id: "trading", name: "Trading and markets", warning: NO_ADVICE, types: [
    ["trading-terms", "Trading terms explained", "Explains orders, spreads, leverage and the other words of a market in plain language."],
    ["chart-indicators", "Chart indicators explained", "Says what RSI, MACD, moving averages and other indicators measure, and where they mislead."],
    ["strategy-code", "Strategy code writer", "Turns a rule you describe into code for a backtest, in Python or Pine Script."],
    ["market-news", "Market news summaries", "Shortens news and reports that you paste, and says what they are about."],
    ["risk-maths", "Risk and position size maths", "Works out position size, stop distance and loss for the numbers you give."],
    ["crypto-explained", "Crypto and DeFi explained", "Explains wallets, pools, staking, bridges and gas in plain language."],
    ["trade-journal", "Trading journal reviewer", "Reads the notes of your trades and points out what repeats."],
    ["onchain-explained", "On-chain activity explained", "Says in words what a transaction, an approval or a contract call does."],
  ] },
  { id: "money", name: "Money and business", warning: NO_ADVICE, types: [
    ["bookkeeping", "Bookkeeping helper", "Sorts income and costs into accounts and explains each entry."],
    ["invoices", "Invoice writer", "Writes invoices and reminders from the items and amounts you name."],
    ["budget", "Personal budget helper", "Builds a monthly budget from your numbers and shows where the money goes."],
    ["tax-terms", "Tax terms explained", "Explains the words on tax forms and letters in plain language."],
    ["pitch", "Pitch writer", "Writes a short pitch for a product or a company, for investors or customers."],
    ["business-plan", "Business plan drafts", "Drafts the sections of a business plan from your notes."],
    ["pricing", "Pricing helper", "Compares prices, margins and discounts for the costs you give."],
    ["reports", "Financial report summaries", "Shortens a report or a statement that you paste to its main numbers."],
  ] },
  { id: "code", name: "Programming", types: [
    ["rust-fixer", "Rust bug fixer", "Finds and corrects a mistake inside one Rust function."],
    ["python-helper", "Python helper", "Writes and explains short Python functions and scripts."],
    ["javascript-helper", "JavaScript helper", "Writes and explains JavaScript and TypeScript for pages and servers."],
    ["sql-writer", "SQL writer", "Turns a question about your tables into an SQL query."],
    ["solidity-explained", "Solidity explained", "Says what a contract's functions do and what to look at before trusting it."],
    ["shell-helper", "Shell command helper", "Writes the command for a task and explains each part of it."],
    ["code-review", "Code reviewer", "Reads a change and names mistakes, unclear names and missing tests."],
    ["regex-writer", "Regex writer", "Writes a regular expression for the texts you want to match, with examples."],
  ] },
  { id: "writing", name: "Writing", types: [
    ["emails", "Email writer", "Writes and answers emails in the tone you choose."],
    ["blog", "Blog post writer", "Drafts posts on your subject, with a title and sections."],
    ["social", "Social media posts", "Writes short posts and threads about your news."],
    ["products", "Product descriptions", "Describes a product from its facts, for a shop page."],
    ["headlines", "Headline writer", "Offers titles and subject lines for a text."],
    ["grammar", "Grammar and spelling fixer", "Corrects a text and keeps its meaning and voice."],
    ["summaries", "Summary writer", "Shortens long texts to what matters."],
    ["rewriter", "Tone rewriter", "Says the same thing more formally, more simply or more kindly."],
  ] },
  { id: "support", name: "Customer support", types: [
    ["support-replies", "Support reply writer", "Drafts answers to customers in the voice of your company."],
    ["faq", "FAQ answerer", "Answers the questions customers ask most, the way you would."],
    ["returns", "Returns and refunds helper", "Explains your rules for returns and writes the answer to a request."],
    ["complaints", "Complaint handler", "Answers an upset customer calmly and names the next step."],
    ["onboarding", "Onboarding guide", "Walks a new customer through the first steps with your product."],
    ["ticket-sorter", "Ticket sorter", "Reads a request and names its subject, urgency and team."],
    ["review-replies", "Review reply writer", "Answers public reviews, good and bad."],
    ["greeter", "Website chat greeter", "Welcomes visitors and answers simple questions about your offer."],
  ] },
  { id: "learning", name: "Learning", types: [
    ["maths-tutor", "Maths tutor", "Explains school maths step by step and sets exercises."],
    ["science-tutor", "Science tutor", "Explains physics, chemistry and biology at school level."],
    ["history-tutor", "History tutor", "Tells what happened, when and why, at school level."],
    ["english-tutor", "English tutor", "Corrects your English and explains the rule behind each correction."],
    ["quizzer", "Exam quizzer", "Asks questions on a subject and says what was right."],
    ["flashcards", "Flashcard maker", "Turns notes into questions and answers to learn by heart."],
    ["homework", "Homework explainer", "Explains a task and the way to solve it, without only giving the result."],
    ["coding-teacher", "Coding teacher", "Teaches a first programming language with small exercises."],
  ] },
  { id: "languages", name: "Languages", types: [
    ["spanish-partner", "Spanish practice partner", "Talks with you in simple Spanish and corrects mistakes."],
    ["french-partner", "French practice partner", "Talks with you in simple French and corrects mistakes."],
    ["german-partner", "German practice partner", "Talks with you in simple German and corrects mistakes."],
    ["japanese-partner", "Japanese practice partner", "Talks with you in simple Japanese and corrects mistakes."],
    ["portuguese-partner", "Portuguese practice partner", "Talks with you in simple Portuguese and corrects mistakes."],
    ["simple-english", "Simple English rewriter", "Rewrites a text in short sentences and common words."],
    ["vocabulary", "Vocabulary builder", "Teaches the words of a subject with examples and repeats them."],
    ["grammar-explained", "Grammar explainer", "Explains a rule of a language with examples."],
  ] },
  { id: "health", name: "Health and living", warning: NOT_A_DOCTOR, types: [
    ["fitness", "Fitness plan helper", "Builds a training week from your goal, time and equipment."],
    ["nutrition", "Nutrition facts", "Explains nutrients and what common foods contain."],
    ["sleep", "Sleep habits helper", "Explains habits for better sleep and helps to plan an evening."],
    ["journal", "Journal prompts", "Asks questions that help to write about your day."],
    ["first-aid", "First aid basics", "Explains the usual first steps for small injuries, and when to call for help."],
    ["recipes", "Recipe helper", "Suggests dishes for what is in your kitchen and writes the steps."],
    ["meal-plan", "Meal planner", "Plans a week of meals with a shopping list."],
    ["medical-terms", "Medical terms explained", "Explains the words in a report or a leaflet in plain language."],
  ] },
  { id: "law", name: "Law and paperwork", warning: NOT_A_LAWYER, types: [
    ["legal-terms", "Legal terms explained", "Explains the words of contracts and letters in plain language."],
    ["contract-summaries", "Contract summaries", "Shortens a contract that you paste and lists what each side must do."],
    ["policy-drafts", "Privacy policy drafts", "Drafts a privacy policy from what your product collects."],
    ["letters", "Formal letter writer", "Writes letters to offices, landlords and companies."],
    ["forms", "Form helper", "Explains what a form asks for in each field."],
    ["rental-terms", "Rental terms explained", "Explains the clauses of a rental contract in plain language."],
    ["work-terms", "Employment terms explained", "Explains the clauses of a work contract in plain language."],
    ["checklists", "Compliance checklists", "Turns a rule that you paste into a list of things to check."],
  ] },
  { id: "career", name: "Work and career", types: [
    ["resume", "Resume writer", "Writes and tightens a resume from your history."],
    ["cover-letters", "Cover letter writer", "Writes a letter for a job from the advert and your resume."],
    ["interview", "Interview practice", "Asks the questions of an interview and comments on your answers."],
    ["meeting-notes", "Meeting notes", "Turns rough notes into decisions, tasks and owners."],
    ["job-adverts", "Job advert writer", "Writes an advert from the tasks and the skills needed."],
    ["feedback", "Feedback writer", "Words feedback for a colleague clearly and fairly."],
    ["profile-posts", "Professional profile posts", "Writes posts about your work for a professional network."],
    ["updates", "Project update writer", "Writes a status update from what was done, what is next and what blocks."],
  ] },
  { id: "marketing", name: "Marketing and sales", types: [
    ["ads", "Ad copy writer", "Writes short adverts in several versions."],
    ["seo", "Search titles and descriptions", "Writes titles and descriptions of pages for search engines."],
    ["sales-emails", "Sales email writer", "Writes a first email and the follow-ups for an offer."],
    ["outreach", "Outreach messages", "Writes short first messages to people who do not know you yet."],
    ["landing-pages", "Landing page copy", "Writes the headline, the sections and the button text of a page."],
    ["brand-voice", "Brand voice keeper", "Rewrites any text in the voice of your brand."],
    ["newsletters", "Newsletter writer", "Drafts an issue from your links and notes."],
    ["campaigns", "Campaign ideas", "Suggests ideas and slogans for a product and an audience."],
  ] },
  { id: "creative", name: "Stories and play", types: [
    ["stories", "Story writer", "Writes short stories from an idea, in the genre you choose."],
    ["poems", "Poem writer", "Writes poems in a form and a mood."],
    ["character", "Character with a voice", "Speaks as a character you describe, and stays in it."],
    ["game-master", "Game master", "Leads a role-playing adventure and reacts to what the players do."],
    ["jokes", "Joke writer", "Writes jokes and wordplay on a subject."],
    ["lyrics", "Song lyrics", "Writes verses and a chorus on a theme."],
    ["worlds", "World builder", "Invents places, peoples and history for a story or a game."],
    ["names", "Name finder", "Suggests names for products, characters, pets and projects."],
  ] },
  { id: "data", name: "Data and knowledge", types: [
    ["extractor", "Data extractor", "Pulls names, dates and amounts out of text, as JSON."],
    ["classifier", "Text sorter", "Puts a text into one of the classes you name."],
    ["sentiment", "Sentiment reader", "Says whether a text is positive, negative or neutral, and why."],
    ["json", "JSON formatter", "Turns loose text into JSON of the shape you give."],
    ["tables", "Table summaries", "Describes in words what a small table shows."],
    ["glossary", "Glossary of your field", "Knows the terms of your field and explains them the same way each time."],
    ["trivia", "Trivia master", "Asks and answers questions of general knowledge."],
    ["research-notes", "Research notes", "Shortens papers and articles that you paste to their claims and methods."],
  ] },
];

/// How the model answers.
export const STYLES = [
  ["plain", "Plain", "Clear and to the point."],
  ["friendly", "Friendly", "Warm and encouraging."],
  ["formal", "Formal", "Polite, for business."],
  ["brief", "Brief", "As short as it can be."],
  ["detailed", "Detailed", "Explains every step."],
  ["playful", "Playful", "Light, with some humour."],
];

/// The size decides how good the answers are, what the model needs and the
/// price. `price` is in millionths of an ETH. `grad` is the price in whole
/// GRAD, or null while it is not set: then nobody can pay with GRAD. The GRAD
/// prices were set on 30 December 2026 to about what the ETH prices were worth.
/// `online` is how many answers on this website belong to the price.
export const SIZES = [
  { id: "small", name: "Small", about: "About 1.1 GB to download. Runs on most computers.", price: 500, grad: 65_000, online: 200 },
  { id: "medium", name: "Medium", about: "About 1.8 GB to download. The same model, stored more exactly. Needs more memory.", price: 1000, grad: 130_000, online: 500 },
];
export const PRICES_FINAL = true;

/// Where an order is paid: the contract Orders on Robinhood Chain, which holds
/// the money until the model is delivered or the money goes back.
export const CHAIN = 4663;
export const ORDERS = "0xebc34523cEeD46d6089D4a206C66067fFD3d7823";
export const TOKEN = "0xFEFC6652B039FE99046Fc07EF1B7B6DE9B99E883";
/// Seconds a named price can be paid, and seconds after which anybody can send
/// the money of an undelivered order back. The second is fixed in the contract.
export const QUOTE = 1800;
export const WAIT = 604800;
/// The wallet that may say in the contract that an order was delivered or is
/// paid back.
export const BUILDER = "0xaD648b0e1549B202d640757Fd9ff6B2fca87DfaB";
/// Days a finished model can be downloaded.
export const KEEP = 30;
/// The text that wallet signs to see the orders.
export const builderText = (wallet, until) =>
  `Langrad: show me the orders to hand over.\nThis moves no money.\nWallet: ${wallet.toLowerCase()}\nValid until: ${until}`;
/// The text a customer's wallet signs to find its orders again.
export const findText = (wallet, until) =>
  `Langrad: show me my orders.\nThis moves no money.\nWallet: ${wallet.toLowerCase()}\nValid until: ${until}`;

/// What a size costs in the smallest unit of ETH or of GRAD, as a whole
/// number in text, or "" when it cannot be paid that way. Both have 18 places.
export const amount = (size, pay) => {
  const s = SIZES.find((x) => x.id === size);
  if (!s) return "";
  if (pay === "eth") return (BigInt(s.price) * 10n ** 12n).toString();
  if (pay === "grad" && Number.isSafeInteger(s.grad) && s.grad > 0) return (BigInt(s.grad) * 10n ** 18n).toString();
  return "";
};

/// English is what small models do best; the others are weaker.
export const LANGUAGES = [
  ["en", "English"], ["es", "Spanish"], ["fr", "French"], ["de", "German"],
  ["pt", "Portuguese"], ["ja", "Japanese"], ["zh", "Chinese"],
];

export const NAME = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
export const PURPOSE = { least: 20, most: 400 };

export const eth = (millionths) => (millionths / 1e6).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");

/// The type with this id, with the name and the warning of its group.
export const type = (id) => {
  for (const g of GROUPS) {
    const t = g.types.find(([own]) => own === id);
    if (t) return { id: t[0], name: t[1], about: t[2], group: g.id, groupName: g.name, warning: g.warning ?? "" };
  }
};

/// Checks an order as it came from a form. Returns `{ order, price }`, or
/// `{ wrong: field, why }` for the first thing that is not valid.
export const check = (raw) => {
  const text = (v) => (typeof v === "string" ? v.trim() : "");
  const wrong = (field, why) => ({ wrong: field, why });
  const kind = type(text(raw?.type));
  if (!kind) return wrong("type", "Choose what kind of model you want.");
  const name = text(raw.name).toLowerCase();
  if (!NAME.test(name) || name.includes("--")) return wrong("name", "The name has 3 to 30 small letters, digits or single hyphens, and starts and ends with a letter or a digit.");
  if (name.startsWith("langrad")) return wrong("name", "Names that start with langrad are ours. Choose another one.");
  const style = STYLES.find(([id]) => id === text(raw.style));
  if (!style) return wrong("style", "Choose how it should answer.");
  const size = SIZES.find((s) => s.id === text(raw.size));
  if (!size) return wrong("size", "Choose a size.");
  const language = LANGUAGES.find(([id]) => id === text(raw.language));
  if (!language) return wrong("language", "Choose a language.");
  const purpose = text(raw.purpose).replace(/\s+/g, " ");
  if (purpose.length < PURPOSE.least) return wrong("purpose", `Say in a sentence or two what it is for, with at least ${PURPOSE.least} characters.`);
  if (purpose.length > PURPOSE.most) return wrong("purpose", `Keep this to ${PURPOSE.most} characters.`);
  if (barred(purpose)) return wrong("purpose", "Hindi and Bengali writing is not supported yet. Write this in English.");
  return {
    order: { type: kind.id, name, style: style[0], size: size.id, language: language[0], purpose },
    price: { eth: eth(size.price), grad: size.grad, final: PRICES_FINAL },
  };
};
