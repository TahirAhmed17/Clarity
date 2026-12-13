# Clarity: demo script

About 7 minutes, plus questions. Everything shown is **synthetic data**.

## The night before

1. `git pull`, then `npm install`.
2. **Optional, for real AI answers:** in `.env.local` set `AI_ENGINE=gemini`, `GEMINI_API_KEY=…` and `GEMINI_MODEL=…` (a model ID currently listed in Google AI Studio). Then run:
   ```powershell
   npm run eval:engines
   ```
   Gemini's rows must say `ok`, with `flagOK` and `noDose` both `true`. If not, leave `AI_ENGINE=mock`; the mock is reliable, just more formulaic.
3. Check `REVIEWER_ACCESS_CODE` is set in `.env.local`, and know the code. You'll type it at `/doctor`.
4. Do one full run-through with the steps below.

5. **Telegram:** create a bot with @BotFather and put its token in `.env.local` as `TELEGRAM_BOT_TOKEN`. See [VOICE_PHOTO_TELEGRAM.md](VOICE_PHOTO_TELEGRAM.md).
6. Print `samples/synthetic-blood-report.pdf` on paper, so you can photograph it live. Try it once with your own phone first.

## 10 minutes before

```powershell
npm run demo
```

This builds if needed, starts the app on **http://localhost:3200** with synthetic data only, warms everything up, and prints the timings. Then:

- Open the URL in the browser you'll present from, and click once through Home, Results, Body and Discover, so the 3D assets and fonts are cached.
- Go to **Profile → Reset demo**, so the run starts clean.
- Have `samples/synthetic-blood-report.pdf` (and `samples/demo/`) easy to reach in the file picker.
- Product images on Discover load from the brands' own sites, so they need internet. Offline, each card shows the brand name instead.
- Close other heavy apps; the 3D orb uses the GPU.

## The walkthrough (ends in Discover)

About 7 minutes. Start from a clean state (**Profile → Reset demo**). Everything shown is synthetic.

| # | Where | Do | Point out (in your own words) |
| --- | --- | --- | --- |
| 1 | Home `/app` | **Add blood report** → `samples/synthetic-blood-report.pdf`. | The *Report read* card: every result is read by rules (no AI) against **this lab's own** printed ranges. The *Let's confirm a few details* card asks only for what the report doesn't contain (this report has no age, height or weight). *Variant:* use `samples/demo/synthetic-fixture-a-adult.pdf` to show details read from the report and a calculated BMI. |
| 2 | Home → **Today's 3** | Read the steps; open **Based on** on step 1. | Up to three steps, never padded. Each says why and which data it came from (value, lab range, date, file). A result outside the lab's range keeps "Book a GP appointment" first: safety outranks lifestyle tips. Associations, not causes; no diagnosis. |
| 3 | **Results** (sidebar) | Scroll *About you*, then the result cards; open one card. | All the detail lives here: values, units, the lab's ranges (including labels like "< 3.0 Optimal"), what's outside range, history, source and date. Missing values say *not added*, and calculated values (BMI) are marked as calculated. |
| 4 | Results → **Doctor-ready summary** | Show the page; point at **Print or save as PDF**. | One page for the appointment, built from the same records. The user reviews and prints it themselves: **nothing is sent** anywhere. |
| 5 | **Discover** → *Products* | Type `creatine` in the search, then tap **Creatine** (search and filter work together; tap **All** or *Clear search and filters* to reset). Open a product and click **View product**. Scroll to **Ayurveda & Herbal Products**. | A small, curated, verified shelf (SuperYou, MuscleBlaze, The Whole Truth, Wellbeing Nutrition). **View product** opens the brand's own product page in a new tab. Clarity is **browse-only**: no cart, prices, checkout or affiliate links. The herbal shelf is educational: traditional use is kept apart from evidence, with safety notes and sources (NCCIH, PubMed), and its only action is **Prepare a question for my doctor**. |
| 6 | Discover → *Experiences* (same page) | Switch the toggle. Open **Why this was suggested** on the first card. Point at **Sample booking action — not live**. | Same search and filters, now for Tafasa experiences. Every card says **Sample listing**: these are synthetic demo listings, not live inventory. The explanation shows exactly what matched (a goal, a logged symptom, a lab result), says browsing and location aren't used, and lists what Clarity doesn't know. The booking button only records a sample request; **no reservation is made**. |
| 7 | Discover | Close here. | Clarity helps you understand your results, prepare for your clinician, and explore relevant products and experiences. The conversational companion (Home's *Ask Clarity* and *Chat (mock)*) stays separate from Discover. |

**Optional extras** if there's time: Body (system by system), Plan (adapts to done and skipped steps), Food (Vegan preference → ideas), `/doctor` (simulated reviewer workspace; needs `REVIEWER_ACCESS_CODE`), Timeline, and a medication question on Home ("Should I increase my dose?" → **Prepare a question for my doctor**).

## The phone moment (about 2 minutes, needs internet)

1. Open **Telegram** in the sidebar, click **Link my phone**, and scan the small code with your phone.
2. Open **Results** on the laptop. On the phone, photograph the printed sample report and send it to the bot.
3. Check the values on the phone and tap **Save**. The laptop says *21 results just arrived from your phone*.
4. Send a voice note in Hindi or Tamil: "Why am I tired in the afternoons?"
5. Ask "How much vitamin D should I take?" and tap **Prepare a question for my doctor**. A PDF arrives.
6. Invite people to scan the **large** code. Each gets a private copy. Ask them to use sample reports only.

## If something goes wrong

| Problem | What to do |
| --- | --- |
| Gemini error or no internet | The app answers with the offline mock automatically and says so. Carry on. |
| Telegram bot doesn't answer | Check `/app/telegram` for the reason. The usual ones are no internet, a wrong token, or a second copy running. |
| Answers say "offline" during a rush | The free Gemini limit is 15 requests a minute per model. Wait a minute; everything else keeps working. |
| The 3D doesn't appear | It falls back to the 2D orb and body map automatically. Say "this is the lightweight fallback". |
| "You've already uploaded this report" | Profile → **Reset demo**, then upload again. |
| Anything looks wrong mid-demo | Profile → **Reset demo** and restart from step 3. |
| Doctor page says access isn't set up | `REVIEWER_ACCESS_CODE` is missing from `.env.local`. Restart `npm run demo` after adding it. |

## Likely questions

- **"Is this medical advice?"** No. It explains your own data, cites sources, and sends anything flagged to a professional.
- **"Where do the ranges come from?"** From the lab report itself. Labs differ, so Clarity never applies a generic range.
- **"How do you stop the AI making things up?"** It only gets curated, checked sources and can only cite those. A separate safety layer removes doses and diagnostic language. The next move is chosen by deterministic rules, not by the AI.
- **"Is the data real?"** No, it's all synthetic. Real accounts exist (Phase 1) but the demo runs in offline seed mode.
- **"Do you sell these products?"** No. Discover is browse-only; **View product** opens the brand's own page. No prices, payments or affiliate tracking.
- **"Which AI model?"** Gemini (or the offline mock). LingSante is wired up as an experimental alternative, and they're compared with `npm run eval:engines`.
