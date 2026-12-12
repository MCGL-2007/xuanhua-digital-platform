import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('official document studio is a registered, reachable page',()=>{
 const html=readFileSync('app/src/main/assets/index.html','utf8');
 const routes=readFileSync('app/src/main/assets/js/archive-planner.js','utf8');
 const nav=readFileSync('app/src/main/assets/js/navigation.js','utf8');
 assert.match(html,/<section id="documentStudio" class="page">/);
 assert.match(html,/data-official-studio-open/);
 assert.match(html,/<script src="js\/document-studio.js"><\/script>/);
 assert.match(routes,/'communications','documentStudio'/);
 assert.match(nav,/documentStudio:\['国家公文拟稿室'/);
});

test('document studio saves only authorized drafts and never publishes',()=>{
 const source=readFileSync('app/src/main/assets/js/document-studio.js','utf8');
 assert.match(source,/function studioCanDraft\(\)[\s\S]*canEdit\('official_docs'\)/);
 assert.match(source,/status:'draft'/);
 assert.match(source,/created_by:session\.user\.id/);
 assert.match(source,/studioValidate\(\)/);
 assert.match(source,/function studioPreview\(\)/);
 assert.match(source,/function studioParseDraftBody\(body\)/);
 assert.match(source,/只能继续编辑本人创建的草稿/);
 assert.doesNotMatch(source,/status:'published'/);
});

test('document studio has a separate responsive visual system',()=>{
 const css=readFileSync('app/src/main/assets/style-document-studio.css','utf8');
 assert.match(css,/\.studio-paper/);
 assert.match(css,/\.studio-draft-row/);
 assert.match(css,/@media\(min-width:760px\)/);
 assert.match(css,/@media\(max-width:380px\)/);
});
