# Tuning the recorded voices

Stories and songs have **separate configurations** in `scripts/voice-config.mjs`. They are different things: a story is *spoken* (ElevenLabs text to speech, `eleven_v3`), a song is *sung* (the music model, `music_v1`). No speed setting is applied to either after it is made.

| | Stories | Songs |
|---|---|---|
| Made by | text to speech | music model, one section for each line |
| Pace comes from | the voice, the punctuation, the profile | the tune the model composes |
| Config | `STORY_PROFILES`, `STORY_PROFILE_BY_CATEGORY`, `storyProfile` | `SONG_CONFIG`, `songMood` |
| In the hash | a profile other than `standard` | the `sung-v1` marker |

## Story profiles
`standard` is what all 328 recordings were made with. `calm` (bedtime: steadier) and `lively` (adventure, learning: more expressive) are **candidates nobody has listened to**. `eleven_v3` takes stability as creative (0), natural (0.5) or robust (1); what each does to a child's story in each language is for ears to judge.

`STORY_PROFILE_BY_CATEGORY` is empty on purpose, so nothing changes. Mapping a category (for example `'bedtime-stories': 'calm'`) makes that category's recordings stale: the next `node scripts/gen-voice.mjs --provider=elevenlabs` records only those again, and `src/voiceRecordings.test.ts` fails until it has.

## How to audition (needs credits; the Starter plan renews 2027-01-17)
1. Pick one short page of a bedtime story and one of an adventure.
2. Record each with `standard`, `calm` and `lively`, for one language and both voices (`--only=<slug>` after mapping its category).
3. Listen for: a natural speaking speed, clear words, pauses between sentences, the right feeling for the story. Do not use a speed setting to fix a pace: change the profile or the punctuation.
4. Map the categories that sound better, record them all, listen again in every language (Malayalam and Tamil especially).

## Songs
Length asked for each line, styles and mood live in `SONG_CONFIG`. Tune them there; the speech settings are never read for a sung song. Some songs come out shorter than asked (the model does not always keep to it): `placeLines` spreads the lit lines over the real length. Listen to every sung song after any change.
