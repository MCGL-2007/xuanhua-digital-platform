import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');

test('representative credential database migration enforces presidential approval and lifecycle',()=>{
 const sql=read('supabase/migrations/20261225140600_xh_representative_credentials.sql');
 for(const fragment of [
  'representative_applications','representative_registry','representative_credential_events',
  'xh_submit_representative_application','xh_review_representative_application',
  'xh_confirm_representative_term_end',"p.role='superadmin' and p.active",
  "status='pending'","status='active'","status='expired'"
 ])assert.ok(sql.includes(fragment),'missing migration rule: '+fragment);
 assert.ok(sql.includes('representative_number text not null unique'));
 assert.ok(sql.includes('application_id uuid not null unique'));
 assert.ok(sql.includes("where c.user_id=v_app.user_id and c.status='active'"));
 assert.ok(sql.includes('c.legal_name into v_name'));
 assert.ok(sql.includes('representative_application.review'));
 const lockdown=read('supabase/migrations/20261225140629_xh_representative_credentials_client_write_lockdown.sql');
 assert.ok(lockdown.includes('from anon, authenticated, public'));
 assert.ok(lockdown.includes('grant select on table'));
 const sequenceLock=read('supabase/migrations/20261225140704_xh_representative_event_sequence_lockdown.sql');
 assert.ok(sequenceLock.includes('representative_credential_events_id_seq'));
});

test('representative frontend parses and exposes application service',()=>{
 const source=read('app/src/main/assets/js/representatives.js');
 assert.doesNotThrow(()=>new vm.Script(source,{filename:'representatives.js'}));
 assert.ok(source.includes('xh_submit_representative_application'));
 assert.ok(source.includes('xh_review_representative_application'));
 assert.ok(source.includes('xh_confirm_representative_term_end'));
});

test('native Android bridge exports the two generated PNGs as one shareable ZIP',()=>{
 const source=read('app/src/main/java/org/xuanhua/digital/NativeBridge.java');
 assert.ok(source.includes('saveGeneratedCardPair'));
 assert.ok(source.includes('new ZipEntry(frontSafe)'));
 assert.ok(source.includes('new ZipEntry(backSafe)'));
});

test('representative image generator parses and exposes both renderers',()=>{
 const source=read('app/src/main/assets/js/card-generator.js');
 assert.doesNotThrow(()=>new vm.Script(source,{filename:'card-generator.js'}));
 const context={window:{},document:{},Image:function Image(){}};
 vm.runInNewContext(source,context);
 assert.equal(typeof context.window.XHCardRenderer.generateCitizenCard,'function');
 assert.equal(typeof context.window.XHCardRenderer.generateRepresentativeCard,'function');
 assert.ok(source.includes('exportCardPair'));
 assert.ok(source.includes('saveGeneratedCardPair'));
 return context.window.XHCardRenderer.generateRepresentativeCard({status:'expired',representative_number:'XH-REP-TEST',full_name:'测试公民',institution:'测试代表机关',term_start:'2026-01-01',term_end:'2026-12-31'}).then(
  ()=>assert.fail('expired representative card must not render'),
  error=>assert.match(error.message,/当前有效/)
 );
});
