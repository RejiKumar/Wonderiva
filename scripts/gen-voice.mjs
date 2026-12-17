#!/usr/bin/env node
/**
 * Records the stories and songs of the sample catalogue in a woman's and a man's voice, so that the app plays
 * recordings that sound like a person instead of the browser's own robotic voices.
 *
 *   node scripts/gen-voice.mjs --provider=elevenlabs   lifelike voices (needs ELEVENLABS_API_KEY in the environment)
 *   node scripts/gen-voice.mjs                         free neural voices (`edge`, no account; synthetic-sounding)
 *   --gender=woman|man   record one voice only          --force   record everything again
 *   --only=slug          record one item                --list    say what would be recorded, spend nothing
 *
 * It records whatever is missing or whose words or voice changed. Needs `ffmpeg` (with rubberband) on the PATH, and
 * `pip install edge-tts` for the free provider. It runs when the catalogue or the voices change, not in the app and
 * not in the build: the text of the catalogue (original, public sample content) is sent to the voice service while
 * recording, and nothing about a child ever is. The API key is read from the environment and never printed or
 * written. The recordings are plain files under `apps/web/public/voice/`, and `manifest.json` says which words each
 * holds (a test keeps them in step).
 *
 * Songs are not sung by a singing voice: each line is spoken in rhythm by the voice, stretched to fit its notes and
 * pitched to follow them, over a soft tune. A singing voice needs a different service (see decision D-079).
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { items } from "../supabase/seed/catalogue.mjs";
import {
  EDGE_RATE,
  PACE,
  EDGE_VOICES,
  ELEVEN_MODEL,
  GENDERS,
  PROVIDERS,
  elevenVoice,
  songHash,
  storyHash,
} from "./voice-config.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "apps", "web", "public", "voice");
const python = process.env.PYTHON ?? "python";
const args = process.argv.slice(2);
const flag = (name) =>
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const force = args.includes("--force");
const listOnly = args.includes("--list");
const only = flag("only");
const provider = flag("provider") ?? "edge";
const genders = flag("gender") ? [flag("gender")] : GENDERS;

if (!PROVIDERS.includes(provider))
  throw new Error(`--provider must be one of ${PROVIDERS.join(", ")}`);
for (const g of genders)
  if (!GENDERS.includes(g))
    throw new Error(`--gender must be one of ${GENDERS.join(", ")}`);
if (provider === "elevenlabs" && !process.env.ELEVENLABS_API_KEY && !listOnly) {
  console.error(
    'ELEVENLABS_API_KEY is not set. Set it in your own terminal (for example `$env:ELEVENLABS_API_KEY = "..."` in\n' +
      "PowerShell), not in a file of this repository, and run this again.",
  );
  process.exit(2);
}

// a failure is said in a line (the service's answer never holds the key), not with a trace
for (const event of ["uncaughtException", "unhandledRejection"])
  process.on(event, (e) => {
    console.error(e?.message ?? e);
    process.exit(1);
  });

const SAMPLE_RATE = 24000;
const LEAD_IN = 0.4;

const work = mkdtempSync(join(tmpdir(), "wonder-voice-"));
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

function run(cmd, argv) {
  const r = spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0)
    throw new Error(
      `${cmd} ${argv.slice(0, 6).join(" ")} failed: ${(r.stderr || r.stdout || "").slice(-600)}`,
    );
  return r;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Speaks a text with a voice into an mp3 file; the service is asked again if it does not answer. */
async function speak(gender, lang, text, file) {
  let last;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      if (provider === "edge") {
        run(python, [
          "-m",
          "edge_tts",
          "--voice",
          EDGE_VOICES[gender][lang],
          `--rate=${EDGE_RATE}`,
          `--text=${text}`,
          "--write-media",
          file,
        ]);
      } else {
        const r = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${elevenVoice(gender)}?output_format=mp3_44100_128`,
          {
            method: "POST",
            headers: {
              "xi-api-key": process.env.ELEVENLABS_API_KEY,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              text,
              model_id: ELEVEN_MODEL,
              voice_settings: { stability: 0.5, similarity_boost: 0.75 },
            }),
          },
        );
        if (!r.ok) {
          // the answer says what is wrong (no credit, wrong voice); it never holds the key
          const why = (await r.text()).slice(0, 300);
          if (
            r.status === 401 ||
            r.status === 402 ||
            r.status === 403 ||
            r.status === 404 ||
            r.status === 422
          )
            throw Object.assign(
              new Error(`ElevenLabs answered ${r.status}: ${why}`),
              { fatal: true },
            );
          throw new Error(`ElevenLabs answered ${r.status}: ${why}`);
        }
        writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      if (existsSync(file) && statSync(file).size > 1000) return;
    } catch (e) {
      if (e.fatal) throw e;
      last = e;
      await sleep(1000 * attempt);
    }
  }
  throw last ?? new Error(`no audio for "${text.slice(0, 30)}"`);
}

const seconds = (file) =>
  Number(
    run("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "csv=p=0",
      file,
    ]).stdout.trim(),
  );

function meanDb(file) {
  const r = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", file, "-af", "volumedetect", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const m = /mean_volume: (-?[\d.]+) dB/.exec(r.stderr);
  return m ? Number(m[1]) : -99;
}

/** The share of its own speed at which the chosen service's recordings are played. */
const pace = PACE[provider];

function level(input, output) {
  run("ffmpeg", [
    "-y",
    "-i",
    input,
    "-af",
    `${pace === 1 ? "" : `rubberband=tempo=${pace},`}loudnorm=I=-18:TP=-2:LRA=11`,
    "-ac",
    "1",
    "-ar",
    String(SAMPLE_RATE),
    "-b:a",
    "56k",
    output,
  ]);
}

// ───── the tune, as a soft sound ─────

/** Where each line of a song starts and ends in the tune, and how high its notes are (as in `lib/sing.ts`). */
function plan(melody, lines) {
  const n = melody.notes.length;
  const beat = 60 / melody.tempo;
  const starts = [];
  let at = LEAD_IN;
  const times = melody.notes.map(([, beats]) => {
    const t = at;
    at += beats * beat;
    return t;
  });
  const end = at;
  lines.forEach((text, k) => {
    const from = Math.min(n - 1, Math.round((k * n) / lines.length));
    const to = Math.max(from + 1, Math.round(((k + 1) * n) / lines.length));
    const part = melody.notes.slice(from, to);
    if (!part.length) part.push(melody.notes[n - 1]);
    const middle = part.reduce((sum, [m]) => sum + m, 0) / part.length;
    starts.push({
      text,
      start: times[from],
      end: to >= n ? end : times[to],
      middle,
    });
  });
  return { lines: starts, end };
}

function renderTune(melody, total, file) {
  const samples = new Float32Array(Math.ceil(total * SAMPLE_RATE));
  const beat = 60 / melody.tempo;
  let at = LEAD_IN;
  for (const [midi, beats] of melody.notes) {
    const hz = 440 * Math.pow(2, (midi - 69) / 12);
    const length = beats * beat;
    const first = Math.floor(at * SAMPLE_RATE);
    const count = Math.floor(length * SAMPLE_RATE);
    for (let i = 0; i < count && first + i < samples.length; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.02);
      const decay = Math.exp((-3 * t) / length);
      const wave =
        0.65 * Math.sin(2 * Math.PI * hz * t) +
        0.25 * Math.sin(4 * Math.PI * hz * t) +
        0.1 * Math.sin(6 * Math.PI * hz * t);
      samples[first + i] += wave * attack * decay * 0.5;
    }
    at += length;
  }
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples.length * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) =>
    wav.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, s)) * 32767),
      44 + i * 2,
    ),
  );
  writeFileSync(file, wav);
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

async function recordSong(gender, lang, tr, file) {
  const { lines, end } = plan(tr.melody, tr.lyrics);
  const tune = join(work, "tune.wav");
  renderTune(tr.melody, end + 1.2, tune);
  const inputs = ["-i", tune];
  const filters = ["[0]volume=0.3[tune]"];
  const labels = ["[tune]"];
  for (const [k, line] of lines.entries()) {
    const raw = join(work, `line${k}.mp3`);
    await speak(gender, lang, line.text, raw);
    const natural = seconds(raw);
    const slot = line.end - line.start;
    // faster where the words are longer than their notes, a little slower where they are shorter, never much
    const tempo = clamp(natural / (0.92 * slot), 0.85, 1.6);
    // a man's voice follows the tune an octave lower in feel: the same steps, around his own range
    const semitones = clamp((line.middle - 67) * 0.6, -3, 5);
    const pitch = Math.pow(2, semitones / 12);
    const fitted = join(work, `fit${k}.wav`);
    run("ffmpeg", [
      "-y",
      "-i",
      raw,
      "-af",
      `rubberband=tempo=${tempo.toFixed(4)}:pitch=${pitch.toFixed(4)}`,
      "-ar",
      String(SAMPLE_RATE),
      "-ac",
      "1",
      fitted,
    ]);
    inputs.push("-i", fitted);
    const ms = Math.round(line.start * 1000);
    filters.push(`[${k + 1}]adelay=${ms}|${ms}[v${k}]`);
    labels.push(`[v${k}]`);
  }
  filters.push(
    `${labels.join("")}amix=inputs=${labels.length}:normalize=0:duration=longest[mix]`,
  );
  filters.push("[mix]loudnorm=I=-16:TP=-2:LRA=11[out]");
  run("ffmpeg", [
    "-y",
    ...inputs,
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[out]",
    "-ac",
    "1",
    "-ar",
    String(SAMPLE_RATE),
    "-b:a",
    "64k",
    file,
  ]);
  return lines.map((l) => ({
    start: Number(l.start.toFixed(2)),
    end: Number(l.end.toFixed(2)),
  }));
}

// ───── the catalogue ─────

const manifestFile = join(out, "manifest.json");
const previous = existsSync(manifestFile)
  ? JSON.parse(readFileSync(manifestFile, "utf8"))
  : { clips: {} };
// a list from before there were two voices (a language holding `pages` or `song` itself) is not kept
const oldLayout = Object.values(previous.clips ?? {}).some((langs) =>
  Object.values(langs).some((l) => l.pages || l.song),
);
const manifest = {
  generator: "scripts/gen-voice.mjs",
  clips: oldLayout ? {} : structuredClone(previous.clips ?? {}),
};
const problems = [];
let made = 0;
let kept = 0;
let characters = 0;

/** Whether a clip that is in the list is still right, and its file there. */
const current = (clip, hash, file) =>
  !force && clip?.hash === hash && existsSync(file);

for (const item of items) {
  if (only && item.slug !== only) continue;
  for (const [lang, tr] of Object.entries(item.tr)) {
    for (const gender of genders) {
      const isStory = item.type === "story" && tr.pages?.length;
      const isSong = item.type === "song" && tr.lyrics?.length && tr.melody;
      if (!isStory && !isSong) continue;
      const dir = join(out, item.slug, lang, gender);
      const entry = (((manifest.clips[item.slug] ??= {})[lang] ??= {})[
        gender
      ] ??= {});
      // what is kept was made at this pace too: another service's recordings are never mixed in the same entry
      entry.pace = pace;
      if (isStory) {
        const pages = [];
        for (const [i, text] of tr.pages.entries()) {
          const rel = `voice/${item.slug}/${lang}/${gender}/${i}.mp3`;
          const file = join(dir, `${i}.mp3`);
          const hash = storyHash(provider, gender, lang, text);
          const old = entry.pages?.[i];
          if (current(old, hash, file)) {
            pages.push(old);
            kept++;
            continue;
          }
          characters += text.length;
          if (listOnly) {
            pages.push(old ?? { src: rel, hash: "", seconds: 0 });
            continue;
          }
          mkdirSync(dir, { recursive: true });
          const raw = join(work, "page.mp3");
          await speak(gender, lang, text, raw);
          level(raw, file);
          const clip = {
            src: rel,
            hash,
            seconds: Number(seconds(file).toFixed(2)),
          };
          const db = meanDb(file);
          if (db < -35 || clip.seconds < 0.8)
            problems.push(`${rel}: ${db} dB, ${clip.seconds}s`);
          pages.push(clip);
          made++;
          console.log(
            `story ${item.slug} ${lang} ${gender} page ${i + 1}: ${clip.seconds}s ${db} dB`,
          );
        }
        entry.pages = pages;
      }
      if (isSong) {
        const rel = `voice/${item.slug}/${lang}/${gender}/song.mp3`;
        const file = join(dir, "song.mp3");
        const hash = songHash(provider, gender, lang, tr.melody, tr.lyrics);
        if (current(entry.song, hash, file)) {
          kept++;
          continue;
        }
        characters += tr.lyrics.join("").length;
        if (listOnly) continue;
        mkdirSync(dir, { recursive: true });
        let lines = await recordSong(gender, lang, tr, file);
        if (pace !== 1) {
          const slow = join(work, "slow.mp3");
          run("ffmpeg", [
            "-y",
            "-i",
            file,
            "-af",
            `rubberband=tempo=${pace}`,
            "-ac",
            "1",
            "-b:a",
            "64k",
            slow,
          ]);
          copyFileSync(slow, file);
          lines = lines.map((l) => ({
            start: Number((l.start / pace).toFixed(2)),
            end: Number((l.end / pace).toFixed(2)),
          }));
        }
        const clip = {
          src: rel,
          hash,
          seconds: Number(seconds(file).toFixed(2)),
          lines,
        };
        const db = meanDb(file);
        if (db < -35 || clip.seconds < 2)
          problems.push(`${rel}: ${db} dB, ${clip.seconds}s`);
        entry.song = clip;
        made++;
        console.log(
          `song ${item.slug} ${lang} ${gender}: ${clip.seconds}s ${db} dB`,
        );
      }
    }
  }
}

if (listOnly) {
  console.log(
    `${provider}: ${characters} characters would be recorded (${kept} recordings are up to date)`,
  );
  process.exit(0);
}

// drop the entries and files of what the catalogue no longer has, and the old layout without a gender
if (!only) {
  const wanted = new Set();
  for (const langs of Object.values(manifest.clips))
    for (const genders of Object.values(langs))
      for (const clips of Object.values(genders)) {
        for (const c of clips.pages ?? []) wanted.add(c.src);
        if (clips.song) wanted.add(clips.song.src);
      }
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  for (const f of walk(out))
    if (
      f.endsWith(".mp3") &&
      !wanted.has(
        relative(join(root, "apps", "web", "public"), f).replaceAll("\\", "/"),
      )
    )
      rmSync(f);
}
const sorted = Object.fromEntries(
  Object.entries(manifest.clips).sort(([a], [b]) => a.localeCompare(b)),
);
mkdirSync(out, { recursive: true });
writeFileSync(
  manifestFile,
  JSON.stringify({ generator: manifest.generator, clips: sorted }, null, 2) +
    "\n",
);
console.log(
  `recorded ${made}, kept ${kept}, ${characters} characters sent to ${provider}`,
);
if (problems.length) {
  console.error("too quiet or too short:\n" + problems.join("\n"));
  process.exit(1);
}
