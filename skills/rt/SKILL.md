---
name: rt
description: "Résumé Tailor. Tailor Banks's résumé to a job posting: grab the job description, score the match, suggest honest edits, ask about gaps, then build a parser-friendly PDF (or another style) plus ATS plain text. Use when Banks runs /rt or asks to tailor a résumé to a job."
---

# Résumé Tailor (/rt)

The chat version of the Résumé Tailor userscript. It runs on whatever model
the chat is set to, so it uses Banks's Claude plan, not API credits.

## Arguments (all optional, any order)

- **Style:** `parser` (default), `editorial`, `slate`, `blueprint`, `bold`.
- **Résumé source:** `pdf`, `text`, `gdoc`, `linkedin`. The first one named is
  the primary.
- **Job:** a URL or pasted posting text.

Examples: `/rt`, `/rt slate`, `/rt linkedin`, `/rt pdf linkedin https://…`

## Step 1: Get the job description

In order, use the first that works:
1. A URL or pasted text in the request.
2. In the Chrome extension, the job posting open in the current tab. Read the
   posting itself (title, company, responsibilities, requirements), not the
   page's navigation, ads or "similar jobs".
3. Otherwise ask Banks for the link or the text.

Note the exact job title and the hiring company. Use empty strings if the
posting doesn't state them clearly. Don't guess.

## Step 2: Get the résumé material

Banks can choose any mix of these sources. The **primary** source is the base
résumé. The others are **supplementary**: use them only to surface honest
experience or skills that the job asks for and the primary lacks.

| Source | How to read it |
|---|---|
| `pdf` | A résumé PDF attached to the chat. |
| `text` | Résumé text pasted into the chat. |
| `gdoc` | A Google Doc, through the Google Drive connector, or pasted. |
| `linkedin` | In the Chrome extension, open Banks's LinkedIn profile and read it, including the expanded Experience and Skills sections. Elsewhere, ask for the profile's "Save to PDF" export or pasted text. |

If the request names no source:
1. Use a saved master résumé if one exists in project files or memory.
2. Otherwise ask which source to use, listing the four options.

If the primary has a summary or profile paragraph, keep it word for word as
the **original summary**. Step 5 edits it only lightly.

## Step 3: Analyse and suggest

Follow these rules from the userscript:

1. Ground every rewrite in Banks's existing material. Never exaggerate or
   invent an employer, title, tool, number, customer or result.
2. Keep Banks's voice: clear, factual, achievement-oriented, no buzzwords.
3. **Match score.** List for yourself what the posting asks for (skills,
   tools, experience, certifications, title language), each marked must-have
   or nice-to-have. The **start score** is the share already clearly visible
   on the **primary résumé as it stands**, from 0 to 100, with must-haves
   counting double. Something that only appears in supplementary material,
   or is implied but not written, doesn't count yet. Be conservative.
4. **Missing must-haves:** short names (1 to 4 words), most important first,
   max 6.
5. Give each suggestion a **gain** (points the score would rise if applied;
   0 if it only improves wording) and the must-have it **closes**, if any.
   Don't count a requirement twice. Start score plus all gains stays at or
   below 100.
6. **Skills first.** Where a keyword can show a requirement (tool,
   technology, method, certification, domain term), add it to skills in the
   posting's own wording. A skill qualifies only if Banks's materials support
   it, the posting asks for it, and it isn't already on the résumé. Never pad
   the list.
7. **Must-haves first.** For each missing must-have, try in order: a skill to
   add, then a bullet rewrite or title change, then (only if it has to be
   shown as work experience) a new-bullet question. If nothing supports it,
   leave it uncovered and say so.
8. Never put a degree or school in skills. Those belong in Education.
9. **Title suggestions** reframe a real role in the target role's language
   while keeping honest seniority.
10. **New bullets are questions, never claims.** Phrase each one as "Did
    you…?". Give a ready-made version that uses only facts the materials
    support. For details only Banks knows, give 2 to 4 short options to choose
    from, worded in the posting's own terms where the truth allows.

Present it compactly, numbered so Banks can answer in one line:

```
Senior Data Analyst at Acme: match 62 → 88 if all applied
Missing must-haves: SQL, Tableau, A/B testing

Skills to add
  1. SQL (+8, closes SQL)
  2. Tableau (+6, closes Tableau)
Title changes
  3. Onist.ai: "Founder" → "Founder & Data Lead" (+3)
Bullet rewrites
  4. Onist.ai: "Built dashboards…" → "Built Tableau dashboards…" (+2)
Did you…?
  5. Did you run A/B tests on pricing pages? (+7, closes A/B testing)
     If yes: "Ran A/B tests on [pricing pages / onboarding / email] that …"
```

Then ask: *Which should I apply? (e.g. "all", "1-4", "all but 3"). For the
Did-you questions, say yes or no and pick or type the details.*

## Step 4: Confirm

Apply only what Banks approves. A "Did you…?" item goes in only if Banks says
yes, using the details Banks gives. If Banks says no, drop it.

## Step 5: Assemble the résumé

Build this JSON, applying only the approved changes:

```json
{"name":"","tagline":"short descriptor","contact":"City, ST · phone · email · linkedin",
 "summary":"","experience":[{"title":"","company":"","location":"","dates":"",
 "datesFull":"","highlight":"","condensed":false,"bullets":[""]}],
 "skills":[""],"education":[{"degree":"","sub":""}],"certifications":[""],
 "targetJobTitle":"","targetCompany":""}
```

Rules:
- Keep real employers, dates, education and metrics. Invent nothing.
- **Order:** keep roles in the same order as the source. Don't re-sort them.
- **Summary:** start from the original summary and edit it minimally (reorder
  or lightly reword) toward the job: 2 to 3 sentences, 60 words max. If there
  is none, write a short one from real experience only.
- **Highlight:** for the top 2 or 3 roles, one measurable signature-win
  sentence. It must not repeat a bullet; drop or rewrite the overlapping
  bullet.
- **Condensed:** older or less relevant roles get `condensed: true` and no
  bullets, but keep any approved title change.
- **Dates:** `dates` is years only ("2021 - Present"). `datesFull` adds a
  three-letter month ("Mar 2021 - Present") only where the source states the
  month. Never guess a month.
- **Skills:** tools, technologies, methods and domain skills only. No degrees
  or certifications.

## Step 6: Output

**If you can run code** (claude.ai with code execution, or Claude Code):
1. Save the JSON as `resume.json`.
2. Run `node scripts/render.js resume.json <style>`, where style is `parser`
   unless Banks chose another one.
3. It writes `<First>_<Last>_<Company>_<Title>_Resume.html` and a matching
   `_ATS.txt`. Give Banks both files. Explain that opening the HTML in Chrome
   and choosing Print, then Save as PDF, gives the PDF. Turn headers and
   footers off and set margins to None.

**If you can't run code** (for example in the Chrome extension):
- Give the ATS plain text in a code block, ready to paste into forms. Lay it
  out as `scripts/render.js`'s `atsText` does: NAME, contact, then SUMMARY,
  EXPERIENCE (title — company, location | dates, "- " bullets), SKILLS,
  EDUCATION, CERTIFICATIONS.
- Give the résumé JSON in a collapsed code block. Say that running
  `/rt build` with it in claude.ai or Claude Code makes the styled PDF.

**`/rt build` with résumé JSON:** skip to this step and render it.

Always end with:
- The match score before and after.
- Any must-haves still uncovered.
- An offer to write the matching cover letter with the `cover-letter-writer`
  skill.

## Styles

| Style | Look |
|---|---|
| `parser` (default) | One plain column, standard headings, month-and-year dates. Built for job sites that read your résumé and fill in the application. |
| `editorial` | Cream background, serif headers, clay-accented sidebar. |
| `slate` | Dark slate sidebar with amber accents, corporate masthead. |
| `blueprint` | Technical spec-sheet look, monospace labels, teal accent. |
| `bold` | Deep-blue header band, filled achievement callouts. |
