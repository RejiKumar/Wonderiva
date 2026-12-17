// Which voice records what, and how a recording is known to belong to its words. Shared by the recorder
// (`gen-voice.mjs`) and the test that keeps the recordings in step with the catalogue.
import { createHash } from "node:crypto";

export const GENDERS = ["woman", "man"];

/**
 * `edge`: the free neural voices of the Edge browser's read-aloud service, no account. Good, but they sound like a
 * synthetic voice. Used until there is an account with a voice service.
 */
export const EDGE_VOICES = {
  woman: {
    en: "en-US-AvaNeural",
    ta: "ta-IN-PallaviNeural",
    ml: "ml-IN-SobhanaNeural",
    hi: "hi-IN-SwaraNeural",
    ar: "ar-SA-ZariyahNeural",
    es: "es-ES-ElviraNeural",
    fr: "fr-FR-YvetteNeural",
    ja: "ja-JP-NanamiNeural",
    zh: "zh-CN-XiaoxiaoNeural",
  },
  man: {
    en: "en-US-AndrewNeural",
    ta: "ta-IN-ValluvarNeural",
    ml: "ml-IN-MidhunNeural",
    hi: "hi-IN-MadhurNeural",
    ar: "ar-SA-HamedNeural",
    es: "es-ES-AlvaroNeural",
    fr: "fr-FR-YvesNeural",
    ja: "ja-JP-KeitaNeural",
    zh: "zh-CN-YunxiNeural",
  },
};
export const EDGE_RATE = "-8%";

/**
 * `elevenlabs`: ElevenLabs text to speech, the most human-sounding voices. `eleven_v3` is the model that speaks
 * every language of the catalogue, Malayalam included. The two voices are the library's own (open to every
 * account) and can be replaced by setting ELEVENLABS_VOICE_WOMAN / ELEVENLABS_VOICE_MAN to other voice ids.
 * The key is read from ELEVENLABS_API_KEY and is never written anywhere.
 */
export const ELEVEN_MODEL = "eleven_v3";
export const elevenVoice = (gender, env = process.env) =>
  gender === "woman"
    ? (env.ELEVENLABS_VOICE_WOMAN ?? "EXAVITQu4vr4xnSDxMaL") // Sarah
    : (env.ELEVENLABS_VOICE_MAN ?? "JBFqnCBsd6RMkjVDRZzb"); // George

export const PROVIDERS = ["edge", "elevenlabs"];

/** The voice that is meant, as a short text that goes into the hash. */
export const voiceOf = (provider, gender, lang) =>
  provider === "elevenlabs"
    ? `elevenlabs:${ELEVEN_MODEL}:${elevenVoice(gender)}`
    : `edge:${EDGE_VOICES[gender][lang]}:${EDGE_RATE}`;

const sha = (...parts) =>
  createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 16);

export const storyHash = (provider, gender, lang, text) =>
  sha(voiceOf(provider, gender, lang), text);
export const songHash = (provider, gender, lang, melody, lyrics) =>
  sha(voiceOf(provider, gender, lang), JSON.stringify(melody), ...lyrics);

/**
 * How fast each service's recordings are played, as a share of the speed it speaks at. ElevenLabs speaks too fast
 * for small children, so its recordings are slowed to 80% with the pitch kept (`rubberband`).
 */
export const PACE = { edge: 1, elevenlabs: 0.8 };
