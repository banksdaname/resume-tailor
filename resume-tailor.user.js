// ==UserScript==
// @name         Résumé Tailor
// @namespace    banksdaname
// @version      1.13.2
// @updateURL    https://raw.githubusercontent.com/banksdaname/resume-tailor/main/resume-tailor.user.js
// @downloadURL  https://raw.githubusercontent.com/banksdaname/resume-tailor/main/resume-tailor.user.js
// @description  Tailor your résumé to any job posting. Styled PDF + ATS plain text, plus a matching cover letter.
// @author       Résumé Tailor contributors
// @match        *://*/*
// @exclude-match chrome-extension://*/*
// @exclude-match moz-extension://*/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @grant        GM_openInTab
// @require      https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  var SCRIPT_VERSION = '1.13.2';

  /* ============ LinkedIn paste helper — runs only on linkedin.com/in/* pages
     opened by the "Grab from LinkedIn" button (identified by #rt_grab).
     Shows a small corner panel with two textareas (About, Experience) for
     the user to paste content from the profile page. Auto-scraping the DOM
     turns out to not work reliably — LinkedIn's actively defending against
     it (queries return null for content that's visibly rendered). This
     honest guided flow is the reliable alternative. ============ */
  if (/linkedin\.com\/in\//i.test(location.href) && /#rt_grab/.test(location.hash)) {
    var buildPasteHelper = function() {
      var helper = document.createElement('div');
      helper.style.cssText = 'position:fixed;top:80px;right:20px;width:360px;max-height:85vh;overflow-y:auto;background:#fff;border:2px solid #3b4cca;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);z-index:99999999;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1c2230';

      var head = document.createElement('div');
      head.style.cssText = 'background:#3b4cca;color:#fff;padding:12px 15px;border-radius:10px 10px 0 0;display:flex;align-items:center;justify-content:space-between';
      var headTitle = document.createElement('div');
      headTitle.style.cssText = 'font-weight:700;font-size:14px';
      headTitle.textContent = '📄 Résumé Tailor — Grab from LinkedIn';
      var closeBtn = document.createElement('button');
      closeBtn.style.cssText = 'background:transparent;border:none;color:#fff;font-size:20px;cursor:pointer;padding:0;line-height:1';
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', function() { helper.remove(); });
      head.appendChild(headTitle); head.appendChild(closeBtn);

      var body = document.createElement('div');
      body.style.cssText = 'padding:14px 15px';

      var intro = document.createElement('div');
      intro.style.cssText = 'font-size:12.5px;color:#4a5060;margin-bottom:14px;line-height:1.45';
      intro.textContent = 'Copy your About and Experience sections from the profile below and paste them here. LinkedIn actively blocks automatic grabbing, so a quick copy/paste is the reliable path.';

      var mkLabel = function(text) {
        var l = document.createElement('label');
        l.style.cssText = 'display:block;font-size:12px;font-weight:600;margin:10px 0 5px;color:#1c2230';
        l.textContent = text;
        return l;
      };
      var mkTa = function(placeholder, rows) {
        var t = document.createElement('textarea');
        t.rows = rows;
        t.placeholder = placeholder;
        t.style.cssText = 'width:100%;padding:8px 10px;font-size:12.5px;border:1px solid #d0d4dc;border-radius:7px;font-family:inherit;box-sizing:border-box;resize:vertical';
        return t;
      };

      var aboutTa = mkTa('Paste your About section text here…', 4);
      var expTa = mkTa('Paste your entire Experience section here (all roles, one after another)…', 8);

      var msg = document.createElement('div');
      msg.style.cssText = 'font-size:12px;margin-top:10px;min-height:16px';

      var saveBtn = document.createElement('button');
      saveBtn.style.cssText = 'width:100%;margin-top:12px;padding:10px;background:#3b4cca;color:#fff;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer';
      saveBtn.textContent = 'Save to Résumé Tailor';
      saveBtn.addEventListener('click', function() {
        var aboutText = aboutTa.value.trim();
        var expText = expTa.value.trim();
        if (!aboutText && !expText) {
          msg.style.color = '#b23a3a';
          msg.textContent = 'Paste at least one section before saving.';
          return;
        }
        var liText = '';
        if (aboutText) { liText += '=== ABOUT ===\n' + aboutText + '\n\n'; }
        if (expText) { liText += '=== EXPERIENCE ===\n' + expText; }

        var KB = GM_getValue('rt_kb', null);
        if (typeof KB === 'string') { try { KB = JSON.parse(KB); } catch(e) { KB = {}; } }
        if (!KB || typeof KB !== 'object') { KB = {}; }
        KB.liText = liText.trim();
        KB.liGrabbedAt = Date.now();
        GM_setValue('rt_kb', JSON.stringify(KB));

        msg.style.color = '#1f7a34';
        msg.textContent = '✓ Saved. You can close this tab and continue in Résumé Tailor.';
        saveBtn.disabled = true;
        saveBtn.style.background = '#7d84a8';
        saveBtn.textContent = 'Saved ✓';
      });

      body.appendChild(intro);
      body.appendChild(mkLabel('About section'));
      body.appendChild(aboutTa);
      body.appendChild(mkLabel('Experience section'));
      body.appendChild(expTa);
      body.appendChild(saveBtn);
      body.appendChild(msg);

      helper.appendChild(head);
      helper.appendChild(body);
      return helper;
    };

    var mountHelper = function() {
      if (!document.body) { setTimeout(mountHelper, 200); return; }
      document.body.appendChild(buildPasteHelper());
    };

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      mountHelper();
    } else {
      document.addEventListener('DOMContentLoaded', mountHelper);
    }

    return; // ← early exit: don't build the normal panel on this tab
  }
  /* ============ end LinkedIn paste helper — normal panel below ============ */

  var CFG = {
    proxyUrl: GM_getValue('rt_proxyUrl', ''),
    // Shared secret the Worker checks, so only you can spend your API key.
    proxyToken: GM_getValue('rt_proxyToken', ''),
    model: GM_getValue('rt_model', 'claude-opus-5-5'),
    template: GM_getValue('rt_template', 'editorial'),
    // Effort controls how much the model thinks before answering. The API
    // default is 'high'; 'medium' is plenty for structured extraction like
    // this and costs meaningfully less. Stored per step so the two can
    // differ, with a link toggle to keep them in sync.
    effortAnalyze: GM_getValue('rt_effortAnalyze', 'medium'),
    effortAssemble: GM_getValue('rt_effortAssemble', 'medium'),
    effortLinked: GM_getValue('rt_effortLinked', true),
    // How Possible additions are shown: 'fill' (tap choices), 'ready'
    // (finished wording) or 'own' (edit box with a keyword check).
    suggStyle: GM_getValue('rt_suggStyle', 'fill'),
  };
  var KB = GM_getValue('rt_kb', null);
  if (typeof KB === 'string') { try { KB = JSON.parse(KB); } catch (e) { KB = null; } }
  var ANALYSIS = null, DECISIONS = null, LAST_RESUME = null, pdfText = '';
  // The posting text from the last Tailor run; the cover letter's Polish uses it.
  var LAST_JD = '';

  /* ============ model config ============
     The model list, prices, and effort options live in ONE place: the
     MODEL_CONFIG block in cloudflare-worker-proxy.js, served on GET. The
     script fetches it when the panel opens and caches it, so adding or
     re-pricing a model is a Worker redeploy — no script update needed.
     FALLBACK_CONFIG is only used until a fetch succeeds (fresh install, or a
     Worker older than 1.8.0 that doesn't serve the config yet); it's a
     deliberately short list, not a second copy to keep in sync. */
  var FALLBACK_CONFIG = {
    updated: null,
    defaultModel: 'claude-opus-5-5',
    models: [
      { id: 'claude-opus-5-5', name: 'Opus 5.5', note: 'recommended', rates: { input: 4, output: 20 }, efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { id: 'claude-sonnet-5', name: 'Sonnet 5', note: 'fast + budget', rates: { input: 2, output: 10 }, efforts: ['low', 'medium', 'high', 'xhigh', 'max'] }
    ],
    replaced: {},
    effortLevels: [{ id: 'low', label: 'Fast' }, { id: 'medium', label: 'Balanced' }, { id: 'high', label: 'Thorough' }]
  };
  // Where the active config came from: 'worker' (fresh this session),
  // 'cache' (last good fetch), or 'fallback'.
  var modelConfigSource = 'fallback';
  var MODEL_CONFIG = (function() {
    var cached = GM_getValue('rt_modelConfig', null);
    if (typeof cached === 'string') { try { cached = JSON.parse(cached); } catch (e) { cached = null; } }
    if (isValidModelConfig(cached)) { modelConfigSource = 'cache'; return cached; }
    return FALLBACK_CONFIG;
  })();
  function isValidModelConfig(c) {
    return !!(c && Array.isArray(c.models) && c.models.length && c.defaultModel && Array.isArray(c.effortLevels));
  }
  function findModel(id) {
    for (var i = 0; i < MODEL_CONFIG.models.length; i++) { if (MODEL_CONFIG.models[i].id === id) { return MODEL_CONFIG.models[i]; } }
    return null;
  }
  // A saved model that's no longer offered would leave the dropdown blank
  // and send a dead ID to the API. Move it to its listed replacement, or to
  // the default. Runs at startup and again whenever a new config arrives.
  // Skipped on the fallback list: it's intentionally short, so a saved model
  // missing from it isn't evidence the model is gone.
  function migrateSavedModel() {
    if (modelConfigSource === 'fallback' || findModel(CFG.model)) { return; }
    var repl = (MODEL_CONFIG.replaced || {})[CFG.model];
    var next = (repl && findModel(repl)) ? repl : MODEL_CONFIG.defaultModel;
    console.info('[Résumé Tailor] Model ' + CFG.model + ' is no longer offered; switched to ' + next + '.');
    CFG.model = next;
    GM_setValue('rt_model', CFG.model);
  }
  migrateSavedModel();

  var esc = function(s) { return (s == null ? '' : String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  // btoa() only handles Latin1 — this routes the string through UTF-8 bytes
  // first so accented characters (é, ·, etc.) survive the round trip.
  function b64EncodeUtf8(str) {
    var utf8 = unescape(encodeURIComponent(str));
    return btoa(utf8);
  }

  // Launcher-dot CSS stays in the light DOM — the dot itself lives outside
  // the shadow root so it can use position:fixed against the outer document.
  GM_addStyle(`
    #rt-launch{position:fixed!important;z-index:2147483646!important;width:34px;height:34px;border-radius:50%;background:#3b4cca;color:#fff;display:flex!important;align-items:center;justify-content:center;font:700 11px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);border:none;cursor:grab;opacity:.22;transition:opacity .18s ease;padding:0;touch-action:none}
    #rt-launch.rt-dragging{cursor:grabbing!important;opacity:1!important;transition:none!important}
    #rt-launch:hover{opacity:.45!important}
    #rt-launch.rt-solid{opacity:1!important}
    #rt-launch.rt-solid:hover{opacity:1!important}
    #rt-launch.rt-off{display:none!important}
    #rt-launch .rt-dotlabel{pointer-events:none}
    #rt-launch .rt-x:hover{background:#3b4cca!important}
    /* Shadow host is the light-DOM element that hosts our panel's shadow.
       It needs position:fixed so it can pin to the viewport edge. Everything
       *inside* the shadow (the actual panel UI) is isolated from host-page CSS. */
    #rt-shadow-host{position:fixed!important;top:0!important;right:0!important;z-index:2147483647!important;width:0;height:0;pointer-events:none}
    #rt-shadow-host.open{width:auto;height:auto;pointer-events:auto}
  `);

  // Panel CSS is injected as a <style> element inside the shadow root, where
  // host-page CSS cannot reach it. This is the fix for CSS collisions with
  // sites like Greenhouse, LinkedIn, etc. — no matter what rules the host page
  // has, they can't override styles inside a shadow tree.
  var PANEL_CSS = `
    #rt-root,#rt-root *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
    #rt-root{position:fixed;top:0;right:0;width:430px;max-width:96vw;height:100vh;background:#f4f5f8;color:#1c2230;box-shadow:-8px 0 30px rgba(0,0,0,.18);overflow-y:auto;line-height:1.45;display:none}
    #rt-root.open{display:block}
    #rt-root .rt-hd{position:sticky;top:0;background:#fff;border-bottom:1px solid #e6e8ee;padding:13px 16px;display:flex;align-items:center;gap:9px;z-index:2}
    #rt-root .rt-hd b{font-size:15px}
    /* Header + match-score strip pin together as one block. */
    #rt-root .rt-stick{position:sticky;top:0;z-index:2;box-shadow:0 2px 8px rgba(20,25,45,.07)}
    #rt-root .rt-stick .rt-hd{position:static}
    #rt-root .rt-match{background:#fff;border-bottom:1px solid #e6e8ee;padding:11px 16px 12px}
    #rt-root .rt-match .m-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
    #rt-root .rt-match .m-big{font-size:28px;font-weight:750;line-height:1;font-variant-numeric:tabular-nums}
    #rt-root .rt-match .m-est{font-size:11px;font-weight:600;color:#6b7280;margin-left:-3px;cursor:help}
    #rt-root .rt-match .m-verdict{font-size:13px;font-weight:650}
    #rt-root .rt-match .m-poss{margin-left:auto;font-size:12px;color:#6b7280;font-variant-numeric:tabular-nums}
    #rt-root .rt-match .m-bar{position:relative;height:14px;border-radius:99px;background:#eceef3;margin:9px 0 0}
    #rt-root .rt-match .m-possfill,#rt-root .rt-match .m-nowfill{position:absolute;left:0;top:0;bottom:0;border-radius:99px;transition:width .25s}
    #rt-root .rt-match .m-possfill{opacity:.28}
    #rt-root .rt-match .m-gain{position:absolute;top:0;bottom:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:9.5px;font-weight:700;line-height:1;overflow:hidden;white-space:nowrap;transition:width .25s}
    #rt-root .rt-match .m-tick{position:absolute;top:-3px;bottom:-3px;width:2px;background:#1c2230;border-radius:2px}
    #rt-root .rt-match .m-scale{position:relative;height:15px;margin-top:6px}
    #rt-root .rt-match .m-start{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap;font-size:10.5px;font-weight:650;color:#1c2230;font-variant-numeric:tabular-nums}
    #rt-root .rt-match .m-miss{margin-top:8px;font-size:12px;border-radius:8px;padding:7px 10px}
    #rt-root .rev-top{display:flex;align-items:flex-start;gap:8px;margin-bottom:6px}
    #rt-root .rev-top .lbl{margin-bottom:0;flex:1;min-width:0}
    #rt-root .gain-badge{flex-shrink:0;font-size:12px;font-weight:750;border-radius:7px;padding:1px 8px;min-width:36px;text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;cursor:help}
    #rt-root .gain-badge.plus{background:#e9f7ef;color:#15803d;border:1px solid #bfe6cd}
    #rt-root .gain-badge.must{background:#15803d;color:#fff;border:1px solid #15803d}
    #rt-root .gain-badge.lip{background:#fbeaf2;color:#b0306a;border:1px solid #f1c9dc}
    #rt-root .sty-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 4px}
    #rt-root .sty-row .sty-lbl{font-size:11.5px;font-weight:700;color:#374151}
    #rt-root .sty-row .seg{margin-top:0}
    #rt-root .sty-row .seg .chip{padding:5px 10px}
    #rt-root .sty-hint{font-size:11.5px;color:#374151;margin:0 0 10px}
    #rt-root .fill-prev{font-size:13px;line-height:1.55;margin:2px 0 8px;color:#1c2230}
    #rt-root .fill-prev .gap{border-bottom:1.5px dashed #b45309;color:#b45309;font-weight:600;padding:0 2px}
    #rt-root .fill-prev .got{font-weight:700;color:#15803d}
    #rt-root .blank-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 7px}
    #rt-root .blank-row .b-lbl{font-size:11.5px;font-weight:700;color:#374151}
    #rt-root .opt{font-size:12px;padding:4px 10px;border-radius:7px;border:1px solid #3b4cca;color:#3b4cca;background:#fff;cursor:pointer;user-select:none}
    #rt-root .opt.on{background:#3b4cca;color:#fff}
    #rt-root .blank-row .opt-other{width:auto;flex:1;min-width:120px;padding:4px 8px;font-size:12px}
    #rt-root .ready-txt{font-size:13px;line-height:1.55;margin:2px 0 4px;color:#1c2230}
    #rt-root .kw-line{font-size:11.5px;margin-top:6px;color:#374151}
    #rt-root .kw{display:inline-block;border-radius:6px;padding:1px 7px;margin:0 4px 3px 0;font-weight:600}
    #rt-root .kw.kept{background:#e9f7ef;color:#15803d}
    #rt-root .kw.lost{background:#fdecec;color:#b91c1c}
    #rt-root .skill .sk-gain{margin-left:6px;font-size:11px;font-weight:750;color:#15803d}
    #rt-root .skill.on .sk-gain{color:#c8f3d6}
    #rt-root .rt-x{margin-left:auto;border:none;background:#f0f1f4;border-radius:7px;width:28px;height:28px;cursor:pointer;font-size:16px}
    #rt-root .rt-body{padding:16px}
    #rt-root .card{background:#fff;border:1px solid #e6e8ee;border-radius:13px;padding:15px;margin-bottom:14px}
    #rt-root h2{font-size:14px;margin:0 0 4px;display:flex;align-items:center;gap:7px}
    #rt-root .desc{color:#6b7280;font-size:12.5px;margin:0 0 12px}
    #rt-root label{font-size:12px;font-weight:600;display:block;margin:0 0 5px}
    #rt-root textarea,#rt-root input[type=text],#rt-root select{width:100%;border:1px solid #e6e8ee;border-radius:8px;padding:9px 10px;font-size:13px;font-family:inherit;background:#fcfcfe;color:#1c2230;resize:vertical}
    #rt-root textarea:focus,#rt-root input:focus,#rt-root select:focus{outline:none;border-color:#3b4cca;box-shadow:0 0 0 3px #eef0fb}
    #rt-root .field{margin-bottom:12px}
    #rt-root .note{font-size:11.5px;color:#6b7280;margin:4px 0 0}
    #rt-root .filebtn{display:inline-block;padding:7px 12px;border:1px dashed #3b4cca;color:#3b4cca;border-radius:8px;font-size:12.5px;font-weight:600;cursor:pointer;background:#eef0fb}
    #rt-root .filebtn input{display:none}
    #rt-root .btn{border:none;border-radius:9px;padding:10px 16px;font-size:13.5px;font-weight:650;cursor:pointer;font-family:inherit}
    #rt-root .btn.primary{background:#3b4cca;color:#fff}
    #rt-root .btn.primary:disabled{opacity:.5}
    #rt-root .btn.ghost{background:#fff;border:1px solid #e6e8ee;color:#1c2230}
    #rt-root .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    #rt-root .pill{font-size:11px;padding:3px 8px;border-radius:99px;font-weight:600}
    #rt-root .pill.ok{background:#e9f7ef;color:#16a34a}
    #rt-root .pill.ok.primary{background:#eef0fb;color:#3b4cca;font-weight:700}
    #rt-root .pill.none{background:#f0f1f4;color:#9aa0ab}
    #rt-root .hidden{display:none!important}
    #rt-root .banner{display:flex;gap:9px;background:#fdf3e7;border:1px solid #f3dcbd;color:#b45309;border-radius:9px;padding:10px 12px;font-size:12px;margin-bottom:12px}
    #rt-root .rev{border:1px solid #e6e8ee;border-radius:10px;padding:11px;margin-bottom:10px;background:#fcfcfe}
    #rt-root .rev.is-skip{opacity:.55}
    #rt-root .lbl{font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:#6b7280;font-weight:700;margin-bottom:6px}
    #rt-root .orig{font-size:12px;color:#6b7280;margin:0 0 6px;padding-left:9px;border-left:2px solid #e6e8ee}
    #rt-root .why{font-size:11.5px;color:#6b7280;margin-top:7px;font-style:italic}
    #rt-root .seg{display:inline-flex;background:#f0f1f4;border-radius:9px;padding:3px;margin-top:8px;gap:2px}
    #rt-root .seg .chip{border:none;background:transparent;border-radius:6px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;color:#6b7280;transition:background .15s,color .15s;margin:0}
    #rt-root .seg .chip:hover{color:#1c2230}
    #rt-root .seg .chip.on-ok{background:#3b4cca;color:#fff;box-shadow:0 1px 2px rgba(59,76,202,.25)}
    #rt-root .seg .chip.on-skip{background:#fff;color:#6b7280;box-shadow:0 1px 2px rgba(0,0,0,.06)}
    #rt-root .seg .chip.dis{opacity:.35;cursor:not-allowed}
    #rt-root .seg .chip.dis:hover{color:#6b7280}
    #rt-root .chip{border:1px solid #e6e8ee;background:#fff;border-radius:7px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;margin-right:6px;margin-top:7px;display:inline-block}
    #rt-root .chip.on-ok{background:#e9f7ef;border-color:#bfe6cd;color:#16a34a}
    #rt-root .chip.on-skip{background:#f0f1f4;color:#9aa0ab}
    #rt-root .sec-title{font-size:12.5px;font-weight:700;margin:16px 0 8px}
    #rt-root .skill{font-size:12px;padding:5px 10px;border-radius:7px;border:1px solid #e6e8ee;background:#fff;cursor:pointer;display:inline-block;margin:0 6px 6px 0}
    #rt-root .skill.on{background:#3b4cca;color:#fff;border-color:#3b4cca}
    #rt-root .skill.add{border-style:dashed;border-color:#3b4cca;color:#3b4cca}
    #rt-root .skill.add.on{background:#3b4cca;color:#fff}
    #rt-root .err{background:#fdecec;border:1px solid #f6c9c9;color:#b91c1c;border-radius:8px;padding:9px 11px;font-size:12.5px;margin-top:9px}
    #rt-root .spin{width:14px;height:14px;border:2.5px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;display:inline-block;animation:rtsp .7s linear infinite;vertical-align:-2px;margin-right:6px}
    @keyframes rtsp{to{transform:rotate(360deg)}}
    #rt-root .primary-source-row{display:flex;align-items:center;gap:8px;margin:8px 0 4px;font-size:11.5px;color:#4a5060}
    #rt-root .primary-source-row input[type=radio]{margin:0;cursor:pointer}
    #rt-root .primary-source-row label{margin:0;font-size:11.5px;font-weight:500;cursor:pointer}
    #rt-root .primary-source-row.active label{color:#1c2230;font-weight:600}
    #rt-root #rt-preview iframe{display:block;width:100%;height:560px;border:none}
    #rt-root .tpl-preview-row{display:block;margin-top:10px}
    #rt-root .tpl-thumb{width:100%;aspect-ratio:850/1100;border:1px solid #e6e8ee;border-radius:6px;overflow:hidden;position:relative;background:#fff}
    #rt-root .tpl-thumb iframe{width:850px;height:1100px;border:none;transform-origin:top left;pointer-events:none}
    #rt-root .tpl-preview-row .note{margin-top:8px}
    /* Linked-pair effort control. The vertical bracket on the left plus a
       chain button in the middle borrows the "constrain proportions" idiom
       from design tools — solid bracket = the two rows move together,
       dashed = they're independent. */
    #rt-root .eff-pair{position:relative;padding-left:34px;margin-top:4px}
    #rt-root .eff-row{display:flex;align-items:center;gap:9px;margin:5px 0}
    #rt-root .eff-row .eff-label{font-size:11.5px;font-weight:600;color:#4a5060;width:42px;flex-shrink:0}
    #rt-root .eff-bracket{position:absolute;left:12px;top:12px;bottom:12px;width:10px;border:2px solid #3b4cca;border-right:none;border-radius:5px 0 0 5px;transition:border-color .15s}
    #rt-root .eff-pair.unlinked .eff-bracket{border-style:dashed;border-color:#c9cdd6}
    #rt-root .eff-link{position:absolute;left:1px;top:50%;transform:translateY(-50%);width:23px;height:23px;border-radius:50%;border:1.5px solid #3b4cca;background:#eef0fb;color:#3b4cca;font-size:11px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;z-index:1;transition:all .15s}
    #rt-root .eff-link:hover{background:#3b4cca;color:#fff}
    #rt-root .eff-pair.unlinked .eff-link{border-color:#c9cdd6;background:#fff;color:#9aa0ab;border-style:dashed}
    #rt-root .eff-pair.unlinked .eff-link:hover{border-color:#3b4cca;color:#3b4cca;background:#eef0fb}
    #rt-root #rt-ats{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;background:#fff}
    /* Cover letter: a second panel that slides in over the Tailor panel,
       same width and position. The Tailor panel underneath keeps its state. */
    #rt-root .rt-cl{position:fixed;top:0;right:0;width:430px;max-width:96vw;height:100vh;background:#f4f5f8;overflow-y:auto;z-index:5;transform:translateX(100%);visibility:hidden;transition:transform .25s ease,visibility 0s linear .25s;box-shadow:-8px 0 30px rgba(0,0,0,.18)}
    #rt-root .rt-cl.open{transform:none;visibility:visible;transition:transform .25s ease,visibility 0s}
    #rt-root .rt-cl .rt-hd{position:sticky;top:0}
    #rt-root .cl-back{border:1px solid #e6e8ee;background:#fff;border-radius:8px;padding:6px 10px;font-size:12.5px;font-weight:650;color:#3b4cca;cursor:pointer;font-family:inherit}
    #rt-root .cl-strip{position:sticky;top:55px;z-index:1;background:#fff;border-bottom:1px solid #e6e8ee;padding:8px 16px;font-size:12.5px;color:#1c2230;font-weight:600}
    #rt-root .cl-strip .cl-aim{color:#6b7280;font-weight:500}
    #rt-root .cl-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    #rt-root .cl-grid .wide{grid-column:1 / -1}
    #rt-root .cl-grid input{padding:7px 9px;font-size:12.5px}
    #rt-root .cl-pend{font-size:11.5px;color:#b45309;font-weight:600;margin:4px 0 0}
    #rt-root .cl-sig{display:block;width:100%;aspect-ratio:400/120;background:#fff;border:1px dashed #9aa0ab;border-radius:8px;touch-action:none;cursor:crosshair}
    #rt-root .cl-check{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;margin:0}
    #rt-root .cl-check input{margin:0}
    /* Two/three-way view toggles (PDF/ATS, Edit/PDF/Text, Draw/Type): show which is on. */
    #rt-root .seg>button{border:none;background:transparent;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;color:#6b7280;font-family:inherit}
    #rt-root .seg>button:hover{color:#1c2230}
    #rt-root .seg>button.on{background:#3b4cca;color:#fff;box-shadow:0 1px 2px rgba(59,76,202,.25)}
    #rt-root .cl-font{display:inline-flex;flex-direction:column;align-items:flex-start;gap:2px;padding:6px 12px;border:1px solid #e6e8ee;border-radius:8px;background:#fff;cursor:pointer;margin:8px 6px 0 0;font-family:inherit}
    #rt-root .cl-font .cf-name{color:#1d3c9e;line-height:1.25;white-space:nowrap}
    #rt-root .cl-font .cf-lbl{font-size:10.5px;font-weight:600;color:#6b7280;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    #rt-root .cl-font.on{border-color:#3b4cca;box-shadow:0 0 0 3px #eef0fb}
    #rt-root .cl-page{position:relative;width:100%;aspect-ratio:816/1056;overflow:hidden;border:1px solid #e6e8ee;border-radius:6px;background:#fff}
    #rt-root .cl-page iframe{display:block;width:816px;height:1056px;border:none;transform-origin:top left}
    #rt-root #rt-clText{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;background:#fff}
  `;

  /* ============ DOM — createElement only, no innerHTML, bypasses LinkedIn TrustedHTML ============ */
  function mk(tag, props) {
    var e = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function(k) {
        if (k === 'cls') { e.className = props[k]; }
        else if (k === 'txt') { e.textContent = props[k]; }
        else if (k === 'id') { e.id = props[k]; }
        else { e.setAttribute(k, props[k]); }
      });
    }
    return e;
  }
  function ap(parent) {
    var args = Array.prototype.slice.call(arguments, 1);
    args.forEach(function(c) { if (c) { parent.appendChild(c); } });
    return parent;
  }
  function mkBtn(cls, id, txt) { return ap(mk('button', { cls: 'btn ' + cls, id: id }), document.createTextNode(txt)); }
  function mkCard() { var d = mk('div', { cls: 'card' }); Array.prototype.slice.call(arguments).forEach(function(c) { if(c) d.appendChild(c); }); return d; }
  function mkField(labelTxt) {
    var d = mk('div', { cls: 'field' });
    var l = mk('label'); l.textContent = labelTxt; d.appendChild(l);
    Array.prototype.slice.call(arguments, 1).forEach(function(c) { if(c) d.appendChild(c); });
    return d;
  }
  // Field variant with an inline "Primary" radio next to the label, for
  // sources the user can designate as primary in the tailor step. The
  // radio's `value` is the source key (pdf, gdoc, li); grouping via `name`
  // makes them mutually exclusive across the three source fields.
  function mkFieldWithRadio(labelTxt, sourceKey) {
    var d = mk('div', { cls: 'field' });
    var labelRow = mk('div'); labelRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
    var l = mk('label'); l.textContent = labelTxt; l.style.margin = '0';
    var radioWrap = mk('label'); radioWrap.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:#6b7280;font-weight:normal;cursor:pointer;white-space:nowrap;margin:0';
    var radio = mk('input', { type: 'radio', id: 'rt-primary-' + sourceKey });
    radio.name = 'rt-primary'; radio.value = sourceKey;
    radio.style.cssText = 'margin:0;cursor:pointer';
    radioWrap.appendChild(radio);
    radioWrap.appendChild(document.createTextNode('Primary'));
    labelRow.appendChild(l);
    labelRow.appendChild(radioWrap);
    d.appendChild(labelRow);
    Array.prototype.slice.call(arguments, 2).forEach(function(c) { if(c) d.appendChild(c); });
    return d;
  }
  function mkNote(id) { return mk('span', { cls: 'note', id: id }); }
  function mkRow() { var d = mk('div', { cls: 'row' }); Array.prototype.slice.call(arguments).forEach(function(c) { if(c) d.appendChild(c); }); return d; }
  function mkInp(type, id, placeholder) { return mk('input', { type: type, id: id, placeholder: placeholder }); }
  function mkTa(id, rows, placeholder) { return mk('textarea', { id: id, rows: rows, placeholder: placeholder }); }

  var launch = mk('button', { id: 'rt-launch' });
  launch.title = 'R\u00E9sum\u00E9 Tailor';
  // Critical base styles applied INLINE so the dot survives even if our
  // GM_addStyle stylesheet is wiped from <head> by a hostile page re-render
  // (observed on Greenhouse: pill flashes then "vanishes" while the element
  // itself is still in the DOM — the stylesheet was the casualty, not the
  // node). The stylesheet still layers state-dependent styles (hover,
  // solid, dragging, the X button) on top; these inline rules only cover
  // what's existence-critical: fixed positioning, size, shape, visibility.
  launch.style.cssText = 'position:fixed;z-index:2147483646;width:34px;height:34px;border-radius:50%;background:#3b4cca;color:#fff;display:flex;align-items:center;justify-content:center;font:700 11px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);border:none;cursor:grab;opacity:.22;transition:opacity .18s ease;padding:0;touch-action:none';
  var dotLabel = mk('span', { cls: 'rt-dotlabel' }); dotLabel.textContent = 'RT';
  dotLabel.style.cssText = 'pointer-events:none';
  var hbtn = mk('span', { cls: 'rt-x' }); hbtn.title = 'Fade'; hbtn.textContent = '\u00D7';
  // The X is fully inline-styled and toggled from JS (see setSolid), not
  // from the stylesheet's ".rt-solid .rt-x{display:flex}" rule — on pages
  // that wipe our stylesheet (Greenhouse), that rule vanishes and the ×
  // would otherwise render as plain text inside the pill ("RT×").
  hbtn.style.cssText = 'display:none;position:absolute;top:-6px;right:-6px;width:17px;height:17px;border-radius:50%;background:#1c2230;color:#fff;border:1.5px solid #f4f5f8;font-size:11px;line-height:1;align-items:center;justify-content:center;cursor:pointer;padding:0';
  ap(launch, dotLabel, hbtn);
  document.documentElement.appendChild(launch);

  var root = mk('div', { id: 'rt-root' });

  // Header
  var hdLogo = mk('div'); hdLogo.style.cssText = 'width:24px;height:24px;border-radius:6px;background:#3b4cca;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0'; hdLogo.textContent = 'R';
  var hdInner = mk('div'); hdInner.style.cssText = 'display:flex;flex-direction:column;gap:1px';
  var hdTitle = mk('b'); hdTitle.textContent = 'R\u00E9sum\u00E9 Tailor';
  var hdVer = mk('span'); hdVer.style.cssText = 'font-size:10px;color:#9aa0ab;font-weight:400'; hdVer.textContent = 'v' + SCRIPT_VERSION;
  // Shown by checkForUpdate() when a newer release is on GitHub.
  var hdUpd = mk('a', { id: 'rt-hdUpd' }); hdUpd.href = '#';
  hdUpd.style.cssText = 'display:none;font-size:10px;font-weight:600;color:#8a5a00;background:#fff4d6;border:1px solid #f0d58a;border-radius:9px;padding:1px 7px;line-height:1.35;text-decoration:none;cursor:pointer';
  var hdVerRow = mk('div'); hdVerRow.style.cssText = 'display:flex;align-items:center;gap:6px';
  hdVerRow.appendChild(hdVer); hdVerRow.appendChild(hdUpd);
  // Fallback hint shown after the badge is clicked, for managers that don't
  // pick up .user.js links (the new tab then shows the script's source).
  var hdUpdNote = mk('div', { id: 'rt-hdUpdNote' });
  hdUpdNote.style.cssText = 'display:none;font-size:11px;font-weight:500;line-height:1.4;color:#b42318;max-width:240px;margin-top:3px';
  hdInner.appendChild(hdTitle); hdInner.appendChild(hdVerRow); hdInner.appendChild(hdUpdNote);
  var hdCost = mk('span', { id: 'rt-hdCost' }); hdCost.style.cssText = 'margin-left:8px;font-size:10.5px;color:#9aa0ab;white-space:nowrap';
  var closeBtn = mk('button', { cls: 'rt-x', id: 'rt-close' }); closeBtn.textContent = '\u00D7';
  var hd = ap(mk('div', { cls: 'rt-hd' }), hdLogo, hdInner, hdCost, closeBtn);

  // Settings card
  var proxyInp = mkInp('text', 'rt-proxy', 'https://name.account.workers.dev');
  var proxyTokInp = mkInp('password', 'rt-proxyToken', 'Same value as the Worker’s PROXY_TOKEN secret');
  proxyTokInp.autocomplete = 'off';
  var modelSel = mk('select', { id: 'rt-model' });
  var templateSel = mk('select', { id: 'rt-template' });
  // ---- Effort: two linked segmented controls ----
  // Chips are filled in by buildEffortChips() from the model config, since
  // the offered levels can change when a new config arrives.
  function mkEffortRow(stepKey, labelTxt) {
    var row = mk('div', { cls: 'eff-row' });
    var lbl = mk('span', { cls: 'eff-label' }); lbl.textContent = labelTxt;
    var seg = mk('div', { cls: 'seg' });
    seg.dataset.effSeg = stepKey;
    row.appendChild(lbl); row.appendChild(seg);
    return row;
  }
  var effLinkBtn = mk('button', { cls: 'eff-link', id: 'rt-effLink' });
  effLinkBtn.textContent = '\uD83D\uDD17';
  effLinkBtn.title = 'Use the same effort for both steps';
  var effPair = ap(mk('div', { cls: 'eff-pair', id: 'rt-effPair' }),
    mk('div', { cls: 'eff-bracket' }),
    effLinkBtn,
    mkEffortRow('analyze', 'Tailor'),
    mkEffortRow('assemble', 'Build')
  );
  var effNote = mkNote('rt-effNote');

  var templateThumb = mk('div', { cls: 'tpl-thumb', id: 'rt-templateThumb' });
  var templateBlurb = mk('p', { cls: 'note', id: 'rt-templateBlurb' });
  var templatePreviewRow = ap(mk('div', { cls: 'tpl-preview-row' }), templateThumb, templateBlurb);
  var cfgCard = mkCard(
    ap(mk('h2'), document.createTextNode('\u2699\uFE0F Settings')),
    ap(mk('p', { cls: 'desc' }), document.createTextNode('One-time setup. Your API key stays in your Cloudflare Worker.')),
    mkField('Proxy URL', proxyInp),
    mkField('Proxy token', proxyTokInp),
    mkField('Model', modelSel, mkNote('rt-modelNote')),
    mkField('Effort', effPair, effNote),
    mkField('PDF style', templateSel, templatePreviewRow),
    mkBtn('primary', 'rt-saveCfg', 'Save settings'),
    mkNote('rt-cfgMsg')
  );

  // KB card
  var kbStatus = mk('span', { cls: 'pill none', id: 'rt-kbStatus' }); kbStatus.textContent = 'Not set up';
  var kbH2 = mk('h2'); kbH2.appendChild(document.createTextNode('\uD83D\uDCDA Knowledge base ')); kbH2.appendChild(kbStatus);
  var pdfFileInp = mk('input', { type: 'file', id: 'rt-pdf', accept: 'application/pdf' });
  var pdfFileLbl = ap(mk('label', { cls: 'filebtn' }), document.createTextNode('Choose PDF'), pdfFileInp);
  var pdfState = mkNote('rt-pdfState'); pdfState.textContent = 'No file yet';
  var liGrabBtn = mkBtn('ghost', 'rt-liGrab', '\uD83D\uDD17 Grab from LinkedIn');
  liGrabBtn.style.cssText = 'padding:7px 12px;font-size:12.5px;width:100%';
  var liGrabNote = mkNote('rt-liGrabNote');
  liGrabNote.textContent = 'Opens your LinkedIn profile in a new tab with a helper panel \u2014 paste your About and Experience sections, then click Save.';
  var kbForm = ap(mk('div', { id: 'rt-kbForm' }),
    mkFieldWithRadio('1 \u00B7 R\u00E9sum\u00E9 PDF', 'pdf', pdfFileLbl, pdfState),
    mkFieldWithRadio('2 \u00B7 Paste from your Google Doc (no length limit)', 'gdoc', mkTa('rt-gdoc', '10', 'Paste your full r\u00E9sum\u00E9 text here\u2026')),
    mkFieldWithRadio('3 \u00B7 LinkedIn', 'li', liGrabBtn, liGrabNote),
    mkField('4 \u00B7 Your original Profile/Summary statement (used as-is, lightly tuned per job)', mkTa('rt-summary', '3', 'Paste the short profile/summary you actually want on the r\u00E9sum\u00E9 \u2014 not your LinkedIn About section.')),
    mkBtn('primary', 'rt-saveKb', 'Save knowledge base'),
    mkNote('rt-kbMsg')
  );
  var p1 = mk('span', { cls: 'pill none', id: 'rt-p1' }); p1.textContent = 'PDF';
  var p2 = mk('span', { cls: 'pill none', id: 'rt-p2' }); p2.textContent = 'Doc';
  var p3 = mk('span', { cls: 'pill none', id: 'rt-p3' }); p3.textContent = 'LinkedIn';
  var p4 = mk('span', { cls: 'pill none', id: 'rt-p4' }); p4.textContent = 'Summary';
  var editKbBtn = mkBtn('ghost', 'rt-editKb', 'Edit'); editKbBtn.style.cssText = 'margin-left:auto;padding:6px 11px;font-size:12px';
  var kbSummary = ap(mk('div', { cls: 'hidden', id: 'rt-kbSummary' }), mkRow(p1, p2, p3, p4, editKbBtn));
  var kbCard = mkCard(kbH2, ap(mk('p', { cls: 'desc' }), document.createTextNode('Add your background once \u2014 saved locally in this browser.')), kbForm, kbSummary);

  // JD card
  // Tall by default so a grabbed posting can be read and edited without resizing.
  var jdTa = mkTa('rt-jd', '6', 'Paste the job description\u2026'); jdTa.style.height = '50vh';
  var grabBtn = mkBtn('ghost', 'rt-grab', 'Grab from this page'); grabBtn.style.cssText = 'padding:7px 12px;font-size:12.5px';
  var analyzeBtn = mkBtn('primary', 'rt-analyze', 'Tailor my r\u00E9sum\u00E9');
  // Stop button sits beside the primary action and is only shown while a
  // request is in flight. Kept as a separate control rather than morphing
  // the primary button, so the running state and the cancel action never
  // share one element (the same reasoning as the segmented review buttons).
  var analyzeStopBtn = mkBtn('ghost', 'rt-analyzeStop', 'Stop');
  analyzeStopBtn.classList.add('hidden');
  var jdCard = mkCard(
    ap(mk('h2'), document.createTextNode('\uD83C\uDFAF Step 1 \u00B7 Job description')),
    ap(mk('p', { cls: 'desc' }), document.createTextNode('Grab it off this page, or paste it in.')),
    mkRow(grabBtn),
    jdTa,
    ap(mk('div', { cls: 'row' }), analyzeBtn, analyzeStopBtn),
    mk('div', { id: 'rt-analyzeErr' })
  );

  var assembleStopBtn = mkBtn('ghost', 'rt-assembleStop', 'Stop');
  assembleStopBtn.classList.add('hidden');

  // Review card
  var bannerDiv = mk('div', { cls: 'banner' });
  bannerDiv.textContent = '\uD83D\uDEE1\uFE0F ';
  var bannerInner = mk('div');
  var bannerB = mk('b'); bannerB.textContent = 'Grounded by design.';
  bannerInner.appendChild(bannerB);
  bannerInner.appendChild(document.createTextNode(' Rewrites stay based on your real material \u2014 nothing is invented. Any new bullet only appears as a "did you do this?" prompt for you to confirm.'));
  bannerDiv.appendChild(bannerInner);
  var reviewCard = ap(mk('div', { cls: 'card hidden', id: 'rt-reviewCard' }),
    ap(mk('h2'), document.createTextNode('\u2705 Step 2 \u00B7 Review')),
    bannerDiv,
    mk('div', { id: 'rt-skillSec' }),
    mk('div', { id: 'rt-titleSec' }),
    mk('div', { id: 'rt-bulletSec' }),
    mk('div', { id: 'rt-newSec' }),
    ap(mk('div', { cls: 'row' }), mkBtn('primary', 'rt-assemble', 'Build my r\u00E9sum\u00E9 \u2192'), assembleStopBtn),
    mk('div', { id: 'rt-assembleErr' }),
    ap(mk('div', { cls: 'row' }), mkBtn('ghost', 'rt-clOpen', '\u2709\uFE0F Write a cover letter \u2192')),
    ap(mk('p', { cls: 'note' }), document.createTextNode('Built from this Tailor run, so nothing extra is spent unless you tap Polish.'))
  );

  // Output card
  var viewPdfBtn = mk('button', { id: 'rt-viewPdf', cls: 'on' }); viewPdfBtn.textContent = 'PDF preview';
  var viewAtsBtn = mk('button', { id: 'rt-viewAts' }); viewAtsBtn.textContent = 'ATS \u00B7 copy';
  var segDiv = ap(mk('div', { cls: 'seg' }), viewPdfBtn, viewAtsBtn);
  var exportBtn = mkBtn('primary', 'rt-export', 'Export PDF'); exportBtn.style.marginLeft = 'auto';
  var copyHtmlBtn = mkBtn('ghost', 'rt-copyHtml', 'Copy HTML');
  var copyBtn = mkBtn('primary hidden', 'rt-copy', 'Copy text');
  var atsArea = mkTa('rt-ats', '20', ''); atsArea.readOnly = true; atsArea.classList.add('hidden');
  var outputCard = ap(mk('div', { cls: 'card hidden', id: 'rt-outputCard' }),
    ap(mk('h2'), document.createTextNode('\uD83D\uDCC4 Step 3 \u00B7 Output')),
    mk('p', { cls: 'desc', id: 'rt-outputDesc' }),
    mkRow(segDiv, exportBtn, copyHtmlBtn, copyBtn),
    mk('div', { id: 'rt-driftWarn' }),
    mk('div', { id: 'rt-preview' }),
    atsArea,
    mk('p', { cls: 'note', id: 'rt-copyMsg' })
  );

  var rtBody = ap(mk('div', { cls: 'rt-body' }), cfgCard, kbCard, jdCard, reviewCard, outputCard);
  // Match-score strip. Hidden until a Tailor run returns score data; filled
  // in by renderMatch(). Pinned together with the header.
  var matchStrip = mk('div', { cls: 'rt-match hidden', id: 'rt-match' });
  (function() {
    var est = mk('span', { cls: 'm-est' }); est.textContent = 'est';
    est.title = 'An estimate of how much of what this posting asks for already shows on your r\u00E9sum\u00E9. Must-haves count double. It comes from one reading of the posting, so it can shift a few points between runs. It is not a prediction of whether you will hear back.';
    ap(matchStrip,
      ap(mk('div', { cls: 'm-row' }), mk('span', { cls: 'm-big', id: 'rt-mBig' }), est, mk('span', { cls: 'm-verdict', id: 'rt-mVerdict' }), mk('span', { cls: 'm-poss', id: 'rt-mPoss' })),
      ap(mk('div', { cls: 'm-bar' }), mk('div', { cls: 'm-possfill', id: 'rt-mPossFill' }), mk('div', { cls: 'm-nowfill', id: 'rt-mNowFill' }), mk('div', { cls: 'm-gain', id: 'rt-mGain' }), mk('div', { cls: 'm-tick', id: 'rt-mTick' })),
      ap(mk('div', { cls: 'm-scale' }), mk('span', { cls: 'm-start', id: 'rt-mStart' })),
      mk('div', { cls: 'm-miss', id: 'rt-mMiss' })
    );
  })();
  var hdStick = ap(mk('div', { cls: 'rt-stick', id: 'rt-stick' }), hd, matchStrip);
  ap(root, hdStick, rtBody);

  // Adds CSS to a shadow root (or the document). A constructed stylesheet
  // is built through the CSS object model, which a page's style-src CSP
  // doesn't govern, so it applies even where the page only allows <style>
  // tags carrying its own nonce (MyGreenhouse). Older browsers get a
  // <style> tag instead.
  function adoptCss(target, css) {
    try {
      if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in target) {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        target.adoptedStyleSheets = target.adoptedStyleSheets.concat([sheet]);
        return;
      }
    } catch (e) {}
    var st = document.createElement('style');
    st.textContent = css;
    (target === document ? (document.head || document.documentElement) : target).appendChild(st);
  }

  // Keeps our clicks, focus, keys and scrolling to ourselves. Pop-ups such
  // as a job description in a Radix dialog (MyGreenhouse) close or pull
  // focus back when they see a press or focus outside themselves, via
  // listeners on document. Our own handlers sit on or inside `el` and have
  // already run when the event bubbles up to it, so stopping it there
  // hides it from the page without changing anything for the panel.
  var ISOLATED_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu',
    'touchstart', 'touchend', 'touchmove', 'wheel', 'focusin', 'focusout', 'keydown', 'keyup', 'keypress'];
  var isolatedEls = [];
  function isolateEvents(el) {
    isolatedEls.push(el);
    ISOLATED_EVENTS.forEach(function(type) {
      el.addEventListener(type, function(e) { e.stopPropagation(); });
    });
  }
  function isOurs(node) {
    for (var i = 0; i < isolatedEls.length; i++) {
      if (node && (node === isolatedEls[i] || isolatedEls[i].contains(node))) { return true; }
    }
    return false;
  }
  // Focus moving from the page into the panel also fires focusout on the
  // page element it leaves, and a dialog's focus trap answers that by
  // pulling focus back. That event never passes through our elements, so
  // it's caught here first: this capture listener is added before any
  // dialog mounts and so runs ahead of the dialog's own.
  window.addEventListener('focusout', function(e) {
    if (isOurs(e.relatedTarget) && !isOurs(e.target)) { e.stopImmediatePropagation(); }
  }, true);

  // Shadow DOM setup: create a host in the light DOM, attach an open shadow
  // root, and put both our CSS and our panel inside it. This isolates our
  // styles from the host page's CSS completely — no matter what rules
  // Greenhouse/LinkedIn/etc. define, they can't reach into a shadow tree.
  // The host itself is intentionally sized 0x0 when closed; the panel's
  // own position:fixed inside the shadow handles its actual dimensions.
  var shadowHost = mk('div', { id: 'rt-shadow-host' });
  // Critical host styles go inline: pages with a nonce-only style-src CSP
  // (MyGreenhouse) can block the GM_addStyle sheet that also carries them.
  shadowHost.style.cssText = 'position:fixed;top:0;right:0;z-index:2147483647;width:0;height:0;pointer-events:none';
  document.documentElement.appendChild(shadowHost);
  var shadow = shadowHost.attachShadow({ mode: 'open' });
  adoptCss(shadow, PANEL_CSS);
  shadow.appendChild(root);
  isolateEvents(shadowHost);
  isolateEvents(launch);

  function rt$(id) { return root.querySelector('#' + id); }
  var sel = rt$('rt-model');
  // (Re)builds the model dropdown from MODEL_CONFIG. A saved model the list
  // doesn't include (possible only on the short fallback list) gets its own
  // option so the selector never shows blank.
  function buildModelOptions() {
    clearEl(sel);
    var list = MODEL_CONFIG.models.slice();
    if (!findModel(CFG.model)) { list.push({ id: CFG.model, name: CFG.model, note: 'saved choice' }); }
    list.forEach(function(m) {
      var o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.name + (m.note ? ' — ' + m.note : '');
      sel.appendChild(o);
    });
    sel.value = CFG.model;
  }
  function renderModelNote() {
    var el = rt$('rt-modelNote');
    if (!el) { return; }
    if (modelConfigSource === 'fallback') {
      el.textContent = !CFG.proxyUrl
        ? 'Showing a starter list. Save your Proxy URL to load the full, current model list.'
        : 'Using the built-in short list. Redeploy your Worker from the latest release to get the full, current model list.';
    } else {
      el.textContent = 'Model list from your Worker' + (MODEL_CONFIG.updated ? ' (updated ' + MODEL_CONFIG.updated + ')' : '') + '.';
    }
  }
  // Fetches the current config from the Worker (GET). Fails quietly: an old
  // Worker answers 405, and the cached or fallback list keeps working.
  function refreshModelConfig() {
    if (!CFG.proxyUrl) { return Promise.resolve(false); }
    var url = CFG.proxyUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(url)) { url = 'https://' + url; }
    return fetch(url, { method: 'GET' }).then(function(res) {
      return res.ok ? res.json() : null;
    }).then(function(cfg) {
      if (!isValidModelConfig(cfg)) { return false; }
      MODEL_CONFIG = cfg;
      modelConfigSource = 'worker';
      GM_setValue('rt_modelConfig', JSON.stringify(cfg));
      migrateSavedModel();
      buildModelOptions();
      buildEffortChips();
      renderEffort();
      renderModelNote();
      return true;
    }).catch(function() { return false; });
  }

  /* ============ update check ============
     Userscript managers only poll @updateURL on their own schedule (about
     once a day by default), so the panel compares SCRIPT_VERSION with the
     published @version and offers an update badge. Opening the .user.js URL
     is the standard install/update route: Tampermonkey, Violentmonkey and
     most other managers show their own confirm screen for it. A userscript
     can't install itself, so that confirm is the one manual step. Managers
     that don't pick up the link get a fallback hint. Checks at most every
     30 minutes, fails quietly. */
  var UPDATE_URL = (typeof GM_info !== 'undefined' && GM_info.script && (GM_info.script.updateURL || GM_info.script.downloadURL)) ||
    'https://raw.githubusercontent.com/banksdaname/resume-tailor/main/resume-tailor.user.js';
  var UPDATE_CHECK_MS = 30 * 60 * 1000;
  // Name of the running manager ("Tampermonkey", "Violentmonkey", …) or ''.
  function managerName() {
    try { return (typeof GM_info !== 'undefined' && GM_info.scriptHandler) ? String(GM_info.scriptHandler) : ''; } catch (e) { return ''; }
  }
  function isNewerVersion(a, b) {
    var x = String(a).split('.'), y = String(b).split('.');
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) { return d > 0; }
    }
    return false;
  }
  function renderUpdateLink(latest) {
    // Once clicked, keep the "refresh" state until the page reloads.
    if (hdUpd.dataset.state === 'reload') { return; }
    if (!latest || !isNewerVersion(latest, SCRIPT_VERSION)) { hdUpd.style.display = 'none'; return; }
    var mgr = managerName();
    hdUpd.textContent = 'Update available (v' + latest + ') \u2014 click to install';
    hdUpd.title = 'Opens ' + (mgr ? mgr + '\u2019s' : 'your userscript manager\u2019s') + ' update screen. Confirm the update there, then refresh this page.';
    hdUpd.dataset.state = 'update';
    hdUpd.style.display = 'inline-block';
  }
  hdUpd.addEventListener('click', function(e) {
    e.preventDefault();
    // Second click, after confirming in the manager: reload to run the new version.
    if (hdUpd.dataset.state === 'reload') { location.reload(); return; }
    if (typeof GM_openInTab === 'function') { GM_openInTab(UPDATE_URL, { active: true, insert: true }); }
    else { window.open(UPDATE_URL, '_blank', 'noopener'); }
    var mgr = managerName();
    hdUpd.textContent = 'Refresh this page to finish updating';
    hdUpd.title = 'The new version runs after this page reloads. Click to refresh now.';
    hdUpd.dataset.state = 'reload';
    hdUpdNote.textContent = 'Didn\u2019t get an update screen? If the new tab only showed code, open ' + (mgr || 'your userscript manager') + ' and choose \u201cCheck for updates.\u201d';
    hdUpdNote.style.display = 'block';
  });
  function checkForUpdate() {
    var saved = null;
    try { saved = JSON.parse(GM_getValue('rt_updateCheck', 'null')); } catch (e) {}
    if (saved) { renderUpdateLink(saved.latest); }
    if (saved && Date.now() - saved.at < UPDATE_CHECK_MS) { return; }
    // Cache-busting query: raw.githubusercontent.com caches files for 5 minutes.
    fetch(UPDATE_URL + '?t=' + Date.now(), { cache: 'no-store' }).then(function(res) {
      return res.ok ? res.text() : '';
    }).then(function(text) {
      var m = /^\/\/\s*@version\s+(\S+)/m.exec(text);
      if (!m) { return; }
      GM_setValue('rt_updateCheck', JSON.stringify({ at: Date.now(), latest: m[1] }));
      renderUpdateLink(m[1]);
    }).catch(function() {});
  }

  /* ============ pill state machine ============
     State A (faded): low-opacity dot, only "RT" visible, no X shown.
     State B (solid): full-opacity dot with an X in its corner.
       - click the dot itself -> opens the panel.
       - click the X -> fades back to State A.
       - drag the dot anywhere -> repositions it; release leaves it exactly
         where dropped (no edge-snap), and the position persists across
         page loads via GM_setValue.
     Closing the panel (its own × in the header) returns to State B,
     never all the way back to State A — only the dot's own X does that. */
  function reattach() {
    try {
      if (!document.documentElement.contains(launch)) { document.documentElement.appendChild(launch); }
      if (!document.documentElement.contains(shadowHost)) { document.documentElement.appendChild(shadowHost); }
    } catch (e) {
      // Never let a transient DOM error (e.g. a hostile page's own React
      // hydration recovery touching the document at an awkward moment)
      // silently kill the whole recovery loop — setInterval does not
      // auto-retry a callback that throws, so without this the panel could
      // vanish forever from a single one-off error.
      console.warn('[Résumé Tailor] reattach() failed, will retry:', e);
    }
  }
  function setSolid(isSolid) {
    if (isSolid) { launch.classList.add('rt-solid'); } else { launch.classList.remove('rt-solid'); }
    // State visuals applied inline so they survive stylesheet wipes on
    // hostile pages (Greenhouse): opacity for the solid/faded look, and
    // the ×'s visibility, which used to depend on a ".rt-solid .rt-x" rule.
    launch.style.opacity = isSolid ? '1' : '.22';
    hbtn.style.display = isSolid ? 'flex' : 'none';
    GM_setValue('rt_pillSolid', isSolid);
  }
  // The dot hides while the panel is open (it would otherwise float on top
  // of the page next to an already-open panel, serving no purpose) and comes
  // back on close. Uses inline display, kept separate from the opacity/X
  // state that setSolid manages, so the two never fight — and so it survives
  // stylesheet wipes like the rest of the launcher's styling.
  function openPanel() { reattach(); setSolid(true); launch.style.display = 'none'; root.classList.add('open'); shadowHost.classList.add('open'); shadowHost.style.width = 'auto'; shadowHost.style.height = 'auto'; shadowHost.style.pointerEvents = 'auto'; try { hydrate(); } catch(e) { console.error('[Résumé Tailor]', e); } checkForUpdate(); }
  function closePanel() { root.classList.remove('open'); shadowHost.classList.remove('open'); shadowHost.style.width = '0'; shadowHost.style.height = '0'; shadowHost.style.pointerEvents = 'none'; launch.style.display = 'flex'; setSolid(true); }
  function showPill() { reattach(); launch.classList.remove('rt-off'); GM_setValue('rt_pillHidden', false); }

  // Position the dot via left/top (not right/bottom) so drag math is a
  // simple delta-add. Default mirrors the old right:18px/top:18px corner.
  function applyPillPosition(pos) {
    launch.style.left = pos.x + 'px';
    launch.style.top = pos.y + 'px';
    launch.style.right = 'auto';
  }
  function clampToViewport(x, y) {
    var size = 34; // matches #rt-launch width/height
    var maxX = Math.max(0, window.innerWidth - size);
    var maxY = Math.max(0, window.innerHeight - size);
    return { x: Math.min(Math.max(0, x), maxX), y: Math.min(Math.max(0, y), maxY) };
  }
  var savedPos = GM_getValue('rt_pillPos', null);
  var pillPos = savedPos && typeof savedPos.x === 'number' && typeof savedPos.y === 'number'
    ? clampToViewport(savedPos.x, savedPos.y)
    : clampToViewport(window.innerWidth - 18 - 34, 18);
  applyPillPosition(pillPos);

  // Drag handling: track pointer movement distance so a small jitter still
  // counts as a click (opens the panel / toggles solid), while a real drag
  // never fires the click behavior on release.
  var DRAG_THRESHOLD = 6; // px of movement before it's treated as a drag, not a click
  var dragState = null;

  launch.addEventListener('pointerdown', function(e) {
    if (e.target.closest('.rt-x')) { return; } // let the X's own click handler run
    var rect = launch.getBoundingClientRect();
    dragState = {
      startX: e.clientX, startY: e.clientY,
      offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top,
      moved: false
    };
    launch.setPointerCapture(e.pointerId);
  });
  launch.addEventListener('pointermove', function(e) {
    if (!dragState) { return; }
    var dx = e.clientX - dragState.startX;
    var dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.sqrt(dx * dx + dy * dy) > DRAG_THRESHOLD) {
      dragState.moved = true;
      launch.classList.add('rt-dragging');
    }
    if (dragState.moved) {
      var next = clampToViewport(e.clientX - dragState.offsetX, e.clientY - dragState.offsetY);
      pillPos = next;
      applyPillPosition(pillPos);
    }
  });
  function endDrag(e) {
    if (!dragState) { return; }
    var wasDrag = dragState.moved;
    if (wasDrag) {
      launch.classList.remove('rt-dragging');
      GM_setValue('rt_pillPos', pillPos);
    }
    dragState = null;
    return wasDrag;
  }
  launch.addEventListener('pointerup', function(e) {
    if (e.target.closest('.rt-x')) { return; } // the X's own click handler owns this; don't also toggle/open
    var wasDrag = endDrag(e);
    if (wasDrag) { return; } // suppress the click that follows a drag release
    if (launch.classList.contains('rt-solid')) { openPanel(); }
    else { setSolid(true); }
  });
  launch.addEventListener('pointercancel', function(e) { endDrag(e); });

  launch.querySelector('.rt-x').addEventListener('click', function(e) {
    e.stopPropagation();
    // The bubble's X means "put this away": if the panel happens to be open
    // beside it (a page can leave the bubble showing), close that too.
    if (root.classList.contains('open')) { closePanel(); }
    setSolid(false);
  });
  rt$('rt-close').addEventListener('click', closePanel);

  // One-time migration: versions before 1.6.0 had a fully-hidden "rt-off"
  // state with no recovery path other than a userscript-manager menu command
  // (GM_registerMenuCommand). ScriptVault doesn't expose that menu, so if a
  // user's stored value was true from an earlier version, the pill would
  // disappear with no way back. Clear it unconditionally so this state can
  // never recur — the faded dot is now the only "hidden" state, and it
  // always has a click-to-recall path.
  GM_setValue('rt_pillHidden', false);

  if (GM_getValue('rt_pillSolid', false) === true) { launch.classList.add('rt-solid'); launch.style.opacity = '1'; hbtn.style.display = 'flex'; }
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Open R\u00E9sum\u00E9 Tailor', function() { showPill(); openPanel(); });
  }
  setInterval(reattach, 1500);

  // MutationObserver: react instantly if our launcher or shadow host gets
  // removed from the page, rather than waiting up to 1.5s for the next
  // interval tick. This matters most on sites doing repeated client-side
  // re-renders (observed on Greenhouse: multiple "React recovered from an
  // error during hydration" cycles in the console) where our nodes can get
  // caught in the churn. The interval above stays as a backstop in case the
  // observer itself doesn't catch a particular removal path.
  if (typeof MutationObserver !== 'undefined') {
    try {
      var domObserver = new MutationObserver(function(mutations) {
        for (var m = 0; m < mutations.length; m++) {
          if (mutations[m].removedNodes && mutations[m].removedNodes.length) {
            for (var r = 0; r < mutations[m].removedNodes.length; r++) {
              if (mutations[m].removedNodes[r] === launch || mutations[m].removedNodes[r] === shadowHost) {
                reattach();
                return;
              }
            }
          }
        }
      });
      domObserver.observe(document.documentElement, { childList: true });
    } catch (e) {
      console.warn('[Résumé Tailor] MutationObserver setup failed, relying on interval only:', e);
    }
  }

  /* ============ hydrate ============ */
  // Generic placeholder résumé content used ONLY for the style-preview
  // thumbnail in Settings — never shown anywhere a real résumé would be,
  // and never sent to the API. Lets a user see what a style looks like
  // before ever running a tailoring pass.
  var SAMPLE_RESUME = {
    name: 'Jordan Avery',
    tagline: 'Senior Product Manager \u00B7 Growth & Platform',
    contact: 'Austin, TX \u00B7 512-555-0148 \u00B7 jordan.avery@email.com \u00B7 linkedin.com/in/jordanavery',
    summary: 'Product manager with eight years driving growth initiatives across B2B SaaS platforms, combining data-driven prioritization with close cross-functional execution.',
    experience: [
      {
        title: 'Senior Product Manager', company: 'Northwind Software', location: 'Austin, TX', dates: '2021\u2013Present', datesFull: 'Mar 2021 - Present',
        highlight: 'Launched a self-serve onboarding flow that lifted trial-to-paid conversion 18% within two quarters.',
        condensed: false,
        bullets: ['Own the product roadmap for the platform\u2019s core workspace.', 'Run quarterly discovery cycles with enterprise customers.']
      },
      {
        title: 'Product Manager', company: 'Carverdale Tech', location: 'Dallas, TX', dates: '2018\u20132021', datesFull: 'Jun 2018 - Feb 2021',
        condensed: false,
        bullets: ['Managed the end-to-end roadmap for billing and subscriptions.']
      },
      { title: 'Associate Product Manager', company: 'Carverdale Tech', location: 'Dallas, TX', dates: '2016\u20132018', datesFull: 'Aug 2016 - Jun 2018', condensed: true }
    ],
    skills: ['Roadmapping', 'SQL', 'A/B testing', 'Stakeholder alignment'],
    education: [{ degree: 'B.S. Business Administration', sub: 'University of Texas at Austin \u00B7 2012\u20132016' }],
    certifications: ['Certified Scrum Product Owner']
  };

  // Single persistent resize handler — re-scales whichever thumbnail iframe
  // is currently in the DOM. Using one shared listener here (rather than
  // adding a new one inside renderTemplateThumb on every dropdown change)
  // avoids accumulating stale listeners that reference detached iframes.
  function rescaleTemplateThumb() {
    var thumbEl = rt$('rt-templateThumb');
    var frame = thumbEl && thumbEl.querySelector('iframe');
    if (!frame) { return; }
    var boxWidth = thumbEl.clientWidth || 1;
    frame.style.transform = 'scale(' + (boxWidth / 850) + ')';
  }
  window.addEventListener('resize', rescaleTemplateThumb);

  var lastThumbBlobUrl = null;
  function renderTemplateThumb(templateId) {
    var t = TEMPLATES[templateId] || TEMPLATES.editorial;
    var thumbEl = rt$('rt-templateThumb');
    clearEl(thumbEl);
    // Use a blob URL instead of srcdoc — some sites' strict CSP (observed on
    // LinkedIn) blocks script execution inside a sandboxed srcdoc frame and,
    // rather than just skipping the (unneeded) script, refuses to render the
    // frame's content at all, falling back to showing raw source text. Blob
    // URLs are treated differently by CSP and are the same technique already
    // proven to work for PDF export on LinkedIn.
    if (lastThumbBlobUrl) { URL.revokeObjectURL(lastThumbBlobUrl); }
    var blob = new Blob([t.build(SAMPLE_RESUME)], { type: 'text/html' });
    lastThumbBlobUrl = URL.createObjectURL(blob);
    var frame = document.createElement('iframe');
    frame.setAttribute('sandbox', '');
    frame.src = lastThumbBlobUrl;
    thumbEl.appendChild(frame);
    // Defer one frame so clientWidth is accurate after layout settles.
    requestAnimationFrame(rescaleTemplateThumb);
  }

  function hydrate() {
    // Re-read KB from storage every time the panel opens, since a save
    // may have happened on another tab (e.g. the LinkedIn paste helper)
    // while this tab's in-memory KB was stale.
    var fresh = GM_getValue('rt_kb', null);
    if (typeof fresh === 'string') { try { fresh = JSON.parse(fresh); } catch(e) { fresh = null; } }
    if (fresh) { KB = fresh; }
    rt$('rt-proxy').value = CFG.proxyUrl;
    rt$('rt-proxyToken').value = CFG.proxyToken;
    buildModelOptions();
    renderModelNote();
    buildEffortChips();
    // Pull the latest model list once per page load (and again after saving
    // settings). The cached list renders immediately; this updates it in place.
    if (modelConfigSource !== 'worker') { refreshModelConfig(); }
    var tplSel = rt$('rt-template');
    if (!tplSel.options.length) {
      Object.keys(TEMPLATES).forEach(function(id) {
        var o = document.createElement('option');
        o.value = id;
        o.textContent = TEMPLATES[id].label;
        tplSel.appendChild(o);
      });
      tplSel.addEventListener('change', function() {
        rt$('rt-templateBlurb').textContent = (TEMPLATES[tplSel.value] || {}).blurb || '';
        renderTemplateThumb(tplSel.value);
      });
    }
    tplSel.value = CFG.template;
    rt$('rt-templateBlurb').textContent = (TEMPLATES[CFG.template] || TEMPLATES.editorial).blurb;
    renderTemplateThumb(CFG.template);
    renderEffort();
    if (KB) { renderKbSummary(); }
  }

  /* ============ settings ============ */
  /* ============ effort control ============ */
  function effortLevel(val) {
    var lv = MODEL_CONFIG.effortLevels;
    for (var i = 0; i < lv.length; i++) { if (lv[i].id === val) { return lv[i]; } }
    return null;
  }
  function effortLabel(val) {
    var lv = effortLevel(val);
    return lv ? lv.label : val;
  }
  // Levels the currently selected model accepts, among those the panel offers.
  // A model missing from the config (e.g. a saved choice on the fallback
  // list) is assumed to accept all offered levels.
  function supportedEfforts(modelId) {
    var m = findModel(modelId);
    return MODEL_CONFIG.effortLevels.map(function(l) { return l.id; }).filter(function(id) {
      return !m || !Array.isArray(m.efforts) || m.efforts.indexOf(id) !== -1;
    });
  }
  // The effort actually sent for a step, or null to omit output_config.
  // Falls back to the nearest supported level rather than sending one the
  // model would reject.
  function effectiveEffort(step, modelId) {
    var want = step === 'assemble' ? CFG.effortAssemble : CFG.effortAnalyze;
    var ok = supportedEfforts(modelId);
    if (!ok.length) { return null; }
    if (ok.indexOf(want) !== -1) { return want; }
    return ok.indexOf('medium') !== -1 ? 'medium' : ok[0];
  }
  function buildEffortChips() {
    var pair = rt$('rt-effPair');
    if (!pair) { return; }
    Array.prototype.forEach.call(pair.querySelectorAll('[data-eff-seg]'), function(seg) {
      clearEl(seg);
      MODEL_CONFIG.effortLevels.forEach(function(l) {
        var chip = mk('span', { cls: 'chip' });
        chip.textContent = l.label;
        chip.dataset.effStep = seg.dataset.effSeg;
        chip.dataset.effVal = l.id;
        seg.appendChild(chip);
      });
    });
  }
  function renderEffort() {
    var pair = rt$('rt-effPair');
    if (!pair) { return; }
    if (CFG.effortLinked) { pair.classList.remove('unlinked'); }
    else { pair.classList.add('unlinked'); }
    rt$('rt-effLink').title = CFG.effortLinked
      ? 'Linked \u2014 both steps use the same effort. Click to set them separately.'
      : 'Separate \u2014 each step has its own effort. Click to link them.';
    var modelId = sel.value || CFG.model;
    var ok = supportedEfforts(modelId);
    Array.prototype.forEach.call(pair.querySelectorAll('[data-eff-val]'), function(chip) {
      var current = effectiveEffort(chip.dataset.effStep, modelId);
      var dis = ok.indexOf(chip.dataset.effVal) === -1;
      chip.className = 'chip' + (chip.dataset.effVal === current ? ' on-ok' : '') + (dis ? ' dis' : '');
      chip.title = dis ? 'Not supported by this model' : '';
    });
    var a = effectiveEffort('analyze', modelId), b = effectiveEffort('assemble', modelId);
    rt$('rt-effNote').textContent = !ok.length
      ? 'This model doesn\u2019t support effort \u2014 it will use its built-in default.'
      : CFG.effortLinked
        ? 'Both steps run at ' + effortLabel(a) + '. Lower effort is faster and cheaper.'
        : 'Tailor: ' + effortLabel(a) + ' \u00B7 Build: ' + effortLabel(b) + '.';
  }
  sel.addEventListener('change', renderEffort);
  rt$('rt-effPair').addEventListener('click', function(e) {
    var link = e.target.closest('#rt-effLink');
    if (link) {
      CFG.effortLinked = !CFG.effortLinked;
      // Linking adopts the Tailor value for both, so the two can't stay
      // visually "linked" while actually differing.
      if (CFG.effortLinked) { CFG.effortAssemble = CFG.effortAnalyze; }
      renderEffort();
      return;
    }
    var chip = e.target.closest('[data-eff-val]');
    if (!chip || chip.classList.contains('dis')) { return; }
    var val = chip.dataset.effVal;
    if (CFG.effortLinked) { CFG.effortAnalyze = val; CFG.effortAssemble = val; }
    else if (chip.dataset.effStep === 'analyze') { CFG.effortAnalyze = val; }
    else { CFG.effortAssemble = val; }
    renderEffort();
  });

  rt$('rt-saveCfg').addEventListener('click', function() {
    CFG.proxyUrl = rt$('rt-proxy').value.trim();
    CFG.proxyToken = rt$('rt-proxyToken').value.trim();
    CFG.model = sel.value;
    CFG.template = rt$('rt-template').value || 'editorial';
    GM_setValue('rt_proxyUrl', CFG.proxyUrl);
    GM_setValue('rt_proxyToken', CFG.proxyToken);
    GM_setValue('rt_model', CFG.model);
    GM_setValue('rt_template', CFG.template);
    GM_setValue('rt_effortAnalyze', CFG.effortAnalyze);
    GM_setValue('rt_effortAssemble', CFG.effortAssemble);
    GM_setValue('rt_effortLinked', CFG.effortLinked);
    rt$('rt-cfgMsg').textContent = ' Saved \u2713';
    setTimeout(function() { rt$('rt-cfgMsg').textContent = ''; }, 2000);
    // The proxy URL may have just been set or changed \u2014 fetch its model list.
    refreshModelConfig();
    // If a résumé was already built, refresh the preview + Step 3 explainer
    // to reflect the newly selected template immediately, rather than
    // leaving a stale preview until the next "Build my résumé" run.
    if (LAST_RESUME && !rt$('rt-outputCard').classList.contains('hidden')) {
      var previewEl = rt$('rt-preview');
      clearEl(previewEl);
      previewEl.appendChild(buildPreviewFrame(LAST_RESUME));
      rt$('rt-outputDesc').textContent = outputDescText();
    }
  });

  /* ============ PDF extraction ============ */
  rt$('rt-pdf').addEventListener('change', function(e) {
    var f = e.target.files[0];
    if (!f) { return; }
    rt$('rt-pdfState').textContent = 'Reading\u2026';
    var lib = window.pdfjsLib;
    if (!lib) { rt$('rt-pdfState').textContent = 'PDF reader not ready — try again in a moment.'; return; }
    lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    var reader = new FileReader();
    reader.onload = function(ev) {
      var buf = ev.target.result;
      lib.getDocument({ data: buf }).promise.then(function(pdf) {
        var pages = [];
        for (var i = 1; i <= pdf.numPages; i++) { pages.push(i); }
        var texts = [];
        var chain = Promise.resolve();
        pages.forEach(function(i) {
          chain = chain.then(function() {
            return pdf.getPage(i).then(function(p) {
              return p.getTextContent().then(function(c) {
                texts.push(c.items.map(function(x) { return x.str; }).join(' '));
              });
            });
          });
        });
        return chain.then(function() {
          pdfText = texts.join('\n').trim();
          rt$('rt-pdfState').textContent = '\u2713 ' + f.name + ' (' + pdfText.length + ' chars)';
        });
      }).catch(function(err) {
        rt$('rt-pdfState').textContent = 'Could not read PDF — paste text into box 2 instead.';
        console.error('[R\u00E9sum\u00E9 Tailor]', err);
      });
    };
    reader.readAsArrayBuffer(f);
  });

  /* ============ KB ============ */
  rt$('rt-saveKb').addEventListener('click', function() {
    var gdocText = rt$('rt-gdoc').value.trim();
    var originalSummary = rt$('rt-summary').value.trim();
    var usePdf = pdfText || (KB && KB.pdfText) || '';
    var liText = (KB && KB.liText) || ''; // preserved from last LinkedIn grab, not re-entered
    if (!usePdf && !gdocText && !liText) { rt$('rt-kbMsg').textContent = ' Add at least one source.'; return; }

    // Which source is designated as primary? Enforce an explicit pick when
    // more than one source is provided — the tailor step behaves very
    // differently depending on which is chosen, and a silent default would
    // hide that decision from the user. Query is scoped to `root` because
    // the radios live inside the shadow root, not the light DOM.
    var primaryRadio = root.querySelector('input[name="rt-primary"]:checked');
    var primarySource = primaryRadio ? primaryRadio.value : '';
    var providedSources = [usePdf && 'pdf', gdocText && 'gdoc', liText && 'li'].filter(Boolean);
    if (providedSources.length > 1 && !primarySource) {
      rt$('rt-kbMsg').textContent = ' Choose which source is Primary before saving.';
      return;
    }
    if (providedSources.length === 1 && !primarySource) {
      primarySource = providedSources[0]; // only one option, no ambiguity
    }

    KB = { pdfText: usePdf, gdocText: gdocText, liText: liText, originalSummary: originalSummary, primarySource: primarySource, updatedAt: Date.now() };
    GM_setValue('rt_kb', JSON.stringify(KB));
    rt$('rt-kbMsg').textContent = ' Saved \u2713';
    renderKbSummary();
  });
  rt$('rt-editKb').addEventListener('click', function() {
    rt$('rt-gdoc').value = KB.gdocText || '';
    rt$('rt-summary').value = KB.originalSummary || '';
    if (KB.pdfText) { rt$('rt-pdfState').textContent = '\u2713 Saved PDF text on file. Choose a new PDF to replace.'; }
    if (KB.liText) {
      var grabbed = KB.liGrabbedAt ? new Date(KB.liGrabbedAt).toLocaleDateString() : 'previously';
      rt$('rt-liGrabNote').textContent = '\u2713 LinkedIn grabbed ' + grabbed + '. Click to refresh.';
    }
    // Restore radio selection so the user's prior primary-source choice is
    // visible when they edit the KB.
    if (KB.primarySource) {
      var restoreRadio = root.querySelector('input[name="rt-primary"][value="' + KB.primarySource + '"]');
      if (restoreRadio) { restoreRadio.checked = true; }
    }
    rt$('rt-kbSummary').classList.add('hidden');
    rt$('rt-kbForm').classList.remove('hidden');
  });
  function pill(id, on, label, isPrimary) {
    var e = rt$(id);
    e.className = 'pill ' + (on ? (isPrimary ? 'ok primary' : 'ok') : 'none');
    e.textContent = (isPrimary ? '\u2605 ' : (on ? '\u2713 ' : '\u2014 ')) + label + (isPrimary ? ' \u00B7 primary' : '');
  }
  function renderKbSummary() {
    var p = KB.primarySource || '';
    pill('rt-p1', !!KB.pdfText, 'PDF', p === 'pdf');
    pill('rt-p2', !!KB.gdocText, 'Doc', p === 'gdoc');
    pill('rt-p3', !!KB.liText, 'LinkedIn', p === 'li');
    pill('rt-p4', !!KB.originalSummary, 'Summary', false);
    rt$('rt-kbStatus').className = 'pill ok';
    rt$('rt-kbStatus').textContent = 'Saved';
    rt$('rt-kbForm').classList.add('hidden');
    rt$('rt-kbSummary').classList.remove('hidden');
  }

  /* ============ smart JD grab ============ */
  function smartGrabJD() {
    // Normalizes a raw text blob: strip carriage returns, trim per-line
    // whitespace, drop empty lines, collapse repeated newlines.
    var normalize = function(txt) {
      return txt.replace(/\r/g, '')
        .split('\n').map(function(l) { return l.trim(); }).filter(Boolean)
        .join('\n').replace(/\n{3,}/g, '\n\n').trim();
    };

    // Tier 1: try known ATS content selectors first. These are the most
    // reliable when they hit — they mark the exact job description block
    // that the ATS renders, sidestepping company boilerplate and footer.
    // Covers LinkedIn, Greenhouse, Lever, Workable, Ashby, Rippling,
    // SmartRecruiters, Workday, iCIMS. If any selector's content is
    // substantial (>200 chars), use it and skip the heuristics entirely.
    var atsSels = [
      // LinkedIn
      '.jobs-description__content', '.jobs-box__html-content', '[class*="jobs-description"]', '[class*="job-details"]', '.description__text',
      // Greenhouse
      '#content', '#app_body #content', '.opening', '.section-wrapper .content', '[class*="job__description"]',
      // Lever
      '.posting-page .section-wrapper', '[data-qa="job-description"]', '.section.page-centered',
      // Workable
      '[data-ui="job-description"]', 'section[data-ui="job"]',
      // Ashby
      '[class*="_descriptionText"]', '[class*="_jobPostingContent"]',
      // SmartRecruiters
      '.job-description-content', '[itemprop="description"]',
      // Workday
      '[data-automation-id="jobPostingDescription"]',
      // iCIMS
      '.iCIMS_JobContent', '[itemprop="description"]',
      // Rippling / generic ATS patterns
      '[class*="job-description" i]', '[class*="jobDescription"]',
      // Generic microdata / semantic
      'article[itemtype*="JobPosting"]', '[itemtype*="JobPosting"]'
    ];
    for (var i = 0; i < atsSels.length; i++) {
      try {
        var els = document.querySelectorAll(atsSels[i]);
        if (!els || !els.length) { continue; }
        // Two ATS patterns need different handling:
        // - Lever splits ONE job description across several sibling
        //   elements sharing a class under the same parent. Those should
        //   be concatenated (querySelector alone silently truncated after
        //   the intro paragraph).
        // - LinkedIn's job-list pages have MANY scattered matches for
        //   broad selectors (the real JD pane plus recommendation cards,
        //   footer chrome, promos). Concatenating those stitches junk
        //   together. For scattered matches, take the single largest one.
        // Distinguish by parent: same-parent siblings get concatenated;
        // scattered matches resolve to the longest single match.
        var seenTexts = {};
        var candidates = [];
        for (var j = 0; j < els.length; j++) {
          var t = (els[j].innerText || '').trim();
          if (t.length < 20) { continue; } // skip empty/near-empty fragments
          if (seenTexts[t]) { continue; } // skip exact duplicate (nested match)
          seenTexts[t] = true;
          candidates.push({ el: els[j], text: t });
        }
        if (!candidates.length) { continue; }

        var sameParent = candidates.length > 1 && candidates.every(function(c) {
          return c.el.parentNode === candidates[0].el.parentNode;
        });

        var combined;
        if (sameParent) {
          combined = candidates.map(function(c) { return c.text; }).join('\n\n');
        } else {
          var largest = candidates[0];
          for (var k = 1; k < candidates.length; k++) {
            if (candidates[k].text.length > largest.text.length) { largest = candidates[k]; }
          }
          combined = largest.text;
        }
        if (combined.length > 200) {
          return normalize(combined).slice(0, 8000);
        }
      } catch (e) { /* invalid selector on some browsers; skip */ }
    }

    // Tier 2: fall back to keyword-anchored scan of the main content area.
    // Prefer <main>/[role=main]/<article>; only use full body if none of
    // those exist (they usually do).
    var mainEl = document.querySelector('main') || document.querySelector('[role="main"]') || document.querySelector('article');
    var text = (mainEl && (mainEl.innerText || '').trim().length > 300) ? mainEl.innerText : (document.body.innerText || '');
    text = text.replace(/\r/g, '');
    var low = text.toLowerCase();

    // Tiered start keys: job-content-first headers (tier A) take priority
    // over company info (tier B). If a tier A header exists anywhere, use
    // it — even if a tier B header appears earlier in the doc. This fixes
    // the "About the company" appearing before "About the job" trap.
    var startKeysA = [
      'about the job', 'about this job', 'about the role', 'about this role',
      'the role', 'job description', 'job details', 'role description',
      "what you'll do", 'what you will do', "what you'll be doing",
      'responsibilities', 'key responsibilities', 'your responsibilities',
      "what impact you'll have", 'what you will bring',
      'the position', 'position summary', 'position overview', 'role summary',
      "who you'll work with", 'requirements', 'qualifications', 'minimum qualifications', 'preferred qualifications', 'basic qualifications'
    ];
    var startKeysB = [
      'about the company', 'about us', 'who we are', 'about', 'overview', 'company overview'
    ];

    var findEarliest = function(keys) {
      var earliest = -1;
      for (var k = 0; k < keys.length; k++) {
        var idx = low.indexOf(keys[k]);
        if (idx !== -1 && (earliest === -1 || idx < earliest)) { earliest = idx; }
      }
      return earliest;
    };
    var startA = findEarliest(startKeysA);
    var startB = findEarliest(startKeysB);
    // Use tier A if it exists at all. Fall back to tier B only if tier A found nothing.
    var start = (startA !== -1) ? startA : startB;
    if (start > 0) { text = text.slice(start); }

    // Expanded stop keys: cut before footer legal, EEO statements,
    // benefits enumeration, salary boilerplate, related-jobs sections,
    // and generic site chrome. Only look for these in the second half of
    // the (already-trimmed) document — a "benefits" section that shows up
    // in the first 500 chars is probably a nav item, not the actual end.
    var stopKeys = [
      // Related content
      'similar jobs', 'more jobs from', 'people also viewed', 'jobs you may be interested', 'related jobs',
      'recommended for you', 'show more jobs', 'other opportunities', 'other openings',
      // Site actions/UI chrome
      'set alert', 'report this job', 'apply for this job', 'apply now', 'share this job', 'save this job',
      'sign in to', 'create alert', 'back to jobs',
      // Legal footer
      'cookie policy', 'privacy policy', 'terms of service', 'terms of use', 'terms and conditions',
      'copyright ', '© ', 'all rights reserved',
      // EEO / diversity statements (usually well after the actual job content)
      'equal opportunity employer', 'equal employment opportunity', 'affirmative action',
      'reasonable accommodation', 'e-verify', 'protected veteran',
      // Compensation/benefits boilerplate that usually comes last
      'salary range', 'compensation range', 'expected salary', 'base salary range',
      'benefits include', 'we offer', 'perks and benefits', 'total rewards',
      // Application-tracking chrome
      'powered by', 'apply for this position', 'submit application'
    ];
    var low2 = text.toLowerCase();
    var halfway = Math.floor(text.length / 2);
    var end = text.length;
    for (var ki = 0; ki < stopKeys.length; ki++) {
      var kidx = low2.indexOf(stopKeys[ki]);
      // Only treat as a stop if it's in the later half — an earlier
      // occurrence is more likely part of the job content itself
      // (e.g. "we offer competitive compensation" inside a benefits bullet
      // that's still part of the JD, not the site's benefits footer).
      if (kidx > halfway && kidx < end) { end = kidx; }
    }
    return normalize(text.slice(0, end)).slice(0, 8000);
  }

  /* ============ LinkedIn grab button ============ */
  rt$('rt-liGrab').addEventListener('click', function() {
    var note = rt$('rt-liGrabNote');
    note.textContent = 'Opening LinkedIn\u2026 Paste your About and Experience there, then reopen this panel.';
    GM_openInTab('https://www.linkedin.com/in/#rt_grab', { active: true, insert: true });
    closePanel();
  });

  // window.getSelection() at click-time is unreliable: clicking the Grab
  // button itself collapses whatever text was selected on the page before
  // the click handler ever runs. Instead, track the last non-empty
  // selection continuously, ignoring selections made inside our own panel
  // (e.g. highlighting text in the JD textarea shouldn't count). If the
  // user had manually selected the job description before clicking Grab,
  // that's a precise, deliberate signal — prefer it over the heuristic.
  var lastPageSelection = '';
  document.addEventListener('selectionchange', function() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed) { return; }
    var anchorNode = sel.anchorNode;
    if (anchorNode && root.contains(anchorNode)) { return; } // ignore selections inside our own panel
    var text = String(sel).trim();
    if (text) { lastPageSelection = text; }
  });

  rt$('rt-grab').addEventListener('click', function() {
    if (lastPageSelection) {
      rt$('rt-jd').value = lastPageSelection;
      lastPageSelection = ''; // one-shot: don't keep reusing a stale selection on later clicks
      return;
    }
    var t = smartGrabJD();
    rt$('rt-jd').value = t || '';
    if (!t) { rt$('rt-jd').placeholder = "Couldn't isolate a job section — paste it in manually."; }
  });

  /* ============ Claude via proxy ============ */
  // Tracks the in-flight request so the Stop button (and the timeout) can
  // cancel it. Module-level rather than per-call so that an abort also
  // cancels the automatic retry inside callClaudeAndParse.
  var activeAbort = null;
  // Long ceiling: with thinking-enabled models (Opus 5, Sonnet 5) at the
  // API's default high effort, a single call can legitimately run for
  // minutes. This only exists so a truly dead request fails with a clear
  // message instead of hanging forever.
  var REQUEST_TIMEOUT_MS = 300000; // 5 minutes
  // Safety net: the effort parameter's wire format is documented as a
  // top-level output_config object, but if an API version ever rejects it,
  // sending it would break every request. On a 400 that names the field we
  // drop it for the rest of the session and retry once without it, so a
  // spec change degrades to "default effort" rather than total failure.
  var effortParamSupported = true;

  // Output token ceilings. These must cover THINKING PLUS the response:
  // on Opus 5 and Sonnet 5 thinking is on by default at high effort, and
  // thinking tokens are drawn from max_tokens. Anthropic's guidance is at
  // least 16k for any call at high effort. The old 4k/6k values left almost
  // no room for the actual JSON after thinking, which is what was breaking
  // runs on Opus 5. max_tokens is a ceiling, not a reservation — raising it
  // costs nothing on its own; you're only billed for tokens generated.
  var ANALYZE_MAX_TOKENS = 16000;
  var ASSEMBLE_MAX_TOKENS = 24000;

  function abortActiveRequest() {
    if (activeAbort) { activeAbort.abort(); activeAbort = null; }
  }

  // Prompt caching. Tailor and Build both send your résumé materials, and a
  // Build usually follows a Tailor within minutes, so the materials go FIRST
  // in both requests as one byte-identical cached block. Each step's own
  // instructions follow as a mid-conversation system message, after the
  // per-run text (the job, or the approved edits), so they never break the
  // shared prefix. Caching is a prefix match: nothing that changes per run
  // may sit before the marker, and Tailor and Build must use the same model
  // and effort for Build to hit (Settings links the two efforts by default).
  // The D1 log shows ~60% of runs start within an hour of the previous one
  // but only ~30% within five minutes, so the 1-hour lifetime is used.
  // The cover letter's Polish is rare and short, so it isn't cached.
  var CACHED_CALLS = { analyze: true, assemble: true };
  var CACHE_MARK = { type: 'ephemeral', ttl: '1h' };
  // The materials block both steps open with. Its label and text must stay
  // identical between Tailor and Build, or Build stops reusing the cache.
  function materialsBlock() { return 'CANDIDATE MATERIALS:\n' + kbText(); }
  // Set false for the session if the API refuses a role:"system" message
  // (models before Opus 4.8, or Sonnet 5). The instructions then go in the
  // top-level system field, and only runs of the same step share a cache.
  var midSystemSupported = true;
  // `user` is a string, or [stablePart, perRunPart] from splitForCache().
  // Returns { system, messages, midSystem } for the request body.
  function buildPrompt(system, user, callType) {
    if (!CACHED_CALLS[callType] || !Array.isArray(user)) {
      return { system: system, messages: [{ role: 'user', content: Array.isArray(user) ? user.join('') : user }], midSystem: false };
    }
    var blocks = [{ type: 'text', text: user[0], cache_control: CACHE_MARK }];
    if (user[1]) { blocks.push({ type: 'text', text: user[1] }); }
    if (midSystemSupported) {
      return { system: undefined, messages: [{ role: 'user', content: blocks }, { role: 'system', content: system }], midSystem: true };
    }
    return { system: [{ type: 'text', text: system, cache_control: CACHE_MARK }], messages: [{ role: 'user', content: blocks }], midSystem: false };
  }
  // Splits a prompt into the part that repeats across runs (it starts with
  // `stable`) and the part that doesn't. The prompt text sent is unchanged;
  // it just goes as two blocks so the first can be cached.
  function splitForCache(user, stable) {
    return user.indexOf(stable) === 0 ? [stable, user.slice(stable.length)] : user;
  }

  function callClaudeOnce(system, user, maxTok, callType) {
    if (!CFG.proxyUrl) { return Promise.reject(new Error('Set your Proxy URL in Settings first.')); }
    var url = CFG.proxyUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(url)) { url = 'https://' + url; }
    var effort = effortParamSupported ? effectiveEffort(callType === 'assemble' ? 'assemble' : 'analyze', CFG.model) : null;
    // Deep effort levels need more output room (thinking + answer share it).
    var lvl = effort ? effortLevel(effort) : null;
    if (lvl && lvl.minMaxTokens && (maxTok || 0) < lvl.minMaxTokens) { maxTok = lvl.minMaxTokens; }
    var prompt = buildPrompt(system, user, callType);
    var timedOut = false;
    var timer = setTimeout(function() { timedOut = true; abortActiveRequest(); }, REQUEST_TIMEOUT_MS);
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-proxy-token': CFG.proxyToken || '' },
      signal: activeAbort ? activeAbort.signal : undefined,
      body: JSON.stringify({
        model: CFG.model, max_tokens: maxTok || 2500, system: prompt.system, messages: prompt.messages,
        // Effort controls thinking depth. Wire format per Anthropic's docs:
        // a top-level output_config object. Chosen per step so Tailor and
        // Build can run at different depths, limited to levels the model
        // supports (see effectiveEffort). Omitted if the model has no effort
        // support, or if the API rejected it earlier this session.
        output_config: effort ? { effort: effort } : undefined,
        // Logging-only context for the Worker's D1 log — stripped before
        // the Worker forwards the request to Anthropic's actual API.
        call_type: callType || 'unknown', template: CFG.template
      })
    }).catch(function(netErr) {
      clearTimeout(timer);
      // fetch() rejects (rather than resolving with an error status) for
      // aborts and network-level failures. Translate both into something
      // readable — the raw versions are "AbortError" and "Failed to fetch".
      if (netErr && netErr.name === 'AbortError') {
        throw new Error(timedOut
          ? 'Timed out after ' + Math.round(REQUEST_TIMEOUT_MS / 60000) + ' minutes. Thinking models can be slow on long r\u00E9sum\u00E9s \u2014 try a lower Effort, a smaller job description, or a faster model.'
          : 'Stopped.');
      }
      throw new Error('Could not reach your proxy (' + url + '). Check that the Worker is deployed and the URL in Settings is correct, then try again.');
    }).then(function(res) {
      clearTimeout(timer);
      if (res.status === 401) {
        throw new Error('Your Worker rejected the proxy token. Enter the same value as the Worker’s PROXY_TOKEN secret under Settings → Proxy token, then save.');
      }
      if (res.status === 400 && (effortParamSupported || prompt.midSystem)) {
        return res.text().then(function(detail) {
          if (prompt.midSystem && /role.{0,4}system|system.{0,40}not supported/i.test(detail)) {
            var sysMarker = new Error('system message rejected');
            sysMarker.__midSystemRejected = true;
            sysMarker.__detail = detail.slice(0, 200);
            throw sysMarker;
          }
          if (effortParamSupported && /output_config|effort/i.test(detail)) {
            // Signal upward rather than retrying here: a retry inside this
            // chain would resolve to a finished result object, which the
            // trailing .then() would then misread as a raw API response.
            var marker = new Error('effort parameter rejected');
            marker.__effortRejected = true;
            marker.__detail = detail.slice(0, 200);
            throw marker;
          }
          throw new Error('API error 400 — ' + detail.slice(0, 300));
        });
      }
      if (!res.ok) {
        return res.text().then(function(detail) {
          throw new Error('API error ' + res.status + ' — ' + detail.slice(0, 300));
        }).catch(function(e) {
          if (e.message.indexOf('API error') === 0) { throw e; }
          throw new Error('API error ' + res.status);
        });
      }
      return res.json();
    }).then(function(data) {
      var u = data.usage || {};
      var inputTokens = u.input_tokens || 0;
      var outputTokens = u.output_tokens || 0;
      var cache = {
        read: u.cache_read_input_tokens || 0,
        // Writes are priced by lifetime; older responses only give the total.
        write1h: (u.cache_creation && u.cache_creation.ephemeral_1h_input_tokens) || 0,
        write5m: (u.cache_creation && u.cache_creation.ephemeral_5m_input_tokens) || 0
      };
      if (!u.cache_creation && u.cache_creation_input_tokens) { cache.write1h = u.cache_creation_input_tokens; }
      // Price by the model that actually ran — the Worker may have swapped
      // a retired ID for its replacement.
      recordRunCost(data.model || CFG.model, inputTokens, outputTokens, cache);
      // Newer models (Opus 5.5, Fable) can decline a request outright. The
      // response then has no usable text, so say so plainly instead of
      // letting it surface as a confusing JSON parse error.
      if (data.stop_reason === 'refusal') {
        throw new Error('The model declined this request. Résumé tailoring rarely triggers this — try again, or pick a different model in Settings.');
      }
      var text = (data.content || []).filter(function(b) { return b.type === 'text'; }).map(function(b) { return b.text; }).join('\n');
      return {
        text: text,
        stopReason: data.stop_reason || null,
        inputTokens: inputTokens,
        outputTokens: outputTokens,
        maxTokensRequested: maxTok || 2500
      };
    });
  }

  // Wrapper owning the one-time effort-parameter fallback. Retrying at this
  // level (rather than mid-chain) means the retry runs the full request
  // pipeline cleanly instead of short-circuiting into a later handler.
  function callClaude(system, user, maxTok, callType) {
    return callClaudeOnce(system, user, maxTok, callType).catch(function(err) {
      if (err && err.__effortRejected) {
        console.warn('[Résumé Tailor] API rejected the effort parameter; retrying without it for the rest of this session.', err.__detail || '');
        effortParamSupported = false;
        return callClaude(system, user, maxTok, callType);
      }
      if (err && err.__midSystemRejected) {
        console.warn('[Résumé Tailor] This model refused a mid-conversation system message; sending instructions as the system prompt for the rest of this session.', err.__detail || '');
        midSystemSupported = false;
        return callClaude(system, user, maxTok, callType);
      }
      throw err;
    });
  }

  // Per-million-token USD rates come from the model config (see top of the
  // script / the Worker's MODEL_CONFIG). A model not in the config falls
  // back to the default model's rate as a reasonable estimate rather than
  // silently showing nothing.
  var sessionCostTotal = 0;
  // Cached input: a read costs the model's cacheRead rate (from the Worker's
  // MODEL_CONFIG; 10% of input where it isn't given), a 1-hour write 2x the
  // input rate and a 5-minute write 1.25x.
  function estimateCost(model, inputTokens, outputTokens, cache) {
    var m = findModel(model) || findModel(MODEL_CONFIG.defaultModel) || MODEL_CONFIG.models[0];
    var rates = (m && m.rates) || { input: 0, output: 0 };
    var c = cache || {};
    var readRate = rates.cacheRead != null ? rates.cacheRead : rates.input * 0.1;
    return (inputTokens / 1e6) * rates.input + (outputTokens / 1e6) * rates.output
      + ((c.read || 0) / 1e6) * readRate
      + ((c.write1h || 0) / 1e6) * rates.input * 2
      + ((c.write5m || 0) / 1e6) * rates.input * 1.25;
  }
  function recordRunCost(model, inputTokens, outputTokens, cache) {
    var c = cache || {};
    var cost = estimateCost(model, inputTokens, outputTokens, c);
    sessionCostTotal += cost;
    var el = rt$('rt-hdCost');
    if (!el) { return; } // header not yet built on very first call (shouldn't happen, but defensive)
    var written = (c.write1h || 0) + (c.write5m || 0);
    var allIn = inputTokens + (c.read || 0) + written;
    var totalTokens = allIn + outputTokens;
    el.textContent = '~$' + sessionCostTotal.toFixed(3) + ' est \u00B7 ' + totalTokens.toLocaleString() + ' tok';
    el.title = 'Estimated session total: ~$' + sessionCostTotal.toFixed(3)
      + '. Last run: ' + allIn.toLocaleString() + ' in / ' + outputTokens.toLocaleString() + ' out.'
      + (c.read ? '\n' + c.read.toLocaleString() + ' input tokens came from the prompt cache (billed at a fraction of the input price).'
        : written ? '\n' + written.toLocaleString() + ' input tokens were saved to the prompt cache, so the next run within an hour reads them cheaply.' : '')
      + '\nEstimate only \u2014 computed from published per-token rates.'
      + '\nStopped runs are NOT counted here, but may still be billed: cancelling closes the browser connection, it does not stop generation on Anthropic\'s side. Your D1 log records those runs.';
  }
  // Builds a human-readable explanation for a JSON parse failure, using the
  // stop_reason/usage that came back with the response, instead of just
  // showing the raw "Expected ',' or ']'..." parser error.
  function describeParseFailure(parseError, meta) {
    if (meta && meta.stopReason === 'max_tokens') {
      return 'The response was cut off before it finished (used ' + meta.outputTokens + ' of ' + meta.maxTokensRequested + ' allowed tokens). This can happen with longer résumés or more verbose models. Try again \u2014 it often succeeds on a retry.';
    }
    return 'The response could not be read (' + parseError.message + '). This is usually temporary \u2014 try again.';
  }
  function parseJson(txt) {
    var s = txt.replace(/```json/g, '').replace(/```/g, '').trim();
    var a = s.indexOf('{');
    var b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { s = s.slice(a, b + 1); }
    return JSON.parse(s);
  }
  // Calls Claude and parses the JSON response, automatically retrying once
  // if parsing fails (truncated/malformed JSON is often a one-off — a
  // re-run frequently succeeds, which matches what re-running manually was
  // already accomplishing, just without the wasted round-trip back to you).
  // Other error types (bad proxy URL, network failure, HTTP error) are not
  // retried here, since a retry won't fix those.
  function callClaudeAndParse(system, user, maxTok, callType, isRetry) {
    return callClaude(system, user, maxTok, callType).then(function(result) {
      try {
        return parseJson(result.text);
      } catch (parseErr) {
        if (!isRetry) {
          // If we hit the token ceiling, retry with 50% more tokens rather
          // than the same limit — retrying identically is guaranteed to fail
          // the same way. For other parse failures, keep the same limit since
          // the issue is content formatting, not response length.
          var retryMax = (result.stopReason === 'max_tokens')
            ? Math.round(maxTok * 1.5)
            : maxTok;
          return callClaudeAndParse(system, user, retryMax, callType, true);
        }
        throw new Error(describeParseFailure(parseErr, result));
      }
    });
  }
  function capTokens(str, maxTok) {
    var maxChars = maxTok * 4;
    return str.length > maxChars ? str.slice(0, maxChars) + '\n[truncated]' : str;
  }
  function kbText() {
    var KB_MAX = 8000;
    var SUPP_MAX = 3000; // supplementary sources capped smaller since primary is what drives most content
    var sourceLabels = { pdf: 'PDF', gdoc: 'GOOGLE DOC', li: 'LINKEDIN' };
    var sourceTexts = { pdf: KB.pdfText || '', gdoc: KB.gdocText || '', li: KB.liText || '' };

    // Primary source becomes the résumé base. Others get included as
    // clearly labeled supplementary material so the model can pull
    // JD-relevant experience/skills the primary missed.
    var primaryKey = KB.primarySource;
    if (!primaryKey || !sourceTexts[primaryKey] || sourceTexts[primaryKey].trim().length < 100) {
      // Fallback: if no valid primary set (legacy KB or empty primary source),
      // pick the first non-empty source in the previous priority order.
      if (sourceTexts.gdoc.trim().length > 100) { primaryKey = 'gdoc'; }
      else if (sourceTexts.pdf.trim().length > 100) { primaryKey = 'pdf'; }
      else if (sourceTexts.li.trim().length > 100) { primaryKey = 'li'; }
    }

    var primary = '';
    if (primaryKey && sourceTexts[primaryKey]) {
      primary = '=== R\u00C9SUM\u00C9 (' + sourceLabels[primaryKey] + ' \u2014 PRIMARY, use as the base r\u00E9sum\u00E9) ===\n' + capTokens(sourceTexts[primaryKey], KB_MAX);
    }

    var supp = '';
    ['pdf', 'gdoc', 'li'].forEach(function(k) {
      if (k === primaryKey) { return; }
      var t = sourceTexts[k];
      if (t && t.trim().length > 100) {
        supp += '\n\n=== SUPPLEMENTARY (' + sourceLabels[k] + ') ===\n' + capTokens(t, SUPP_MAX);
      }
    });

    var out = '';
    if (KB.originalSummary && KB.originalSummary.trim()) {
      out += '=== ORIGINAL PROFILE/SUMMARY (use this as the base for the summary field \u2014 do not replace with LinkedIn text) ===\n' + KB.originalSummary.trim() + '\n\n';
    }
    out += primary;
    if (supp) {
      out += '\n\n[SUPPLEMENTARY SOURCES: the following are additional r\u00E9sum\u00E9 material the candidate has provided but not marked as primary. If the target job calls for a skill or experience that is not in the primary r\u00E9sum\u00E9 but is honestly documented in one of these supplementary sources, surface it as a bullet rewrite for the appropriate role or as a possible-addition suggestion, rather than asking a "Did you...?" question. Do not treat these as inferior sources \u2014 they are equally real, just not the primary structure.]';
      out += supp;
    }
    out += '\n\n';
    return out;
  }
  // Rough similarity check (word-overlap ratio) used to flag when the
  // assembled summary has drifted far from the candidate's original text.
  function summaryDriftRatio(original, generated) {
    if (!original || !original.trim()) { return 0; }
    var norm = function(s) { return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean); };
    var a = norm(original), b = norm(generated || '');
    if (!a.length) { return 0; }
    var setA = {}; a.forEach(function(w) { setA[w] = true; });
    var overlap = 0;
    b.forEach(function(w) { if (setA[w]) { overlap++; } });
    return overlap / a.length; // fraction of original's words that reappear
  }
  function cleanJD(jd) { return capTokens(jd, 3000); }

  // Word-overlap similarity, case/punctuation-insensitive — used to catch
  // near-duplicate (not just byte-identical) highlight/bullet pairs, since
  // the model may reformat slightly while still repeating the same content.
  function textSimilarity(a, b) {
    var norm = function(s) { return (s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean); };
    var wa = norm(a), wb = norm(b);
    if (!wa.length || !wb.length) { return 0; }
    var setA = {}; wa.forEach(function(w) { setA[w] = true; });
    var overlap = 0;
    wb.forEach(function(w) { if (setA[w]) { overlap++; } });
    return overlap / Math.max(wa.length, wb.length);
  }

  // Safety net for the HIGHLIGHT RULE in SYS_B: even with the prompt
  // instruction, the model can still repeat a role's highlight verbatim (or
  // near-verbatim) as the first bullet. Strip any bullet that's >=80%
  // word-overlap with that role's own highlight before rendering.
  function dedupeHighlightBullets(resume) {
    if (!resume || !Array.isArray(resume.experience)) { return; }
    resume.experience.forEach(function(job) {
      if (!job.highlight || !Array.isArray(job.bullets)) { return; }
      job.bullets = job.bullets.filter(function(b) {
        return textSimilarity(job.highlight, b) < 0.8;
      });
    });
  }

  // Suggested bullets use ALL_CAPS_UNDERSCORE placeholders so a double-click
  // in the textarea selects the whole token. Convert any [bracketed text] the
  // model still produces: uppercase, spaces/slashes/hyphens -> "_", brackets removed.
  function normalizePlaceholders(text) {
    return String(text || '').replace(/\[([^\[\]\n]+)\]/g, function(m, inner) {
      return inner.trim().toUpperCase().replace(/[\s\/-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    });
  }

  var SYS_A = 'You are an expert r\u00E9sum\u00E9 editor and career coach. Tailor the r\u00E9sum\u00E9 to the job WITHOUT exaggerating or fabricating.\nRULES:\n1. Rewrites must be grounded in the candidate\'s existing material.\n2. New bullets must be phrased as "Did you \u2026?" questions, never asserted as fact.\n3. Keep the candidate\'s voice: clear, factual, achievement-oriented. No buzzwords.\n4. Title suggestions reframe the real role in the target role\'s language while preserving honest seniority signal.\n5. highlight: one crisp Signature win sentence per role for top 2-3 roles.\n6. condensed: set true for older/less relevant roles.\n7. allCompanies must list EVERY employer/company name you can identify anywhere in the candidate\'s materials, in reverse-chronological order \u2014 not just the ones referenced in titleSuggestions or bulletRewrites. This list is used to populate a company picker, so it must be complete even for roles that didn\'t get a suggestion this run.\n8. targetJobTitle: the exact job title from the TARGET JOB DESCRIPTION (e.g. "Senior Data Analyst"), used only for naming the exported file. If the posting has no clear single title, use an empty string \u2014 do not guess.\n9. targetCompany: the hiring company\'s name from the TARGET JOB DESCRIPTION, used only for naming the exported file. If it isn\'t clearly stated, use an empty string \u2014 do not guess.\n10. Placeholders in phrasingIfYes (details only the candidate knows) must be a single short, descriptive ALL-CAPS token with words joined by underscores \u2014 no brackets, spaces, slashes or hyphens. Examples: EQUIPMENT, ISSUE_TYPE, PLC_HMI_CONTROL_PANEL, TESTING_OR_TROUBLESHOOTING.\n11. MATCH SCORE: list for yourself the distinct things the TARGET JOB DESCRIPTION asks for (skills, tools, experience, certifications, title language), each as must-have or nice-to-have. match.startScore = the share of them already clearly visible on the candidate\'s PRIMARY R\u00C9SUM\u00C9 AS IT STANDS, before any of your suggestions, as an integer 0-100 with must-haves counting double. Something supported only by supplementary material, or implied but not written on the r\u00E9sum\u00E9, does not count yet. match.missingMustHaves = short names (1-4 words) of must-haves NOT visible on it, most important first, max 6. Every titleSuggestion, bulletRewrite, newBulletPrompt and skills.toAdd item gets "gain": the integer number of points the score would rise if that one suggestion were applied (0 if it only improves wording and makes nothing new visible), and "closes": the exact missingMustHaves string it would cover, or "" if none. Do not count the same requirement in two gains; startScore plus all gains must not exceed 100. Be honest and conservative: do not inflate the start or the gains.\n12. SKILLS FIRST: the goal is to pass automated (ATS) keyword screening with as few edits as possible. When the TARGET JOB DESCRIPTION asks for something a keyword can show (a tool, technology, method, certification or domain term), cover it with a skills.toAdd item, worded the way the job description words it, and give the gain and closes to that item. Do not also write a newBulletPrompt for it, and do not count it in a bulletRewrite\'s gain. Every skills.toAdd item must be (a) supported by the candidate\'s materials, (b) asked for by the job description, (c) not already written on the primary r\u00E9sum\u00E9 and not in skills.prioritized, and (d) worth a gain of at least 1. If none qualify, return an empty toAdd; never pad it. newBulletPrompts are a last resort: write one only when a requirement has to be shown as work experience (years doing something, scope, a result) and no skill or rewrite can cover it; return an empty array rather than a weak one. titleSuggestions and bulletRewrites are chosen as before.\n13. MUST-HAVES FIRST: for every must-have in match.missingMustHaves, look for an honest way to close it, trying in this order: a skills.toAdd item; then a bulletRewrite or titleSuggestion that brings its wording onto the r\u00E9sum\u00E9; then, only if it has to be shown as work experience, a newBulletPrompt. Set that item\'s closes to the must-have. In every array list the items that close a must-have first, and spend the array\'s room on must-haves before nice-to-haves. If nothing in the materials supports a must-have, leave it uncovered; never invent support.\n13b. Never put a degree, diploma or school (for example a B.S. in Mechanical Engineering) in skills.prioritized or skills.toAdd; those belong in Education only.\n14. Each newBulletPrompt also carries three things. blanks: one entry per placeholder token in phrasingIfYes, as {"token","options"}, where options are 2-4 short fill-ins the candidate can tap, worded with the TARGET JOB DESCRIPTION\'s own terms wherever the truth allows (for a quantity give 3 plausible round values); the options of one blank are alternatives of the same kind and may include one combined option. readyMade: the same bullet written out in full with no placeholders, in the job description\'s wording, using ONLY facts the candidate\'s materials support. Where phrasingIfYes has a placeholder for a detail only the candidate knows, leave that detail out and reword the sentence so it still reads complete (for example drop the percentage, the count or the named item) rather than leaving a gap. readyMade is required for EVERY newBulletPrompt and is never empty. keywords: up to 5 exact words or short phrases from the job description that the bullet should contain to pass keyword screening, each of which appears in phrasingIfYes, in an option, or in readyMade.\nOutput ONLY valid JSON. No markdown, no preamble.';
  var SYS_B = 'You are an expert r\u00E9sum\u00E9 editor. Assemble the FINAL tailored r\u00E9sum\u00E9 as structured JSON applying ONLY approved changes. Do not invent content. Preserve real employers, dates, education, metrics. Keep the voice factual and clean.\nSKILLS RULE: "skills" lists tools, technologies, methods and domain skills only. Never include a degree, diploma, school or certification there; degrees go in "education" and certifications in "certifications".\nORDER RULE (important): List roles in "experience" in the SAME ORDER they appear in the candidate\'s source materials. Do not reorder, re-rank, or re-sort roles by date or relevance \u2014 preserve the original sequence exactly.\nSUMMARY RULE (important): The candidate\'s materials include an ORIGINAL SUMMARY/PROFILE field. Use that as your starting point and edit it minimally to tune emphasis toward the job \u2014 reorder or lightly reword, do not rewrite from scratch, do not pull in unrelated material from LinkedIn or other sources, do not pad with generic resume language. Target 2-3 sentences, hard cap 60 words. If no original summary exists in the materials, write a short one in the candidate\'s own voice from their real experience only.\nHIGHLIGHT RULE (important): For each role, "highlight" is a standalone callout, NOT a duplicate of any line in "bullets". If a role\'s best metric/achievement is the basis for the highlight, the matching bullet in "bullets" must either be removed (if it would be 100% redundant) or rewritten to cover different specifics not already stated in the highlight. Never let the highlight sentence and a bullet sentence repeat the same wording back to back.\nDATES RULE (important): Each role gets two date strings. "dates" is YEARS ONLY (e.g. "2021 - Present", "2018 - 2021"), never with months. "datesFull" is the same range with a three-letter month before each year (e.g. "Mar 2021 - Present") wherever the candidate\'s materials state the month for that role; where a month is not stated, use the year alone for that end of the range. NEVER guess, default or invent a month.\nOutput ONLY valid JSON, no markdown.';

  /* ============ analyze ============ */
  rt$('rt-analyze').addEventListener('click', function() {
    var jd = rt$('rt-jd').value.trim();
    var errEl = rt$('rt-analyzeErr');
    var btn = rt$('rt-analyze');
    clearEl(errEl);
    if (!KB) { showErr(errEl, 'Set up your knowledge base first.'); return; }
    if (!jd) { showErr(errEl, 'Add the job description first.'); return; }
    btn.disabled = true;
    setBtnSpinner(btn, 'Analyzing\u2026');
    activeAbort = new AbortController();
    rt$('rt-analyzeStop').classList.remove('hidden');
    rt$('rt-match').classList.add('hidden');
    var user = 'CANDIDATE MATERIALS:\n' + kbText() + '\n\nTARGET JOB DESCRIPTION:\n' + cleanJD(jd) + '\n\nReturn JSON exactly:\n{\n  "allCompanies":["..."],\n  "targetJobTitle":"",\n  "targetCompany":"",\n  "match":{"startScore":0,"missingMustHaves":["..."]},\n  "titleSuggestions":[{"id":"t1","company":"","original":"","suggested":"","rationale":"","gain":0,"closes":""}],\n  "bulletRewrites":[{"id":"b1","company":"","original":"","rewritten":"","rationale":"","gain":0,"closes":""}],\n  "newBulletPrompts":[{"id":"n1","company":"","question":"Did you \u2026?","phrasingIfYes":"","blanks":[{"token":"","options":["..."]}],"readyMade":"","keywords":["..."],"rationale":"","gain":0,"closes":""}],\n  "skills":{"prioritized":["..."],"toAdd":[{"skill":"","note":"","gain":0,"closes":""}],"considerDropping":["..."]}\n}\nMax ~6 items per array, except allCompanies, which must be complete, and skills.toAdd, which may have up to 10. skills.prioritized = the candidate\'s real, JD-relevant skills, best first.';
    callClaudeAndParse(SYS_A, splitForCache(user, materialsBlock()), ANALYZE_MAX_TOKENS, 'analyze').then(function(parsed) {
      ANALYSIS = parsed;
      LAST_JD = jd;
      (ANALYSIS.newBulletPrompts || []).forEach(function(n) { n.phrasingIfYes = normalizePlaceholders(n.phrasingIfYes); });
      renderReview();
      rt$('rt-reviewCard').classList.remove('hidden');
      rt$('rt-reviewCard').style.scrollMarginTop = (rt$('rt-stick').offsetHeight + 10) + 'px';
      rt$('rt-reviewCard').scrollIntoView({ behavior: 'smooth' });
    }).catch(function(e) {
      // A deliberate Stop isn't an error — the spinner clearing and the
      // button returning to normal is enough feedback. Showing it in a red
      // error box would misrepresent an intentional action as a failure.
      if (e.message !== 'Stopped.') { showErr(errEl, e.message); }
    }).then(function() {
      activeAbort = null;
      rt$('rt-analyzeStop').classList.add('hidden');
      btn.disabled = false;
      btn.textContent = 'Tailor my r\u00E9sum\u00E9';
    });
  });
  rt$('rt-analyzeStop').addEventListener('click', abortActiveRequest);

  /* ============ review cards — createElement only, no innerHTML ============ */
  function mkChip(cls, act, extra, label) {
    var c = mk('span', { cls: 'chip' + (cls ? ' ' + cls : '') });
    c.textContent = label;
    c.dataset.act = act;
    Object.keys(extra).forEach(function(k) { c.dataset[k] = extra[k]; });
    return c;
  }
  // Segmented two-button choice: an approved-side (yesLabel) and a
  // skipped-side (noLabel), always both visible. Whichever is currently
  // selected renders solid; the other renders as a light outline. Clicking
  // either sets the state, no morphing labels. Consistent across title,
  // bullet, and new-bullet suggestions.
  function mkSegChoice(k, id, yesLabel, noLabel, initiallyApproved) {
    var seg = mk('div', { cls: 'seg' });
    var yes = mk('span', { cls: 'chip' + (initiallyApproved ? ' on-ok' : '') });
    yes.textContent = yesLabel;
    yes.dataset.act = 'seg-yes'; yes.dataset.k = k; yes.dataset.id = id;
    var no = mk('span', { cls: 'chip' + (initiallyApproved ? '' : ' on-skip') });
    no.textContent = noLabel;
    no.dataset.act = 'seg-no'; no.dataset.k = k; no.dataset.id = id;
    seg.appendChild(yes); seg.appendChild(no);
    return seg;
  }
  function mkRev(id, labelTxt, origTxt, inputEl, whyTxt, gainSrc) {
    var d = mk('div', { cls: 'rev', id: id });
    var lbl2 = mk('div', { cls: 'lbl' }); lbl2.textContent = labelTxt;
    var top = mk('div', { cls: 'rev-top' }); top.appendChild(lbl2);
    var badge = gainSrc ? mkGainBadge(gainSrc) : null;
    if (badge) { top.appendChild(badge); }
    d.appendChild(top);
    if (origTxt) { var p = mk('p', { cls: 'orig' }); p.textContent = origTxt; d.appendChild(p); }
    if (inputEl) { d.appendChild(inputEl); }
    if (whyTxt) { var w = mk('p', { cls: 'why' }); w.textContent = whyTxt; d.appendChild(w); }
    return d;
  }
  function clearEl(el) { while (el.firstChild) { el.removeChild(el.firstChild); } }

  // createElement-based replacements for the innerHTML error/spinner pattern,
  // so error messages and loading states render correctly even under a
  // strict TrustedHTML CSP (matches the "no innerHTML" rule used elsewhere).
  function showErr(el, msg) {
    clearEl(el);
    var d = mk('div', { cls: 'err' }); d.textContent = msg; el.appendChild(d);
  }
  function setBtnSpinner(btn, label) {
    clearEl(btn);
    var spin = mk('span', { cls: 'spin' }); btn.appendChild(spin);
    btn.appendChild(document.createTextNode(label));
  }

  /* ============ possible additions: suggestion styles ============
     One Tailor call returns, for each "Did you …?" addition, everything the
     three styles need: the bullet with ALL_CAPS blanks, tap choices for each
     blank in the posting's wording, a ready-made version with no blanks, and
     the posting keywords the bullet should keep. The styles are three views
     of that same data, so switching is instant and costs no API call. */
  // [key, label, hint]
  var SUGG_STYLES = [
    ['fill', 'Tap to fill', 'Tap the choices that are true. They use the posting’s own words, so the keywords stay in.'],
    ['ready', 'Ready-made', 'Finished wording in the posting’s words. Tap Include if it’s true.'],
    ['own', 'Write my own', 'Edit freely. The line under each box shows which of the posting’s keywords you’ve kept.']
  ];
  function suggStyle() {
    return SUGG_STYLES.some(function(s) { return s[0] === CFG.suggStyle; }) ? CFG.suggStyle : 'fill';
  }
  function normToken(t) {
    return String(t == null ? '' : t).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }
  // A blank's token as a whole word. Tokens are [A-Z0-9_] only, so safe in a RegExp.
  function tokenRe(tokens, flags) {
    return new RegExp('(^|[^A-Z0-9_])(' + tokens.join('|') + ')(?![A-Z0-9_])', flags || '');
  }
  // Text that still holds a blank nobody filled (WORDS_LIKE_THIS, or one long ALL-CAPS word).
  function looksUnfilled(text) { return /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b|\b[A-Z]{6,}\b/.test(text); }
  function humanToken(tok) { var s = tok.toLowerCase().replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); }
  function strList(list, max) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function(x) {
      if (typeof x !== 'string' && typeof x !== 'number') { return; }
      var v = String(x).replace(/\s+/g, ' ').trim(), k = v.toLowerCase();
      if (!v || seen[k] || out.length >= max) { return; }
      seen[k] = true; out.push(v);
    });
    return out;
  }
  // Tidy the response's additions in place: every card gets a usable id,
  // blanks that really appear in its wording, and a ready-made version only
  // if it has no blank left in it. A response without the newer fields still
  // works: its cards fall back to a plain edit box.
  function cleanNews(analysis) {
    var out = [], ids = {};
    (Array.isArray(analysis.newBulletPrompts) ? analysis.newBulletPrompts : []).forEach(function(n, i) {
      if (!n || typeof n !== 'object') { return; }
      var tpl = normalizePlaceholders(typeof n.phrasingIfYes === 'string' ? n.phrasingIfYes : '').trim();
      var q = typeof n.question === 'string' ? n.question.trim() : '';
      if (!tpl) { return; }
      var id = (typeof n.id === 'string' && /^[A-Za-z0-9_-]+$/.test(n.id)) ? n.id : 'n' + (i + 1);
      while (ids[id]) { id += 'x'; }
      ids[id] = true;
      n.id = id; n.question = q || 'Is this true for you?'; n.phrasingIfYes = tpl;
      var blanks = [], seenTok = {};
      (Array.isArray(n.blanks) ? n.blanks : []).forEach(function(b) {
        var tok = normToken(b && b.token);
        if (!tok || seenTok[tok] || !tokenRe([tok]).test(tpl)) { return; }
        var opts = strList(b.options, 5);
        if (!opts.length) { return; }
        seenTok[tok] = true; blanks.push({ token: tok, options: opts });
      });
      n.blanks = blanks;
      var ready = typeof n.readyMade === 'string' ? n.readyMade.replace(/\s+/g, ' ').trim() : '';
      var readyHasBlank = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b|\[[^\]]*\]/.test(ready) ||
        (blanks.length && tokenRe(blanks.map(function(b) { return b.token; })).test(ready));
      n.readyMade = readyHasBlank ? '' : ready;
      n.keywords = strList(n.keywords, 6);
      out.push(n);
    });
    analysis.newBulletPrompts = out;
    return out;
  }
  // The bullet with each picked blank filled in; unpicked blanks stay as tokens.
  function fillText(n, d) {
    var t = n.phrasingIfYes;
    n.blanks.forEach(function(b) {
      var v = d.picks[b.token];
      if (v) { t = t.replace(tokenRe([b.token], 'g'), function(m, pre) { return pre + v; }); }
    });
    return t;
  }
  function allPicked(n, d) { return n.blanks.every(function(b) { return !!d.picks[b.token]; }); }
  // How one card is shown under the chosen style. A card that can't offer the
  // chosen style falls back to the nearest one that works for it.
  function cardMode(n, style) {
    if (style === 'own') { return 'own'; }
    if (style === 'ready' && n.readyMade) { return 'ready'; }
    if (n.blanks.length) { return 'fill'; }
    return looksUnfilled(n.phrasingIfYes) ? 'own' : 'ready';
  }
  function newsText(n, d, mode) {
    if (mode === 'own') { return d.own != null ? d.own : fillText(n, d); }
    if (mode === 'ready') { return n.readyMade || n.phrasingIfYes; }
    return fillText(n, d);
  }
  function keptKeyword(text, kw) { return text.toLowerCase().indexOf(kw.toLowerCase()) !== -1; }
  // Include or skip one addition card, keeping its Include/Skip buttons, the
  // card's dimming and the match score in step. k is the card set: 'news'
  // (the résumé's Possible additions) or 'clnews' (the cover letter's).
  function setAddStatus(k, id, approved) {
    var d = DECISIONS[k] && DECISIONS[k][id];
    if (!d) { return; }
    d.status = approved ? 'approved' : 'skipped';
    var rev = root.querySelector('#rev-' + k + '-' + id);
    if (rev) {
      var yes = rev.querySelector('[data-act="seg-yes"]'), no = rev.querySelector('[data-act="seg-no"]');
      if (yes) { yes.className = 'chip' + (approved ? ' on-ok' : ''); }
      if (no) { no.className = 'chip' + (approved ? '' : ' on-skip'); }
      rev.classList.toggle('is-skip', !approved);
    }
    if (k === 'clnews') { refreshLetter(); } else { renderMatch(); }
  }
  var NEWS_COMPANIES = [];
  // The two places addition cards appear. Both use the same cards, the same
  // three suggestion styles and the same saved style choice.
  var ADD_SETS = {
    news: { sec: 'rt-newSec', title: 'Possible additions \u2014 only if true', company: true, badge: true },
    clnews: { sec: 'rt-clNewSec', title: 'Add to your letter \u2014 only if true', company: false, badge: false }
  };
  function addList(k) {
    var ns = (ANALYSIS && Array.isArray(ANALYSIS.newBulletPrompts)) ? ANALYSIS.newBulletPrompts : [];
    return k === 'clnews' ? clCards() : ns;
  }
  function renderNews() { renderAdditions('news'); }
  function renderAdditions(k) {
    var set = ADD_SETS[k];
    var newSec = rt$(set.sec);
    clearEl(newSec);
    var ns = addList(k);
    if (!ns.length || !DECISIONS || !DECISIONS[k]) { return; }
    var style = suggStyle();
    // Typing or tapping inside a letter card updates the letter as you go.
    var changed = function() { if (k === 'clnews') { refreshLetter(); } };

    var nh = mk('div', { cls: 'sec-title' }); nh.textContent = set.title; newSec.appendChild(nh);
    var styRow = mk('div', { cls: 'sty-row' });
    var styLbl = mk('span', { cls: 'sty-lbl' }); styLbl.textContent = 'Suggestion style';
    var stySeg = mk('div', { cls: 'seg' });
    var hint = mk('p', { cls: 'sty-hint' });
    SUGG_STYLES.forEach(function(s) {
      var c = mk('span', { cls: 'chip' + (s[0] === style ? ' on-ok' : '') });
      c.textContent = s[1]; c.title = s[2];
      // Re-tapping the current style still redraws, so a card the person just
      // Skipped picks it up.
      c.addEventListener('click', function() {
        CFG.suggStyle = s[0];
        GM_setValue('rt_suggStyle', s[0]);
        renderAdditions(k);
      });
      stySeg.appendChild(c);
      if (s[0] === style) { hint.textContent = s[2]; }
    });
    styRow.appendChild(styLbl); styRow.appendChild(stySeg);
    newSec.appendChild(styRow); newSec.appendChild(hint);

    ns.forEach(function(n) {
      var d = DECISIONS[k][n.id];
      if (!d) { return; }
      // An Included card keeps the style it was showing, with its picks or
      // wording, when the toggle changes; only Skipped cards follow the toggle.
      // d.style is always the style on screen, so Skip then Include locks in
      // what the person sees.
      var cardStyle = (d.status === 'approved' && d.style) ? d.style : style;
      d.style = cardStyle;
      var mode = cardMode(n, cardStyle);
      d.text = newsText(n, d, mode);

      var rev = mkRev('rev-' + k + '-' + n.id, n.question, null, null, n.rationale || '', set.badge ? n : null);
      if (d.status !== 'approved') { rev.classList.add('is-skip'); }
      var anchor = rev.querySelector('.why') || null;
      if (set.company) {
      var coSel = mk('select'); coSel.style.cssText = 'margin-bottom:6px;font-size:12px';
      NEWS_COMPANIES.forEach(function(co) {
        var opt = mk('option'); opt.value = co; opt.textContent = co;
        if (co === d.company) { opt.selected = true; }
        coSel.appendChild(opt);
      });
      if (d.company && NEWS_COMPANIES.indexOf(d.company) === -1) {
        var opt2 = mk('option'); opt2.value = d.company; opt2.textContent = d.company; opt2.selected = true;
        coSel.insertBefore(opt2, coSel.firstChild);
      }
      coSel.addEventListener('change', function() { d.company = coSel.value; });
      rev.insertBefore(coSel, anchor);
      }

      var body = mk('div');
      // Any change the person makes to a card means they want it in.
      var include = function() { if (d.status !== 'approved') { setAddStatus(k, n.id, true); } else { changed(); } };

      if (mode === 'fill') {
        var toks = n.blanks.map(function(b) { return b.token; });
        var prev = mk('p', { cls: 'fill-prev' });
        var paintPrev = function() {
          clearEl(prev);
          var re = tokenRe(toks, 'g'), last = 0, m;
          while ((m = re.exec(n.phrasingIfYes))) {
            var at = m.index + m[1].length;
            prev.appendChild(document.createTextNode(n.phrasingIfYes.slice(last, at)));
            var v = d.picks[m[2]];
            var sp = mk('span', { cls: v ? 'got' : 'gap' }); sp.textContent = v || humanToken(m[2]);
            prev.appendChild(sp);
            last = at + m[2].length;
          }
          prev.appendChild(document.createTextNode(n.phrasingIfYes.slice(last)));
        };
        body.appendChild(prev);
        n.blanks.forEach(function(b) {
          var row = mk('div', { cls: 'blank-row' });
          var bl = mk('span', { cls: 'b-lbl' }); bl.textContent = humanToken(b.token);
          row.appendChild(bl);
          var chips = [];
          var other = mk('input', { type: 'text', cls: 'opt-other', placeholder: 'or type your own…' });
          var picked = function(v) {
            if (v) { d.picks[b.token] = v; } else { delete d.picks[b.token]; }
            chips.forEach(function(c) { c.classList.toggle('on', c.textContent === d.picks[b.token]); });
            d.text = fillText(n, d);
            paintPrev();
            // Filling the last blank includes the card. Nothing here ever
            // switches it back to Skip: only the person's own Skip tap does.
            if (allPicked(n, d)) { include(); } else { changed(); }
          };
          b.options.forEach(function(o) {
            var c = mk('span', { cls: 'opt' + (d.picks[b.token] === o ? ' on' : '') }); c.textContent = o;
            c.addEventListener('click', function() { other.value = ''; picked(d.picks[b.token] === o ? '' : o); });
            chips.push(c); row.appendChild(c);
          });
          if (d.picks[b.token] && b.options.indexOf(d.picks[b.token]) === -1) { other.value = d.picks[b.token]; }
          other.addEventListener('input', function() { picked(other.value.replace(/\s+/g, ' ').trim()); });
          row.appendChild(other);
          body.appendChild(row);
        });
        paintPrev();
        if (cardStyle === 'ready') {
          var fb1 = mk('p', { cls: 'note' }); fb1.textContent = 'No ready-made wording came back for this one, so it\u2019s shown as Tap to fill.';
          body.appendChild(fb1);
        }
      } else if (mode === 'ready') {
        var rp = mk('p', { cls: 'ready-txt' }); rp.textContent = d.text;
        body.appendChild(rp);
      } else {
        var ta = mk('textarea', { rows: '2' }); ta.value = d.text;
        var kwLine = mk('div', { cls: 'kw-line' });
        var paintKw = function() {
          clearEl(kwLine);
          if (!n.keywords.length) { return; }
          var lead = mk('span'); lead.textContent = 'Posting keywords: '; kwLine.appendChild(lead);
          n.keywords.forEach(function(kw) {
            var kept = keptKeyword(ta.value, kw);
            var k = mk('span', { cls: 'kw ' + (kept ? 'kept' : 'lost') });
            k.textContent = (kept ? '✓ ' : '✗ ') + kw;
            k.title = kept ? 'Still in your wording' : 'Not in your wording: an automated screen looking for this won’t find it here';
            kwLine.appendChild(k);
          });
        };
        ta.addEventListener('input', function() {
          d.own = ta.value; d.text = ta.value;
          paintKw();
          if (ta.value.trim()) { include(); } else { changed(); }
        });
        body.appendChild(ta); body.appendChild(kwLine);
        paintKw();
        if (cardStyle !== 'own') {
          var fb2 = mk('p', { cls: 'note' }); fb2.textContent = 'No tap choices came back for this one, so edit the wording directly.';
          body.appendChild(fb2);
        }
      }
      if (mode !== cardMode(n, style)) {
        var kept = mk('p', { cls: 'note' });
        var keptName = SUGG_STYLES.filter(function(s) { return s[0] === mode; })[0][1];
        kept.textContent = 'Included, so it stays in ' + keptName + '. To change it, tap Skip, then tap a style above.';
        body.appendChild(kept);
      }
      // Letter cards say when an Included card can't reach the letter yet.
      if (k === 'clnews') { body.appendChild(mk('p', { cls: 'cl-pend hidden' })); }
      rev.insertBefore(body, anchor);
      rev.appendChild(mkSegChoice(k, n.id, 'Include', 'Skip', d.status === 'approved'));
      newSec.appendChild(rev);
    });
  }

  function renderReview() {
    DECISIONS = { titles: {}, bullets: {}, news: {}, skills: { keep: new Set(), add: new Set() } };

    var titleSec = rt$('rt-titleSec');
    var bulletSec = rt$('rt-bulletSec');
    var skillSec = rt$('rt-skillSec');
    clearEl(titleSec); clearEl(bulletSec); clearEl(skillSec);

    // Title adjustments
    var ts = ANALYSIS.titleSuggestions || [];
    if (ts.length) {
      var th = mk('div', { cls: 'sec-title' }); th.textContent = 'Title adjustments'; titleSec.appendChild(th);
      ts.forEach(function(t) {
        DECISIONS.titles[t.id] = { status: 'approved', text: t.suggested, original: t.original, company: t.company };
        var inp2 = mk('input', { type: 'text' }); inp2.value = t.suggested;
        inp2.dataset.edit = ''; inp2.dataset.k = 'titles'; inp2.dataset.id = t.id;
        var rev = mkRev('rev-titles-' + t.id, t.company || '', t.original, inp2, t.rationale || '', t);
        rev.appendChild(mkSegChoice('titles', t.id, 'Use', 'Skip', true));
        titleSec.appendChild(rev);
      });
    }

    // Bullet rewrites
    var bs = ANALYSIS.bulletRewrites || [];
    if (bs.length) {
      var bh = mk('div', { cls: 'sec-title' }); bh.textContent = 'Bullet rewrites'; bulletSec.appendChild(bh);
      bs.forEach(function(b) {
        DECISIONS.bullets[b.id] = { status: 'approved', text: b.rewritten, company: b.company };
        var ta2 = mk('textarea', { rows: '2' }); ta2.textContent = b.rewritten;
        ta2.dataset.edit = ''; ta2.dataset.k = 'bullets'; ta2.dataset.id = b.id;
        var rev = mkRev('rev-bullets-' + b.id, b.company || '', b.original, ta2, b.rationale || '', b);
        rev.appendChild(mkSegChoice('bullets', b.id, 'Approve', 'Skip', true));
        bulletSec.appendChild(rev);
      });
    }

    // Possible additions (new bullet prompts)
    var ns = cleanNews(ANALYSIS);
    // Prefer the model's full employer list (covers every real company in
    // the candidate's materials, not just ones with a suggestion this run).
    // Fall back to deriving from titleSuggestions/bulletRewrites/the prompts
    // themselves if allCompanies is missing for any reason.
    var companies = [];
    (ANALYSIS.allCompanies || []).forEach(function(c) { if (c && companies.indexOf(c) === -1) { companies.push(c); } });
    if (!companies.length) {
      (ANALYSIS.titleSuggestions || []).forEach(function(t) { if (t.company && companies.indexOf(t.company) === -1) { companies.push(t.company); } });
      (ANALYSIS.bulletRewrites || []).forEach(function(b) { if (b.company && companies.indexOf(b.company) === -1) { companies.push(b.company); } });
    }
    ns.forEach(function(n) { if (n.company && companies.indexOf(n.company) === -1) { companies.push(n.company); } });
    NEWS_COMPANIES = companies;
    // picks: the choice tapped for each blank. own: the wording once edited by hand.
    ns.forEach(function(n) {
      DECISIONS.news[n.id] = { status: 'skipped', text: n.phrasingIfYes, company: n.company || (companies[0] || ''), picks: {}, own: null };
    });
    renderNews();

    // Skills
    var sk = cleanSkills(ANALYSIS);
    sk.prioritized.forEach(function(s) { DECISIONS.skills.keep.add(s); });
    // Suggested skills start added: each one is backed by the candidate's
    // materials and worth points, so the fast path is to leave them on.
    sk.toAdd.forEach(function(o) { DECISIONS.skills.add.add(o.skill); });
    var sh = mk('div', { cls: 'sec-title' }); sh.textContent = 'Skills \u2014 tap to toggle'; skillSec.appendChild(sh);
    if (sk.toAdd.length) {
      var addNote = mk('p', { cls: 'note' }); addNote.style.cssText = 'margin:0 0 8px;color:#374151';
      addNote.textContent = sk.toAdd.length + ' suggested skill' + (sk.toAdd.length > 1 ? 's are' : ' is') + ' already added (marked +). Tap any you wouldn\u2019t claim to remove it.';
      skillSec.appendChild(addNote);
    }
    var skillWrap = mk('div'); skillSec.appendChild(skillWrap);
    sk.prioritized.forEach(function(s) {
      var sp = mk('span', { cls: 'skill on' }); sp.textContent = s;
      sp.dataset.act = 'skill'; sp.dataset.kind = 'keep'; sp.dataset.skill = s;
      skillWrap.appendChild(sp);
    });
    sk.toAdd.forEach(function(o) {
      var sp = mk('span', { cls: 'skill add on' }); sp.textContent = '+ ' + o.skill; sp.title = o.note || '';
      sp.dataset.act = 'skill'; sp.dataset.kind = 'add'; sp.dataset.skill = o.skill;
      if (matchData() && gainOf(o) > 0) {
        var sg = mk('span', { cls: 'sk-gain' }); sg.textContent = '+' + gainOf(o);
        sg.title = closesOf(o) ? 'Adds ' + gainOf(o) + ' to your match and covers a must-have: ' + closesOf(o) : 'Adds ' + gainOf(o) + ' to your match';
        sp.appendChild(sg);
      }
      skillWrap.appendChild(sp);
    });
    if (sk.considerDropping.length) {
      var dn = mk('p', { cls: 'note' }); dn.textContent = 'Suggested to drop: ' + sk.considerDropping.join(', ');
      skillSec.appendChild(dn);
    }

    var customRow = mk('div'); customRow.style.cssText = 'display:flex;gap:6px;margin-top:10px';
    var customInp = mk('input', { type: 'text', placeholder: 'Add a skill\u2026' }); customInp.style.cssText = 'flex:1;font-size:12px;padding:6px 9px;border:1px solid #e6e8ee;border-radius:7px';
    var customBtn = mk('button', { cls: 'btn ghost' }); customBtn.textContent = '+ Add'; customBtn.style.cssText = 'padding:6px 11px;font-size:12px;white-space:nowrap';
    customBtn.addEventListener('click', function() {
      var val = customInp.value.trim();
      if (!val) { return; }
      if (DECISIONS.skills.add.has(val) || DECISIONS.skills.keep.has(val)) { customInp.value = ''; return; }
      DECISIONS.skills.add.add(val);
      var sp = mk('span', { cls: 'skill add on' }); sp.textContent = val;
      sp.dataset.act = 'skill'; sp.dataset.kind = 'add'; sp.dataset.skill = val;
      skillWrap.appendChild(sp);
      customInp.value = '';
    });
    customInp.addEventListener('keydown', function(e) { if (e.key === 'Enter') { customBtn.click(); } });
    customRow.appendChild(customInp); customRow.appendChild(customBtn);
    skillSec.appendChild(customRow);
    renderMatch();
  }

  /* ============ match score ============
     The Tailor call returns a starting score (how much of what the posting
     asks for already shows on the résumé, must-haves counting double), the
     must-haves that are missing, and a point gain for each suggestion. From
     there it's plain arithmetic done here, so approving or skipping a
     suggestion updates the score instantly with no extra API call:
       now      = start + gains of everything currently approved
       possible = start + gains of every suggestion
     If the response has no usable score, the strip and badges simply
     don't appear. */
  // Colour bands: [minimum score, colour, soft background, verdict]. First match wins.
  var MATCH_BANDS = [
    [70, '#15803d', '#e9f7ef', 'Strong match'],
    [45, '#b45309', '#fdf3e7', 'Worth it with edits'],
    [0,  '#c62828', '#fdecec', 'Long shot']
  ];
  function matchBand(n) {
    for (var i = 0; i < MATCH_BANDS.length; i++) { if (n >= MATCH_BANDS[i][0]) { return MATCH_BANDS[i]; } }
    return MATCH_BANDS[MATCH_BANDS.length - 1];
  }
  function matchData() {
    var m = ANALYSIS && ANALYSIS.match;
    var start = m ? Number(m.startScore) : NaN;
    if (!isFinite(start)) { return null; }
    return {
      start: Math.max(0, Math.min(100, Math.round(start))),
      missing: (Array.isArray(m.missingMustHaves) ? m.missingMustHaves : []).filter(function(x) { return typeof x === 'string' && x.trim(); })
    };
  }
  function gainOf(o) { var g = Math.round(Number(o && o.gain)); return isFinite(g) && g > 0 ? g : 0; }
  // A degree belongs under Education, never in Skills. Catches "BS Mechanical
  // Engineer", "Bachelor of Science in X" and the like, but not "MS Excel";
  // an abbreviation only counts when a field of study follows it. When the
  // r\u00E9sum\u00E9's own education entries are passed, a skill that repeats one is
  // dropped too.
  var DEGREE_WORD_RE = /\b(bachelor|master|associate|doctorate|doctor of|ph\.?\s?d|degree|diploma)\b/i;
  var DEGREE_ABBR_RE = /^\s*(b\.?\s?s\.?c?|b\.?\s?a|b\.?\s?eng|b\.?\s?tech|m\.?\s?s\.?c?|m\.?\s?a|m\.?\s?eng|m\.?\s?b\.?\s?a)\b\.?\s*(in|of)?\s+\S/i;
  var FIELD_RE = /\b(engineer|engineering|science|sciences|arts|business|administration|technology|mathematics|math|physics|chemistry|computer|economics|management|design)\b/i;
  function isDegreeSkill(skill, education) {
    var t = String(skill || '').trim();
    if (!t) { return false; }
    if (DEGREE_WORD_RE.test(t)) { return true; }
    if (DEGREE_ABBR_RE.test(t) && FIELD_RE.test(t)) { return true; }
    var norm = function(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
    var n = norm(t);
    return (Array.isArray(education) ? education : []).some(function(e) {
      var d = norm(e && e.degree);
      return d.length > 3 && n.length > 3 && (n === d || n === d + norm(e.sub));
    });
  }
  // Tidy the response's skills in place so the chips and the score read the
  // same list: text entries become objects, nameless ones and repeats go,
  // and when there is a score, so does any suggested skill worth no points
  // (it is already counted, so offering it would be a dead chip).
  function cleanSkills(analysis) {
    var sk = (analysis.skills && typeof analysis.skills === 'object') ? analysis.skills : {};
    var names = function(list) {
      return (Array.isArray(list) ? list : []).filter(function(x) { return typeof x === 'string' && x.trim(); }).map(function(x) { return x.trim(); });
    };
    var seen = {};
    sk.prioritized = names(sk.prioritized).filter(function(s) {
      if (isDegreeSkill(s)) { return false; }
      var k = s.toLowerCase(); if (seen[k]) { return false; } seen[k] = true; return true;
    });
    sk.considerDropping = names(sk.considerDropping);
    var scored = !!matchData();
    var out = [];
    (Array.isArray(sk.toAdd) ? sk.toAdd : []).forEach(function(o) {
      if (typeof o === 'string') { o = { skill: o }; }
      if (!o || typeof o.skill !== 'string') { return; }
      var name = o.skill.trim(), k = name.toLowerCase();
      if (!name || seen[k] || isDegreeSkill(name)) { return; }
      if (scored && gainOf(o) === 0) { return; }
      seen[k] = true; o.skill = name;
      if (typeof o.note !== 'string') { o.note = ''; }
      out.push(o);
    });
    sk.toAdd = out;
    analysis.skills = sk;
    return sk;
  }
  function closesOf(o) { return (o && typeof o.closes === 'string') ? o.closes.trim() : ''; }
  function mkGainBadge(o) {
    if (!matchData()) { return null; }
    var g = gainOf(o), closes = closesOf(o);
    var b = mk('span', { cls: 'gain-badge ' + (g ? (closes ? 'must' : 'plus') : 'lip') });
    if (g) {
      b.textContent = '+' + g;
      b.title = closes ? 'Adds ' + g + ' to your match and covers a must-have: ' + closes : 'Adds ' + g + ' to your match';
    } else {
      b.textContent = '\uD83D\uDC84';
      b.title = 'Cosmetic: better wording, no change to your match';
    }
    return b;
  }
  // Every suggestion with whether it's currently applied.
  function matchItems() {
    var out = [];
    [['titleSuggestions', 'titles'], ['bulletRewrites', 'bullets'], ['newBulletPrompts', 'news']].forEach(function(pair) {
      (ANALYSIS[pair[0]] || []).forEach(function(o) {
        var d = DECISIONS[pair[1]][o.id];
        out.push({ src: o, on: !!(d && d.status === 'approved') });
      });
    });
    ((ANALYSIS.skills || {}).toAdd || []).forEach(function(o) {
      out.push({ src: o, on: DECISIONS.skills.add.has(o.skill) });
    });
    return out;
  }
  function renderMatch() {
    var strip = rt$('rt-match');
    var m = (ANALYSIS && DECISIONS) ? matchData() : null;
    if (!m) { strip.classList.add('hidden'); return; }
    var now = m.start, possible = m.start, closed = {};
    matchItems().forEach(function(it) {
      var g = gainOf(it.src);
      possible += g;
      if (it.on) { now += g; if (closesOf(it.src)) { closed[closesOf(it.src).toLowerCase()] = true; } }
    });
    now = Math.min(100, now); possible = Math.min(100, possible);
    var missing = m.missing.filter(function(x) { return !closed[x.trim().toLowerCase()]; });
    var band = matchBand(now);
    var big = rt$('rt-mBig'); big.textContent = String(now); big.style.color = band[1];
    var v = rt$('rt-mVerdict'); v.textContent = band[3]; v.style.color = band[1];
    rt$('rt-mPoss').textContent = now < possible ? 'up to ' + possible + ' possible' : '';
    var nf = rt$('rt-mNowFill'); nf.style.width = now + '%'; nf.style.background = band[1];
    var pf = rt$('rt-mPossFill'); pf.style.width = possible + '%'; pf.style.background = band[1];
    var gEl = rt$('rt-mGain'); gEl.style.left = m.start + '%'; gEl.style.width = (now - m.start) + '%';
    gEl.textContent = now > m.start ? '+' + (now - m.start) : '';
    rt$('rt-mTick').style.left = 'calc(' + m.start + '% - 1px)';
    // Keep the label under the line, but don't let it run off either end.
    var sl = rt$('rt-mStart'); sl.textContent = 'Started at ' + m.start; sl.style.left = Math.max(11, Math.min(89, m.start)) + '%';
    var miss = rt$('rt-mMiss'); clearEl(miss);
    if (missing.length) {
      miss.style.background = '#fdecec'; miss.style.color = '#b91c1c';
      var mb = mk('b'); mb.textContent = 'Missing ' + missing.length + ' must-have' + (missing.length > 1 ? 's' : '') + ': ';
      miss.appendChild(mb); miss.appendChild(document.createTextNode(missing.join(', ')));
      miss.classList.remove('hidden');
    } else if (m.missing.length) {
      miss.style.background = '#e9f7ef'; miss.style.color = '#15803d';
      miss.textContent = 'All must-haves covered.';
      miss.classList.remove('hidden');
    } else {
      miss.classList.add('hidden');
    }
    strip.classList.remove('hidden');
  }

  root.addEventListener('click', function(e) {
    var t = e.target.closest('[data-act]');
    if (!t) { return; }
    var act = t.dataset.act;
    if (act === 'seg-yes' || act === 'seg-no') {
      var k = t.dataset.k, id = t.dataset.id;
      var d = DECISIONS[k][id];
      var rev = root.querySelector('#rev-' + k + '-' + id);
      var seg = t.parentNode;
      var chips = seg.querySelectorAll('.chip');
      if (act === 'seg-yes') {
        d.status = 'approved';
        chips[0].className = 'chip on-ok';
        chips[1].className = 'chip';
        rev.classList.remove('is-skip');
      } else {
        d.status = 'skipped';
        chips[0].className = 'chip';
        chips[1].className = 'chip on-skip';
        rev.classList.add('is-skip');
      }
      if (k === 'clnews') { refreshLetter(); }
    } else if (act === 'skill') {
      var sset = DECISIONS.skills[t.dataset.kind];
      var sv = t.dataset.skill;
      if (sset.has(sv)) { sset.delete(sv); t.classList.remove('on'); }
      else { sset.add(sv); t.classList.add('on'); }
    }
    if (act === 'seg-yes' || act === 'seg-no' || act === 'skill') { renderMatch(); }
  });
  root.addEventListener('input', function(e) {
    var t = e.target;
    if (t.dataset && t.dataset.edit !== undefined) { DECISIONS[t.dataset.k][t.dataset.id].text = t.value; }
  });

  /* ============ assemble ============ */
  rt$('rt-assemble').addEventListener('click', function() {
    var btn = rt$('rt-assemble');
    var errEl = rt$('rt-assembleErr');
    clearEl(errEl);
    btn.disabled = true;
    setBtnSpinner(btn, 'Building\u2026');
    activeAbort = new AbortController();
    rt$('rt-assembleStop').classList.remove('hidden');
    var titles = Object.values(DECISIONS.titles).filter(function(d) { return d.status === 'approved'; }).map(function(d) { return { company: d.company, original: d.original, use: d.text }; });
    var bullets = Object.values(DECISIONS.bullets).filter(function(d) { return d.status === 'approved'; }).map(function(d) { return { company: d.company, text: d.text }; });
    var news = Object.values(DECISIONS.news).filter(function(d) { return d.status === 'approved'; }).map(function(d) { return d.text; });
    var skills = Array.from(DECISIONS.skills.keep).concat(Array.from(DECISIONS.skills.add));
    var user = 'CANDIDATE MATERIALS:\n' + kbText() + '\nAPPROVED TITLE CHANGES: ' + JSON.stringify(titles) + '\nAPPROVED REWRITTEN BULLETS: ' + JSON.stringify(bullets) + '\nAPPROVED NEW BULLETS: ' + JSON.stringify(news) + '\nFINAL SKILLS: ' + JSON.stringify(skills) + '\n\nBuild the complete r\u00E9sum\u00E9. Use approved titles \u2014 apply them to matching roles whether the role is condensed or not (a condensed row still shows the title, just without bullets). Place rewritten/new bullets in correct roles; keep other real bullets.\nFor top 2-3 roles set highlight to best single measurable Signature Win sentence.\nFor older/less relevant roles set condensed:true and omit bullets, but still apply any approved title change for that role.\nReturn JSON exactly:\n{"name":"","tagline":"short italic descriptor","contact":"City, ST \u00B7 phone \u00B7 email \u00B7 linkedin","summary":"2-3 factual sentences tuned to the job","experience":[{"title":"","company":"","location":"","dates":"","datesFull":"","highlight":"","condensed":false,"bullets":[""]}],"skills":[""],"education":[{"degree":"","sub":""}],"certifications":[""]}';
    callClaudeAndParse(SYS_B, splitForCache(user, materialsBlock()), ASSEMBLE_MAX_TOKENS, 'assemble').then(function(parsed) {
      LAST_RESUME = parsed;
      dedupeHighlightBullets(LAST_RESUME);
      if (Array.isArray(LAST_RESUME.skills)) { LAST_RESUME.skills = LAST_RESUME.skills.filter(function(x) { return !isDegreeSkill(x, LAST_RESUME.education); }); }
      var previewEl = rt$('rt-preview');
      clearEl(previewEl);

      var driftWarn = rt$('rt-driftWarn');
      clearEl(driftWarn);
      var origSummary = (KB && KB.originalSummary || '').trim();
      if (origSummary) {
        var ratio = summaryDriftRatio(origSummary, LAST_RESUME.summary || '');
        if (ratio < 0.35) {
          var banner = mk('div', { cls: 'banner' });
          var bIcon = document.createTextNode('\u26A0\uFE0F ');
          var bInner = mk('div');
          var bB = mk('b'); bB.textContent = 'Profile drifted from your original.';
          bInner.appendChild(bB);
          bInner.appendChild(document.createTextNode(' The generated summary shares little wording with what you saved in Knowledge base \u00B7 4. '));
          var revertBtn = mk('button', { cls: 'btn ghost' }); revertBtn.textContent = 'Use my original instead'; revertBtn.style.cssText = 'margin-top:6px;padding:5px 10px;font-size:11.5px';
          revertBtn.addEventListener('click', function() {
            LAST_RESUME.summary = origSummary;
            var previewEl2 = rt$('rt-preview');
            clearEl(previewEl2);
            previewEl2.appendChild(buildPreviewFrame(LAST_RESUME));
            rt$('rt-ats').value = atsText(LAST_RESUME);
            clearEl(driftWarn);
          });
          bInner.appendChild(document.createElement('br'));
          bInner.appendChild(revertBtn);
          banner.appendChild(bIcon);
          banner.appendChild(bInner);
          driftWarn.appendChild(banner);
        }
      }

      previewEl.appendChild(buildPreviewFrame(LAST_RESUME));
      rt$('rt-ats').value = atsText(LAST_RESUME);
      rt$('rt-outputDesc').textContent = outputDescText();
      rt$('rt-outputCard').classList.remove('hidden');
      rt$('rt-outputCard').scrollIntoView({ behavior: 'smooth' });
    }).catch(function(e) {
      // A deliberate Stop isn't an error — the spinner clearing and the
      // button returning to normal is enough feedback. Showing it in a red
      // error box would misrepresent an intentional action as a failure.
      if (e.message !== 'Stopped.') { showErr(errEl, e.message); }
    }).then(function() {
      activeAbort = null;
      rt$('rt-assembleStop').classList.add('hidden');
      btn.disabled = false;
      btn.textContent = 'Build my r\u00E9sum\u00E9 \u2192';
    });
  });
  rt$('rt-assembleStop').addEventListener('click', abortActiveRequest);

  /* ============ preview — renders the SAME HTML the active template's
     builder produces for Export/Copy HTML, inside a sandboxed iframe via
     a blob URL. This guarantees the inline preview can never drift out of
     sync with what actually gets exported, since there is only one HTML
     string per template, not a second hand-built look-alike. Uses a blob
     URL rather than srcdoc because some sites' strict CSP (observed on
     LinkedIn) blocks sandboxed srcdoc frames from rendering at all, falling
     back to showing raw source text instead of the page. ============ */
  var lastPreviewBlobUrl = null;
  function buildPreviewFrame(r) {
    var html = activeTemplateBuild()(r);
    if (lastPreviewBlobUrl) { URL.revokeObjectURL(lastPreviewBlobUrl); }
    var blob = new Blob([html], { type: 'text/html' });
    lastPreviewBlobUrl = URL.createObjectURL(blob);
    var frame = document.createElement('iframe');
    frame.setAttribute('sandbox', ''); // no scripts, no same-origin — pure static render
    frame.src = lastPreviewBlobUrl;
    return frame;
  }

  /* ============ Shared experience-block builder ============
     Each template's role markup differs slightly (different ki wrapper,
     different bullet marker), so each template supplies a roleRenderer
     function; this just handles the common split into full vs condensed
     rows and the optional "Earlier Experience" section. */
  function buildExperienceParts(r, roleRenderer, sectionHeaderHtml) {
    var expHTML = (r.experience || []).map(function(j) {
      if (j.condensed) { return '<div class="earlier-row"><span>' + esc(j.title) + ' &middot; ' + esc(j.company) + '</span><span>' + esc(j.dates) + '</span></div>'; }
      return roleRenderer(j);
    });
    var fullRoles = expHTML.filter(function(h, i) { return !(r.experience[i] || {}).condensed; }).join('\n');
    var earlierRows = expHTML.filter(function(h, i) { return !!(r.experience[i] || {}).condensed; }).join('\n');
    var hasEarlier = earlierRows.length > 0;
    var earlierSection = hasEarlier ? '\n    ' + sectionHeaderHtml + '\n    ' + earlierRows : '';
    return { fullRoles: fullRoles, earlierSection: earlierSection };
  }

  /* ============ Editorial Warmth PDF — script-free, matches the reference
     template exactly. No paged.js: relies on the browser's native print-to-PDF
     against a CSS Paged Media @page rule. Print is triggered from the
     userscript's own context (see rt-export handler) rather than from inside
     the exported document, so no inline <script> ever needs to execute in the
     blob — this is what makes it work under LinkedIn's strict-dynamic CSP. ============ */
  function buildEditorialHTML(r) {
    var expHTML = (r.experience || []).map(function(j) {
      if (j.condensed) { return '<div class="earlier-row"><span>' + esc(j.title) + ' &middot; ' + esc(j.company) + '</span><span>' + esc(j.dates) + '</span></div>'; }
      var ki = j.highlight ? '<div class="ki"><div class="ki-label">Signature win</div><div class="ki-text">' + esc(j.highlight) + '</div></div>' : '';
      var lis = (j.bullets || []).map(function(b) { return '<li>' + esc(b) + '</li>'; }).join('');
      return '<div class="role"><div class="role-top"><span class="role-title">' + esc(j.title) + '</span><span class="role-dates">' + esc(j.dates) + '</span></div><div class="role-co">' + esc(j.company) + '</div>' + ki + '<ul>' + lis + '</ul></div>';
    });
    var fullRoles = expHTML.filter(function(h, i) { return !(r.experience[i] || {}).condensed; }).join('\n');
    var earlierRows = expHTML.filter(function(h, i) { return !!(r.experience[i] || {}).condensed; }).join('\n');
    var hasEarlier = earlierRows.length > 0;
    var earlierSection = hasEarlier ? '\n    <div class="section-h" style="margin-top:14px;">Earlier Experience</div>\n    ' + earlierRows : '';
    var skillsStr = (r.skills || []).map(esc).join(' &middot; ');
    var eduHTML = (r.education || []).map(function(e) { return '<div class="edu-deg">' + esc(e.degree || '') + '</div><div class="edu-sub">' + esc(e.sub || '') + '</div>'; }).join('');
    var certHTML = (r.certifications || []).map(esc).join('<br>');
    var contactHtml = esc(r.contact || '').replace(/ \u00B7 /g, ' &nbsp;&middot;&nbsp; ').replace(/\n/g, '<br>');

    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&family=Poppins:wght@300;400;500;600&display=swap">\n<style>\n' +
      '@page{size:Letter;margin:0 0 0.34in 0;@bottom-right{content:"' + esc(r.name || '') + '  \u00B7 " counter(page) " / " counter(pages);font-family:\'Poppins\',sans-serif;font-size:7pt;color:#b3a48f;padding-right:0.55in}}\n' +
      'html{background:#faf8f4}\n' +
      '*{margin:0;padding:0;box-sizing:border-box}\n' +
      'body{font-family:\'Poppins\',\'DejaVu Sans\',sans-serif;color:#2d2926;font-size:9.3pt;line-height:1.4;position:relative}\n' +
      '.header{padding:0.5in 0.55in 0.16in 0.55in}\n' +
      '.name{font-family:\'Lora\',serif;font-size:27pt;font-weight:600;letter-spacing:0.5px;color:#2d2926;line-height:1}\n' +
      '.tagline-row{display:flex;justify-content:space-between;align-items:flex-end;margin-top:7px;border-bottom:1.5px solid #bb4d22;padding-bottom:7px}\n' +
      '.tagline{font-family:\'Lora\',serif;font-style:italic;font-size:11pt;color:#9a3d1c}\n' +
      '.contact{font-size:8pt;color:#6b6258;text-align:right;line-height:1.5}\n' +
      '.main{margin-right:36%;padding:0.14in 0 0.5in 0.55in}\n' +
      '.section-h{font-family:\'Lora\',serif;font-size:12pt;font-weight:600;color:#2d2926;border-bottom:1px solid #d8a282;padding-bottom:3px;margin-bottom:9px}\n' +
      '.role{margin-bottom:11px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.role-top{display:flex;justify-content:space-between;align-items:baseline}\n' +
      '.role-title{font-size:10pt;font-weight:500;color:#2d2926}\n' +
      '.role-dates{font-size:8pt;color:#8a8278;white-space:nowrap;padding-left:8px}\n' +
      '.role-co{font-family:\'Lora\',serif;font-style:italic;font-size:9.5pt;color:#9a3d1c;margin-top:1px}\n' +
      '.ki{border-left:2.5px solid #bb4d22;padding:1px 0 1px 9px;margin:6px 0 5px 0;break-inside:avoid;page-break-inside:avoid}\n' +
      '.ki-label{font-size:6.5pt;font-weight:500;letter-spacing:1.2px;color:#bb4d22;text-transform:uppercase}\n' +
      '.ki-text{font-family:\'Lora\',serif;font-style:italic;font-size:9.5pt;font-weight:500;color:#8a3417;line-height:1.35}\n' +
      'ul{list-style:none;margin-top:3px}\n' +
      'li{position:relative;padding-left:11px;margin-bottom:2.5px;color:#4a443d;font-size:9pt;line-height:1.36}\n' +
      'li::before{content:"";position:absolute;left:0;top:6px;width:3.5px;height:3.5px;background:#c9a07f;border-radius:50%}\n' +
      '.earlier-row{display:flex;justify-content:space-between;font-size:8.7pt;padding:2.5px 0;border-bottom:0.5px solid #e7dccb;color:#4a443d;break-inside:avoid;page-break-inside:avoid}\n' +
      '.earlier-row span:last-child{color:#8a8278;white-space:nowrap;padding-left:8px}\n' +
      '.sidebar{position:absolute;top:1.5in;right:0;width:34%;min-height:9in;background:#ece2d0;padding:0.28in 0.5in 0.4in 0.42in}\n' +
      '.side-h{font-family:\'Lora\',serif;font-size:11pt;font-weight:600;color:#2d2926;margin-bottom:6px}\n' +
      '.side-block{margin-bottom:16px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.side-text{font-size:8.7pt;color:#4a443d;line-height:1.5}\n' +
      '.skill-cat{font-size:8pt;font-weight:500;color:#8a3417;margin:7px 0 2px 0}\n' +
      '.edu-deg{font-size:9pt;font-weight:500;color:#2d2926}\n' +
      '.edu-sub{font-size:8.3pt;color:#6b6258;line-height:1.45}\n' +
      '.cert{font-size:8.5pt;color:#4a443d;line-height:1.7}\n' +
      '</style>\n</head>\n<body>\n\n' +
      '  <div class="header">\n    <div class="name">' + esc(r.name || '') + '</div>\n    <div class="tagline-row">\n      <div class="tagline">' + esc(r.tagline || '') + '</div>\n      <div class="contact">' + contactHtml + '</div>\n    </div>\n  </div>\n\n' +
      '  <div class="sidebar">\n    <div class="side-block">\n      <div class="side-h">Profile</div>\n      <div class="side-text">' + esc(r.summary || '') + '</div>\n    </div>\n\n' +
      '    <div class="side-block">\n      <div class="side-h">Skills</div>\n      <div class="side-text">' + skillsStr + '</div>\n    </div>\n\n' +
      '    <div class="side-block">\n      <div class="side-h">Education</div>\n      ' + eduHTML + '\n    </div>\n\n' +
      (certHTML ? '    <div class="side-block">\n      <div class="side-h">Certifications</div>\n      <div class="cert">' + certHTML + '</div>\n    </div>\n' : '') +
      '  </div>\n\n' +
      '  <div class="main">\n    <div class="section-h">Experience</div>\n\n    ' + fullRoles + earlierSection + '\n  </div>\n\n' +
      '</body>\n</html>';
  }

  /* ============ Slate Professional — dark sidebar, amber accents.
     Matches style1_slate_professional_template.html exactly. ============ */
  function buildSlateHTML(r) {
    var roleRenderer = function(j) {
      var ki = j.highlight ? '<div class="ki"><div class="ki-label">Signature win</div><div class="ki-text">' + esc(j.highlight) + '</div></div>' : '';
      var lis = (j.bullets || []).map(function(b) { return '<li>' + esc(b) + '</li>'; }).join('');
      return '<div class="role"><div class="role-top"><span class="role-title">' + esc(j.title) + '</span><span class="role-dates">' + esc(j.dates) + '</span></div><div class="role-co">' + esc(j.company) + '</div>' + ki + '<ul>' + lis + '</ul></div>';
    };
    var parts = buildExperienceParts(r, roleRenderer, '<div class="section-h" style="margin-top:6px;">Earlier Experience</div>');
    var skillsStr = (r.skills || []).map(esc).join(' &middot; ');
    var eduHTML = (r.education || []).map(function(e) { return '<div class="edu-deg">' + esc(e.degree || '') + '</div><div class="edu-sub">' + esc(e.sub || '') + '</div>'; }).join('');
    var certHTML = (r.certifications || []).map(esc).join('<br>');
    var contactLines = esc(r.contact || '').split(/ \u00B7 |\n/).filter(Boolean).map(function(line) { return '<div>' + line + '</div>'; }).join('');

    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<style>\n' +
      '@page{size:Letter;margin:0}\n' +
      '*{margin:0;padding:0;box-sizing:border-box}\n' +
      'html,body{font-family:-apple-system,\'Segoe UI\',Helvetica,Arial,sans-serif;color:#2C2C2A;background:#ffffff}\n' +
      'body{font-size:9.3pt;line-height:1.42;position:relative}\n' +
      '.page{display:flex;min-height:11in}\n' +
      '.sidebar{width:36%;background:#25303f;color:#cbd5e1;padding:0.5in 0.34in 0.5in 0.45in;min-height:11in}\n' +
      '.name{font-size:21pt;font-weight:600;color:#ffffff;letter-spacing:1.5px;line-height:1.15}\n' +
      '.tagline{font-size:9.5pt;color:#EF9F27;margin:6px 0 20px;letter-spacing:0.4px}\n' +
      '.contact-block{font-size:9pt;line-height:2;margin-bottom:6px}\n' +
      '.contact-block div{color:#e2e8f0}\n' +
      '.side-h{font-size:9.5pt;font-weight:600;color:#EF9F27;letter-spacing:1.8px;text-transform:uppercase;margin:20px 0 7px}\n' +
      '.side-block:first-of-type .side-h{margin-top:22px}\n' +
      '.side-block{break-inside:avoid;page-break-inside:avoid}\n' +
      '.side-text{font-size:9pt;line-height:1.7;color:#e2e8f0}\n' +
      '.skill-cat{font-size:8.3pt;font-weight:600;color:#f5c97a;margin:10px 0 3px}\n' +
      '.edu-deg{font-size:9pt;font-weight:600;color:#ffffff}\n' +
      '.edu-sub{font-size:8.6pt;line-height:1.55;color:#94a3b8;margin-top:2px}\n' +
      '.cert-list{font-size:8.8pt;line-height:1.75;color:#e2e8f0}\n' +
      '.main{width:64%;padding:0.5in 0.55in 0.5in 0.5in}\n' +
      '.section-h{font-size:11pt;font-weight:700;color:#25303f;letter-spacing:1px;text-transform:uppercase;border-bottom:2px solid #EF9F27;padding-bottom:6px;margin-bottom:10px}\n' +
      '.profile-text{font-size:9.5pt;line-height:1.6;color:#444441;margin:0 0 20px}\n' +
      '.role{margin-bottom:13px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.role-top{display:flex;justify-content:space-between;align-items:baseline}\n' +
      '.role-title{font-size:10.5pt;font-weight:700;color:#1a1a1a}\n' +
      '.role-dates{font-size:8.3pt;color:#888780;white-space:nowrap;padding-left:8px}\n' +
      '.role-co{font-size:9.5pt;color:#BA7517;font-weight:600;margin-top:1px}\n' +
      '.ki{background:#FAEEDA;border-left:3px solid #EF9F27;padding:7px 10px;margin:8px 0;break-inside:avoid;page-break-inside:avoid}\n' +
      '.ki-label{font-size:7pt;font-weight:700;color:#854F0B;letter-spacing:1.1px;text-transform:uppercase}\n' +
      '.ki-text{font-size:9.3pt;color:#633806;font-weight:600;line-height:1.4;margin-top:1px}\n' +
      'ul{list-style:none;margin-top:6px}\n' +
      'li{position:relative;padding-left:13px;margin-bottom:3px;color:#444441;font-size:9pt;line-height:1.4}\n' +
      'li::before{content:"\u2013";position:absolute;left:0;top:0;color:#EF9F27;font-weight:700}\n' +
      '.earlier-row{display:flex;justify-content:space-between;font-size:8.7pt;padding:3px 0;border-bottom:0.5px solid #e2e0d8;color:#444441;break-inside:avoid;page-break-inside:avoid}\n' +
      '.earlier-row span:last-child{color:#888780;white-space:nowrap;padding-left:8px}\n' +
      '</style>\n</head>\n<body>\n\n<div class="page">\n\n' +
      '  <div class="sidebar">\n    <div class="name">' + esc(r.name || '') + '</div>\n    <div class="tagline">' + esc(r.tagline || '') + '</div>\n\n' +
      '    <div class="contact-block">' + contactLines + '</div>\n\n' +
      '    <div class="side-block">\n      <div class="side-h">Skills</div>\n      <div class="side-text">' + skillsStr + '</div>\n    </div>\n\n' +
      '    <div class="side-block">\n      <div class="side-h">Education</div>\n      ' + eduHTML + '\n    </div>\n\n' +
      (certHTML ? '    <div class="side-block">\n      <div class="side-h">Certifications</div>\n      <div class="cert-list">' + certHTML + '</div>\n    </div>\n' : '') +
      '  </div>\n\n' +
      '  <div class="main">\n    <div class="section-h">Profile</div>\n    <div class="profile-text">' + esc(r.summary || '') + '</div>\n\n' +
      '    <div class="section-h">Experience</div>\n\n    ' + parts.fullRoles + parts.earlierSection + '\n  </div>\n\n' +
      '</div>\n\n</body>\n</html>';
  }

  /* ============ Engineering Blueprint — teal top rule, mono labels.
     Matches style2_engineering_blueprint_template.html exactly. ============ */
  function buildBlueprintHTML(r) {
    var roleRenderer = function(j) {
      var ki = j.highlight ? '<div class="ki-row"><span class="ki-chip mono">SIGNATURE WIN</span><span class="ki-text">' + esc(j.highlight) + '</span></div>' : '';
      var lis = (j.bullets || []).map(function(b) { return '<li>' + esc(b) + '</li>'; }).join('');
      return '<div class="role"><div class="role-top"><span class="role-title">' + esc(j.title) + '</span><span class="role-dates mono">' + esc(j.dates) + '</span></div><div class="role-co">' + esc(j.company) + '</div>' + ki + '<ul>' + lis + '</ul></div>';
    };
    var earlierHeader = '<div class="section-h mono" style="margin-top:4px;">// EARLIER EXPERIENCE</div>';
    var expHTML = (r.experience || []).map(function(j) {
      if (j.condensed) { return '<div class="earlier-row"><span>' + esc(j.title) + ' &middot; ' + esc(j.company) + '</span><span class="mono">' + esc(j.dates) + '</span></div>'; }
      return roleRenderer(j);
    });
    var fullRoles = expHTML.filter(function(h, i) { return !(r.experience[i] || {}).condensed; }).join('\n');
    var earlierRows = expHTML.filter(function(h, i) { return !!(r.experience[i] || {}).condensed; }).join('\n');
    var earlierSection = earlierRows.length ? '\n    ' + earlierHeader + '\n    ' + earlierRows : '';
    var skillsStr = (r.skills || []).map(esc).join(' &middot; ');
    var eduHTML = (r.education || []).map(function(e) { return '<div class="edu-deg">' + esc(e.degree || '') + '</div><div class="edu-sub">' + esc(e.sub || '') + '</div>'; }).join('');
    var certHTML = (r.certifications || []).map(esc).join('<br>');
    var contactParts = esc(r.contact || '').split(/ \u00B7 |\n/).filter(Boolean).map(function(p) { return '<span>' + p + '</span>'; }).join('');

    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<style>\n' +
      '@page{size:Letter;margin:0}\n' +
      '*{margin:0;padding:0;box-sizing:border-box}\n' +
      'html,body{font-family:-apple-system,\'Segoe UI\',Helvetica,Arial,sans-serif;color:#1a1a1a;background:#ffffff}\n' +
      'body{font-size:9.3pt;line-height:1.42}\n' +
      '.mono{font-family:\'SFMono-Regular\',Consolas,\'DejaVu Sans Mono\',monospace}\n' +
      '.top-rule{height:4px;background:#0F6E56;width:100%}\n' +
      '.header{padding:0.32in 0.55in 0.18in 0.55in}\n' +
      '.name{font-size:22pt;font-weight:700;color:#1a1a1a;letter-spacing:0.5px}\n' +
      '.contact-row{display:flex;gap:18px;font-size:8.6pt;color:#5F5E5A;margin-top:6px}\n' +
      '.page-body{display:flex;border-top:0.5px solid #e2e2dd}\n' +
      '.sidebar{width:36%;background:#F1EFE8;border-right:0.5px solid #d8d6cd;padding:0.3in 0.4in 0.5in 0.55in}\n' +
      '.side-h{font-size:8.6pt;font-weight:700;color:#0F6E56;letter-spacing:1px;margin-bottom:7px}\n' +
      '.side-block{margin-bottom:18px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.side-text{font-size:9pt;line-height:1.75;color:#444441}\n' +
      '.skill-cat{font-size:8.3pt;font-weight:700;color:#0F6E56;margin:9px 0 3px}\n' +
      '.edu-deg{font-size:9.3pt;font-weight:600;color:#1a1a1a}\n' +
      '.edu-sub{font-size:8.6pt;line-height:1.5;color:#888780;margin-top:2px}\n' +
      '.cert-list{font-size:8.8pt;line-height:1.75;color:#444441}\n' +
      '.main{width:64%;padding:0.3in 0.55in 0.5in 0.45in}\n' +
      '.section-h{font-size:8.6pt;font-weight:700;color:#0F6E56;letter-spacing:1px;margin-bottom:8px}\n' +
      '.profile-text{font-size:9.5pt;line-height:1.6;color:#444441;margin:0 0 18px}\n' +
      '.role{margin-bottom:13px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.role-top{display:flex;justify-content:space-between;align-items:baseline}\n' +
      '.role-title{font-size:10.3pt;font-weight:700;color:#1a1a1a}\n' +
      '.role-dates{font-size:8pt;color:#888780;white-space:nowrap;padding-left:8px;letter-spacing:0.4px}\n' +
      '.role-co{font-size:9.5pt;color:#0F6E56;font-weight:600;margin-top:1px}\n' +
      '.ki-row{display:flex;align-items:flex-start;gap:8px;margin:9px 0;break-inside:avoid;page-break-inside:avoid}\n' +
      '.ki-chip{font-size:7.3pt;font-weight:700;color:#0F6E56;background:#E1F5EE;padding:3px 7px;border-radius:3px;white-space:nowrap;letter-spacing:0.5px;flex-shrink:0}\n' +
      '.ki-text{font-size:9.3pt;color:#0F6E56;font-weight:600;line-height:1.4}\n' +
      'ul{list-style:none;margin-top:6px}\n' +
      'li{position:relative;padding-left:13px;margin-bottom:3px;color:#444441;font-size:9pt;line-height:1.4}\n' +
      'li::before{content:"\u2192";position:absolute;left:0;top:0;color:#0F6E56;font-size:8pt}\n' +
      '.earlier-row{display:flex;justify-content:space-between;font-size:8.7pt;padding:3px 0;border-bottom:0.5px solid #e2e2dd;color:#444441;break-inside:avoid;page-break-inside:avoid}\n' +
      '.earlier-row span:last-child{color:#888780;white-space:nowrap;padding-left:8px}\n' +
      '</style>\n</head>\n<body>\n\n<div class="top-rule"></div>\n\n' +
      '<div class="header">\n  <div class="name">' + esc(r.name || '') + '</div>\n  <div class="contact-row mono">' + contactParts + '</div>\n</div>\n\n' +
      '<div class="page-body">\n\n' +
      '  <div class="sidebar">\n    <div class="side-block">\n      <div class="side-h mono">// SKILLS</div>\n      <div class="side-text">' + skillsStr + '</div>\n    </div>\n\n' +
      '    <div class="side-block">\n      <div class="side-h mono">// EDUCATION</div>\n      ' + eduHTML + '\n    </div>\n\n' +
      (certHTML ? '    <div class="side-block">\n      <div class="side-h mono">// CERTIFICATIONS</div>\n      <div class="cert-list">' + certHTML + '</div>\n    </div>\n' : '') +
      '  </div>\n\n' +
      '  <div class="main">\n    <div class="section-h mono">// PROFILE</div>\n    <div class="profile-text">' + esc(r.summary || '') + '</div>\n\n' +
      '    <div class="section-h mono">// EXPERIENCE</div>\n\n    ' + fullRoles + earlierSection + '\n  </div>\n\n' +
      '</div>\n\n</body>\n</html>';
  }

  /* ============ Bold Data-Forward — deep-blue header band, filled callouts.
     Matches style4_bold_data_forward_template.html exactly. ============ */
  function buildBoldHTML(r) {
    var roleRenderer = function(j) {
      var ki = j.highlight ? '<div class="ki"><div class="ki-label">Signature win</div><div class="ki-text">' + esc(j.highlight) + '</div></div>' : '';
      var lis = (j.bullets || []).map(function(b) { return '<li>' + esc(b) + '</li>'; }).join('');
      return '<div class="role"><div class="role-top"><span class="role-title">' + esc(j.title) + '</span><span class="role-dates">' + esc(j.dates) + '</span></div><div class="role-co">' + esc(j.company) + '</div>' + ki + '<ul>' + lis + '</ul></div>';
    };
    var parts = buildExperienceParts(r, roleRenderer, '<div class="section-h" style="margin-top:4px;">EARLIER EXPERIENCE</div>');
    var skillsStr = (r.skills || []).map(esc).join(' &middot; ');
    var eduHTML = (r.education || []).map(function(e) { return '<div class="edu-deg">' + esc(e.degree || '') + '</div><div class="edu-sub">' + esc(e.sub || '') + '</div>'; }).join('');
    var certHTML = (r.certifications || []).map(esc).join('<br>');
    var contactStr = esc(r.contact || '').replace(/\n/g, ' &middot; ');

    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<style>\n' +
      '@page{size:Letter;margin:0}\n' +
      '*{margin:0;padding:0;box-sizing:border-box}\n' +
      'html,body{font-family:-apple-system,\'Segoe UI\',Helvetica,Arial,sans-serif;color:#1a1a1a;background:#ffffff}\n' +
      'body{font-size:9.3pt;line-height:1.42}\n' +
      '.header-band{background:#0C447C;padding:0.42in 0.55in 0.3in 0.55in}\n' +
      '.name{font-size:24pt;font-weight:700;color:#ffffff;letter-spacing:0.5px}\n' +
      '.tagline-row{display:flex;justify-content:space-between;align-items:baseline;margin-top:6px;flex-wrap:wrap;gap:8px}\n' +
      '.tagline{font-size:10pt;color:#B5D4F4;font-weight:600}\n' +
      '.contact{font-size:8.4pt;color:#85B7EB}\n' +
      '.page-body{display:flex}\n' +
      '.sidebar{width:35%;padding:0.32in 0.4in 0.5in 0.55in}\n' +
      '.side-h{font-size:8.8pt;font-weight:700;color:#0C447C;letter-spacing:1px;margin-bottom:7px}\n' +
      '.side-block{margin-bottom:18px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.side-text{font-size:9pt;line-height:1.7;color:#444441}\n' +
      '.skill-cat{font-size:8.3pt;font-weight:700;color:#185FA5;margin:9px 0 3px}\n' +
      '.edu-deg{font-size:9.3pt;font-weight:600;color:#1a1a1a}\n' +
      '.edu-sub{font-size:8.6pt;line-height:1.5;color:#888780;margin-top:2px}\n' +
      '.cert-list{font-size:8.8pt;line-height:1.75;color:#444441}\n' +
      '.main{width:65%;padding:0.32in 0.55in 0.5in 0.4in}\n' +
      '.section-h{font-size:8.8pt;font-weight:700;color:#0C447C;letter-spacing:1px;margin-bottom:11px}\n' +
      '.role{margin-bottom:14px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.role-top{display:flex;justify-content:space-between;align-items:baseline}\n' +
      '.role-title{font-size:10.3pt;font-weight:700;color:#1a1a1a}\n' +
      '.role-dates{font-size:8pt;color:#888780;white-space:nowrap;padding-left:8px}\n' +
      '.role-co{font-size:9.5pt;color:#185FA5;font-weight:600;margin-top:1px}\n' +
      '.ki{background:#E6F1FB;border-radius:4px;padding:8px 11px;margin:8px 0;break-inside:avoid;page-break-inside:avoid}\n' +
      '.ki-label{font-size:7pt;font-weight:700;color:#185FA5;letter-spacing:1px;text-transform:uppercase}\n' +
      '.ki-text{font-size:9.3pt;color:#0C447C;font-weight:700;line-height:1.4;margin-top:1px}\n' +
      'ul{list-style:none;margin-top:6px}\n' +
      'li{position:relative;padding-left:13px;margin-bottom:3px;color:#444441;font-size:9pt;line-height:1.4}\n' +
      'li::before{content:"\u25AA";position:absolute;left:0;top:3px;color:#185FA5;font-size:7pt}\n' +
      '.earlier-row{display:flex;justify-content:space-between;font-size:8.7pt;padding:3px 0;border-bottom:0.5px solid #e2e2dd;color:#444441;break-inside:avoid;page-break-inside:avoid}\n' +
      '.earlier-row span:last-child{color:#888780;white-space:nowrap;padding-left:8px}\n' +
      '</style>\n</head>\n<body>\n\n' +
      '  <div class="header-band">\n    <div class="name">' + esc(r.name || '') + '</div>\n    <div class="tagline-row">\n      <span class="tagline">' + esc(r.tagline || '') + '</span>\n      <span class="contact">' + contactStr + '</span>\n    </div>\n  </div>\n\n' +
      '  <div class="page-body">\n\n' +
      '    <div class="sidebar">\n      <div class="side-block">\n        <div class="side-h">PROFILE</div>\n        <div class="side-text">' + esc(r.summary || '') + '</div>\n      </div>\n\n' +
      '      <div class="side-block">\n        <div class="side-h">SKILLS</div>\n        <div class="side-text">' + skillsStr + '</div>\n      </div>\n\n' +
      '      <div class="side-block">\n        <div class="side-h">EDUCATION</div>\n        ' + eduHTML + '\n      </div>\n\n' +
      (certHTML ? '      <div class="side-block">\n        <div class="side-h">CERTIFICATIONS</div>\n        <div class="cert-list">' + certHTML + '</div>\n      </div>\n' : '') +
      '    </div>\n\n' +
      '    <div class="main">\n      <div class="section-h">EXPERIENCE</div>\n\n      ' + parts.fullRoles + parts.earlierSection + '\n    </div>\n\n' +
      '  </div>\n\n</body>\n</html>';
  }

  /* ============ Parser-friendly — one plain column for job-site uploads.
     Built for the software that reads an uploaded résumé and fills in the
     application, so every choice favours unambiguous text over design:
     - single column, so reading order is the same however text is extracted
     - standard headings (SUMMARY, SKILLS, EXPERIENCE, EDUCATION, CERTIFICATIONS)
     - each job is two lines: title, then company | location | dates
     - month-and-year dates (datesFull) where the source states them
     - the highlight is just the first bullet, with no "Signature win" label
     - bullets are real "•" characters in the text, not CSS decoration
     - contact items never wrap mid-item (a split URL parses as two things)
     - system fonts only, no letter-spacing, no page footer
     @page margin stays 0 like the other styles: with real page margins Chrome
     prints its own date/URL header and footer by default, which would land
     in the parsed text. Top/bottom page spacing instead comes from spacer
     cells in a layout table's thead/tfoot, which repeat on every page.
     role="presentation" keeps the table out of the PDF's structure tags. ============ */
  function parserDates(j) { return (j && (j.datesFull || j.dates)) || ''; }
  function buildParserHTML(r) {
    var bullet = function(t) { return '<li><span class="dot">•</span> ' + esc(t) + '</li>'; };
    var jobsHTML = (r.experience || []).map(function(j) {
      var meta = [j.company, j.location, parserDates(j)].filter(Boolean).map(esc).join(' | ');
      var items = [j.highlight].concat(j.bullets || []).filter(Boolean);
      return '<div class="job"><div class="job-head"><div class="job-title">' + esc(j.title) + '</div>' +
        (meta ? '<div class="job-meta">' + meta + '</div>' : '') + '</div>' +
        (items.length ? '<ul>' + items.map(bullet).join('') + '</ul>' : '') + '</div>';
    }).join('\n');
    var contactHtml = esc(r.contact || '').split(/ · |\n/).filter(Boolean).map(function(part) { return '<span class="nb">' + part + '</span>'; }).join(' | ');
    var skillsStr = (r.skills || []).map(esc).join(', ');
    var eduHTML = (r.education || []).map(function(e) { return '<div class="edu"><div class="edu-deg">' + esc(e.degree || '') + '</div>' + (e.sub ? '<div>' + esc(e.sub) + '</div>' : '') + '</div>'; }).join('');
    var certHTML = (r.certifications || []).filter(Boolean).map(bullet).join('');
    var section = function(heading, body) { return body ? '<h2>' + heading + '</h2>\n' + body + '\n' : ''; };

    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<style>\n' +
      '@page{size:Letter;margin:0}\n' +
      '*{margin:0;padding:0;box-sizing:border-box}\n' +
      'html,body{font-family:Arial,Helvetica,sans-serif;color:#111111;background:#ffffff}\n' +
      'body{font-size:10pt;line-height:1.38}\n' +
      'table.sheet{width:100%;border-collapse:collapse}\n' +
      '.sheet td{padding:0 0.7in;vertical-align:top}\n' +
      '.pg-space{height:0.5in}\n' +
      '.name{font-size:19pt;font-weight:700;text-align:center;text-transform:uppercase;line-height:1.15}\n' +
      '.tagline,.contact{text-align:center}\n' +
      '.tagline{margin-top:3px}\n' +
      '.nb{white-space:nowrap}\n' +
      'h2{font-size:11.5pt;font-weight:700;margin:13px 0 4px;break-after:avoid;page-break-after:avoid}\n' +
      '.job{margin-bottom:8px}\n' +
      '.job-head{break-inside:avoid;page-break-inside:avoid;break-after:avoid;page-break-after:avoid}\n' +
      '.job-title,.edu-deg{font-weight:700}\n' +
      'ul{list-style:none;margin-top:2px}\n' +
      'li{padding-left:9pt;text-indent:-9pt;margin-bottom:1.5px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.dot{display:inline-block;width:6.2pt;text-indent:0}\n' +
      '.edu{margin-bottom:4px}\n' +
      '</style>\n</head>\n<body>\n' +
      '<table class="sheet" role="presentation">\n<thead><tr><td><div class="pg-space"></div></td></tr></thead>\n<tfoot><tr><td><div class="pg-space"></div></td></tr></tfoot>\n<tbody><tr><td>\n' +
      '<div class="name">' + esc(r.name || '') + '</div>\n' +
      (r.tagline ? '<div class="tagline">' + esc(r.tagline) + '</div>\n' : '') +
      (contactHtml ? '<div class="contact">' + contactHtml + '</div>\n' : '') +
      section('SUMMARY', r.summary ? '<div>' + esc(r.summary) + '</div>' : '') +
      section('SKILLS', skillsStr ? '<div>' + skillsStr + '</div>' : '') +
      section('EXPERIENCE', jobsHTML) +
      section('EDUCATION', eduHTML) +
      section('CERTIFICATIONS', certHTML ? '<ul>' + certHTML + '</ul>' : '') +
      '</td></tr></tbody>\n</table>\n</body>\n</html>';
  }

  // Template registry — maps a template id to its builder function, plus
  // metadata used by the Settings selector and the Step 3 explainer text.
  var TEMPLATES = {
    editorial: {
      label: 'Editorial Warmth',
      build: buildEditorialHTML,
      blurb: 'Warm cream background with serif headers and a clay-accented sidebar \u2014 a classic, approachable design.'
    },
    slate: {
      label: 'Slate Professional',
      build: buildSlateHTML,
      blurb: 'A dark slate sidebar with amber accents and a clean corporate masthead feel \u2014 confident and modern.'
    },
    blueprint: {
      label: 'Engineering Blueprint',
      build: buildBlueprintHTML,
      blurb: 'A technical \u201cspec sheet\u201d look with monospace labels and a teal accent \u2014 suited to engineering and technical roles.'
    },
    bold: {
      label: 'Bold Data-Forward',
      build: buildBoldHTML,
      blurb: 'A full-width deep-blue header band with filled achievement callouts \u2014 high-contrast and direct.'
    },
    parser: {
      label: 'Parser-friendly (for uploads)',
      build: buildParserHTML,
      blurb: 'One plain column with standard headings and month-and-year dates \u2014 built for job sites that read your r\u00E9sum\u00E9 and fill in the application for you. Less design, fewer wrong boxes.',
      outputDesc: 'PDF is your Parser-friendly version, made for uploading to job sites that fill in the application from your r\u00E9sum\u00E9. ATS is plain text for pasting into forms.'
    }
  };

  /* ============ ATS plain text ============ */
  function atsText(r) {
    var L = [];
    if (r.name) { L.push((r.name || '').toUpperCase()); }
    if (r.contact) { L.push((r.contact || '').replace(/ \u00B7 /g, ' | ')); }
    L.push('');
    if (r.summary) { L.push('SUMMARY'); L.push(r.summary); L.push(''); }
    if ((r.experience || []).length) {
      L.push('EXPERIENCE');
      r.experience.forEach(function(j) {
        L.push((j.title || '') + (j.company ? '  \u2014  ' + j.company : ''));
        var m = [j.location, parserDates(j)].filter(Boolean).join('  |  ');
        if (m) { L.push(m); }
        (j.bullets || []).forEach(function(b) { L.push('- ' + b); });
        L.push('');
      });
    }
    if ((r.skills || []).length) { L.push('SKILLS'); L.push(r.skills.join(', ')); L.push(''); }
    if ((r.education || []).length) { L.push('EDUCATION'); r.education.forEach(function(e) { L.push((e.degree || '') + (e.sub ? ' \u2014 ' + e.sub : '')); }); L.push(''); }
    if ((r.certifications || []).length) { L.push('CERTIFICATIONS'); r.certifications.forEach(function(c) { L.push(c); }); }
    return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ============ output toggle ============ */
  function showPdf() {
    rt$('rt-preview').classList.remove('hidden');
    rt$('rt-ats').classList.add('hidden');
    rt$('rt-export').classList.remove('hidden');
    rt$('rt-copy').classList.add('hidden');
    rt$('rt-viewPdf').classList.add('on');
    rt$('rt-viewAts').classList.remove('on');
  }
  function showAts() {
    rt$('rt-preview').classList.add('hidden');
    rt$('rt-ats').classList.remove('hidden');
    rt$('rt-export').classList.add('hidden');
    rt$('rt-copy').classList.remove('hidden');
    rt$('rt-viewPdf').classList.remove('on');
    rt$('rt-viewAts').classList.add('on');
  }
  rt$('rt-viewPdf').addEventListener('click', showPdf);
  rt$('rt-viewAts').addEventListener('click', showAts);

  // Resolves the currently selected template's HTML builder, falling back
  // to Editorial Warmth if the saved id is unrecognized (e.g. an older
  // install without a template choice yet, or a registry key typo).
  // Explainer line above the output. A style may supply its own wording
  // (outputDesc) when the generic sentence wouldn't describe it well.
  function outputDescText() {
    var t = TEMPLATES[CFG.template] || TEMPLATES.editorial;
    return t.outputDesc || ('PDF is your ' + t.label + ' formatted version. ATS is plain text for job portals.');
  }
  function activeTemplateBuild() {
    var t = TEMPLATES[CFG.template];
    return (t && t.build) || buildEditorialHTML;
  }

  // Builds "FirstName_LastName_Company_JobTitle" for the exported file
  // name (other documents add a suffix, e.g. "_Cover_Letter"). Company is the hiring company extracted from the JD this run, with
  // trailing legal suffixes (Inc, LLC, Ltd...) removed; it's omitted if the JD
  // didn't state one (never taken from the résumé). Title fallback chain: the
  // job title extracted from the JD this run -> the candidate's own
  // current-role title on the assembled résumé -> a generic fallback if
  // neither is available. Strips characters that are unsafe in filenames
  // across Windows/Mac/Linux.
  function slugifyFilenamePart(s) {
    return (s || '')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '') // strip accents (é -> e)
      .replace(/[\\/:*?"<>|]/g, '') // strip characters illegal in filenames
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }
  function stripCompanySuffix(s) {
    var suffix = /[\s,]+(inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|gmbh|plc|llp|l\.?p|ag|s\.a|pty)\.?$/i;
    while (suffix.test(s)) s = s.replace(suffix, '');
    return s.replace(/[\s,&]+$/, '');
  }
  function buildExportFilename(resume, kind) {
    var nameParts = (resume.name || '').trim().split(/\s+/);
    var first = nameParts[0] || 'Resume';
    var last = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';
    var jdTitle = (ANALYSIS && ANALYSIS.targetJobTitle || '').trim();
    var resumeTitle = ((resume.experience || [])[0] || {}).title || '';
    var title = jdTitle || resumeTitle || '';
    var company = stripCompanySuffix((ANALYSIS && ANALYSIS.targetCompany || '').trim());
    var parts = [first, last, company, title, kind].map(slugifyFilenamePart).filter(Boolean);
    return parts.join('_') || kind || 'Resume';
  }
  // Injects a <title> tag right after <head> — this is what Chrome's print
  // dialog and "Save As" use to suggest a filename. None of the template
  // builders set one, since the HTML is otherwise meant to be a standalone
  // print document, not a tab someone browses by name.
  function withFilenameTitle(html, filename) {
    return html.replace(/<head>/i, '<head>\n<title>' + esc(filename) + '</title>');
  }

  rt$('rt-copyHtml').addEventListener('click', function() {
    if (!LAST_RESUME) { return; }
    var msg = rt$('rt-copyMsg');
    var html = withFilenameTitle(activeTemplateBuild()(LAST_RESUME), buildExportFilename(LAST_RESUME));
    // Use a data: URI so the result can be pasted directly into a new
    // tab's address bar — no console, no quoting, no execCommand needed.
    var dataUri = 'data:text/html;base64,' + b64EncodeUtf8(html);
    var copyFallback = function() {
      var ta3 = document.createElement('textarea');
      ta3.value = dataUri; ta3.style.position = 'fixed'; ta3.style.opacity = '0';
      document.documentElement.appendChild(ta3); ta3.select();
      try { document.execCommand('copy'); } catch(e2) { void e2; }
      document.documentElement.removeChild(ta3);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(dataUri).catch(copyFallback);
    } else {
      copyFallback();
    }
    msg.textContent = 'Link copied \u2713 \u2014 open a new tab and paste it straight into the address bar, then press Enter.';
    setTimeout(function() { msg.textContent = ''; }, 10000);
  });

  // Opens the HTML in a new tab and prints it (Save as PDF). Shared by the
  // résumé and the cover letter.
  function openPrint(html, msgEl, blockedMsg) {
    var blob = new Blob([html], { type: 'text/html' });
    var url = URL.createObjectURL(blob);
    var w = window.open(url, '_blank');
    if (!w) {
      msgEl.textContent = blockedMsg || 'Pop-up blocked. Allow pop-ups for this site, then try again.';
      setTimeout(function() { msgEl.textContent = ''; }, 8000);
      URL.revokeObjectURL(url);
      return;
    }
    // Trigger print from the OPENER's context, not from inside the blob doc.
    // No script ever executes inside the new tab, so there is nothing for a
    // strict-dynamic CSP (e.g. LinkedIn) on the opener side to block — the
    // blob document only needs to finish loading its fonts/CSS, which the
    // browser's native rendering handles without any script.
    var printed = false;
    var tryPrint = function() {
      if (printed) { return; }
      printed = true;
      try { w.focus(); w.print(); } catch (e) { void e; }
      setTimeout(function() { URL.revokeObjectURL(url); }, 5000);
    };
    // onload fires once the blob document (incl. linked stylesheets) is ready
    w.addEventListener('load', function() { setTimeout(tryPrint, 350); });
    // Fallback in case 'load' doesn't fire for some reason
    setTimeout(tryPrint, 3000);
  }
  rt$('rt-export').addEventListener('click', function() {
    if (!LAST_RESUME) { return; }
    var html = withFilenameTitle(activeTemplateBuild()(LAST_RESUME), buildExportFilename(LAST_RESUME));
    openPrint(html, rt$('rt-copyMsg'), 'Pop-up blocked. Use Copy HTML instead, then paste the link into a new tab.');
  });

  rt$('rt-copy').addEventListener('click', function() {
    var t = rt$('rt-ats');
    t.focus();
    t.select();
    var copyFallback = function() {
      try { document.execCommand('copy'); } catch(e2) { void e2; }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t.value).catch(copyFallback);
    } else {
      copyFallback();
    }
    rt$('rt-copyMsg').textContent = 'Copied \u2713 \u2014 paste straight into the application.';
    setTimeout(function() { rt$('rt-copyMsg').textContent = ''; }, 3000);
  });


  /* ============ cover letter ============
     A second panel that slides over the Tailor panel. The letter is put
     together by code from this Tailor run, so it costs nothing: the role and
     company, the must-haves, the changes you approved and your saved summary.
     The "Did you…?" additions you Skipped for the résumé come back as cards,
     in the same three suggestion styles. Polish is the only API call, and it
     sends just the draft, the must-haves and the posting. */
  var SYS_C = 'You are an expert cover-letter editor. You get the body of a cover letter the candidate is working on: a draft built from their approved résumé material, sentences they confirmed from prompts, and possibly their own edits. You also get the must-haves the job asks for and the job posting. Make the whole letter read naturally in the candidate’s voice: clear, factual and warm, with no buzzwords or clichés.\nRULES:\n1. Smooth ALL of the wording, the candidate’s own edits included: fix stiff, choppy or repeated phrasing, join sentences that belong together and vary how sentences begin. Keep the meaning and intent of every sentence.\n2. Keep every fact true and unchanged in substance. Add no new facts, numbers, employers, titles, tools, skills or claims, never raise seniority or scope, and drop nothing the letter says.\n3. Keep every must-have and keyword phrase that appears in the letter, worded the way the posting words it, so keyword screening still finds them.\n4. Use the posting only to choose wording and to write one honest sentence on why this role or company appeals, based only on what the posting says. Never claim knowledge of the company beyond the posting.\n5. Keep the order: an opening paragraph naming the role, the proof, why this role, and a short close. You may merge or split paragraphs for flow.\n6. Aim for 250-350 words if the letter supports it. Never pad to reach the count.\n7. Leave out the greeting, sign-off, name, date and addresses; they are added separately.\nOutput ONLY valid JSON. No markdown, no preamble.';

  var CL_VERBS = /^(led|built|ran|won|grew|cut|made|drove|wrote|set|began|brought|taught|sold|took|kept|met|spent|found|held|oversaw|saw|chose|did|got|gave|rebuilt|undertook|overcame|thought|sought|fought|bought|dug|shot|spun|hit|put|split|sped|stood|understood|went|became|rose|beat|bid|lent|sent|leant|read|told|rode|flew|drew|knew|threw|upheld|withdrew)$/i;
  // A bullet that starts with a past-tense verb ("Led…", "Cut…") can follow "I".
  function clVerbStart(t) {
    var w = (/^([A-Za-z]+)/.exec(t) || [])[1] || '';
    return /^[A-Z][a-z]+$/.test(w) && (/ed$/.test(w) || CL_VERBS.test(w));
  }
  function clLcFirst(t) { return /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function clTrimEnd(t) { return String(t || '').replace(/\s+/g, ' ').trim().replace(/[.;,\s]+$/, ''); }
  function clSentence(t) { t = clTrimEnd(t); return t ? t + (/[!?]$/.test(t) ? '' : '.') : ''; }
  function clAnd(list) {
    if (list.length < 2) { return list.join(''); }
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  function clMust() {
    var m = ANALYSIS && ANALYSIS.match;
    return (m && Array.isArray(m.missingMustHaves)) ? m.missingMustHaves.filter(function(x) { return typeof x === 'string' && x.trim(); }).map(function(x) { return x.trim(); }) : [];
  }
  // The letter's cards: the additions not Included on the résumé.
  function clCards() {
    var ns = (ANALYSIS && Array.isArray(ANALYSIS.newBulletPrompts)) ? ANALYSIS.newBulletPrompts : [];
    if (!DECISIONS) { return []; }
    return ns.filter(function(n) { var d = DECISIONS.news[n.id]; return !d || d.status !== 'approved'; });
  }
  function clFindById(list, id) { return (Array.isArray(list) ? list : []).filter(function(o) { return o && o.id === id; })[0] || null; }

  // Every true thing the letter may say, from this run. Items that answer a
  // must-have come first, in the order the must-haves are listed.
  function letterFacts() {
    var facts = [];
    var add = function(text, company, closes) {
      text = clTrimEnd(text);
      if (!text || looksUnfilled(text)) { return; }
      for (var i = 0; i < facts.length; i++) { if (textSimilarity(facts[i].text, text) >= 0.8) { return; } }
      facts.push({ text: text, company: (company || '').trim(), closes: (closes || '').trim() });
    };
    if (!ANALYSIS || !DECISIONS) { return facts; }
    if (LAST_RESUME && Array.isArray(LAST_RESUME.experience)) {
      LAST_RESUME.experience.forEach(function(j) { if (j && j.highlight) { add(j.highlight, j.company, ''); } });
    }
    Object.keys(DECISIONS.news).forEach(function(id) {
      var d = DECISIONS.news[id];
      if (d.status === 'approved') { add(d.text, d.company, closesOf(clFindById(ANALYSIS.newBulletPrompts, id))); }
    });
    clCards().forEach(function(n) {
      var d = DECISIONS.clnews && DECISIONS.clnews[n.id];
      if (d && d.status === 'approved') { add(d.text, n.company, closesOf(n)); }
    });
    Object.keys(DECISIONS.bullets).forEach(function(id) {
      var d = DECISIONS.bullets[id];
      if (d.status === 'approved') { add(d.text, d.company, closesOf(clFindById(ANALYSIS.bulletRewrites, id))); }
    });
    var must = clMust().map(function(m) { return m.toLowerCase(); });
    var rank = function(f) { var i = must.indexOf(f.closes.toLowerCase()); return i === -1 ? 99 : i; };
    return facts.map(function(f, i) { return { f: f, i: i }; })
      .sort(function(a, b) { return (rank(a.f) - rank(b.f)) || (a.i - b.i); })
      .map(function(x) { return x.f; });
  }
  // Facts as sentences. The employer is named only when it changes (st
  // carries it across paragraphs). A bullet that doesn't start with a verb
  // gets a lead-in, so it never reads as a fragment.
  function clFactSentences(list, st) {
    var out = [];
    list.forEach(function(f) {
      var verb = clVerbStart(f.text);
      if (f.company && f.company !== st.co) {
        out.push(verb ? 'At ' + f.company + ', I ' + clLcFirst(f.text) + '.' : 'One example from my time at ' + f.company + ': ' + f.text + '.');
      } else if (verb) {
        out.push((st.n ? 'I also ' : 'I ') + clLcFirst(f.text) + '.');
      } else {
        out.push((st.n ? 'Another example: ' : 'For example: ') + f.text + '.');
      }
      st.co = f.company || st.co; st.n++;
    });
    return out;
  }
  // The draft letter body as paragraphs. Pure code, no API call.
  function draftLetter() { return draftParts().map(function(p) { return p.text; }); }
  function draftParts() {
    var cl = (DECISIONS && DECISIONS.cl) || {};
    var role = ((ANALYSIS && ANALYSIS.targetJobTitle) || '').trim();
    // In sentences the company reads without "Inc", "LLC" and the like.
    var company = stripCompanySuffix((cl.company != null ? cl.company : ((ANALYSIS && ANALYSIS.targetCompany) || '')).trim());
    var facts = letterFacts();
    var p1 = facts.slice(0, 2), p2 = facts.slice(2, 5);
    var paras = [];
    var put = function(key, text) { if (text) { paras.push({ key: key, text: text }); } };

    // A résumé summary is often a phrase ("Maintenance lead with ten
    // years…"), not a sentence, so it gets a lead-in unless it already
    // speaks as "I".
    var summary = clSentence((LAST_RESUME && LAST_RESUME.summary) || (KB && KB.originalSummary) || '');
    if (summary && !/(^|\W)(I|I\u2019m|I'm|my|My)\W/.test(summary)) { summary = 'My background in brief: ' + clLcFirst(summary); }
    put('open', ('I am writing to apply for ' + (role ? 'the ' + role + ' position' : 'this position') + (company ? ' at ' + company : '') + '. ' + summary).trim());
    var st = { co: null, n: 0 };

    var covered = [];
    p1.forEach(function(f) { if (f.closes && covered.indexOf(f.closes) === -1) { covered.push(f.closes); } });
    var s1 = clFactSentences(p1, st);
    if (s1.length) { put('proof', ((covered.length ? 'This role calls for ' + clAnd(covered) + '. ' : '') + s1.join(' ')).trim()); }

    var s2 = clFactSentences(p2, st);
    var asked = ((ANALYSIS.skills && ANALYSIS.skills.toAdd) || []).map(function(o) { return o && o.skill; }).filter(function(sk) { return sk && DECISIONS.skills.add.has(sk); }).slice(0, 4);
    if (asked.length) { s2.push((s1.length || s2.length ? 'My skills also include ' : 'My skills include ') + clAnd(asked) + ', all named in this posting.'); }
    if (s2.length) { put('more', s2.join(' ')); }

    put('why', 'I would welcome the chance to bring this experience to ' + (company || 'your team') + (role ? ' as your next ' + role : '') + '.');
    put('close', 'Thank you for your time and consideration. I look forward to talking with you about how I can help.');
    return paras;
  }
  // The letter body. Until you type in it or Polish it, it follows the
  // draft live. After that it's your text: cards add, change or remove their
  // own sentence in it, and nothing else rewrites it except Polish.
  function bodyParas(t) {
    return String(t || '').split(/\n\s*\n/).map(function(p) { return p.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  }
  function letterParas() {
    var cl = DECISIONS.cl;
    return cl.body == null ? draftLetter() : bodyParas(cl.body);
  }
  // The sentence a letter card adds while it's Included and fully filled.
  function clCardSentence(n) {
    var d = DECISIONS.clnews && DECISIONS.clnews[n.id];
    if (!d || d.status !== 'approved') { return null; }
    var t = clTrimEnd(d.text);
    if (!t || looksUnfilled(t)) { return null; }
    return clFactSentences([{ text: t, company: n.company || '', closes: '' }], { co: null, n: 0 })[0] || null;
  }
  // From now on the letter is text you own. Cards already in it are tracked
  // so a later Skip can take their sentence back out.
  function takeBody(text) {
    var cl = DECISIONS.cl;
    if (cl.body == null) {
      cl.inserted = {};
      clCards().forEach(function(n) { var sn = clCardSentence(n); if (sn) { cl.inserted[n.id] = sn; } });
    }
    cl.body = text;
  }
  var CL_SENT_SPLIT = /(?<=[.!?])\s+/;
  // Finds the sentence that best matches s (exactly, or after Polish has
  // reworded it) as [paragraph, sentence], or null.
  function findSentence(paras, s) {
    var best = null, bestSim = 0.55;
    paras.forEach(function(p, i) {
      p.split(CL_SENT_SPLIT).forEach(function(sent, j) {
        var sim = sent.trim() === s ? 1 : textSimilarity(sent, s);
        if (sim >= bestSim) { bestSim = sim; best = [i, j]; }
      });
    });
    return best;
  }
  // Keeps card sentences in the body in step with the cards: Include adds
  // the sentence to the proof, a changed pick replaces it in place, Skip
  // removes it. Your other wording is never touched.
  function syncCardSentences() {
    var cl = DECISIONS.cl;
    if (cl.body == null) { return; }
    cl.inserted = cl.inserted || {};
    clCards().forEach(function(n) {
      var want = clCardSentence(n), have = cl.inserted[n.id] || null;
      if (want === have) { return; }
      var paras = bodyParas(cl.body), at = have ? findSentence(paras, have) : null;
      if (have && !at) {
        cl.note = 'Couldn’t find the sentence for “' + n.question + '” in your letter. ' + (want ? 'The new one was added; delete' : 'Delete') + ' the old wording in Edit if it’s still there.';
      }
      if (at) {
        var sents = paras[at[0]].split(CL_SENT_SPLIT);
        if (want) { sents[at[1]] = want; } else { sents.splice(at[1], 1); }
        paras[at[0]] = sents.join(' ').trim();
        paras = paras.filter(Boolean);
      } else if (want) {
        // The proof sits before "why this role" and the close.
        var idx = paras.length >= 4 ? paras.length - 3 : (paras.length >= 2 ? 1 : paras.length);
        if (idx < paras.length) { paras[idx] += ' ' + want; } else { paras.push(want); }
      }
      cl.body = paras.join('\n\n');
      cl.polished = false;
      if (want) { cl.inserted[n.id] = want; } else { delete cl.inserted[n.id]; }
    });
  }
  function letterCovered() {
    var seen = {};
    letterFacts().forEach(function(f) { if (f.closes) { seen[f.closes.toLowerCase()] = true; } });
    return clMust().filter(function(m) { return seen[m.toLowerCase()]; }).length;
  }
  function wordCount(paras) { return paras.join(' ').split(/\s+/).filter(Boolean).length; }

  /* ---- letterhead: saved once, reused on every letter ---- */
  var LH_FIELDS = [['name', 'Full name', ''], ['location', 'City, ST', ''], ['phone', 'Phone', ''], ['email', 'Email', ''], ['linkedin', 'LinkedIn URL', 'wide']];
  function loadLetterhead() {
    var v = GM_getValue('rt_letterhead', null);
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    return (v && typeof v === 'object') ? v : {};
  }
  var LETTERHEAD = loadLetterhead();
  // Fills empty letterhead fields from the built résumé's name and contact
  // line ("City, ST · phone · email · linkedin"). Never overwrites a field.
  function prefillLetterhead(r) {
    if (!r) { return false; }
    var got = { name: (r.name || '').trim() };
    String(r.contact || '').split(/\s*[·|]\s*|\n/).forEach(function(part) {
      part = part.trim();
      if (!part) { return; }
      if (/@/.test(part)) { got.email = got.email || part; }
      else if (/linkedin\./i.test(part)) { got.linkedin = got.linkedin || part; }
      else if (/\d{3}.*\d{4}/.test(part) && !/[a-z]{3}/i.test(part.replace(/ext/i, ''))) { got.phone = got.phone || part; }
      else if (!got.location) { got.location = part; }
    });
    var changedAny = false;
    LH_FIELDS.forEach(function(f) { if (!LETTERHEAD[f[0]] && got[f[0]]) { LETTERHEAD[f[0]] = got[f[0]]; changedAny = true; } });
    if (changedAny) { GM_setValue('rt_letterhead', LETTERHEAD); }
    return changedAny;
  }
  function letterheadContact() {
    return ['location', 'phone', 'email', 'linkedin'].map(function(k) { return (LETTERHEAD[k] || '').trim(); }).filter(Boolean);
  }

  /* ---- signature: pen strokes in a 400×120 box, drawn in blue ink ---- */
  var SIG_W = 400, SIG_H = 120, SIG_INK = '#1d3c9e';
  var SIGNATURE = GM_getValue('rt_signature', null);
  if (typeof SIGNATURE === 'string') { try { SIGNATURE = JSON.parse(SIGNATURE); } catch (e) { SIGNATURE = null; } }
  if (!Array.isArray(SIGNATURE)) { SIGNATURE = []; }
  // Evens out a finished stroke so a shaky mouse line reads like a pen line.
  // A mouse reports points only ~1.5 units apart, so smoothing by neighbour
  // count does almost nothing. Instead the stroke is first re-spaced to a
  // point every 3 units, then each point is averaged with its neighbours
  // within about \u00B17 units (a Gaussian, sigma 2.5 points). That removes
  // hand shake and pixel steps but keeps loops: on a test stroke, roughness
  // fell from 0.81 to 0.14 (a perfect line scores 0.05) while loop height
  // stayed within 1.5 units. The window shrinks at the ends, so the stroke
  // still starts and stops where you did.
  var SIG_STEP = 3, SIG_SIGMA = 2.5;
  function smoothStroke(st) {
    if (!Array.isArray(st) || st.length < 3) { return st; }
    var dist = function(a, b) { return Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); };
    var r = [[st[0][0], st[0][1]]], prev = st[0], need = SIG_STEP;
    for (var i = 1; i < st.length; i++) {
      var b = st[i], d = dist(prev, b);
      while (d >= need && d > 0) {
        var f = need / d;
        prev = [prev[0] + (b[0] - prev[0]) * f, prev[1] + (b[1] - prev[1]) * f];
        r.push(prev); d = dist(prev, b); need = SIG_STEP;
      }
      need -= d; prev = b;
    }
    var end = st[st.length - 1];
    if (dist(r[r.length - 1], end) > 0.01) { r.push([end[0], end[1]]); }
    if (r.length < 3) { return st; }
    var n = r.length, R = Math.ceil(SIG_SIGMA * 2.5), out = [];
    for (var k = 0; k < n; k++) {
      var w = Math.min(R, k, n - 1 - k), sx = 0, sy = 0, sw = 0;
      for (var j = -w; j <= w; j++) {
        var g = Math.exp(-(j * j) / (2 * SIG_SIGMA * SIG_SIGMA));
        sx += r[k + j][0] * g; sy += r[k + j][1] * g; sw += g;
      }
      out.push([Math.round(sx / sw * 10) / 10, Math.round(sy / sw * 10) / 10]);
    }
    return out;
  }
  // Typed signature: your name in a script font, for when drawing with a
  // mouse is awkward. [Google Fonts family, label, size in pt, weight]
  var SIG_FONTS = [
    ['Dancing Script', 'Neat', 28, 600],
    ['Homemade Apple', 'Handwritten', 20, 400],
    ['Mrs Saint Delafield', 'Flourish', 38, 400]
  ];
  var SIG_FONT_URL = 'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&family=Homemade+Apple&family=Mrs+Saint+Delafield&display=swap';
  var SIGTYPE = GM_getValue('rt_sigType', null);
  if (typeof SIGTYPE === 'string') { try { SIGTYPE = JSON.parse(SIGTYPE); } catch (e) { SIGTYPE = null; } }
  if (!SIGTYPE || typeof SIGTYPE !== 'object') { SIGTYPE = {}; }
  if (SIGTYPE.mode !== 'type') { SIGTYPE.mode = 'draw'; }
  if (!(SIGTYPE.font >= 0 && SIGTYPE.font < SIG_FONTS.length)) { SIGTYPE.font = 0; }
  function sigTypedName() { return String(SIGTYPE.text || LETTERHEAD.name || '').trim(); }
  // The signature for the PDF, in whichever form you chose, or ''.
  function sigHtml() {
    if (SIGTYPE.mode === 'type') {
      var nm = sigTypedName(), f = SIG_FONTS[SIGTYPE.font];
      return nm ? '<div class="sigt" style="font-family:\'' + f[0] + '\',cursive;font-size:' + f[2] + 'pt;font-weight:' + f[3] + '">' + esc(nm) + '</div>' : '';
    }
    return SIGNATURE.length ? sigSvg(SIGNATURE) : '';
  }
  // Smooth curve through each stroke's points (midpoint quadratic curves).
  function sigPath(strokes) {
    return strokes.filter(function(st) { return st.length; }).map(function(st) {
      if (st.length === 1) { return 'M' + st[0][0] + ' ' + st[0][1] + 'l0.1 0'; }
      var d = 'M' + st[0][0] + ' ' + st[0][1];
      for (var i = 1; i < st.length - 1; i++) {
        var mx = Math.round((st[i][0] + st[i + 1][0]) * 5) / 10, my = Math.round((st[i][1] + st[i + 1][1]) * 5) / 10;
        d += 'Q' + st[i][0] + ' ' + st[i][1] + ' ' + mx + ' ' + my;
      }
      var e = st[st.length - 1];
      return d + 'L' + e[0] + ' ' + e[1];
    }).join('');
  }
  // The signature as an SVG cropped to the ink, for the PDF.
  function sigSvg(strokes) {
    var pts = [].concat.apply([], strokes);
    if (!pts.length) { return ''; }
    var xs = pts.map(function(p) { return p[0]; }), ys = pts.map(function(p) { return p[1]; });
    var pad = 4, x0 = Math.min.apply(null, xs) - pad, y0 = Math.min.apply(null, ys) - pad;
    var w = Math.max.apply(null, xs) - x0 + pad, h = Math.max.apply(null, ys) - y0 + pad;
    return '<svg class="sig" xmlns="http://www.w3.org/2000/svg" viewBox="' + [x0, y0, w, h].map(Math.round).join(' ') + '" preserveAspectRatio="xMinYMid meet">' +
      '<path d="' + sigPath(strokes) + '" fill="none" stroke="' + SIG_INK + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* ---- output ---- */
  function letterDate() { return new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
  function letterRecipient() {
    var cl = DECISIONS.cl;
    return [cl.manager, cl.company].concat(String(cl.address || '').split('\n'))
      .map(function(x) { return String(x || '').trim(); }).filter(Boolean);
  }
  function letterSalutation() { var m = (DECISIONS.cl.manager || '').trim(); return 'Dear ' + (m || 'Hiring Manager') + ','; }
  function letterText() {
    var L = [];
    var name = (LETTERHEAD.name || '').trim();
    if (name) { L.push(name); }
    var c = letterheadContact();
    if (c.length) { L.push(c.join(' | ')); }
    L.push('', letterDate(), '');
    var rcp = letterRecipient();
    if (rcp.length) { L.push.apply(L, rcp); L.push(''); }
    L.push(letterSalutation(), '');
    letterParas().forEach(function(p) { L.push(p, ''); });
    L.push('Sincerely,');
    if (name) { L.push(name); }
    return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  // Plain letter, with the same header as the Parser-friendly résumé: name
  // centred in capitals, contact line under it, then a thin rule.
  function buildLetterHTML() {
    var name = (LETTERHEAD.name || '').trim();
    var contact = letterheadContact().map(function(p) { return '<span class="nb">' + esc(p) + '</span>'; }).join(' | ');
    var rcp = letterRecipient();
    var sig = DECISIONS.cl.sigOn ? sigHtml() : '';
    var fontLink = (sig && SIGTYPE.mode === 'type') ? '<link rel="stylesheet" href="' + SIG_FONT_URL + '">\n' : '';
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' + fontLink + '<style>\n' +
      // Margins live in the page, not in @page: Chrome's print dialog drops
      // @page margins when its Margins setting is None, which printed the
      // letter edge to edge. The table's header and footer rows repeat the
      // top and bottom margin on every printed page.
      '@page{size:Letter;margin:0}\n' +
      'table.sheet{width:100%;border-collapse:collapse}\n' +
      '.sheet td{padding:0 0.9in;vertical-align:top}\n' +
      '.pg-space{height:0.75in}\n' +
      '*{margin:0;padding:0;box-sizing:border-box}\n' +
      'html,body{font-family:Arial,Helvetica,sans-serif;color:#111111;background:#ffffff}\n' +
      'body{font-size:10.5pt;line-height:1.45}\n' +
      '.name{font-size:19pt;font-weight:700;text-align:center;text-transform:uppercase;line-height:1.15}\n' +
      '.contact{text-align:center;margin-top:3px}\n' +
      '.nb{white-space:nowrap}\n' +
      '.rule{border:none;border-top:1px solid #111111;margin:10px 0 18px}\n' +
      '.date{margin-bottom:14px}\n' +
      '.rcp{margin-bottom:14px}\n' +
      'p{margin-bottom:10px}\n' +
      '.close{margin-top:14px;break-inside:avoid;page-break-inside:avoid}\n' +
      '.sig{display:block;height:0.6in;width:auto;max-width:2.8in;margin:4px 0 2px}\n' +
      '.sigt{color:' + SIG_INK + ';line-height:1.15;margin:6px 0 2px;white-space:nowrap}\n' +
      '.typed{margin-top:' + (sig ? '0' : '28px') + '}\n' +
      '</style>\n</head>\n<body>\n' +
      '<table class="sheet" role="presentation">\n<thead><tr><td><div class="pg-space"></div></td></tr></thead>\n<tfoot><tr><td><div class="pg-space"></div></td></tr></tfoot>\n<tbody><tr><td>\n' +
      (name ? '<div class="name">' + esc(name) + '</div>\n' : '') +
      (contact ? '<div class="contact">' + contact + '</div>\n' : '') +
      '<hr class="rule">\n' +
      '<div class="date">' + esc(letterDate()) + '</div>\n' +
      (rcp.length ? '<div class="rcp">' + rcp.map(esc).join('<br>') + '</div>\n' : '') +
      '<p>' + esc(letterSalutation()) + '</p>\n' +
      letterParas().map(function(p) { return '<p>' + esc(p) + '</p>'; }).join('\n') +
      '\n<div class="close"><div>Sincerely,</div>' + sig + '<div class="typed">' + esc(name) + '</div></div>\n' +
      '</td></tr></tbody>\n</table>\n</body>\n</html>';
  }

  /* ---- panel DOM ---- */
  var clBack = mk('button', { cls: 'cl-back', id: 'rt-clBack' }); clBack.textContent = '← Back to résumé';
  var clTitle = mk('b'); clTitle.textContent = 'Cover letter';
  var clHd = ap(mk('div', { cls: 'rt-hd' }), clBack, clTitle);
  var clStrip = mk('div', { cls: 'cl-strip', id: 'rt-clStrip' });

  var clMgr = mkInp('text', 'rt-clMgr', 'Name, or leave blank for “Dear Hiring Manager”');
  var clCo = mkInp('text', 'rt-clCo', 'Company');
  var clAddr = mkTa('rt-clAddr', '2', 'Street, City, ST ZIP (optional)');
  var clToCard = mkCard(
    ap(mk('h2'), document.createTextNode('✉️ To')),
    ap(mk('p', { cls: 'desc' }), document.createTextNode('Every line is optional. Blank lines are left out of the letter.')),
    ap(mk('div', { cls: 'field' }), ap(mk('label'), document.createTextNode('Hiring manager')), clMgr),
    ap(mk('div', { cls: 'field' }), ap(mk('label'), document.createTextNode('Company')), clCo),
    ap(mk('div', { cls: 'field' }), ap(mk('label'), document.createTextNode('Company address')), clAddr)
  );

  var clAddCard = mkCard(mk('div', { id: 'rt-clNewSec' }), mk('p', { cls: 'note hidden', id: 'rt-clNoCards' }));

  var clPolishBtn = mkBtn('primary', 'rt-clPolish', '✨ Polish wording');
  var clUndoBtn = mkBtn('ghost hidden', 'rt-clUndo', 'Undo polish');
  var clRedraft = mkBtn('ghost hidden', 'rt-clRedraft', 'Start over from the draft');
  clRedraft.title = 'Rebuilds the letter from this Tailor run and your cards. Use it after changing things on the r\u00E9sum\u00E9 side.';
  var clViewEdit = mk('button', { id: 'rt-clViewEdit', cls: 'on' }); clViewEdit.textContent = 'Edit';
  var clViewPdf = mk('button', { id: 'rt-clViewPdf' }); clViewPdf.textContent = 'PDF preview';
  var clViewTxt = mk('button', { id: 'rt-clViewTxt' }); clViewTxt.textContent = 'Text · copy';
  var clExport = mkBtn('primary', 'rt-clExport', 'Export PDF'); clExport.style.marginLeft = 'auto';
  var clCopy = mkBtn('primary hidden', 'rt-clCopy', 'Copy text'); clCopy.style.marginLeft = 'auto';
  var clTextArea = mkTa('rt-clText', '18', ''); clTextArea.readOnly = true; clTextArea.classList.add('hidden');
  var clLetterCard = mkCard(
    ap(mk('h2'), document.createTextNode('📄 Letter')),
    ap(mk('p', { cls: 'desc', id: 'rt-clDesc' })),
    mkRow(clPolishBtn, clUndoBtn, clRedraft),
    mk('p', { cls: 'note', id: 'rt-clPolishNote' }),
    mk('div', { id: 'rt-clErr' }),
    mkRow(ap(mk('div', { cls: 'seg' }), clViewEdit, clViewPdf, clViewTxt), clExport, clCopy),
    mk('div', { id: 'rt-clEdit' }),
    mk('div', { id: 'rt-clPreview', cls: 'hidden' }),
    clTextArea,
    mk('p', { cls: 'note', id: 'rt-clMsg' })
  );

  var lhGrid = mk('div', { cls: 'cl-grid' });
  LH_FIELDS.forEach(function(f) {
    var inp = mkInp('text', 'rt-lh-' + f[0], f[1]);
    inp.title = f[1];
    if (f[2]) { inp.classList.add(f[2]); }
    inp.addEventListener('input', function() {
      LETTERHEAD[f[0]] = inp.value.trim();
      GM_setValue('rt_letterhead', LETTERHEAD);
      refreshLetter();
    });
    lhGrid.appendChild(inp);
  });
  var sigCanvas = mk('canvas', { cls: 'cl-sig', id: 'rt-clSig', width: String(SIG_W * 2), height: String(SIG_H * 2) });
  var sigClear = mkBtn('ghost', 'rt-clSigClear', 'Clear'); sigClear.style.cssText = 'padding:6px 11px;font-size:12px';
  var sigDrawBtn = mk('button', { id: 'rt-clSigDraw' }); sigDrawBtn.textContent = 'Draw it';
  var sigTypeBtn = mk('button', { id: 'rt-clSigType' }); sigTypeBtn.textContent = 'Type it in script';
  var sigModeSeg = ap(mk('div', { cls: 'seg' }), sigDrawBtn, sigTypeBtn);
  sigModeSeg.style.margin = '0 0 8px';
  var sigTypeInp = mkInp('text', 'rt-clSigName', 'Name to sign');
  var sigFonts = mk('div', { id: 'rt-clSigFonts' });
  var sigDrawBox = ap(mk('div', { id: 'rt-clSigDrawBox' }), mk('canvas'), mkRow(sigClear));
  var sigTypeBox = ap(mk('div', { id: 'rt-clSigTypeBox' }), sigTypeInp, sigFonts);
  var sigOnBox = mk('input', { type: 'checkbox', id: 'rt-clSigOn' });
  var sigOnLbl = ap(mk('label', { cls: 'cl-check' }), sigOnBox, document.createTextNode('Sign the PDF'));
  var clMeCard = mkCard(
    ap(mk('h2'), document.createTextNode('🖋️ Your letterhead & signature')),
    ap(mk('p', { cls: 'desc', id: 'rt-lhDesc' })),
    lhGrid,
    ap(mk('label'), document.createTextNode('Signature')),
    sigModeSeg,
    sigDrawBox,
    sigTypeBox,
    mkRow(sigOnLbl),
    mk('p', { cls: 'note', id: 'rt-clSigNote' })
  );
  sigDrawBox.replaceChild(sigCanvas, sigDrawBox.firstChild);
  sigDrawBox.lastChild.style.marginTop = '6px';
  SIG_FONTS.forEach(function(f, i) {
    var b = mk('button', { cls: 'cl-font' }); b.dataset.font = String(i);
    var nm = mk('span', { cls: 'cf-name' }); nm.style.fontFamily = "'" + f[0] + "',cursive"; nm.style.fontSize = Math.round(f[2] * 0.85) + 'px'; nm.style.fontWeight = String(f[3]);
    var lb = mk('span', { cls: 'cf-lbl' }); lb.textContent = f[1];
    b.appendChild(nm); b.appendChild(lb);
    b.addEventListener('click', function() { SIGTYPE.font = i; GM_setValue('rt_sigType', SIGTYPE); paintSigMode(); refreshLetter(); });
    sigFonts.appendChild(b);
  });
  lhGrid.style.marginBottom = '12px';

  var clPanel = ap(mk('div', { cls: 'rt-cl', id: 'rt-cl' }), clHd, clStrip,
    ap(mk('div', { cls: 'rt-body' }), clToCard, clAddCard, clLetterCard, clMeCard));
  root.appendChild(clPanel);

  /* ---- panel behaviour ---- */
  var clPreviewTimer = null, clPreviewUrl = null;
  function paintLetterPreview() {
    var box = rt$('rt-clPreview');
    clearEl(box);
    if (clPreviewUrl) { URL.revokeObjectURL(clPreviewUrl); }
    clPreviewUrl = URL.createObjectURL(new Blob([buildLetterHTML()], { type: 'text/html' }));
    // Drawn at real page width (8.5in = 816px) and scaled down to fit, so
    // the preview shows the page margins as they print.
    var page = mk('div', { cls: 'cl-page' });
    var frame = document.createElement('iframe');
    frame.setAttribute('sandbox', '');
    frame.src = clPreviewUrl;
    page.appendChild(frame);
    box.appendChild(page);
    scaleLetterPreview();
  }
  // Hidden views measure 0 wide, so this runs again when PDF preview is
  // opened; a visible preview gets one retry after layout.
  function scaleLetterPreview(retried) {
    var box = rt$('rt-clPreview'), page = box.querySelector('.cl-page'), frame = page && page.querySelector('iframe');
    if (!frame) { return; }
    var wpx = page.clientWidth;
    if (wpx) { frame.style.transform = 'scale(' + (wpx / 816) + ')'; }
    else if (!retried && !box.classList.contains('hidden')) { requestAnimationFrame(function() { scaleLetterPreview(true); }); }
  }
  // The Edit view: the whole letter body in one box. Blank lines separate
  // paragraphs. The box is never rewritten while you're typing in it.
  var clBodyTa = mk('textarea', { rows: '16', id: 'rt-clBody' });
  rt$('rt-clEdit').appendChild(ap(mk('p', { cls: 'note' }), document.createTextNode('Type anywhere; leave a blank line between paragraphs. Cards you include add their sentence here, and Polish smooths all of it, your own wording included, without changing what it says.')));
  rt$('rt-clEdit').appendChild(clBodyTa);
  clBodyTa.addEventListener('input', function() {
    takeBody(clBodyTa.value);
    DECISIONS.cl.polished = false;
    DECISIONS.cl.note = '';
    refreshLetter();
  });
  // Brings everything that shows the letter up to date. Cheap parts run at
  // once; the preview frame is rebuilt after typing pauses.
  function refreshLetter() {
    if (!DECISIONS || !DECISIONS.cl) { return; }
    var cl = DECISIONS.cl;
    paintSigMode();
    syncCardSentences();
    var paras = letterParas();
    var focused = (root.getRootNode && root.getRootNode().activeElement) || document.activeElement;
    if (clBodyTa !== focused) { clBodyTa.value = paras.join('\n\n'); }
    rt$('rt-clRedraft').classList.toggle('hidden', cl.body == null);
    var words = wordCount(paras), must = clMust(), cov = letterCovered();
    clearEl(clStrip);
    clStrip.appendChild(document.createTextNode(words + ' words '));
    var aim = mk('span', { cls: 'cl-aim' }); aim.textContent = '(aim for 250–350)'; clStrip.appendChild(aim);
    if (must.length) { clStrip.appendChild(document.createTextNode(' · Answers ' + cov + ' of ' + must.length + ' must-haves your résumé was missing')); }
    rt$('rt-clText').value = letterText();
    rt$('rt-clUndo').classList.toggle('hidden', !cl.polished);
    var pn = rt$('rt-clPolishNote');
    pn.textContent = cl.note ? cl.note
      : cl.polished ? 'Polished \u2713 Your facts and the posting\u2019s keywords were kept. Edit anything, include more cards, or polish again.'
      : 'Optional, one small call: smooths the whole letter, your edits and card sentences included, without changing what it says. Sends only the letter, the must-haves and the posting.';
    // An Included letter card with a blank left can't reach the letter.
    clCards().forEach(function(n) {
      var d = DECISIONS.clnews[n.id], rev = root.querySelector('#rev-clnews-' + n.id);
      var note = rev && rev.querySelector('.cl-pend');
      if (!note || !d) { return; }
      var stuck = d.status === 'approved' && looksUnfilled(d.text || '');
      note.textContent = stuck ? 'Fill every blank to add this to the letter.' : '';
      note.classList.toggle('hidden', !stuck);
    });
    clearTimeout(clPreviewTimer);
    clPreviewTimer = setTimeout(paintLetterPreview, 300);
  }
  function openCoverLetter() {
    if (!ANALYSIS || !DECISIONS) { return; }
    if (!DECISIONS.cl) {
      DECISIONS.cl = { manager: '', company: (ANALYSIS.targetCompany || '').trim(), address: '', polished: false, sigOn: true, body: null, inserted: {}, prePolish: null, note: '' };
    }
    if (!DECISIONS.clnews) { DECISIONS.clnews = {}; }
    // Letter cards start on Skip, with any blanks already picked for the résumé.
    clCards().forEach(function(n) {
      if (DECISIONS.clnews[n.id]) { return; }
      var rd = DECISIONS.news[n.id] || {};
      var picks = {}; Object.keys(rd.picks || {}).forEach(function(t) { picks[t] = rd.picks[t]; });
      DECISIONS.clnews[n.id] = { status: 'skipped', text: n.phrasingIfYes, company: n.company || '', picks: picks, own: rd.own != null ? rd.own : null };
    });
    var filled = prefillLetterhead(LAST_RESUME);
    LH_FIELDS.forEach(function(f) { rt$('rt-lh-' + f[0]).value = LETTERHEAD[f[0]] || ''; });
    rt$('rt-lhDesc').textContent = LETTERHEAD.name
      ? 'Saved on this computer and used on every letter.' + (filled ? ' Filled in from your built résumé; check it once.' : '')
      : 'Build your résumé first to fill these in, or type them. They’re saved for every letter.';
    rt$('rt-clMgr').value = DECISIONS.cl.manager;
    rt$('rt-clCo').value = DECISIONS.cl.company;
    rt$('rt-clAddr').value = DECISIONS.cl.address;
    rt$('rt-clSigOn').checked = !!DECISIONS.cl.sigOn;
    var role = (ANALYSIS.targetJobTitle || '').trim();
    rt$('rt-clDesc').textContent = 'For ' + (role || 'this role') + (DECISIONS.cl.company ? ' at ' + DECISIONS.cl.company : '') +
      '. Written from this Tailor run using only what you approved' + (LAST_RESUME ? ' and your built résumé' : '') + '.';
    renderAdditions('clnews');
    var none = !clCards().length;
    rt$('rt-clNoCards').textContent = 'No extra questions: every possible addition is already on your résumé, or none came back for this posting.';
    rt$('rt-clNoCards').classList.toggle('hidden', !none);
    drawSig();
    if (SIGTYPE.mode === 'type') { loadSigFonts(); }
    paintSigMode();
    refreshLetter();
    clearTimeout(clPreviewTimer); paintLetterPreview();
    clPanel.classList.add('open');
    clPanel.scrollTop = 0;
  }
  function closeCoverLetter() { clPanel.classList.remove('open'); }
  rt$('rt-clOpen').addEventListener('click', openCoverLetter);
  rt$('rt-clBack').addEventListener('click', closeCoverLetter);
  [['rt-clMgr', 'manager'], ['rt-clCo', 'company'], ['rt-clAddr', 'address']].forEach(function(p) {
    rt$(p[0]).addEventListener('input', function() {
      var cl = DECISIONS.cl, was = stripCompanySuffix((cl.company || '').trim());
      cl[p[1]] = rt$(p[0]).value;
      // A renamed company is renamed in your own letter text too.
      var now = stripCompanySuffix((cl.company || '').trim());
      if (p[1] === 'company' && cl.body != null && was && now && was !== now) { cl.body = cl.body.split(was).join(now); }
      refreshLetter();
    });
  });

  // Signature pad. Points are kept in the 400×120 box whatever size the pad
  // is drawn at, and saved when each stroke ends.
  var sigCur = null;
  function drawSig() {
    var ctx = sigCanvas.getContext && sigCanvas.getContext('2d');
    if (!ctx) { return; }
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, SIG_W, SIG_H);
    ctx.strokeStyle = SIG_INK; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (typeof Path2D !== 'undefined') { ctx.stroke(new Path2D(sigPath(SIGNATURE))); }
  }
  function sigPoint(e) {
    var r = sigCanvas.getBoundingClientRect();
    var x = r.width ? (e.clientX - r.left) / r.width * SIG_W : 0, y = r.height ? (e.clientY - r.top) / r.height * SIG_H : 0;
    return [Math.round(Math.max(0, Math.min(SIG_W, x)) * 10) / 10, Math.round(Math.max(0, Math.min(SIG_H, y)) * 10) / 10];
  }
  sigCanvas.addEventListener('pointerdown', function(e) {
    e.preventDefault();
    try { sigCanvas.setPointerCapture(e.pointerId); } catch (err) { void err; }
    sigCur = [sigPoint(e)]; SIGNATURE.push(sigCur); drawSig();
  });
  sigCanvas.addEventListener('pointermove', function(e) {
    if (!sigCur) { return; }
    var p = sigPoint(e), last = sigCur[sigCur.length - 1];
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 1.5) { return; }
    sigCur.push(p); drawSig();
  });
  var sigEnd = function() {
    if (!sigCur) { return; }
    // Smooth the stroke you just finished and show the smoothed line.
    SIGNATURE[SIGNATURE.length - 1] = smoothStroke(sigCur);
    sigCur = null;
    drawSig();
    GM_setValue('rt_signature', SIGNATURE);
    refreshLetter();
  };
  sigCanvas.addEventListener('pointerup', sigEnd);
  sigCanvas.addEventListener('pointercancel', sigEnd);
  rt$('rt-clSigClear').addEventListener('click', function() {
    SIGNATURE = []; GM_setValue('rt_signature', SIGNATURE); drawSig(); refreshLetter();
  });
  rt$('rt-clSigOn').addEventListener('change', function() { DECISIONS.cl.sigOn = rt$('rt-clSigOn').checked; refreshLetter(); });
  // Script fonts for the typed signature's samples. Fonts load page-wide, so
  // one stylesheet in the page head reaches the panel too.
  function loadSigFonts() {
    if (document.getElementById('rt-sigfonts')) { return; }
    var l = document.createElement('link');
    l.id = 'rt-sigfonts'; l.rel = 'stylesheet'; l.href = SIG_FONT_URL;
    (document.head || document.documentElement).appendChild(l);
  }
  function paintSigMode() {
    var typed = SIGTYPE.mode === 'type';
    sigDrawBtn.classList.toggle('on', !typed); sigTypeBtn.classList.toggle('on', typed);
    sigDrawBox.classList.toggle('hidden', typed); sigTypeBox.classList.toggle('hidden', !typed);
    if (document.activeElement !== sigTypeInp && (root.getRootNode && root.getRootNode().activeElement) !== sigTypeInp) { sigTypeInp.value = SIGTYPE.text || ''; }
    sigTypeInp.placeholder = LETTERHEAD.name ? LETTERHEAD.name + ' (from your letterhead)' : 'Name to sign';
    var nm = sigTypedName() || 'Your Name';
    [].forEach.call(sigFonts.children, function(b) {
      b.firstChild.textContent = nm;
      b.classList.toggle('on', Number(b.dataset.font) === SIGTYPE.font);
    });
    rt$('rt-clSigNote').textContent = typed
      ? 'Your name in the script you pick, in blue ink above your typed name. The text copy gets your typed name only.'
      : 'Draw with your mouse, finger or pen; each stroke is smoothed when you lift. It\u2019s saved as you draw and prints in blue ink above your typed name. The text copy gets your typed name only.';
  }
  sigDrawBtn.addEventListener('click', function() { SIGTYPE.mode = 'draw'; GM_setValue('rt_sigType', SIGTYPE); paintSigMode(); drawSig(); refreshLetter(); });
  sigTypeBtn.addEventListener('click', function() { SIGTYPE.mode = 'type'; GM_setValue('rt_sigType', SIGTYPE); loadSigFonts(); paintSigMode(); refreshLetter(); });
  sigTypeInp.addEventListener('input', function() { SIGTYPE.text = sigTypeInp.value.replace(/\s+/g, ' ').trim(); GM_setValue('rt_sigType', SIGTYPE); paintSigMode(); refreshLetter(); });

  // Polish: the one API call. It smooths the letter as it stands now (draft,
  // card sentences and your edits) and the result becomes the letter, which
  // you can keep editing. It may only reword: a number that isn't already in
  // the letter means something was invented, so that result is thrown away.
  rt$('rt-clPolish').addEventListener('click', function() {
    var btn = rt$('rt-clPolish'), errEl = rt$('rt-clErr');
    clearEl(errEl);
    var cur = letterParas();
    var must = clMust();
    var user = 'COVER LETTER BODY (paragraphs separated by blank lines):\n' + cur.join('\n\n') +
      '\n\nMUST-HAVES THIS JOB ASKS FOR:\n' + (must.length ? must.map(function(m) { return '- ' + m; }).join('\n') : '(none listed)') +
      '\n\nJOB POSTING:\n' + capTokens(LAST_JD || '', 2000) +
      '\n\nReturn JSON exactly:\n{"paragraphs":["..."]}';
    btn.disabled = true;
    setBtnSpinner(btn, 'Polishing…');
    activeAbort = new AbortController();
    callClaudeAndParse(SYS_C, user, 8000, 'cover').then(function(parsed) {
      var paras = (parsed && Array.isArray(parsed.paragraphs) ? parsed.paragraphs : [])
        .filter(function(p) { return typeof p === 'string' && p.trim(); }).map(function(p) { return p.replace(/\s+/g, ' ').trim(); });
      if (!paras.length) { throw new Error('Polish came back empty. Your letter is unchanged; try again.'); }
      var nums = function(t) { return (t.match(/\d[\d,.]*/g) || []).map(function(n) { return n.replace(/[.,]+$/, ''); }); };
      var known = nums(cur.join(' '));
      var added = nums(paras.join(' ')).filter(function(n) { return known.indexOf(n) === -1; });
      if (added.length) { throw new Error('The polished version added a number that isn’t in your letter (' + added[0] + '), so it wasn’t used. Your letter is unchanged; try again.'); }
      var cl = DECISIONS.cl;
      cl.prePolish = { body: cl.body, inserted: JSON.parse(JSON.stringify(cl.inserted || {})) };
      takeBody(paras.join('\n\n'));
      cl.polished = true;
      cl.note = '';
      refreshLetter();
    }).catch(function(e) {
      if (e.message !== 'Stopped.') { showErr(errEl, e.message); }
    }).then(function() {
      activeAbort = null;
      btn.disabled = false;
      btn.textContent = '✨ Polish wording';
    });
  });
  // Undo polish is offered until the polished letter is changed.
  rt$('rt-clUndo').addEventListener('click', function() {
    var cl = DECISIONS.cl, pp = cl.prePolish;
    if (!pp) { return; }
    cl.body = pp.body; cl.inserted = pp.inserted; cl.prePolish = null; cl.polished = false; cl.note = '';
    refreshLetter();
  });
  rt$('rt-clRedraft').addEventListener('click', function() {
    if (!window.confirm('Replace your letter with a fresh draft from this Tailor run and your cards? Your edits and polish will be lost.')) { return; }
    var cl = DECISIONS.cl;
    cl.body = null; cl.inserted = {}; cl.prePolish = null; cl.polished = false; cl.note = '';
    refreshLetter();
  });

  // Edit / PDF preview / Text views. Export works from Edit and PDF.
  function setClView(v) {
    rt$('rt-clEdit').classList.toggle('hidden', v !== 'edit');
    rt$('rt-clPreview').classList.toggle('hidden', v !== 'pdf');
    rt$('rt-clText').classList.toggle('hidden', v !== 'txt');
    rt$('rt-clExport').classList.toggle('hidden', v === 'txt');
    rt$('rt-clCopy').classList.toggle('hidden', v !== 'txt');
    rt$('rt-clViewEdit').classList.toggle('on', v === 'edit');
    rt$('rt-clViewPdf').classList.toggle('on', v === 'pdf');
    rt$('rt-clViewTxt').classList.toggle('on', v === 'txt');
  }
  rt$('rt-clViewEdit').addEventListener('click', function() { setClView('edit'); });
  rt$('rt-clViewPdf').addEventListener('click', function() { setClView('pdf'); scaleLetterPreview(false); });
  rt$('rt-clViewTxt').addEventListener('click', function() { setClView('txt'); });
  rt$('rt-clExport').addEventListener('click', function() {
    var fname = buildExportFilename({ name: LETTERHEAD.name || (LAST_RESUME && LAST_RESUME.name) || '', experience: (LAST_RESUME && LAST_RESUME.experience) || [] }, 'Cover_Letter');
    openPrint(withFilenameTitle(buildLetterHTML(), fname), rt$('rt-clMsg'));
  });
  rt$('rt-clCopy').addEventListener('click', function() {
    var t = rt$('rt-clText');
    t.focus(); t.select();
    var copyFallback = function() { try { document.execCommand('copy'); } catch (e2) { void e2; } };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t.value).catch(copyFallback); } else { copyFallback(); }
    rt$('rt-clMsg').textContent = 'Copied ✓ — paste straight into the application.';
    setTimeout(function() { rt$('rt-clMsg').textContent = ''; }, 3000);
  });

})();
