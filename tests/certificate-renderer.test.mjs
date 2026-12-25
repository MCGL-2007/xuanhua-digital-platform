import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../app/src/main/assets/js/card-generator.js',import.meta.url),'utf8');

test('certificate renderer parses and exposes both bilingual card generators',()=>{
  assert.doesNotThrow(()=>new vm.Script(source,{filename:'card-generator.js'}));
  const context={window:{},document:{},Image:function Image(){}};
  vm.runInNewContext(source,context,{filename:'card-generator.js'});
  assert.equal(typeof context.window.XHCardRenderer.generateCitizenCard,'function');
  assert.equal(typeof context.window.XHCardRenderer.generateRepresentativeCard,'function');
});

test('representative card renderer validates a complete representative record before drawing',async()=>{
  const context={window:{},document:{},Image:function Image(){}};
  vm.runInNewContext(source,context,{filename:'card-generator.js'});
  await assert.rejects(()=>context.window.XHCardRenderer.generateRepresentativeCard({}),/代表证资料不完整/);
});

test('citizen card renderer refuses inactive or unissued records',async()=>{
  const context={window:{},document:{},Image:function Image(){}};
  vm.runInNewContext(source,context,{filename:'card-generator.js'});
  await assert.rejects(()=>context.window.XHCardRenderer.generateCitizenCard({status:'pending'}),/仅可为已签发且有效/);
});
