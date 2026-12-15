// Pulls pieces out of resume-tailor.user.js so the /rt skill and the claude.ai
// artifact reuse the userscript's prompts and templates verbatim instead of
// keeping copies that drift.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'resume-tailor.user.js'), 'utf8');
const version = (src.match(/var SCRIPT_VERSION = '([^']+)'/) || [])[1] || 'unknown';

// A top-level (two-space-indented) function inside the userscript's IIFE.
function fn(name) {
  const start = src.indexOf('\n  function ' + name + '(');
  if (start < 0) throw new Error('function not found: ' + name);
  const lineEnd = src.indexOf('\n', start + 1);
  const firstLine = src.slice(start + 1, lineEnd);
  if (/}\s*$/.test(firstLine)) return firstLine.replace(/^  /, '') + '\n';
  const end = src.indexOf('\n  }\n', start);
  return src.slice(start + 1, end + 4).replace(/^  /gm, '');
}

// A top-level one-line `var NAME = ...;`.
function v(name) {
  const m = src.match(new RegExp('\\n  var ' + name + ' = [^\\n]*\\n'));
  if (!m) throw new Error('var not found: ' + name);
  return m[0].trim() + '\n';
}

// The `var user = '...';` prompt line that contains `marker` (a phrase only
// that prompt has, e.g. 'TARGET JOB DESCRIPTION' or 'APPROVED TITLE CHANGES').
function promptLine(marker) {
  const lines = src.split('\n').filter((l) => /^\s*var user = '/.test(l) && l.includes(marker));
  if (lines.length !== 1) throw new Error('expected one prompt containing ' + marker + ', found ' + lines.length);
  return lines[0].trim();
}

// Résumé rendering: the five PDF styles, ATS text and the export file name.
function renderParts() {
  return [
    v('esc'),
    fn('buildExperienceParts'), fn('buildEditorialHTML'), fn('buildSlateHTML'),
    fn('buildBlueprintHTML'), fn('buildBoldHTML'), fn('parserDates'), fn('buildParserHTML'),
    fn('atsText'), fn('textSimilarity'), fn('dedupeHighlightBullets'),
    fn('slugifyFilenamePart'), fn('stripCompanySuffix'), fn('buildExportFilename'),
    fn('withFilenameTitle'),
  ].join('\n');
}

module.exports = { root, src, version, fn, v, promptLine, renderParts };
