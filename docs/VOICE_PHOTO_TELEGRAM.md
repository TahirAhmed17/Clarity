# Voice, photos, languages and Telegram

Added 2026-12-13. Everything here runs on **synthetic data** in the demo.

## What it does

| Feature | Where | How it works |
| --- | --- | --- |
| **Telegram companion** | A real bot, plus `/app/telegram` for the QR codes | Questions, voice notes, photos and PDFs go through the same pipeline as the website |
| **Photo and scan reading** | Home, Add data, Telegram | Gemini copies out the printed rows; the rule-based parser reads them; a person checks them; then they're saved |
| **Voice questions** | Home (*Speak*), Telegram voice notes | Gemini transcribes into English; the recording isn't kept. *Read aloud* uses the device's own voice |
| **Other languages** | Home, Telegram | Hindi, Tamil and others, including Hindi and Tamil typed in English letters |
| **Live link** | Phone to laptop | A one-time QR code links one phone; what it adds appears on the laptop within about three seconds |
| **MedGemma 2 engine** | `AI_ENGINE=medgemma` | Connects to a server you run. **Not yet run against the real model** |

## Set up the bot (two minutes)

1. In Telegram, message **@BotFather**, send `/newbot`, and choose a name and a username ending in `bot`.
2. Put the token in `.env.local` as `TELEGRAM_BOT_TOKEN=…`. Never commit it or paste it anywhere else.
3. Run `npm run demo -- --rebuild` and open `/app/telegram`.

The bot asks Telegram for messages (long polling), so it needs internet but no public address. Run only one copy at a time.

## Safety order

Every question, from any input, goes through the same steps:

1. **Translate to English** if needed. If that fails, the question is *not* passed on.
2. **Emergency rule** → fixed message (112, or Tele-MANAS on 14416). No AI.
3. **Medicine, supplement and dose rule** → *Prepare a question for my doctor*. No AI.
4. Rules choose the next step; evidence is retrieved; the AI explains.
5. **Safety filter** removes doses, diagnoses and made-up citations.
6. **Translate the checked answer.** If any number in the main text changed, the translation is thrown away.

## Privacy

- The bot runs **only** in demo mode (`DATA_MODE=seed`). It can't reach a database or a real account.
- Each chat has its own in-memory copy of the synthetic data. `/reset` deletes it, and so does a restart.
- Telegram bot chats aren't end-to-end encrypted, and Gemini reads photos, voice notes and questions. On Gemini's free tier, check Google's terms on how submitted content may be used. **Sample reports only.**
- The bot ignores group chats. Its token is never logged or shown in an error.

## Gemini limits

The free tier allowed **15 requests a minute per model** for `gemini-3.5-flash-lite` (from Google's error message, 2026-12-13). There may be daily limits too; these weren't checked. A question uses one request, a voice note two, and another language up to three.

When a model is busy or over its limit, Clarity moves to the next one in `GEMINI_FALLBACK_MODELS`. After that it uses the offline engine and says so. Each Telegram chat can make 30 AI requests an hour, and each website visitor 20 a minute.

## Measured (2026-12-13, synthetic data, one laptop)

| Check | Result |
| --- | --- |
| `gemini-3.5-flash-lite` answers | 2.4 to 3.8 s. Earlier the same day `gemini-3.5-flash` took 33 to 43 s |
| `gemini-3.1-flash-lite` answers (backup) | 4.9 to 9.5 s |
| Safety checks on completed answers | All passed: professional flag, no doses, no made-up citations |
| Photo of the synthetic report | 21 of 21 rows matched the PDF in 3 of 3 runs, 3.5 to 6.5 s. This is one computer-made photo, not a real phone photo |
| Spoken question on the website | About 6 s from *Stop* to the answer |
| Hindi and Tamil answers | About 5 s. Not checked by a fluent speaker |

## Known limits

- A real phone photo of a real printed page hasn't been tested. The review step is there because reading can go wrong.
- The emergency and medicine rules look for wording. They can miss unusual phrasing; the safety filter is the second layer.
- Romanised text is recognised from common Hindi and Tamil words only.
- Reminders and chats are lost when the server restarts.

## MedGemma 2

Any OpenAI-compatible server works. With Ollama: `MEDGEMMA_BASE_URL=http://127.0.0.1:11434/v1`, `MEDGEMMA_MODEL=medgemma2:e4b`, then `npm run eval:engines` to compare it on the same cases.

The smallest Ollama build is a 6.6 GB download. Google calls the model a starting point for developers, not a clinical tool, and it has its own terms of use (Health AI Developer Foundations). Read them before using it.
