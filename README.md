# Kalam

Kuwaiti Arabic speakers who mix in English have trouble turning speech into text, because most tools translate, misspell or upload their words. Kalam shows their words live, in both languages, and keeps everything on their own laptop.

**Who it is for:** Kuwaiti speakers who mix Arabic and English and do not want their voice uploaded.

## Features
1. The user can speak and see their words appear live on their Windows laptop. When they stop, a slower and more exact pass replaces the draft. They can switch between one full text and lines with times. A sentence that starts in Arabic, or is mostly Arabic, runs right to left; other sentences run left to right. They can also use an existing recording.
2. The user can save their own word list, which puts English words back into English letters in their transcripts, and check a spelling in an online dictionary. This also works on a phone. The list is optional.

## Where things run
| Part | Where |
|---|---|
| Recording and transcript | The user's laptop only |
| Transcription helper | The user's laptop, `127.0.0.1` only |
| Email, login and word list | Supabase, with row level security |
| Dictionary check | [dictionaryapi.dev](https://dictionaryapi.dev), which receives only the one English word the user typed |

## Bootcamp topics
| Topic | Where |
|---|---|
| Database | `supabase/migrations` |
| Login and data rules | `app/login`, `lib/supabase.ts`, and the policies in the migration |
| Secret keys | There is no secret key. The Supabase publishable key is read on the server from `.env.local` |
| API (choose one) | `lookUp` in `app/words/actions.ts` asks a live dictionary |
| Also used: AI | `helper/`: the Whisper speech model runs on the laptop, not in the cloud |

## Run it
1. `npm install`, then copy `.env.example` to `.env.local` and fill it in.
2. Build [whisper.cpp](https://github.com/ggml-org/whisper.cpp) with its server and speech detection tools, and download the `large-v3-q5_0` and Silero models.
3. Copy `helper/config.example.json` to `helper/config.local.json` and fill in the paths. Add your site's address to `origins`.
4. Run `npm run helper`, then open the link it prints.
5. Run `npm test` for the tests.

## Using the live site with the helper
Add the site's address to `origins`, restart the helper and open the link it prints for that site. The browser asks to reach your local network: choose **Allow**. The helper answers only the listed sites, and only with the code from that link.

## Security
- The helper listens only on `127.0.0.1`, checks the site and the code, and deletes its temporary files.
- Most serious finding: the speech engine accepted requests from any website open in the browser. Fixed with a random port and a secret address.
- Known limits: Supabase does not check for leaked passwords in this project, and email confirmation may be off for the demo.

## Not in this version
Transcribing on a phone (it needs the laptop helper), reading whole Mental Note files, pictures, saving transcripts, and a second check for invented phrases. Automatic transcripts can contain mistakes, so check anything important against the recording.
