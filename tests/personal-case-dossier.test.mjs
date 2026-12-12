import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('personal case center opens a record-specific dossier with truthful timeline scope', () => {
  const source = readFileSync('app/src/main/assets/js/case-center.js', 'utf8');
  const css = readFileSync('app/src/main/assets/style-cases.css', 'utf8');
  assert.match(source, /data-case-detail=/);
  assert.match(source, /function openCaseDossier\(index\)/);
  assert.match(source, /function caseDetailFields\(row\)/);
  assert.match(source, /记录创建/);
  assert.match(source, /记录最近更新/);
  assert.match(source, /时间线仅展示本记录中实际保存的创建、更新时间和当前状态/);
  assert.match(source, /data-case-dossier-open=/);
  assert.match(source, /escapeText\(value\)/);
  assert.match(source, /function closeCaseDossier\(\)/);
  assert.match(source, /addEventListener\('keydown'/);
  assert.match(css, /\.case-dossier-overlay/);
  assert.match(css, /\.case-dossier-timeline/);
  assert.match(css, /\.case-dossier-fields/);
});

test('personal case actions preserve the exact selected record index', () => {
  const source = readFileSync('app/src/main/assets/js/case-center.js', 'utf8');
  assert.match(source, /const index=xhCaseRows\.indexOf\(x\)/);
  assert.match(source, /openCaseDossier\(target\.dataset\.caseDetail\)/);
  assert.match(source, /function openCaseSource\(index\)/);
  assert.doesNotMatch(source, /xhCaseRows\.find\(x=>x\.key===key\)/);
});
