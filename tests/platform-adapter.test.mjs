import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('app/src/main/assets/js/platform.js', 'utf8');

function loadPlatform(window) {
  vm.runInNewContext(source, { window, Promise, Error, JSON, Array }, { filename: 'platform.js' });
  return window.XHPlatform;
}

test('iOS adapter forwards structured arguments to the Capacitor plugin', async () => {
  const calls = [];
  const plugin = Object.fromEntries([
    'pickFile', 'listImportedFiles', 'openImportedFile', 'deleteImportedFile',
    'pickBackup', 'exportBackup', 'saveCloudFile'
  ].map((method) => [method, (...args) => {
    calls.push({ method, args });
    if (method === 'listImportedFiles') return Promise.resolve({ value: [{ id: 'f1', name: 'record.pdf', size: 12 }] });
    if (method === 'pickBackup') return Promise.resolve({ raw: '{"format":"xh-backup-v4"}' });
    return Promise.resolve({ ok: true });
  }]));
  const api = loadPlatform({
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { XuanhuaNative: plugin } }
  });

  assert.equal(api.platform(), 'ios');
  assert.equal(api.isNative(), true);
  await api.pickFile();
  assert.deepEqual(await api.listImportedFiles(), [{ id: 'f1', name: 'record.pdf', size: 12 }]);
  await api.openImportedFile('f1');
  await api.deleteImportedFile('f1');
  assert.deepEqual(await api.pickBackup(), { raw: '{"format":"xh-backup-v4"}' });
  await api.exportBackup('{"format":"xh-backup-v4"}');
  await api.saveCloudFile('record.pdf', 'application/pdf', 'Zm9v');

  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    { method: 'pickFile', args: [] },
    { method: 'listImportedFiles', args: [] },
    { method: 'openImportedFile', args: [{ id: 'f1' }] },
    { method: 'deleteImportedFile', args: [{ id: 'f1' }] },
    { method: 'pickBackup', args: [] },
    { method: 'exportBackup', args: [{ raw: '{"format":"xh-backup-v4"}' }] },
    { method: 'saveCloudFile', args: [{ name: 'record.pdf', mime: 'application/pdf', base64: 'Zm9v' }] }
  ]);
});

test('Android adapter preserves legacy positional bridge calls', async () => {
  const calls = [];
  const api = loadPlatform({
    NativeBridge: {
      pickFile: () => ({ ok: true }),
      listImportedFiles: () => '[{"id":"a1","name":"photo.png","size":5}]',
      openImportedFile: (id) => calls.push(['open', id]),
      deleteImportedFile: (id) => calls.push(['delete', id]),
      pickBackup: () => ({ raw: '{"format":"xh-backup-v4"}' }),
      exportBackup: (raw) => calls.push(['export', raw]),
      saveCloudFile: (name, mime, base64) => calls.push(['save', name, mime, base64])
    }
  });

  assert.equal(api.platform(), 'android');
  assert.equal(api.isNative(), true);
  assert.deepEqual(await api.listImportedFiles(), [{ id: 'a1', name: 'photo.png', size: 5 }]);
  await api.openImportedFile('a1');
  await api.deleteImportedFile('a1');
  await api.exportBackup('backup-json');
  await api.saveCloudFile('a.txt', 'text/plain', 'YQ==');

  assert.deepEqual(calls, [
    ['open', 'a1'],
    ['delete', 'a1'],
    ['export', 'backup-json'],
    ['save', 'a.txt', 'text/plain', 'YQ==']
  ]);
});

test('adapter rejects unsupported web capabilities instead of reporting success', async () => {
  const api = loadPlatform({});
  assert.equal(api.platform(), 'web');
  assert.equal(api.isNative(), false);
  await assert.rejects(api.pickFile(), /当前平台尚未实现 pickFile 原生能力/);
});

test('iOS plugin errors propagate to the caller', async () => {
  const api = loadPlatform({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: { XuanhuaNative: { pickFile: () => Promise.reject(new Error('用户取消以外的系统错误')) } }
    }
  });
  await assert.rejects(api.pickFile(), /用户取消以外的系统错误/);
});
