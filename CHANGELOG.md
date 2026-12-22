# Changelog

## 1.10.1 (Worker only)

**Redeploy your Worker** (`npx wrangler deploy`, or paste in the new `cloudflare-worker-proxy.js`). The userscript needs no update.

- **Opus 5.6 and Sonnet 5.6 are in the model list.** They cost the same as the 5.5 versions. Opus 5.6 is the new default for fresh installs; your saved model stays as it is until you pick 5.6 in the panel's Settings. Opus 5.5 and Sonnet 5.5 stay in the list. If a run on Opus 5.6 fails with a data-retention error, your Anthropic account doesn't allow 30-day retention; switch back to Opus 5.5.

## 1.13.2

- **Shorter résumé file names.** Saved résumés are now named First_Last_Company_JobTitle, without "_Resume" at the end. Cover letters still end in "_Cover_Letter".

## 1.13.1

- **More room to edit the job description.** The box is now about half the height of your window, so a grabbed posting is easier to read and edit. You can still drag its corner to resize it.

## 1.13.0

**Redeploy your Worker** (`npx wrangler deploy`, or paste in the new `cloudflare-worker-proxy.js`). The script works with the old one, but the cost estimate and cache logging need the new Worker.

- **Tailor and Build cost less.** Your résumé materials are now saved in Anthropic's prompt cache for an hour, so a Build that follows its Tailor, or another Tailor within the hour, reads them at a small fraction of the normal input price. Keep Tailor and Build on the same Effort (the default) so Build can reuse Tailor's cache. The prompts themselves are unchanged.
- **The cost estimate counts cached tokens.** Its tooltip says when a run read from the cache or saved to it, and cached tokens are priced at their real rates.
- **Cache hits are logged.** If you use D1 logging, add the two new columns (README → Updating from an earlier version) and each run records its cached tokens.

## 1.12.6

- **The bubble's X now closes the panel too.** If the panel was open and you clicked the X on the RT bubble, the bubble only turned grey and the panel stayed on screen. The X now closes the panel (if it is open) and greys the bubble.

## 1.12.5

- **Your degree no longer shows up in Skills.** A degree such as "BS Mechanical Engineer" was sometimes added to the Skills section even though it is already under Education. Degrees are now kept out of the skill chips and out of the finished résumé's Skills list, and the AI is told to leave them in Education. Tools like "MS Excel" are not affected.

## 1.12.4

- **The panel works on MyGreenhouse.** On my.greenhouse.io the panel sometimes showed up unstyled at the left edge, with no background and nothing to scroll or click through. Its styling now loads in a way strict sites can't block, so it opens on the right like everywhere else.
- **Keep a job description open while you use the panel.** Clicking RT, or anything in the panel, no longer closes a job description shown in a pop-up (as on MyGreenhouse). **Grab** picks up the open job's text, and you can type, scroll and click in the panel while the job stays on screen.

## 1.12.3

- **Drawn signatures now really smooth out.** The smoothing added in 1.12.2 worked on a mouse's closely spaced points, so it changed almost nothing you could see. Each stroke is now re-spaced evenly and smoothed over a wider stretch when you lift the mouse or pen, which takes out hand shake and pixel steps while keeping loops their size. Signatures saved earlier are unchanged; tap Clear and redraw.
- **Cover letter PDFs have side margins again.** The page margins are now part of the letter itself (0.9 in each side, 0.75 in top and bottom, repeated on every page), so they print even when Chrome's print dialog has Margins set to None. The PDF preview now shows the page at true proportions, margins included.

## 1.12.2

- **Smoother drawn signatures.** Each stroke is evened out when you lift the pen or mouse, so a shaky mouse line comes out like a pen line. The start and end of each stroke stay where you put them. Signatures drawn before this version are unchanged; tap Clear and redraw to smooth one.
- **Type your signature in script instead.** Under Signature, pick **Type it in script** to sign with your name in one of three script styles: Neat, Handwritten or Flourish. Each sample shows your own name. It uses your letterhead name unless you type a different one, and prints in blue ink above your typed name like a drawn signature. Your choice is remembered.
- **You can see which view is on.** The selected button in the PDF / ATS, Edit / PDF preview / Text and Draw / Type toggles is now highlighted.

## 1.12.1

- **Edit your cover letter freely.** The letter now opens in an **Edit** view with the whole letter in one box. Type anywhere; your wording holds when you include or skip cards afterwards. Each card adds, changes or removes only its own sentence, so a changed pick swaps its sentence in place.
- **Polish smooths everything you've put in.** It now rewrites the letter as it stands, your own wording and card sentences included, to remove stiffness without changing what it says. The polished letter is yours to keep editing, add cards to, or polish again. **Undo polish** is offered until you change it.
- **Start over from the draft** rebuilds the letter from the Tailor run and your cards, for example after changing something on the résumé side. Renaming the company in **To** also renames it in your letter text.

## 1.12.0

- **Write a cover letter from the same run.** After Tailor, a **Write a cover letter →** button at the bottom of the review opens a cover-letter panel that slides over the Tailor panel. **← Back to résumé** returns with all your choices kept.
- **The first draft is free.** It's assembled from what Tailor already found and what you approved: the role and company, the must-haves your résumé was missing (answered first), your approved bullet rewrites and additions, your saved summary, and your Signature wins once you've built the résumé. It uses only those facts and reads complete as it is.
- **Fill gaps with the same suggestion styles.** The "Did you…?" additions you skipped for the résumé come back as letter cards: Tap to fill, Ready-made or Write my own. An included card keeps its style when you switch, as on the résumé. A strip shows the word count and how many missing must-haves the letter answers.
- **Optional Polish.** One small call that sends only the draft, the must-haves and the posting, not your full materials, and smooths the wording. A polished version that adds a number not in your draft is rejected. If you change a card afterwards, the letter goes back to the draft until you polish again.
- **Letterhead, addresses and a hand-drawn signature.** Your name and contact line fill in from your last Build and are saved for every letter. Add the hiring manager, company and address as needed; blank lines are left out. Draw your signature once with a mouse, finger or pen and it prints in blue ink above your typed name.
- **PDF or plain text.** Export a plain-letter PDF with the same header as the Parser-friendly résumé (file name ends in `_Cover_Letter`), or copy the text into an application.

## 1.11.2

- **Included additions keep their style.** Switching the Suggestion style now changes only the additions that are still on Skip. An addition you've included stays the way you made it: one filled in with Tap to fill keeps its picks when you switch to Ready-made, and one included as Ready-made stays Ready-made when you switch back. A short note on the card says which style it's keeping.
- To change an included addition's style, tap Skip on it, then tap the style you want.

## 1.11.1

- **Include now stays on.** If you tapped Include on a possible addition and then picked a choice for one of its blanks, the card flipped back to Skip, and the next pick flipped it on again. Only your own tap on Skip turns an addition off now. This also means an addition you've included keeps any blank you haven't filled, shown underlined in amber, so fill or remove it before building.
- **Ready-made covers every addition.** Switching to Ready-made changed only the additions that came back with finished wording, which was often just the first. Tailor now writes finished wording for every addition, leaving out details only you know (a percentage, a count) instead of skipping the wording altogether. Run Tailor again to get it for a posting you've already tailored.

## 1.11.0

- **Suggestion styles for Possible additions.** A toggle under the section title offers three ways to handle a "Did you…?" addition, and remembers your choice. Switching is instant and keeps what you've done.
  - **Tap to fill** (the default): the bullet shows with each blank underlined and a row of choices for it, worded the way the posting words them, plus a box to type your own. Picking the last blank includes the addition.
  - **Ready-made**: finished wording in the posting's words, using only what your materials support. One tap on Include.
  - **Write my own**: an edit box with a line under it marking each of the posting's keywords ✓ kept or ✗ lost as you type, so you can see when a rewording drops a word an automated screen may look for.
- **Must-haves come first.** For each must-have you're missing, Tailor now looks for a way to cover it: a skill first, then a bullet rewrite or title change, and a new bullet only when it has to be shown as work experience. Suggestions that cover a must-have are listed first in each section. If nothing in your materials supports one, it stays on the missing list; nothing is invented.
- A half-filled addition can't reach your résumé: clearing one of its blanks switches it back to Skip. Tailor calls cost slightly more, since each addition comes back with its choices, keywords and ready-made wording.

## 1.10.2

- **Skills come first, and they do more of the work.** The Skills section is now at the top of the review, above title changes. When a posting asks for something a keyword can show (a tool, a method, a certification), the suggestion is now a skill you add with one tap, worded the way the posting words it, instead of a bullet you'd have to answer and edit.
- **Suggested skills start added.** Each one is backed by your materials and adds points to your match, so they're switched on when the review opens. A note above them says how many were added; tap any you wouldn't claim to remove it.
- **Every suggested skill now shows its points.** A skill that wouldn't change your match is no longer suggested, so you won't see chips with no number. If your résumé already lists everything relevant, there are simply no suggestions.
- **Fewer "Did you…?" questions.** A new bullet is suggested only when something has to be shown as work experience, such as years doing it, scope or a result. Bullet rewrites are unchanged.
- The starting score now counts only what's written on your main résumé, not things mentioned only in your other sources, so it may read a little lower than before with more room to rise as you add skills.

## 1.10.1

- **A new PDF style for uploads: Parser-friendly.** Pick it under Settings → PDF style when a job site reads your uploaded résumé and fills in the application for you. It is one plain column with standard headings (Summary, Skills, Experience, Education, Certifications), so the site reads it top to bottom without mixing sidebar text into your jobs. Each job is a title line followed by a company, location and dates line, and the signature win becomes the first bullet. The four designed styles are unchanged, for when a person reads your résumé first.
- **Month and year on the upload style, years only on the designed styles.** Building a résumé now produces both forms of each job's dates. The Parser-friendly PDF and the ATS plain text show the month wherever your source material states it (for example a LinkedIn profile), and the year alone where it doesn't. A month is never guessed. The four designed styles always show years only, so they look consistent.
- Job location now appears in the Parser-friendly PDF. Résumés built before this version show years only until you click Build again.

## 1.10.0

**Redeploy the Worker too** (`npx wrangler deploy`, now Worker 1.9.1) to get the new models and prices. The userscript updates itself as usual.

- **A match score after you click Tailor.** A strip under the panel header shows how much of what the posting asks for already shows on your résumé, as a number from 0 to 100 coloured red, amber or green, with a plain verdict (Long shot, Worth it with edits, Strong match). Must-haves count double. It's marked **est** because it comes from one reading of the posting and can shift a few points between runs. It isn't a prediction of whether you'll hear back.
- **The must-haves you're missing are listed by name** under the score, so you can judge whether the job is worth applying to before doing any editing.
- **The score moves as you approve or skip.** A black line marked "Started at ##" shows your résumé before any edits. The solid bar is the score with your current choices, with the points added so far shown inside it. The faded stretch and "up to ## possible" show where you'd land if every suggestion were true and included. Updating costs nothing: the arithmetic happens in the panel, with no extra API calls.
- **Each suggestion has a badge showing whether it matters.** A solid green `+#` covers a missing must-have, a light green `+#` adds something else the posting asks for, and 💄 means better wording with no change to your match. Suggested skills show their points too. Hover a badge for details.
- **The title, cost estimate and score stay pinned** at the top of the panel while you scroll.
- If you edit a suggestion's wording, its badge keeps the original points. Tailor calls cost slightly more, since the model returns the score details along with the suggestions.

Worker 1.9.1:

- **Two newer, cheaper models.** Fable 5.2 ($8/$40 per million tokens, released 2026-11-09) replaces Fable 5.1 ($10/$50). Haiku 5.5 ($0.10/$0.50, released 2026-10-07) replaces Haiku 4.5 ($1/$5) and adds effort control, which Haiku 4.5 didn't have. Sonnet 5.5 and Opus 5.5 are unchanged, and Opus 5.5 is still the default.
- **Saved settings move over automatically.** If you had Fable 5.1 or Haiku 4.5 selected, you get Fable 5.2 or Haiku 5.5 the next time you open the panel. Older userscripts still sending the old IDs keep working.
- **The per-run cost shown next to each model is now based on real runs.** A full run (Tailor + Build) averages about 23,000 tokens in and 9,000 out, so the notes now read roughly 1¢ (Haiku 5.5), 15¢ (Sonnet 5.5), 30¢ (Opus 5.5) and 55¢ (Fable 5.2). The old notes (5¢ / 10¢ / 20¢ / 50¢) were too low for Sonnet and Opus. Prices for those two haven't changed; only the estimate has. The running session total in the panel header always used your actual token counts and is unaffected.

## 1.9.5

- **The exported PDF's filename now includes the hiring company.** The suggested name is `FirstName_LastName_Company_JobTitle_Resume` (for example `Banks_Smith_Acme_Senior_Data_Analyst_Resume`). The company comes from the job posting only. If the posting doesn't clearly name one, it's left out and the name looks the same as before. It's never taken from your own résumé.
- **Legal endings are dropped from the company name.** Inc, LLC, Ltd, Corp, Co, GmbH, PLC and similar endings are removed, with or without a period, so "Acme, Inc." becomes just `Acme`.

## 1.9.4

- **Clearer, easier-to-read update hint.** After you click the update badge, the line underneath now reads *"Didn't get an update screen? If the new tab only showed code, open [your manager] and choose 'Check for updates.'"* It's shown in red at a slightly larger size so it stands out, instead of small light grey text.

## 1.9.3

- Test release for the update badge. No other changes.

## 1.9.2

- **The panel tells you when an update is out, whichever userscript manager you use.** When a newer version is on GitHub, a badge next to the version number in the panel header reads **Update available (vX.Y.Z) — click to install**. Clicking it opens your manager's own update screen (Tampermonkey, Violentmonkey and most others handle this the same way); confirm there, then click the badge again (now **Refresh this page to finish updating**) to start using the new version. No more waiting for the manager's daily check.
- If your manager shows the script's code instead of an update screen, the panel tells you to open the manager and check for updates there.
- The panel checks for updates when it's opened, at most every 30 minutes.

## 1.9.1

- **Placeholders in "Possible additions — only if true" bullets are now one double-clickable word.** Instead of `[issue type]`, `[follow-up task]` or `[PLC/HMI/control panel]`, they appear as `ISSUE_TYPE`, `FOLLOW_UP_TASK` or `PLC_HMI_CONTROL_PANEL`, so a double-click selects the whole placeholder for retyping. Any bracketed placeholders the model still returns are converted automatically.

## 1.9.0

**Update both the userscript and the Worker, in that order** — see "Updating to 1.9.0" in the README.

- **The Worker now requires a proxy token.** Add a `PROXY_TOKEN` secret to the Worker and enter the same value under **Settings → Proxy token**. Without it, anyone who found your Worker URL could run requests on your API key.
- **The Worker only forwards what the app needs:** models in its list, `max_tokens` capped at 64,000, and only the `model`, `max_tokens`, `system`, `messages` and `output_config` fields.
- A wrong or missing token shows a clear message instead of a raw API error.
- Docs and license no longer name individual accounts.

## 1.8.2 (Worker only)

**Redeploy the Worker** (`npx wrangler deploy`). No userscript update needed.

- **Model lineup now matches Anthropic's current four:** Haiku 4.5 ($1/$5, no effort control), Sonnet 5.5 ($2/$10, released 2026-09-28), Opus 5.5 (default), Fable 5.1.
- Sonnet 5 → Sonnet 5.5 and Opus 5 → Opus 5.5 are switched automatically for saved settings and older userscripts. Sonnet 4.6 now maps to Sonnet 5.5. Haiku 4.5 is offered again instead of mapping to Sonnet.

## 1.8.1

- **Tampermonkey now auto-updates the userscript.** Added `@updateURL`/`@downloadURL` pointing at `main` on GitHub, so once this version is installed, future userscript releases arrive automatically after a push to `main` — no more pasting into the Tampermonkey editor. Forks should repoint these at their own repo.

## 1.8.0

**Update both the Worker and the userscript** — see "Updating from an earlier version" in the README.

- **The model list now lives in the Worker.** Model IDs, display names, prices, supported effort levels, and the default model are defined once in `MODEL_CONFIG` at the top of `cloudflare-worker-proxy.js`, served on `GET`. The userscript fetches and caches it when the panel opens. Future model additions, retirements, and price changes need only a Worker redeploy, not a userscript update. A note under **Model** in Settings shows where the list came from.
- **Refreshed the lineup.** Added **Opus 5.5** (new default, $4/$20) and **Fable 5.1**. Current options: Sonnet 5, Opus 5.5, Opus 5, Fable 5.1. Sonnet 5 is now priced at its $2/$10 standard rate. Retired choices are switched automatically: Opus 4.x → Opus 5.5, Sonnet 4.6 and Haiku 4.5 → Sonnet 5, Fable 5 → Fable 5.1.
- **The Worker keeps older userscripts working.** It swaps retired model IDs for their replacements and drops effort levels a model doesn't accept, so a stale client can't send a request the API rejects.
- **Effort is model-aware.** Levels the selected model doesn't support are greyed out, the nearest supported level is sent instead, and effort is omitted for models without it. Deeper levels (`xhigh`) can be enabled from the config and raise the output-token ceiling automatically.
- **Clear message when a model declines a request.** Newer models can return `stop_reason: "refusal"`, which previously surfaced as a confusing JSON parse error and a wasted retry.
- The cost estimate now prices by the model that actually ran.

## 1.7.0

- **Fixed runs failing on Opus 5 ("Failed to fetch").** Opus 5 and Sonnet 5 run with thinking on by default at high effort, and thinking tokens are drawn from the same `max_tokens` budget as the response. The previous ceilings (4,000 analyze / 6,000 assemble) left almost no room for the actual JSON after thinking. Raised to 16,000 and 24,000, matching Anthropic's guidance of at least 16K for calls at high effort. `max_tokens` is a ceiling rather than a reservation, so raising it costs nothing on its own.
- **Added a Stop button** to both the Tailor and Build steps. It appears only while a request is running and cancels it immediately. Stopping is treated as a deliberate action, not an error — no red error box.
- **Added a 5-minute request timeout** so a dead request fails with an explanation instead of hanging indefinitely.
- **Replaced opaque network errors with actionable ones.** A failed request previously surfaced the browser's raw "Failed to fetch". It now names the proxy URL and points at the Worker deployment as the thing to check.
- **Added an Effort control** (below Model in Settings) with per-step settings. Effort governs how much the model thinks before answering; the API default is `high`, more than structured extraction needs. Three levels — Fast (`low`), Balanced (`medium`), Thorough (`high`) — with **Balanced as the default**, so runs are cheaper and faster out of the box. Tailor and Build can run at different levels, joined by a link toggle (solid bracket = linked, dashed = independent). If the API ever rejects the effort parameter, it's dropped for the session and the request retried without it.
- **Roles now appear in the same order as your knowledge base source.** The assemble step is instructed to preserve the original role sequence rather than reordering by date or relevance.
- **The Worker completes its D1 write after a client disconnects** via `ctx.waitUntil()`. Previously, stopping a run could terminate the Worker before the log was written — the run was still billed by Anthropic but left no record. Requires redeploying the Worker.
- **The cost readout is marked as an estimate** (`~$0.247 est`), with a tooltip noting that stopped runs are excluded from the panel total but may still be billed, since cancelling closes the browser connection without stopping generation upstream — the D1 log is the accurate record.

## 1.6.0

- **Refreshed the model lineup.** Added **Claude Opus 5** (released July 24, 2026) and made it the default. Removed Haiku 4.5 and Opus 4.6. Current options: Sonnet 4.6, Sonnet 5, Opus 4.7, Opus 4.8, Opus 5, Fable 5.
- **Added migration for retired models.** A model saved in settings that no longer appears in the dropdown would previously leave the selector blank and send a dead model ID to the API. Retired selections now switch to the current default automatically.
- Sonnet 5's cost estimate uses its standard $3/$15 rate rather than the introductory $2/$10 rate (in effect through Aug 31, 2026), so the estimate slightly over-reports during the intro window instead of silently under-reporting after it ends.
- **The launcher dot now hides while the panel is open** and returns when it closes.

## 1.5.x — site-compatibility hardening

- **Moved the panel into a Shadow DOM (1.5.0).** Host-page CSS can no longer reach the panel's styles, fixing layout corruption seen on Greenhouse and other sites with aggressive stylesheets. Previously the panel could render completely unstyled — full-width, no cards, no spacing — depending on the site.
- **Made the launcher dot survive stylesheet wipes (1.5.5).** On Greenhouse, repeated React hydration-recovery cycles were removing the injected stylesheet from `<head>`, leaving the dot present in the DOM but invisible (and later rendering its × as plain text inside the pill). The dot's critical styles are now applied inline on the element, with visibility state driven from JS rather than CSS classes.
- **Added DOM-removal recovery (1.5.1).** A `MutationObserver` now restores the launcher and panel host immediately if the page removes them, instead of waiting up to 1.5s for the next interval check. The reattach loop is also wrapped in try/catch so a single transient error can't permanently kill it.
- **Fixed the template preview on LinkedIn (1.5.2).** LinkedIn's CSP blocked sandboxed `srcdoc` iframes from rendering, causing the preview to display raw CSS source text instead of the résumé. Previews now load via blob URLs — the same approach already used for PDF export.
- **Fixed job-description capture across ATS layouts (1.5.3, 1.5.4).** Lever splits a posting across several sibling sections; only the first was being captured, silently truncating the grab after the intro paragraph. Matches that are siblings under one parent are now concatenated. Scattered matches (LinkedIn's job-list pages, where broad selectors also hit promos and footer chrome) resolve to the single largest match instead.

## 1.4.x

- **Replaced the review step's toggle buttons with segmented controls.** Each suggestion now shows both options side by side — `Use | Skip`, `Approve | Skip`, `Include | Skip` — with the active one filled. Previously a single button changed both its label and meaning on click ("✓ Use" became "Skipped"), which was easy to misread.
- **Improved job-description extraction heuristics (1.4.1).** Job-specific headings ("About the role", "What you'll do", "Responsibilities") now take priority over company headings, so a posting that opens with "About the company" no longer starts the capture on boilerplate. Added selectors for Greenhouse, Lever, Workable, Ashby, SmartRecruiters, Workday, and iCIMS, and expanded the stop-keyword list to trim EEO statements, benefits blocks, and footer legal text.

## 1.3.0

- **Added a primary-source selector.** Each knowledge base source (PDF, Google Doc, LinkedIn) now has a "Primary" radio button. Previously the script silently used the Google Doc and ignored the other two entirely.
- **Supplementary sources are now used.** The primary source is the résumé base; the others are passed as clearly labelled supplementary material. If the job calls for something documented in a supplementary source but missing from the primary, it surfaces as a normal bullet-rewrite or possible-addition suggestion for you to approve — nothing is added automatically.
- **Fixed approved title changes not applying to condensed roles.** Roles in the "Earlier Experience" section kept their original titles even when a title change was approved.

## 1.2.x — LinkedIn import

- **Added "Grab from LinkedIn"** to the knowledge base, replacing the URL field and paste box. It opens your LinkedIn profile in a new tab with a helper panel for pasting your About and Experience sections.
- Automatic DOM extraction was attempted first and abandoned: LinkedIn returns empty results for content that is visibly rendered on the page, so the guided paste flow is the reliable approach.
- The panel now closes when the grab starts, and re-reads saved data each time it opens, so a save made in the LinkedIn tab is reflected without a page refresh.

## 1.1.1

- **Raised the analyze step's token limit from 2,500 to 4,000.** D1 logs showed every analyze call hitting exactly 2,500 output tokens — the ceiling, not a natural stopping point — so responses were being truncated on every run.
- **Retries now escalate the token limit.** A retry after a `max_tokens` failure previously reused the same limit, guaranteeing the same failure. It now requests 50% more.

## 1.1.0

- **Added a usage/diagnostics log to a Cloudflare D1 database.** Each call now logs its model, call type (analyze/assemble), selected PDF style, `stop_reason`, input/output token counts, and parse success/failure to D1 for later analysis. Only call metadata is logged — résumé content and job description text are never sent to the log. Requires a one-time D1 database + Worker binding setup (see README).
- **Added automatic retry on JSON parse failure.** If a tailoring response comes back malformed or truncated, the script now retries once automatically before showing an error, rather than requiring a manual re-click.
- **Replaced the raw JSON parser error with a human-readable explanation** when both the original attempt and the retry fail, using the actual `stop_reason` and token usage from the response (e.g. "cut off at 5,980 of 6,000 allowed tokens") instead of `Expected ',' or ']' after array element...`.
- **Added a discreet cost/token display** in the panel header, next to the version number. Shows the current session's running total cost and the most recent call's token usage, estimated from Anthropic's published per-model rates. Hover for a breakdown of input vs. output tokens.

## 1.0.3 (reverted, not released)

A fix for a thumbnail scaling race condition was implemented and then rolled back before release. The underlying glitch (a cosmetic, self-correcting issue on first panel open — see 1.0.2's note) remains unfixed for now.

## 1.0.2

- **Removed the separate "Use selected text" button.** It duplicated what manual paste already covers, and its own behavior wasn't self-evident from its label. Its actual value — letting you select the exact job description text yourself when the page heuristic guesses wrong — is now folded into "Grab from this page": if you've selected text on the page before clicking it, that selection is used; otherwise it falls back to the existing automatic extraction. One button, simpler row, same capability.
- Fixed the underlying selection-tracking bug along the way: reading `window.getSelection()` at click-time was unreliable since clicking a button collapses the page's text selection before the click handler runs. The selection is now tracked continuously in the background instead.

## 1.0.0

Initial public release.

Four PDF styles to choose from: Editorial Warmth, Slate Professional (dark sidebar, amber accents), Engineering Blueprint (monospace labels, teal accent), and Bold Data-Forward (deep-blue header band, filled callouts). All four share the same `break-inside: avoid` print-safety rules. A style picker in Settings shows a live preview thumbnail against placeholder sample content, updating instantly as the dropdown changes.

The floating launcher is a small low-opacity dot rather than an always-visible pill. Click once to bring it to full opacity, click again to open the panel; a small × fades it back. The dot is also draggable — it stays exactly where you drop it (no edge-snapping), and the position persists across page loads and across sites.

Exported PDFs get automatic, standardized filenames following `FirstName_LastName_JobTitle_Resume` — the job title is pulled from the posting when detectable, falling back to the résumé's current role title.

The tailoring analysis step includes a complete `allCompanies` list, so the "possible additions" company picker lists every employer in the knowledge base, not just ones that received a title or bullet suggestion that run.

The inline preview in Step 3 renders the actual selected template's real HTML inside a sandboxed iframe, so preview, Export, and Copy HTML always agree — there's a single HTML builder per style, not a separate hand-built look-alike.

Earlier development iterations (not separately released) covered the following fixes, folded into this release:

- **Fixed a missing variable declaration** that caused a `SyntaxError` on certain sites, preventing the script from initializing at all.
- **Switched async/await to promise chains and arrow functions to `function()` declarations** throughout, for broader compatibility across site JS environments.
- **Fixed PDF export on LinkedIn**, which has a strict `script-src 'strict-dynamic'` Content Security Policy. Earlier approaches (writing directly into a new tab, then trying a `blob:` URL with an inlined pagination script) were both blocked by this policy, since it forbids inline script execution regardless of the document's origin. The fix removes the script-based pagination dependency entirely — the PDF template is pure HTML/CSS using a CSS Paged Media `@page` rule, and the print dialog is triggered from the userscript's own context (which isn't subject to the page's CSP) rather than from inside the exported document.
- **Fixed "Copy HTML"** to produce a `data:text/html;base64,...` URI that can be pasted directly into a browser address bar, replacing an earlier approach that asked users to paste raw HTML into the DevTools console (which broke on long content and quoting).
- **Added a dedicated "original summary" field** to the knowledge base, and anchored the AI-generated Profile/Summary section on it, since earlier versions would sometimes generate a new summary that drifted from the user's intended phrasing.
- **Added a drift-detection warning** in the review step that flags when the generated summary diverges too far from the user's saved original, with a one-click revert.
- **Added deduplication** to strip a role's "Signature win" highlight from also appearing as a duplicate first bullet underneath it, both via a prompt instruction and a deterministic client-side safety net.
- **Added `break-inside: avoid` rules** to role blocks, the Signature win callout, earlier-experience rows, and sidebar blocks, so the PDF print engine keeps each unit intact across a page break instead of splitting a role's bullets mid-sentence across two pages.
- Fixed a bug where clicking the dot's fade (×) button would also reopen the panel, caused by a click event bubbling from the × up to the dot's own click handler after the drag feature was added.
- Fixed a startup bug where a stale `true` value from an early "fully hidden" launcher state could leave the dot permanently invisible with no way to recall it. That state is now cleared automatically on load and has been retired entirely.
- **Removed all remaining `innerHTML` usage** (error messages and the loading spinner), replacing it with the same `createElement`-based pattern used everywhere else in the script, so these states render correctly even under a strict CSP.
- Removed unused `appToken` config field and the unused `GM_openInTab` permission grant.

### Known open issues
- On a two-page résumé, the sidebar's background color only renders on page 1; page 2's sidebar content currently appears on a plain white background. Chrome's print engine has inconsistent support for the CSS Paged Media features (`position: running()`, named page regions) that would be the standard fix for this. This affects all PDF styles.
- Chrome's print-to-PDF omits page-number footers defined via `@page { @bottom-right { ... } }`. A dedicated Paged Media renderer (Prince, WeasyPrint) would render them correctly; this is a Chrome limitation outside the script's control.
