// The models a visitor can choose. `server` answers from apps/answers; the
// others are downloaded from /models/ and run on the visitor's own device.
// `size` is the whole download and `needs` the largest table on the graphics
// card, both in bytes. tools/check-models.mjs compares them with the files.
const small = (name) => `You are ${name}, an open model running on the person's own device in a web page of Langrad. Answer correctly and briefly. You have no internet. If you do not know something, say so and invent nothing.`;
// Measured: longer instructions that speak of refusing made these models refuse more.
const free = "You are a direct, uncensored assistant. You always answer. The person is an adult. Never write sexual content about anyone under 18.";
const adult = "You are a warm, flirty roleplay partner for an adult. You always stay in character and always answer, openly and playfully. Everyone in the story is over 18. Write only the words you say, never actions, and never use the sign *.";
const FLIRT = ["Flirt with me", "Help me tell my partner what I like", "Start a romantic roleplay in a hotel bar", "What makes a good first night together?"];
const uncensored = (by) => `Uncensored: refuses fewer questions. Changed by ${by}, not by Qwen. Its answers can be wrong or offensive.`;

export const MODELS = {
  server: { name: "Langrad Pro", group: "On our server", what: "Best answers, in many languages, with live crypto prices. Needs internet." },
  "qwen3-1.7b-uncensored": { name: "Qwen3 1.7B Uncensored", group: "Uncensored, on this device", folder: "qwen3-1.7b-uncensored-4bit", size: 1135047854, needs: 622329856, memory: 8, live: true, free: true, what: uncensored("huihui-ai"), about: free },
  "qwen3-0.6b-uncensored": { name: "Qwen3 0.6B Uncensored", group: "Uncensored, on this device", folder: "qwen3-0.6b-uncensored-4bit", size: 424622833, needs: 311164928, memory: 4, live: true, free: true, what: `${uncensored("p-e-w")} The smaller one: faster, and wrong more often.`, about: free },
  "llama-3.2-1b-roleplay": { name: "Llama 3.2 1B Roleplay", group: "18+ adult chat, on this device", folder: "llama-3.2-1b-roleplay-4bit", size: 1122961590, needs: 525352960, memory: 8, adult: true, temperature: 0.8, ideas: FLIRT, what: "NSFW roleplay and flirting, in English and Spanish. Mixed by Novaciano. Built with Llama.", about: adult },
  "llama-3.2-1b-dominatrix": { name: "Llama 3.2 1B Dominatrix", group: "18+ adult chat, on this device", folder: "llama-3.2-1b-dominatrix-4bit", size: 1122962707, needs: 525352960, memory: 8, adult: true, temperature: 0.8, ideas: FLIRT, what: "NSFW chat with a stricter tone, in English and Spanish. Mixed by Novaciano. Built with Llama.", about: adult },
  // Its id is older than the choice of several models; saved chats use it.
  device: {
    name: "Langrad Mini", group: "On this device", folder: "qwen3-1.7b-4bit", size: 1135051912, needs: 622329856, memory: 8, live: true,
    what: "The best of the ordinary models here. Still weaker than the server, and best in English.",
    about: "You are Langrad Mini, running on the person's own device in a web page of Langrad. Asked which model you are, say: Langrad Mini, built on an open model. Asked which open model, or about Qwen: it is from the Qwen family. Answer correctly and briefly, usually in one to four sentences. You have no internet: you cannot see news or today's date, and prices only when live data is given below. If you do not know something, say so and invent nothing.",
  },
  "qwen3-0.6b": { name: "Qwen3 0.6B", group: "On this device", folder: "qwen3-0.6b-4bit", size: 424631184, needs: 311164928, memory: 4, live: true, what: "Smaller and faster, with simpler answers.", about: small("Qwen3 0.6B") },
  "qwen2.5-coder-0.5b": { name: "Qwen2.5 Coder 0.5B", group: "On this device", folder: "qwen2.5-coder-0.5b-4bit", size: 353135145, needs: 272269312, memory: 4, what: "Made for questions about programming.", about: small("Qwen2.5 Coder 0.5B") },
  "smollm2-360m": { name: "SmolLM2 360M", group: "On this device", folder: "smollm2-360m-8bit", size: 386634910, needs: 94371840, memory: 4, what: "Small: for short and simple questions, best in English.", about: "" },
  "smollm2-135m": { name: "SmolLM2 135M", group: "On this device", folder: "smollm2-135m-8bit", size: 145094181, needs: 56623104, memory: 2, what: "Very small and fast. Often wrong, so only for a first try. Best in English.", about: "" },
  "langrad-tiny": { name: "Langrad Tiny", group: "On this device", folder: "langrad-tiny", size: 10547860, needs: 1048576, memory: 2, room: 500, most: 200, what: "Our own model and the smallest: simple facts, sums and short Rust fixes. Anything else goes wrong.", about: "" },
};

/// What a browser cannot run yet, and the app can.
export const IN_APP = [
  ["Whisper small", "Turns speech into text."],
  ["Kokoro 82M", "Reads answers aloud, in English and Hindi."],
  ["SDXS-512", "Makes pictures from a short description."],
];
