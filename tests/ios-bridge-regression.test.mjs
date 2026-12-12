import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('iOS file import checks metadata size before reading file contents', () => {
  const source = readFileSync('native/ios/CapacitorView.swift', 'utf8');
  const preflight = source.indexOf('resourceValues(forKeys: [.fileSizeKey])');
  const read = source.indexOf('Data(contentsOf: url, options: [.mappedIfSafe])');
  assert.ok(preflight >= 0 && read > preflight, 'file size must be checked before loading file data');
  assert.ok(source.includes('guard fileSize <= maxFileBytes'));
});

test('iOS imported-file listing prunes stale index entries', () => {
  const source = readFileSync('native/ios/CapacitorView.swift', 'utf8');
  assert.ok(source.includes('let valid = stored.filter'));
  assert.ok(source.includes('if valid.count != stored.count'));
  assert.ok(source.includes('UserDefaults.standard.set(valid, forKey: indexKey)'));
});

test('iOS native storage limits and path validation remain enforced', () => {
  const source = readFileSync('native/ios/CapacitorView.swift', 'utf8');
  for (const token of [
    'maxFileBytes = 20 * 1024 * 1024',
    'maxCloudBytes = 8 * 1024 * 1024',
    'maxFileCount = 200',
    'maxTotalBytes = 100 * 1024 * 1024',
    '!path.contains("/")',
    '!path.contains("..")',
    'startAccessingSecurityScopedResource()'
  ]) assert.ok(source.includes(token), 'missing iOS storage safety check: ' + token);
});
