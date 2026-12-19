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

/**
 * STORIES and SONGS have separate configurations, and they must stay separate: a story is SPOKEN (text to speech,
 * where pace comes from the voice and the punctuation) and a song is SUNG (the music model, where pace is the
 * tune's). No speed setting is ever applied to either afterwards.
 *
 * STORIES. A profile is the voice settings sent with a story page. `standard` is what every recording made so far
 * used (and it adds nothing to the hash, so those recordings stay current). `calm` and `lively` are CANDIDATES,
 * not yet listened to: `eleven_v3` takes stability as creative (0) / natural (0.5) / robust (1), and what each
 * does to a child's story in each language is for ears to judge. Nothing uses them until a category is mapped
 * below, and mapping one makes that category's recordings stale on purpose: the next run records them again.
 */
export const STORY_PROFILES = {
  standard: { stability: 0.5, similarity_boost: 0.75 },
  calm: { stability: 1, similarity_boost: 0.75 }, // bedtime: steadier, even
  lively: { stability: 0, similarity_boost: 0.75 }, // adventure and learning: more expressive
};
/** category slug -> profile name. Empty on purpose until the candidates have been auditioned (see docs/voice-tuning.md). */
export const STORY_PROFILE_BY_CATEGORY = {};
export const storyProfile = (category, map = STORY_PROFILE_BY_CATEGORY) =>
  map[category] && STORY_PROFILES[map[category]] ? map[category] : "standard";

/**
 * SONGS. Made by the music model, one section for each line of the words. The length asked for each line, the
 * styles and the model live here so that they can be tuned without touching the speech settings above.
 */
export const SONG_CONFIG = {
  model: "music_v1",
  /** each line is asked to last this long: characters x perChar + base seconds, kept between min and max */
  line: { perChar: 0.12, base: 2.5, minMs: 4000, maxMs: 8000 },
  localStyles: ["sung clearly"],
  globalStyles: ["clear voice", "soft piano"],
  avoidStyles: ["drums", "electric guitar", "loud", "screaming", "rap"],
  moods: {
    lullabies: ["lullaby", "slow", "soft", "gentle"],
    "folk-songs": ["folk song", "warm", "moderate tempo"],
    default: ["playful nursery rhyme", "light", "cheerful", "moderate tempo"],
  },
};
export const songMood = (category) =>
  SONG_CONFIG.moods[category] ?? SONG_CONFIG.moods.default;

/** The voice that is meant, as a short text that goes into the hash. */
export const voiceOf = (provider, gender, lang) =>
  provider === "elevenlabs"
    ? `elevenlabs:${ELEVEN_MODEL}:${elevenVoice(gender)}:as-spoken`
    : `edge:${EDGE_VOICES[gender][lang]}:${EDGE_RATE}`;

const sha = (...parts) =>
  createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 16);

// the standard profile adds nothing, so the recordings made before profiles existed stay current
export const storyHash = (provider, gender, lang, text, profile = "standard") =>
  sha(
    voiceOf(provider, gender, lang),
    text,
    ...(provider === "elevenlabs" && profile !== "standard"
      ? [`profile:${profile}:${JSON.stringify(STORY_PROFILES[profile])}`]
      : []),
  );
// a song of ElevenLabs is sung by its music model, and where it cannot be, spoken over its tune: two hashes, so that
// what is made is told apart; the tune counts only where it is used
export const songHash = (provider, gender, lang, melody, lyrics, sung = false) =>
  sha(
    voiceOf(provider, gender, lang),
    sung ? "sung-v1" : JSON.stringify(melody),
    ...lyrics,
  );
