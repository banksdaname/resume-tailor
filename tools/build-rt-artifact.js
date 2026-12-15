#!/usr/bin/env node
// Builds the claude.ai artifact version of the tailor.
//
//   node tools/build-rt-artifact.js
//
// Reads artifact/src.html and replaces its /*@@USERSCRIPT@@*/ marker with the
// userscript's own prompts (SYS_A, SYS_B and the analyze/assemble requests),
// knowledge-base formatting and résumé templates, so the artifact can't drift
// from the script. Writes artifact/index.html, which is what gets published.

const fs = require('fs');
const path = require('path');
const { root, version, fn, v, promptLine, renderParts } = require('./userscript-parts');

const shared = [
  '// From resume-tailor.user.js v' + version + ' (tools/build-rt-artifact.js). Edit the userscript, not this.',
  'var KB = null;',
  'var ANALYSIS = null;',
  v('SYS_A'), v('SYS_B'),
  fn('capTokens'), fn('kbText'), fn('cleanJD'), fn('normalizePlaceholders'),
  v('DEGREE_WORD_RE'), v('DEGREE_ABBR_RE'), v('FIELD_RE'), fn('isDegreeSkill'),
  'function analyzePrompt(jd) {\n  ' + promptLine('TARGET JOB DESCRIPTION') + '\n  return user;\n}',
  'function assemblePrompt(titles, bullets, news, skills) {\n  ' + promptLine('APPROVED TITLE CHANGES') + '\n  return user;\n}',
  renderParts(),
].join('\n');

const srcHtml = fs.readFileSync(path.join(root, 'artifact', 'src.html'), 'utf8');
if (!srcHtml.includes('/*@@USERSCRIPT@@*/')) throw new Error('marker missing from artifact/src.html');
const out = srcHtml.replace('/*@@USERSCRIPT@@*/', () => shared.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(path.join(root, 'artifact', 'index.html'), out);
console.log('wrote artifact/index.html (from userscript v' + version + ', ' + Math.round(out.length / 1024) + ' KB)');
