/**
 * Résumé Tailor — Cloudflare Worker proxy
 *
 * Forwards requests from the Résumé Tailor userscript to Anthropic's API,
 * attaching your API key server-side so it never appears in client-side
 * JavaScript (where anyone could read it via DevTools).
 *
 * Also logs call metadata (token usage, stop_reason, success/failure) to a
 * D1 database for diagnosing truncated/failed responses. Only metadata is
 * logged — never résumé content or job description text.
 *
 * SETUP:
 * 1. Paste this whole file into your Worker's "Edit code" view.
 * 2. Go to Settings -> Variables and Secrets -> add a secret named
 *    ANTHROPIC_API_KEY with your Anthropic API key as the value.
 *    Add a second secret named PROXY_TOKEN with a long random value; the
 *    Worker rejects POSTs that don't send it in the x-proxy-token header.
 * 3. Go to Settings -> Bindings -> Add binding -> D1 database. Set the
 *    variable name to DB and select your resume_tailor_logdb database.
 * 4. Deploy, then copy the Worker's URL into the Résumé Tailor panel's
 *    Settings -> Proxy URL field.
 *
 * MODEL LIST: the userscript's model dropdown, cost estimates, and effort
 * options all come from MODEL_CONFIG below (served on GET). To add, remove,
 * or re-price a model, edit ONLY this block, bump `updated`, and redeploy —
 * no userscript update needed. See RELEASING.md / the /model-watch command.
 */

const WORKER_VERSION = '1.10.1';

/* ==================== MODEL CONFIG (single source of truth) ====================
 * models[]:
 *   id            Anthropic API model ID
 *   name          Short display name
 *   note          Shown after the name in the dropdown
 *   rates         USD per million tokens { input, output, cacheRead } — used for the cost
 *                 estimate. cacheRead is the prompt-cache read price; omit it and the
 *                 userscript assumes 10% of input.
 *   efforts       Effort levels the model accepts ([] = model doesn't support effort)
 *   defaultEffort What the API uses when effort is omitted (informational)
 * replaced: models no longer offered → what to use instead. Applied to saved
 *   settings in the userscript AND to incoming requests here, so an old
 *   userscript still sending a retired ID keeps working.
 * effortLevels: the levels shown in the panel, in order. `minMaxTokens` raises
 *   the output ceiling for deep levels (Anthropic recommends >= 64k at
 *   xhigh/max, since thinking and the answer share max_tokens).
 * ============================================================================= */
const MODEL_CONFIG = {
  updated: '2026-12-21',
  defaultModel: 'claude-opus-5-6',
  models: [
    { id: 'claude-haiku-5-5', name: 'Haiku 5.5', note: 'fastest + cheapest (~1¢/run)',
      rates: { input: 0.1, output: 0.5 }, efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium' },
    { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', note: 'fast + budget (~15¢/run)',
      rates: { input: 2, output: 10, cacheRead: 0.1 },  efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium' },
    { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: 'fast + budget (~15¢/run)',
      rates: { input: 2, output: 10, cacheRead: 0.1 },  efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'high' },
    { id: 'claude-opus-5-6',  name: 'Opus 5.6',   note: 'recommended (~30¢/run)',
      rates: { input: 4, output: 20, cacheRead: 0.2 },  efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium' },
    { id: 'claude-opus-5-5',  name: 'Opus 5.5',   note: 'previous (~30¢/run)',
      rates: { input: 4, output: 20, cacheRead: 0.2 },  efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium' },
    { id: 'claude-fable-5-2', name: 'Fable 5.2',  note: 'Mythos-class, most capable (~55¢/run)',
      rates: { input: 8, output: 40, cacheRead: 0.2 }, efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'high' },
  ],
  replaced: {
    'claude-sonnet-5': 'claude-sonnet-5-5',
    'claude-opus-5': 'claude-opus-5-5',
    'claude-fable-5': 'claude-fable-5-2',
    'claude-fable-5-1': 'claude-fable-5-2',
    'claude-haiku-4-5-20251001': 'claude-haiku-5-5',
    'claude-opus-4-8': 'claude-opus-5-5',
    'claude-opus-4-7': 'claude-opus-5-5',
    'claude-opus-4-6': 'claude-opus-5-5',
    'claude-opus-4-5': 'claude-opus-5-5',
    'claude-sonnet-4-6': 'claude-sonnet-5-5',
  },
  effortLevels: [
    { id: 'low',    label: 'Fast' },
    { id: 'medium', label: 'Balanced' },
    { id: 'high',   label: 'Thorough' },
    // To offer deeper levels, uncomment (all current models support them):
    // { id: 'xhigh', label: 'Deep', minMaxTokens: 64000 },
  ],
};
/* =========================== end MODEL CONFIG =========================== */

// Request fields passed through to Anthropic; everything else is dropped.
const FORWARDED_FIELDS = ['model', 'max_tokens', 'system', 'messages', 'output_config'];
// Upper bound on max_tokens (the deepest effort level asks for 64k).
const MAX_TOKENS_CAP = 64000;

export default {
  async fetch(request, env, ctx) {
    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    // GET returns the model config for the userscript's Settings panel.
    // No API key or D1 involved, so this works before the secret is set.
    if (request.method === 'GET') {
      return jsonResponse({ workerVersion: WORKER_VERSION, ...MODEL_CONFIG });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Only GET and POST are supported' }, 405);
    }

    if (!env.ANTHROPIC_API_KEY) {
      return jsonResponse(
        { error: 'ANTHROPIC_API_KEY is not configured on this Worker. Add it under Settings -> Variables and Secrets.' },
        500
      );
    }

    // Without a shared secret, anyone who finds the Worker URL could spend
    // your API key. Refuse all POSTs until PROXY_TOKEN is set, then require
    // the userscript to send the same value.
    if (!env.PROXY_TOKEN) {
      return jsonResponse(
        { error: 'PROXY_TOKEN is not configured on this Worker. Add it as a secret, then enter the same value in the panel under Settings -> Proxy token.' },
        500
      );
    }
    if (!tokenMatches(request.headers.get('x-proxy-token'), env.PROXY_TOKEN)) {
      return jsonResponse({ error: 'Missing or wrong proxy token. Check Settings -> Proxy token.' }, 401);
    }

    let body;
    try {
      body = await request.json();
    } catch (e) {
      return jsonResponse({ error: 'Request body must be valid JSON' }, 400);
    }

    // Basic shape check — the userscript always sends { model, max_tokens, system, messages }
    if (!body || !body.model || !Array.isArray(body.messages)) {
      return jsonResponse({ error: 'Request must include model and messages' }, 400);
    }

    // call_type and template are logging-only context sent by the userscript
    // alongside the real request fields. Strip them before forwarding to
    // Anthropic, since the API doesn't expect them.
    const callType = body.call_type || 'unknown';
    const template = body.template || null;
    // Forward only the fields the userscript uses, so the proxy can't be
    // used for tools, web search, or other features billed on your key.
    const anthropicBody = {};
    for (const k of FORWARDED_FIELDS) {
      if (body[k] !== undefined) { anthropicBody[k] = body[k]; }
    }
    normalizeRequest(anthropicBody);
    if (!MODEL_CONFIG.models.some((m) => m.id === anthropicBody.model)) {
      return jsonResponse({ error: 'Model not offered by this proxy: ' + anthropicBody.model }, 400);
    }
    if (!(anthropicBody.max_tokens > 0) || anthropicBody.max_tokens > MAX_TOKENS_CAP) {
      anthropicBody.max_tokens = MAX_TOKENS_CAP;
    }

    // The upstream call and the D1 write are bundled into one promise so it
    // can be registered with ctx.waitUntil(). Without that, a client that
    // disconnects mid-request (the panel's Stop button, a closed tab, a
    // dropped connection) can get this Worker terminated before the log is
    // written — so the run would still be billed by Anthropic but leave no
    // trace in D1. waitUntil() lets the fetch and the log finish regardless.
    const work = (async () => {
      const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(anthropicBody),
      });

      const text = await anthropicRes.text();

      // Logging never blocks or fails the actual response to the userscript —
      // if it errors (binding not set up yet, D1 quota, etc.) we swallow it
      // so the proxy still works.
      try {
        await logRun(env, {
          callType,
          template,
          requestedModel: anthropicBody.model,
          maxTokensRequested: anthropicBody.max_tokens,
          responseText: text,
          httpStatus: anthropicRes.status,
        });
      } catch (logErr) {
        // Intentionally swallowed — see comment above.
      }

      return { text, status: anthropicRes.status };
    })();

    if (ctx && typeof ctx.waitUntil === 'function') { ctx.waitUntil(work); }

    try {
      const result = await work;
      return new Response(result.text, {
        status: result.status,
        headers: { 'content-type': 'application/json', ...corsHeaders() },
      });
    } catch (err) {
      return jsonResponse({ error: 'Upstream request to Anthropic failed: ' + err.message }, 502);
    }
  },
};

// Keeps requests valid as the lineup changes, including requests from older
// userscripts that still have a hardcoded model list:
//  - a replaced/retired model ID is swapped for its replacement
//  - an effort level the model doesn't accept is dropped (API default applies)
// Unknown model IDs pass through untouched so a brand-new model still works
// before this config is updated.
function normalizeRequest(body) {
  if (MODEL_CONFIG.replaced[body.model]) {
    body.model = MODEL_CONFIG.replaced[body.model];
  }
  const model = MODEL_CONFIG.models.find((m) => m.id === body.model);
  const effort = body.output_config && body.output_config.effort;
  if (model && effort && model.efforts.indexOf(effort) === -1) {
    delete body.output_config.effort;
    if (Object.keys(body.output_config).length === 0) { delete body.output_config; }
  }
}

async function logRun(env, info) {
  if (!env.DB) { return; } // D1 binding not configured — skip silently

  let stopReason = null, inputTokens = null, outputTokens = null, requestId = null;
  let cacheReadTokens = null, cacheWriteTokens = null;
  let parseOk = 0, errorMessage = null;

  if (info.httpStatus >= 200 && info.httpStatus < 300) {
    try {
      const parsed = JSON.parse(info.responseText);
      stopReason = parsed.stop_reason || null;
      inputTokens = (parsed.usage && parsed.usage.input_tokens) || null;
      outputTokens = (parsed.usage && parsed.usage.output_tokens) || null;
      cacheReadTokens = (parsed.usage && parsed.usage.cache_read_input_tokens) || 0;
      cacheWriteTokens = (parsed.usage && parsed.usage.cache_creation_input_tokens) || 0;
      requestId = parsed.id || null;
      parseOk = 1;
    } catch (e) {
      errorMessage = 'Worker could not parse Anthropic response: ' + e.message;
    }
  } else {
    errorMessage = 'HTTP ' + info.httpStatus + ': ' + info.responseText.slice(0, 500);
  }

  const values = [
    new Date().toISOString(),
    info.callType,
    info.requestedModel || null,
    info.template,
    stopReason,
    inputTokens,
    outputTokens,
    info.maxTokensRequested || null,
    requestId,
    parseOk,
    errorMessage,
    // job_title and company columns intentionally left NULL for now —
    // population is commented out pending a future privacy decision.
    // To enable: add job_title/company params here and to the INSERT
    // column list and placeholders below, and have the userscript pass
    // them in the request body the same way call_type/template are sent.
  ];
  const cols = 'created_at, call_type, model, template, stop_reason, input_tokens, output_tokens, max_tokens_requested, request_id, parse_ok, error_message';
  // Prompt-cache token counts go in two newer columns (README → Setting up
  // usage logging). A table created before they existed rejects them, so
  // fall back to the original columns rather than losing the log entry.
  try {
    await env.DB.prepare(
      `INSERT INTO runs (${cols}, cache_read_tokens, cache_write_tokens) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(...values, cacheReadTokens, cacheWriteTokens).run();
  } catch (e) {
    await env.DB.prepare(
      `INSERT INTO runs (${cols}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(...values).run();
  }
}

// Constant-time comparison so response timing doesn't leak the token.
function tokenMatches(given, expected) {
  if (typeof given !== 'string') { return false; }
  const enc = new TextEncoder();
  const a = enc.encode(given);
  const b = enc.encode(expected);
  if (a.byteLength !== b.byteLength) { return false; }
  return crypto.subtle.timingSafeEqual(a, b);
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, x-proxy-token',
  };
}

function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'content-type': 'application/json', ...corsHeaders() },
  });
}

