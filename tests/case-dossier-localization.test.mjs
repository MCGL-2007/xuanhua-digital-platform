import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('personal case dossier uses keyed translations for all supported non-default locales', () => {
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  const moduleSource = readFileSync('app/src/main/assets/js/case-center.js', 'utf8');
  const match = i18n.match(/const KEY_DICTIONARIES=(\{[\s\S]*?\});/);
  assert.ok(match, 'keyed locale dictionaries must exist');
  const dictionaries = JSON.parse(match[1]);
  const keys = [
    'case.dossier.action.detail','case.dossier.action.open','case.dossier.heading',
    'case.dossier.status','case.dossier.fields.category','case.dossier.fields.id',
    'case.dossier.fields.created','case.dossier.fields.updated','case.dossier.fields.description',
    'case.dossier.timeline.title','case.dossier.timeline.created',
    'case.dossier.timeline.updated','case.dossier.timeline.current',
    'case.dossier.timeline.disclaimer','case.status.submitted','case.status.approved',
    'case.status.rejected','case.status.completed'
  ];
  for (const locale of ['en-US','ru-RU','es-ES','zh-HK','zh-TW']) {
    for (const key of keys) assert.ok(dictionaries[locale][key], locale+' missing '+key);
  }
  assert.ok(moduleSource.includes("window.xhT?window.xhT(key,fallback):fallback"));
  assert.ok(moduleSource.includes("caseT('case.dossier.timeline.disclaimer'"));
  assert.ok(moduleSource.includes("caseT('case.status.'+status"));
});
