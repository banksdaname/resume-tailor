# Résumé Tailor — notes for Claude Code

A Tampermonkey userscript (`resume-tailor.user.js`) that calls Anthropic's
Messages API through a Cloudflare Worker proxy (`cloudflare-worker-proxy.js`)
using raw `fetch` (no SDK). The Worker also logs call metadata to Cloudflare D1.

## Where things live
- **Model list, prices, effort support, default model:** `MODEL_CONFIG` at the
  top of `cloudflare-worker-proxy.js`. This is the single source of truth. The
  userscript fetches it on `GET`. Don't re-add hardcoded model lists to the
  userscript (its `FALLBACK_CONFIG` is intentionally a short starter list).
- **/rt Claude skill:** `skills/rt/` (`SKILL.md` + generated `scripts/render.js`). Rebuild with `node tools/build-rt-skill.js` after any template or ATS-text change; it also writes `rt-skill.zip` (git-ignored) for upload to claude.ai.
- **claude.ai artifact version:** `artifact/src.html` is the page source; `node tools/build-rt-artifact.js` injects the userscript's prompts and templates and writes `artifact/index.html`, which is what gets published (slug `1d48dcd0-2829-4112-9d58-c943f412a1ac`). Rebuild and republish after any prompt or template change. Shared extraction lives in `tools/userscript-parts.js`.
- **Release checklist:** `RELEASING.md`. **Upgrade guide for users:** README →
  "Updating from an earlier version".

## Commands
- `/release`: ship the current changes (version bump, changelog, syntax check, one confirm, then commit/push/tag/verify, and Worker deploy if it changed). Args: a version, `patch`/`minor`, or `test`.
- `/model-watch`: check Anthropic's docs for model, price, and effort changes and propose a `MODEL_CONFIG` update.
- `/claude-api migrate …`: built-in skill for API parameter and breaking changes. It does not auto-activate here (no SDK import), so invoke it by name.

## Working rules
- Do what's asked. Ask before large or unrequested changes. Fixes should be general, not site-specific patches.
- Every shipped file gets a version bump: `@version` + `SCRIPT_VERSION` in the userscript, `WORKER_VERSION` in the Worker.
- Syntax-check before committing:
  ```
  node -e 'const f=require("fs");new Function(f.readFileSync("resume-tailor.user.js","utf8").replace(/\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/,""));new Function(f.readFileSync("cloudflare-worker-proxy.js","utf8").replace("export default","var _w ="));console.log("OK")'
  ```
- Before any push: check `gh auth status` shows the account that owns the repo. Maintainer-specific account rules go in `CLAUDE.local.md` (git-ignored).
- GitHub and Cloudflare don't sync. If the Worker changed, redeploy it from the repo folder with `npx wrangler deploy` (config in `wrangler.toml`, D1 `DB` binding included). A push to GitHub does not update the Worker.
- Userscript releases reach installed copies automatically: the header's `@updateURL`/`@downloadURL` point at `resume-tailor.user.js` on `main`, so Tampermonkey picks up a new `@version` after a push — no manual paste.
- D1 console: no inline `--` SQL comments (they cause "incomplete input").
