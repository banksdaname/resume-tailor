# Résumé Tailor

A browser userscript that tailors your résumé to a specific job posting using Claude, then produces two outputs:

- A formatted **PDF** in your choice of five styles: four designed ones (Editorial Warmth, Slate Professional, Engineering Blueprint, Bold Data-Forward) and a plain Parser-friendly one for uploading to job sites.
- A plain-text **ATS version** for pasting directly into job application portals.

It can also write a matching **cover letter** from the same run, as a PDF or plain text.

It runs entirely in your browser. Your résumé content is stored locally via your userscript manager's storage — nothing is sent anywhere except the job description and your résumé text, which go to Claude through a small proxy you control (see below).

## How it works

1. You save your résumé content once (PDF upload, pasted text, or LinkedIn text) into a local knowledge base.
2. On any page, a small blue dot sits faded in the corner. Click it once to bring it to full opacity, click it again to open the panel. (See "The floating dot" below for the full interaction.)
3. On a job posting page, grab the job description, and click "Tailor my résumé."
4. Claude suggests title reframes, bullet rewrites, and possible new bullets — phrased as "did you do this?" questions, never asserted as fact. You approve or skip each one.
5. Click "Build my résumé" to assemble the final version, then export it as a PDF in your chosen style, or copy the ATS plain-text version.

The script is intentionally conservative about honesty: it won't invent achievements, and anything it's not sure about gets surfaced as a yes/no question for you to confirm.

## The floating dot

The launcher is a small circular dot, faded to low opacity by default so it doesn't clutter every page you visit:

- **Click it once** — it becomes fully visible, with a small × in its corner.
- **Click it again** — opens the full panel.
- **Click the ×** — fades it back to low opacity.
- **Drag it anywhere** — it stays exactly where you drop it (no edge-snapping), and that position is remembered across page loads and across every site you visit.
- Closing the panel (its own × in the header) returns the dot to its solid state, not all the way back to faded — only the dot's own × does that.

## Prerequisites

You'll need three things before this is useful:

1. **A userscript manager** — [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Firefox, Edge, Safari) or [Violentmonkey](https://violentmonkey.github.io/) (Chrome, Firefox). Either works; this guide uses Tampermonkey.
2. **An Anthropic API key** — from [console.anthropic.com](https://console.anthropic.com). This is a pay-as-you-go API key, separate from a claude.ai subscription. A typical tailoring run costs from about 1¢ (Haiku 5.5) to about 55¢ (Fable 5.2), and about 30¢ on the default model (Opus 5.5).
3. **A small proxy of your own** — the script never embeds an API key directly (that would expose it to anyone who reads the script's source, since userscripts run in plain JavaScript visible in DevTools). Instead it calls a tiny proxy you deploy yourself, which holds your key server-side. Setup instructions for a free Cloudflare Worker proxy are below — it takes about five minutes.

## Installation

1. Install Tampermonkey for your browser.
2. Click the Tampermonkey icon → **Create a new script**.
3. Delete the placeholder content and paste in the entire contents of [`resume-tailor.user.js`](./resume-tailor.user.js) from this repo.
4. Save (Ctrl+S or File → Save).
5. Visit any webpage — a small faded blue dot should appear in the top-right corner (see "The floating dot" above for how it works).

## Setting up your proxy (required)

The script needs a URL it can POST to that forwards requests to Anthropic's API with your key attached. The easiest free option is a Cloudflare Worker.

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) and sign up (free tier is enough).
2. Go to **Workers & Pages** → **Create** → **Create Worker**. Give it any name (e.g. `resume-tailor-proxy`) and deploy the default template.
3. Click **Edit code** and replace everything with the contents of [`cloudflare-worker-proxy.js`](./cloudflare-worker-proxy.js) from this repo.
4. Go to the Worker's **Settings → Variables and Secrets**, and add a secret named `ANTHROPIC_API_KEY` with your API key as the value. Keeping it as a secret (not a plaintext variable) means it's encrypted and never shown again in the dashboard.
5. In the same place, add a second secret named `PROXY_TOKEN`. Use a long random value, for example the output of `openssl rand -hex 32` or a password manager's generator. The Worker refuses requests that don't send this value, so nobody who finds your Worker URL can spend your API key.
6. Deploy. Copy the Worker's URL — it'll look like `https://resume-tailor-proxy.<your-subdomain>.workers.dev`.
7. Open the Résumé Tailor panel in your browser, go to **Settings**, paste that URL into **Proxy URL** and your `PROXY_TOKEN` value into **Proxy token**, pick a model, and click **Save settings**.

That's it — the script now has a working path to Claude without your API key ever touching client-side code.

To confirm the Worker is live, open its URL directly in your browser. You should see a short JSON listing the available models and `"workerVersion"`.

## Getting updates

When a new version is released, the panel header shows **Update available (vX.Y.Z) — click to install** next to the version number. This works the same in any userscript manager:

1. Click the badge. Your userscript manager (Tampermonkey, Violentmonkey, …) opens its update screen in a new tab.
2. Confirm the update there.
3. Back on the page, click the badge again (it now says **Refresh this page to finish updating**), or refresh the page yourself.

If the new tab shows the script's code instead of an update screen, your manager doesn't pick up install links. Open the manager and use its own check-for-updates option instead (in Tampermonkey: icon → **Check for userscript updates**).

Your manager also checks for updates on its own, roughly once a day by default, so you'll get new versions even if you never click the badge.

## Updating from an earlier version

### Updating to 1.13.0 (prompt caching)

Tailor and Build now open with your résumé materials as one shared cached block, so Build, and any run within the hour after it, reads them at a fraction of the input price. Keep Tailor and Build on the same Effort (the default) so Build can reuse Tailor's cache. Nothing to do in the panel. Two optional steps:

1. **Redeploy the Worker** (`npx wrangler deploy`) so the cost estimate knows each model's cache price. The userscript works with an older Worker; it just estimates cache reads at 10% of the input price.
2. **Log cache hits** (only if you set up usage logging). In your D1 database's **Console**, run these one at a time:
   ```sql
   ALTER TABLE runs ADD COLUMN cache_read_tokens INTEGER;
   ```
   ```sql
   ALTER TABLE runs ADD COLUMN cache_write_tokens INTEGER;
   ```
   Until you do, the Worker keeps logging everything else as before.

### Updating to 1.9.0

1.9.0 locks your Worker with a shared secret. Do these steps **in this order**, or tailoring stops working until you finish:

1. **Update the userscript.** Tampermonkey offers it automatically, or force a check from the dashboard's **Last updated** column. The Settings card then shows a new **Proxy token** field.
2. **Add the secret.** In your Worker's **Settings → Variables and Secrets**, add a secret named `PROXY_TOKEN` with a long random value (for example `openssl rand -hex 32`).
3. **Update the Worker.** Paste in the new [`cloudflare-worker-proxy.js`](./cloudflare-worker-proxy.js) and deploy (or `npx wrangler deploy`).
4. **Enter the token.** In the panel, paste the same value into **Settings → Proxy token** and click **Save settings**.

The Worker now also accepts only the models in its list, caps `max_tokens`, and forwards only the request fields the app uses.

### Updating to 1.8.1

1.8.1 is a userscript-only change: it adds `@updateURL`/`@downloadURL` to the header. **This is the last time you paste the userscript in by hand.** Open the Tampermonkey dashboard → **Résumé Tailor** → **Editor**, replace everything with the new [`resume-tailor.user.js`](./resume-tailor.user.js), and save.

From then on, Tampermonkey checks GitHub `main` on its normal schedule and offers each new release automatically — no more copy-paste. (You can force a check any time from the Tampermonkey dashboard's **Last updated** column.) The Worker still isn't affected by this; it's deployed separately with `npx wrangler deploy`.

**Forks:** the update URLs point at this repository. If you've forked, repoint `@updateURL` and `@downloadURL` at your own repo, or Tampermonkey will pull upstream's copy over yours.

### Updating to 1.8.0 (from 1.7.0 or earlier)

1.8.0 moves the model list into your Worker, so there are **two pieces to update**. Do both. The order doesn't matter, and each keeps working with the other's old version in the meantime.

**1. Update the Worker**
1. In [dash.cloudflare.com](https://dash.cloudflare.com), go to **Workers & Pages** → your Résumé Tailor worker → **Edit code**.
2. Select everything, delete it, and paste in the new [`cloudflare-worker-proxy.js`](./cloudflare-worker-proxy.js).
3. Click **Deploy**.

Your `ANTHROPIC_API_KEY` secret and `DB` binding are kept. Don't re-add them.

**2. Update the userscript**
1. Open the Tampermonkey dashboard → **Résumé Tailor** → **Editor**.
2. Select everything, delete it, and paste in the new [`resume-tailor.user.js`](./resume-tailor.user.js).
3. Save (Ctrl+S).

**3. Check it worked**
1. Reload any page, open the panel, and look at **Settings**. The note under **Model** should say *"Model list from your Worker (updated …)"* and the header should show **v1.8.0**.
2. If it says *"Using the built-in short list"* instead, the Worker didn't deploy the new code. Open the Worker URL in your browser; you should see JSON with `"workerVersion": "1.8.0"`.

Your settings, knowledge base, and proxy URL carry over. If your saved model has been retired from the list, it's switched automatically:

| If you had | You now get |
| --- | --- |
| Opus 4.5 / 4.6 / 4.7 / 4.8 | Opus 5.5 |
| Sonnet 4.6, Haiku 4.5 | Sonnet 5 |
| Fable 5 | Fable 5.1 |
| Opus 5, Sonnet 5 | unchanged (still offered) |

### Future model updates

From 1.8.0 on, adding, retiring, or re-pricing a model only means **updating the Worker** (step 1 above). The userscript picks up the new list the next time you open the panel. You'd only reinstall the userscript for new features, as the CHANGELOG notes.

If you forked this repo, the list lives in the `MODEL_CONFIG` block at the top of `cloudflare-worker-proxy.js`. See [RELEASING.md](./RELEASING.md) for how to edit it.

## Setting up usage logging (optional)

The script can log call metadata — model, token usage, success/failure, and similar diagnostics — to a Cloudflare D1 database. This is **optional**; without it, the script works exactly the same, just without a persistent log. Only metadata is logged, never résumé content or job description text.

1. In your Cloudflare dashboard, go to **Workers & Pages** → **D1** → **Create database**. Name it `resume_tailor_logdb`.
2. Open the database's **Console** tab and run:
   ```sql
   CREATE TABLE runs (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     created_at TEXT NOT NULL,
     call_type TEXT NOT NULL,
     model TEXT,
     template TEXT,
     stop_reason TEXT,
     input_tokens INTEGER,
     output_tokens INTEGER,
     max_tokens_requested INTEGER,
     request_id TEXT,
     parse_ok INTEGER,
     error_message TEXT,
     job_title TEXT,
     company TEXT,
     cache_read_tokens INTEGER,
     cache_write_tokens INTEGER
   );
   ```
3. Go to your Worker's **Settings → Bindings → Add binding → D1 database**. Set the variable name to `DB` and select `resume_tailor_logdb`.
4. Deploy. The Worker's existing code (from this repo) already includes the logging logic — no further setup needed.

Logging failures never block the actual proxy response — if the binding isn't set up, or D1 is briefly unavailable, the script still works normally, it just won't have a log entry for that call.

`job_title` and `company` columns exist in the schema but are intentionally left empty by the current code, since populating them would mean logging which job you're applying to. See the comment in `cloudflare-worker-proxy.js` if you want to enable that yourself.

## Setting up your knowledge base

In the Résumé Tailor panel, under **Knowledge base**, fill in as many of these as you have:

- **Résumé PDF** — upload your current résumé; the script extracts text from it locally using pdf.js.
- **Google Doc paste** — paste your full résumé text if you keep it in a doc.
- **LinkedIn** — your profile URL plus pasted About/experience text.
- **Original Profile/Summary statement** — this one matters: paste the exact short summary you want to appear on the résumé, not your LinkedIn About section. The script anchors the generated Profile section on this text and edits it minimally per job, rather than inventing a new one. If you skip this field, the generated summary will likely run longer and drift from your intended phrasing.

Click **Save knowledge base**. This is stored locally in your browser via the userscript manager's storage — it doesn't leave your machine except as part of the prompts sent to your own proxy when you run a tailoring pass.

## Choosing a PDF style

In **Settings**, the **PDF style** dropdown offers four designed styles and one plain style for uploads:

- **Editorial Warmth** — warm cream background, serif headers, clay-accented sidebar. Classic and approachable.
- **Slate Professional** — dark slate sidebar with amber accents. A confident, modern corporate look.
- **Engineering Blueprint** — monospace section labels and a teal accent. Suited to engineering and technical roles.
- **Bold Data-Forward** — a full-width deep-blue header band with filled achievement callouts. High-contrast and direct.
- **Parser-friendly (for uploads)** — one plain column with standard headings, made for job sites that read your uploaded résumé and fill in the application for you. Each job is a title line followed by a company, location and dates line, the signature win becomes the first bullet, and dates include the month wherever your source material states it (a month is never guessed). Use this one when you upload a PDF, and a designed style when a person will read it first.

The four designed styles always show years only for job dates. The Parser-friendly style and the ATS plain text show month and year where known.

A live preview thumbnail below the dropdown updates as you change the selection, using placeholder sample content, so you can see what a style looks like before ever running a tailoring pass. Your choice is saved with the rest of your settings.

## Using it on a job posting

1. Open the job posting in your browser.
2. Click the dot, then click it again to open the panel.
3. Click **Grab from this page** (or paste the job description manually if auto-detection doesn't isolate it cleanly).
4. Click **Tailor my résumé**. Review each suggested title change, bullet rewrite, and potential new bullet — approve or skip individually.
5. Click **Build my résumé**.
6. **Export PDF** opens a new tab in your chosen style and triggers your browser's print dialog — choose **Save as PDF**, and make sure **Background graphics** is checked under Options, or the sidebar's background color won't appear in the saved PDF. The suggested filename follows the pattern `FirstName_LastName_Company_JobTitle_Resume`, using the hiring company and job title from the posting when they can be detected. If the company isn't stated, it's left out; if the title isn't, your current résumé title is used instead.
7. **Copy HTML** copies a link you can paste directly into a new tab's address bar, useful as a fallback if a popup blocker stops Export from opening a new tab.
8. **ATS · copy** switches to the plain-text version for pasting into application portals.

After **Tailor my résumé**, a match score appears under the panel header: an estimate from 0 to 100 of how much of what the posting asks for already shows on your résumé (must-haves count double), with any missing must-haves listed by name. A line marks where you started, the bar moves as you approve or skip suggestions, and each suggestion carries a badge: `+#` if it raises the score, 💄 if it only improves wording. It's a guide for deciding whether to apply and which edits matter, not a prediction of whether you'll hear back.

A running cost estimate for the current session is shown discreetly in the panel header, next to the version number — hover over it for a breakdown of input/output tokens on the most recent call. This is an estimate based on Anthropic's published rates, not a billing-accurate figure.

## Writing a cover letter

After **Tailor my résumé**, click **Write a cover letter →** at the bottom of the review. A cover-letter panel slides over the Tailor panel; **← Back to résumé** returns with everything as you left it.

- **The first draft costs nothing.** It is put together from the Tailor run: the role and company from the posting, the must-haves your résumé was missing, the changes you approved, your saved summary and, if you've built the résumé, its Signature wins. It uses only those facts.
- **Add to your letter.** The "Did you…?" additions you skipped for the résumé come back as cards, in the same three suggestion styles. Include one and its sentence joins the letter; a card with a blank left unfilled stays out until you fill it. The strip at the top shows the word count and how many missing must-haves the letter answers.
- **Edit** (the default view) shows the whole letter in one box. Type anywhere. Your wording holds when you include or skip cards afterwards: each card adds, changes or removes only its own sentence. **Start over from the draft** rebuilds the letter if you've changed things on the résumé side.
- **Polish wording** (optional) is the only API call. It smooths the whole letter as it stands, your own wording and card sentences included, without changing what it says, and sends only the letter, the must-haves and the posting, not your full materials. The result is still yours to edit or polish again. If it contains a number that isn't already in your letter, it's rejected and nothing changes. **Undo polish** is offered until you change the polished letter.
- **To** holds the hiring manager's name, the company and its address. All are optional; blank lines are left out, and with no name the greeting is "Dear Hiring Manager,".
- **Your letterhead & signature** is saved once and reused on every letter. The letterhead fills itself from your last Build. For the signature, either **Draw it** with a mouse, finger or pen (each stroke is smoothed when you lift), or **Type it in script** and pick one of three script styles (Neat, Handwritten, Flourish). Either way it prints in blue ink above your typed name. Untick **Sign the PDF** to leave it off.
- **Export PDF** prints a plain letter with the same header as the Parser-friendly résumé (file name ends in `_Cover_Letter`). **Text · copy** gives the plain-text version for pasting into an application.

## Using it as a Claude skill (no API credits)

`skills/rt/` is a chat version of the tailor. It runs on your Claude plan instead of the API, so it doesn't use API credits. It works in claude.ai, the Claude Chrome extension and Claude Code.

1. Download `rt-skill.zip`, or build it from the repo with `node tools/build-rt-skill.js`.
2. In claude.ai, go to **Settings → Capabilities → Skills** and upload the zip.
3. Run `/rt` on a job posting. Options: a style (`parser`, the default, or `editorial`, `slate`, `blueprint`, `bold`) and a résumé source (`pdf`, `text`, `gdoc`, `linkedin`; the first one named is the primary), e.g. `/rt linkedin` or `/rt slate pdf`.

The model is whatever the chat is set to. In the Chrome extension, `/rt` reads the job posting (and your LinkedIn profile) straight from the browser. It gives you the match score, suggestions and ATS text there. The styled PDF needs code execution, so run `/rt build` in claude.ai or Claude Code for that.

The skill's PDF styles are copied from the userscript, so rebuild the skill after changing a template.

## Known limitations

- On a résumé long enough to span two pages, each style's sidebar background currently only renders on page 1; page 2's sidebar content appears on a plain background. Chrome's print engine has inconsistent support for the CSS features that would be the standard fix for this. This affects all four PDF styles.
- The Editorial Warmth style's page-number footer only renders correctly through a dedicated CSS Paged Media engine (e.g. Prince, WeasyPrint). Chrome's built-in print-to-PDF omits it — a Chrome limitation, not a script bug.
- Site-specific job description extraction is heuristic — it works well on LinkedIn and most standard job boards, but unusual page layouts may require pasting the description manually.
- Sites with very strict Content Security Policies (LinkedIn included) are supported: PDF export works by triggering the print dialog from the userscript's own context rather than executing any script inside the exported document, which sidesteps CSP restrictions entirely. If a new site behaves unexpectedly, please open an issue with the console error.

## Privacy notes

- Your résumé content and knowledge base are stored locally via your userscript manager (`GM_setValue`/`GM_getValue`), not on any third-party server.
- Job descriptions and résumé content are sent to Anthropic's API only when you click "Tailor my résumé" or "Build my résumé," routed through the proxy you control. A cover letter's **Polish wording** sends the letter draft, the must-haves and the job description the same way.
- Your cover-letter letterhead and drawn signature are stored locally the same way, and are never sent to the API.
- No analytics, tracking, or telemetry of any kind.

## License

MIT — see [LICENSE](./LICENSE).
