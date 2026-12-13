import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { extractInlineScripts, findDuplicateIds, validateProject } from '../scripts/project-checks.mjs';

function readAppSource() {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  const dir = 'app/src/main/assets/js';
  const modules = readdirSync(dir).filter((name) => name.endsWith('.js')).sort();
  return html + '\n' + modules.map((name) => readFileSync(dir + '/' + name, 'utf8')).join('\n');
}

function readAppCss() {
  const dir = 'app/src/main/assets';
  const files = ['style-base.css', 'style-portal.css', 'style-workspaces.css', 'style-services.css', 'style-official.css', 'style-home.css'];
  return files.map((name) => readFileSync(dir + '/' + name, 'utf8')).join('\n');
}

test('extracts inline scripts and ignores empty script tags', () => {
  const html = '<script>const a = 1;</script><script> </script><script>run();</script>';
  assert.deepEqual(extractInlineScripts(html), ['const a = 1;', 'run();']);
});

test('detects repeated HTML ids', () => {
  assert.deepEqual(findDuplicateIds('<div id="one"></div><p id="two"></p><i id="one"></i>'), ['one']);
});

test('current app assets pass structural and JavaScript syntax checks', () => {
  const result = validateProject();
  assert.equal(result.ok, true, result.errors?.join('\n'));
  assert.equal(result.summary.constitutionArticles, 135);
});

test('Android WebView keeps file-origin and mixed-content privileges disabled', () => {
  const source = readFileSync('app/src/main/java/org/xuanhua/digital/MainActivity.java', 'utf8');
  assert.match(source, /MIXED_CONTENT_NEVER_ALLOW/);
  assert.match(source, /setAllowFileAccessFromFileURLs\(false\)/);
  assert.match(source, /setAllowUniversalAccessFromFileURLs\(false\)/);
  assert.match(source, /setJavaScriptCanOpenWindowsAutomatically\(false\)/);
  assert.match(source, /setSupportMultipleWindows\(false\)/);
  assert.match(source, /uri\.getPort\(\) == -1/);
});

test('NativeBridge validates imported file paths and bounds local storage growth', () => {
  const activity = readFileSync('app/src/main/java/org/xuanhua/digital/MainActivity.java', 'utf8');
  const bridge = readFileSync('app/src/main/java/org/xuanhua/digital/NativeBridge.java', 'utf8');
  assert.match(activity, /new NativeBridge\(this\)/);
  assert.doesNotMatch(activity, /class Bridge\s*\{/);
  assert.match(bridge, /public final class NativeBridge/);
  const source = readFileSync('app/src/main/java/org/xuanhua/digital/MainActivity.java', 'utf8') + readFileSync('app/src/main/java/org/xuanhua/digital/NativeBridge.java', 'utf8');
  assert.match(source, /getCanonicalFile\(\)/);
  assert.match(source, /candidate\.getParentFile\(\)/);
  assert.match(source, /getFiles\(\)\.length\(\)>=MAX_IMPORTED_FILES/);
  assert.match(source, /MAX_IMPORTED_FILES=200/);
  assert.match(source, /MAX_IMPORTED_STORAGE_BYTES=100L\*1024L\*1024L/);
  assert.match(source, /importedStorageBytes\(\)/);
  assert.match(source, /\[0-9a-fA-F\]\{8\}-\[0-9a-fA-F\]\{4\}-\[0-9a-fA-F\]\{4\}-\[0-9a-fA-F\]\{4\}-\[0-9a-fA-F\]\{12\}/);
  assert.match(source, /raw\.length\(\)>20\*1024\*1024/);
  assert.match(source, /resolveImportedFile\(x\)/);
});


test('official workspaces expose distinct portal labels and accessible navigation state', () => {
  const html = readAppSource();
  const css = readAppCss();
  assert.match(html, /data-portal-label="国家事务"/);
  assert.match(html, /data-portal-label="政务工作"/);
  assert.match(html, /data-portal-label="公民服务"/);
  assert.match(html, /aria-current/);
  assert.match(html, /dataset\.activePage=id/);
  assert.match(css, /\.home-grid \.home-item\[data-group="governance"\]/);
  assert.match(css, /#parliament \.page-heading::after/);
  assert.match(css, /#election \.page-heading::after/);
  assert.match(css, /prefers-reduced-motion/);
});


test('cloud ballot uses a staged review-and-confirm workflow and withholds live totals', () => {
  const html = readAppSource();
  const css = readAppCss();
  assert.match(html, /function openPollBallot\(id\)/);
  assert.match(html, /function reviewPollBallot\(\)/);
  assert.match(html, /async function confirmPollBallot\(\)/);
  assert.match(html, /确认并提交选票/);
  assert.match(html, /议题结束后不展示实时票数|议题结束前不展示实时票数/);
  assert.match(html, /xh_poll_ballots/);
  assert.match(html, /window\.xhPollTopics=rows/);
  assert.match(html, /document\.getElementById\('voting'\)\.appendChild\(overlay\)/);
  assert.match(css, /\.ballot-overlay/);
  assert.match(css, /\.ballot-progress/);
  assert.match(css, /\.ballot-review-choice/);
});


test('ballot stage status elements use unique ids', () => {
  const html = readAppSource();
  assert.match(html, /id="ballotStageStatusSelect"/);
  assert.match(html, /id="ballotStageStatusReview"/);
  assert.doesNotMatch(html, /id="ballotStageStatus"/);
});


test('parliamentary matters use a dossier with sequential review and decision stages', () => {
  const html = readAppSource();
  const css = readAppCss();
  assert.ok(html.includes('reviewParliamentSubmission()'));
  assert.ok(html.includes('openParliamentDossier(id)'));
  assert.ok(html.includes('advanceParliamentItem(id,nextStatus)'));
  assert.ok(html.includes("submitted:['under_review'],under_review:['approved','rejected'],approved:['archived'],rejected:['archived']"));
  assert.ok(html.includes('决定依据至少填写10个字'));
  assert.ok(html.includes('parliament.workflow.transition'));
  assert.ok(html.includes('dossier-timeline'));
  assert.ok(css.includes('.dossier-overlay'));
  assert.ok(css.includes('.dossier-next-step'));
  assert.ok(css.includes('.dossier-decision-actions'));
});


test('database migration enforces parliamentary transitions server-side', () => {
  const migration = readFileSync('supabase/migrations/20261208142230_enforce_parliament_workflow_transitions.sql', 'utf8');
  assert.ok(migration.includes('private.enforce_parliament_item_workflow'));
  assert.ok(migration.includes("old.status = 'submitted' and new.status = 'under_review'"));
  assert.ok(migration.includes("old.status = 'under_review' and new.status in ('approved', 'rejected')"));
  assert.ok(migration.includes("old.status in ('approved', 'rejected') and new.status = 'archived'"));
  assert.ok(migration.includes('at least 10 characters of written reasons'));
  assert.ok(migration.includes('Archived parliamentary records are read-only'));
  assert.ok(migration.includes('revoke all on function private.enforce_parliament_item_workflow() from public, anon, authenticated'));
});


test('parliamentary dossiers display real audit events under scoped RLS', () => {
  const html = readAppSource();
  const migration = readFileSync('supabase/migrations/20261208142500_parliament_dossier_audit_history.sql', 'utf8');
  const css = readAppCss();
  assert.ok(html.includes("audit_logs?select=id,actor_id,action,detail,created_at"));
  assert.ok(html.includes("e.action==='parliament.workflow.transition'"));
  assert.ok(html.includes('实际办理记录'));
  assert.ok(migration.includes("module = 'parliament'"));
  assert.ok(migration.includes('private.can_manage'));
  assert.ok(migration.includes('item.submitted_by = (select auth.uid())'));
  assert.ok(css.includes('.dossier-history-item'));
});


test('national meeting center uses a sequential cloud workflow with audit history', () => {
  const html = readAppSource();
  const css = readAppCss();
  const migration = readFileSync('supabase/migrations/20261208143431_meeting_center_workflow.sql', 'utf8');
  const auditMigration = readFileSync('supabase/migrations/20261208143846_restore_meeting_workflow_and_audit.sql', 'utf8');
  assert.ok(html.includes('async function advanceMeetingWorkflow(id,next)'));
  assert.ok(html.includes('function openMeetingDecisionNote(next)'));
  assert.ok(html.includes('meetingDecisionOverlay'));
  assert.ok(html.includes('confirmMeetingDecisionNote()'));
  assert.ok(html.includes('草案登记'));
  assert.ok(html.includes('审核批准'));
  assert.ok(html.includes('发布会议通知'));
  assert.ok(html.includes('结束会议并登记纪要'));
  assert.ok(html.includes('完成归档'));
  assert.ok(auditMigration.includes("'meeting.workflow.transition'"));
  assert.ok(html.includes('只有已结束且进入纪要阶段的会议可以登记纪要'));
  assert.ok(css.includes('.meeting-workflow-track'));
  assert.ok(css.includes('.meeting-process-note'));
  assert.ok(migration.includes('private.enforce_xh_meeting_workflow'));
  assert.ok(migration.includes("old.workflow_status = 'draft' and new.workflow_status = 'pending_review'"));
  assert.ok(migration.includes("old.workflow_status = 'awaiting_minutes' and new.workflow_status in ('completed','cancelled')"));
  assert.ok(migration.includes('xh_meeting_minutes_workflow_guard'));
});


test('meeting workflow transitions are audited once by the database guard', () => {
  const html = readAppSource();
  const migration = readFileSync('supabase/migrations/20261208143846_restore_meeting_workflow_and_audit.sql', 'utf8');
  const start = html.indexOf('async function advanceMeetingWorkflow');
  const end = html.indexOf('async function setMeetingStatus', start);
  assert.ok(start >= 0 && end > start);
  const handler = html.slice(start, end);
  assert.ok(!handler.includes("xhAudit('meeting.workflow.transition'"));
  assert.ok(migration.includes("insert into public.audit_logs"));
  assert.ok(migration.includes("'meeting.workflow.transition'"));
  assert.ok(migration.includes('audit logs scoped read'));
});

test('Supabase migration filenames match the deployed national meeting migration versions', () => {
  for (const file of [
    '20261208143250_meeting_workflow_transitions.sql',
    '20261208143431_meeting_center_workflow.sql',
    '20261208143846_restore_meeting_workflow_and_audit.sql'
  ]) {
    assert.ok(existsSync('supabase/migrations/' + file), file + ' should be committed');
  }
});


test('government task centre uses the existing scoped governance_tasks workflow', () => {
  const html = readAppSource();
  const css = readAppCss();
  assert.ok(html.includes('id="governmentTasks"'));
  assert.ok(html.includes("'/rest/v1/governance_tasks"));
  assert.ok(html.includes("s.module==='governance_tasks'"));
  assert.ok(html.includes('source_meeting_id'));
  assert.ok(html.includes('source_reference'));
  assert.ok(html.includes("status:'draft'"));
  assert.ok(html.includes("patch.status='issued'"));
  assert.ok(html.includes("patch.status='submitted_for_review'"));
  assert.ok(html.includes("patch.status=action==='return'?'returned':'completed'"));
  assert.ok(html.includes('loadGovernmentTaskSummary'));
  assert.ok(html.includes('cabinetDepartmentBoard'));
  assert.ok(!html.includes("'/rest/v1/government_tasks"));
  assert.ok(css.includes('.government-task-card'));
  assert.ok(css.includes('.task-center-hero'));
});

test('duplicate government_tasks table cleanup is versioned and preserves governance_tasks', () => {
  const migration = readFileSync('supabase/migrations/20261208145606_remove_duplicate_government_tasks.sql', 'utf8');
  assert.ok(migration.includes('drop table if exists public.government_tasks'));
  assert.ok(migration.includes('drop function if exists private.enforce_government_task_workflow'));
  assert.ok(!migration.includes('drop table public.governance_tasks'));
  const gradle = readFileSync('app/build.gradle', 'utf8');
  assert.ok(gradle.includes('versionCode ciVersionCode'));
  assert.ok(gradle.includes('versionName ciVersionName'));
});


test('canonical governance task database migrations and audit scope are checked in', () => {
  const html = readAppSource();
  const workflow = readFileSync('supabase/migrations/20261208145417_governance_task_center_workflow.sql', 'utf8');
  const audit = readFileSync('supabase/migrations/20261208145500_governance_task_read_scope_for_issuers.sql', 'utf8');
  const auditLog = readFileSync('supabase/migrations/20261208150346_governance_task_audit_log_scope.sql', 'utf8');
  const placeholder = readFileSync('supabase/migrations/20261208145400_government_task_center_workflow.sql', 'utf8');
  assert.ok(workflow.includes('create table if not exists public.governance_tasks'));
  assert.ok(workflow.includes('private.enforce_governance_task_workflow'));
  assert.ok(workflow.includes('governance_tasks_workflow_guard'));
  assert.ok(workflow.includes('governance_task.workflow.transition'));
  assert.ok(workflow.includes('public.user_notifications'));
  assert.ok(workflow.includes("module='governance_tasks'"));
  assert.ok(workflow.includes('task.assigned_to'));
  assert.ok(audit.includes('assigned_to = (select auth.uid())'));
  assert.ok(auditLog.includes("module='governance_tasks'"));
  assert.ok(placeholder.includes('create table if not exists public.government_tasks'));
  const guard = readFileSync('supabase/migrations/20261208145647_lock_issued_governance_task_fields.sql', 'utf8');
  assert.ok(guard.includes('Task instructions and assignment are locked after the task is issued'));
  assert.ok(guard.includes('Task progress may only increase'));
  assert.ok(html.includes("btn('继续补正','start','task-action-primary')"));
  assert.ok(!html.includes("if(manager&&!['completed','cancelled'].includes(row.status))"));
});


test('official account provisioning remains compatible with the deployed identity API', () => {
  const html = readAppSource();
  assert.ok(html.includes('id="offDept"><option value="">正在读取有效部门…</option>'));
  assert.ok(html.includes('loadOfficialDepartmentOptions()'));
  assert.ok(html.includes("['meetings','会议'],['governance_tasks','政务任务']"));
  assert.ok(html.includes('savePersonScopes'));
  assert.ok(html.includes('账户创建后，可在下方“人员账户管理”中进一步勾选'));
  assert.ok(!html.includes('<option value="governance_tasks">政务任务中心</option>'));
  assert.ok(!html.includes('<option value="meetings">国家会议中心</option>'));
  assert.ok(html.includes("const scopes=scope==='all'?['notices','laws','election','institutions','feedback','files','official_docs','parliament']"));
});


test('government task dossiers display real scoped audit history', () => {
  const html = readAppSource();
  const css = readAppCss();
  const auditScope = readFileSync('supabase/migrations/20261208150346_governance_task_audit_log_scope.sql', 'utf8');
  assert.ok(html.includes('id="governmentTaskDossier"'));
  assert.ok(html.includes('async function openGovernmentTaskDossier(id)'));
  assert.ok(html.includes("'/rest/v1/audit_logs?select=id,actor_id,action,detail,created_at"));
  assert.ok(html.includes('governance_task.workflow.transition'));
  assert.ok(html.includes('governance_task.progress.updated'));
  assert.ok(html.includes('办理卷宗'));
  assert.ok(auditScope.includes("module='governance_tasks'"));
  assert.ok(auditScope.includes('task.assigned_to'));
  assert.ok(css.includes('.task-dossier-overlay'));
  assert.ok(css.includes('.task-history-event'));
});


test('presidential workbench exposes a live task approval inbox', () => {
  const html = readAppSource();
  const css = readAppCss();
  assert.ok(html.includes('id="executiveTaskApprovals"'));
  assert.ok(html.includes("rows.filter(x=>x.status==='submitted_for_review')"));
  assert.ok(html.includes('验收办结'));
  assert.ok(html.includes('退回补正'));
  assert.ok(html.includes('openGovernmentTaskDossier(this.dataset.id)'));
  assert.ok(html.includes('await loadGovernmentTaskSummary()'));
  assert.ok(css.includes('.executive-approval-card'));
});


test('task reviewers with update permission can read only task-scoped audit events', () => {
  const migration = readFileSync('supabase/migrations/20261208151235_governance_task_audit_update_scope.sql', 'utf8');
  assert.ok(migration.includes("module='governance_tasks'"));
  assert.ok(migration.includes("private.can_manage('governance_tasks','update')"));
  assert.ok(migration.includes("module='parliament'"));
  assert.ok(migration.includes("module='meetings'"));
});


test('official state name, presidential dual office and abolished institution are enforced', () => {
  const html = readAppSource();
  const constitution = JSON.parse(readFileSync('app/src/main/assets/constitution.json', 'utf8'));
  const catalog = readFileSync('supabase/institution_catalog_draft.txt', 'utf8');
  const fullName = '苏维埃属社会主义联邦共和国联盟·玄华社会主义人民联邦共和国';
  assert.ok(html.includes(fullName));
  assert.ok(html.includes('联邦总统 · 兼任全国行政委员会主席'));
  assert.ok(!html.includes('全国最高委员会'));
  assert.ok(!html.includes('中央行政委员会会议'));
  assert.ok(html.includes('全国行政委员会会议'));
  assert.ok(constitution.title === fullName + '宪法');
  const articles = constitution.books.flatMap((book) => book.articles || []);
  const nameArticle = articles.find((article) => article.number === '第二条');
  const presidentArticle = articles.find((article) => article.number === '第六十五条');
  assert.ok(nameArticle.body.includes('国家的正式名称为' + fullName));
  assert.ok(presidentArticle.body.includes('全国行政委员会主席由联邦总统兼任'));
  assert.ok(!JSON.stringify(constitution).includes('苏维埃属社会主联邦共和国联盟'));
  assert.ok(!catalog.includes('全国最高委员会'));
  assert.ok(catalog.includes('全国行政委员会'));
});

test('cloud archive upload keeps failed files in a persistent retry queue', () => {
  const storage = readFileSync('app/src/main/assets/js/storage.js', 'utf8');
  assert.ok(storage.includes('async function uploadCloudFile(retryOnly=false)'));
  assert.ok(storage.includes("const XH_UPLOAD_QUEUE_DB='xh_cloud_upload_queue_v1'"));
  assert.ok(storage.includes('async function xhCloudQueuePut(item)'));
  assert.ok(storage.includes('async function xhCloudQueueList(ownerId)'));
  assert.ok(storage.includes('function retryFailedCloudUploads()'));
  assert.ok(readAppSource().includes('id="retryCloudUploads"'));
  assert.ok(storage.includes('待重试 '));
});

test('citizen ID and simulated wallet expose protected cloud workflows', () => {
  const html = readAppSource();
  const migration = readFileSync('supabase/migrations/20261210090000_citizen_registry_wallet_ledger.sql', 'utf8');
  for (const token of ['citizen_applications','citizen_registry','wallet_accounts','wallet_transactions','xh_review_citizen_application','xh_wallet_adjust','submitCitizenApplication()','submitWalletAdjustment()']) {
    assert.ok(html.includes(token) || migration.includes(token), 'missing citizen/wallet workflow token: ' + token);
  }
  assert.match(html, /仅总管理员可以办理国库业务/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /余额不足/);
});

test('citizen and wallet pages use dedicated responsive layouts', () => {
  const html = readAppSource();
  const css = readAppCss();
  assert.ok(html.includes('class="xh-citizen-card"'));
  assert.ok(html.includes('class="xh-wallet-balance"'));
  assert.ok(css.includes('#citizen .xh-citizen-card'));
  assert.ok(css.includes('#citizen .xh-wallet-balance'));
  assert.ok(!html.includes('id="citizenCard" class="citizen-dashboard"'));
});

test('citizen application privacy and duplicate submission guard are enforced in database', () => {
  const migration = readFileSync('supabase/migrations/20261210103000_tighten_citizen_privacy_and_duplicate_guard.sql', 'utf8');
  assert.ok(migration.includes("p.role='superadmin' and p.active"));
  assert.ok(migration.includes('pg_advisory_xact_lock'));
  assert.ok(migration.includes("a.status='pending'"));
  assert.ok(migration.includes('citizen_application_no_duplicate_pending'));
});


test('constitution reader safely recovers from malformed or non-array local storage and quota errors', () => {
  const html = readAppSource();
  assert.match(html, /function safeStoredArray\(k\)\{const value=safeGet\(k,\[\]\);return Array\.isArray\(value\)\?value:\[\]\}/);
  assert.match(html, /xhConstitutionBookmarks=safeStoredArray\('xh_constitution_bookmarks'\)/);
  assert.match(html, /read=safeStoredArray\('xh_constitution_read'\)/);
  assert.match(html, /safeSet\('xh_constitution_bookmarks',xhConstitutionBookmarks\)/);
  assert.match(html, /safeSet\('xh_constitution_read',read\)/);
  assert.doesNotMatch(html, /JSON\.parse\(localStorage\.getItem\('xh_constitution_(?:bookmarks|read)'\)/);
});

test('multilingual foundation exposes Chinese, English, Russian and Spanish with persistent reversible switching', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const source = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  const css = readFileSync('app/src/main/assets/style-language.css', 'utf8');
  for (const code of ['zh-CN', 'en-US', 'ru-RU', 'es-ES']) assert.ok(source.includes(code), 'missing language: ' + code);
  assert.ok(source.includes('xh_language'));
  assert.ok(source.includes('MutationObserver'));
  assert.ok(source.includes('originalText'));
  assert.ok(html.includes('id="languagePicker"'));
  assert.ok(html.indexOf('js/i18n.js') < html.indexOf('js/storage.js'));
  assert.ok(css.includes('.language-control'));
});


test('Hong Kong and Taiwan Traditional Chinese locales are independently selectable and persistent', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const source = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  for (const code of ['zh-HK', 'zh-TW']) assert.ok(source.includes(code), 'missing Traditional Chinese locale: ' + code);
  assert.ok(source.includes('繁體中文（香港）'));
  assert.ok(source.includes('繁體中文（台灣）'));
  assert.ok(source.includes('重新整理雲端資料'));
  assert.ok(source.includes('重新整理雲端資料') || source.includes('重新整理'));
  assert.ok(source.includes('電子郵件'));
  assert.ok(source.includes('手機號碼'));
  assert.ok(source.includes('try{localStorage.setItem(STORAGE_KEY,code);}catch(_e){}'));
  assert.ok(source.includes('originalText.has(node)'));
  assert.ok(html.includes('id="languagePicker"'));
});


test('citizen and wallet writes are restricted to audited database workflows', () => {
  const migration = readFileSync('supabase/migrations/20261210040853_restrict_citizen_wallet_direct_writes.sql', 'utf8');
  assert.ok(migration.includes('revoke update, delete on table public.citizen_applications from authenticated'));
  assert.ok(migration.includes('revoke insert, update, delete on table public.citizen_registry from authenticated'));
  assert.ok(migration.includes('revoke insert, update, delete on table public.wallet_accounts from authenticated'));
  assert.ok(migration.includes('revoke insert, update, delete on table public.wallet_transactions from authenticated'));
  assert.ok(migration.includes("and p.role = 'superadmin'::public.account_role"));
  assert.ok(migration.includes('and p.active'));
  const citizen = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  assert.ok(citizen.includes('/rest/v1/rpc/xh_review_citizen_application'));
  assert.ok(citizen.includes('/rest/v1/rpc/xh_wallet_adjust'));
  assert.doesNotMatch(citizen, /citizen_applications[^\\n]*method:\\s*['"]PATCH['"]/);
  assert.doesNotMatch(citizen, /wallet_(?:accounts|transactions)[^\\n]*method:\\s*['"](?:POST|PATCH|DELETE)['"]/);
});


test('privileged citizen and wallet RPC permissions are explicit and documented', () => {
  const migration = readFileSync('supabase/migrations/20261210041100_document_privileged_citizen_wallet_rpcs.sql', 'utf8');
  for (const name of ['xh_review_citizen_application', 'xh_wallet_adjust']) {
    assert.ok(migration.includes('revoke all on function public.' + name));
    assert.ok(migration.includes('grant execute on function public.' + name + '('));
    assert.ok(migration.includes(' to authenticated;'));
    assert.ok(migration.includes('SECURITY DEFINER is intentional'));
    assert.ok(migration.includes('empty search_path'));
  }
  const reconciliation = readFileSync('docs/MIGRATION_RECONCILIATION.md', 'utf8');
  assert.ok(reconciliation.includes('Do not replay a repository migration'));
  assert.ok(reconciliation.includes('Leaked-password protection'));
  assert.ok(reconciliation.includes('57 applied migration records'));
});


test('home service catalogue is separated into three filterable service groups', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const nav = readFileSync('app/src/main/assets/js/navigation.js', 'utf8');
  const css = readFileSync('app/src/main/assets/style-home.css', 'utf8');
  for (const group of ['state','governance','personal']) {
    assert.ok(html.includes('data-service-group="'+group+'"'));
    assert.ok(html.includes('data-i18n="home.group.'+group+'.title"'));
  }
  assert.equal((html.match(/class="home-service-group"/g)||[]).length,3);
  assert.ok(nav.includes("document.querySelectorAll('.home-service-group')"));
  assert.ok(css.includes('#home .home-group-heading'));
});

test('home portal uses readable mobile service cards and accessible touch states', () => {
  const css = readFileSync('app/src/main/assets/style-home.css', 'utf8');
  assert.match(css, /#home \.home-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /#home \.home-item\{[^}]*min-height:94px/s);
  assert.match(css, /#home \.home-item:focus-visible/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});


test('citizen page controls use delegated actions instead of inline handlers', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const source = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  const citizenStart = html.indexOf('<section id="citizen"');
  const idStart = html.indexOf('<section id="citizenId"');
  const walletStart = html.indexOf('<section id="wallet"');
  const institutionsStart = html.indexOf('<section id="institutions"');
  assert.ok(citizenStart >= 0 && idStart > citizenStart && walletStart > idStart && institutionsStart > walletStart);
  const citizenPage = html.slice(citizenStart, idStart);
  const citizenIdPage = html.slice(idStart, walletStart);
  const walletPage = html.slice(walletStart, institutionsStart);
  for (const page of [citizenPage, citizenIdPage, walletPage]) assert.doesNotMatch(page, /\son(?:click|change|input|submit)\s*=/i);
  assert.ok(citizenPage.includes('data-citizen-action="save-profile"'));
  assert.ok(citizenIdPage.includes('data-citizen-action="submit-application"'));
  assert.ok(walletPage.includes('data-citizen-action="submit-wallet-adjustment"'));
  assert.ok(html.includes('data-home-page="citizenId"'));
  assert.ok(html.includes('data-home-page="wallet"'));
  assert.ok(source.includes("document.addEventListener('click'"));
  assert.ok(source.includes('data-citizen-review-id'));
  assert.doesNotMatch(source, /onclick="reviewCitizenApplication/);
});

test('citizen service exposes actionable application review and prevents duplicate operations', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const citizen = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  const css = readAppCss();
  assert.ok(html.includes('id="citizenCardIssuedAt"'));
  assert.ok(citizen.includes("citizenReviewNote_'+a.id"));
  assert.ok(citizen.includes('不予批准时必须填写原因'));
  assert.ok(citizen.includes('window.xhCitizenApplicationSubmitting'));
  assert.ok(citizen.includes('window.xhCitizenReviewBusy'));
  assert.ok(citizen.includes('window.xhWalletAdjustmentBusy'));
  assert.ok(citizen.includes('xhConfirm(approve?'));
  assert.ok(citizen.includes('citizen-process'));
  assert.ok(citizen.includes('citizenDate(a.reviewed_at)'));
  assert.ok(css.includes('.citizen-review-record textarea'));
  assert.ok(css.includes('.citizen-process span.current'));
  assert.ok(css.includes('.wallet-ledger-row'));
});

test('cloud archive upload treats audit logging failure separately from file persistence', () => {
  const storage = readFileSync('app/src/main/assets/js/storage.js', 'utf8');
  const start = storage.indexOf('async function uploadCloudFile(retryOnly=false)');
  const end = storage.indexOf('async function previewCloudFile', start);
  assert.ok(start >= 0 && end > start);
  const upload = storage.slice(start, end);
  assert.ok(upload.includes('recordCreated=true'));
  assert.ok(upload.includes('auditWarnings.push'));
  assert.ok(upload.includes('completed++'));
  assert.ok(upload.includes('if(!recordCreated&&objectUploaded&&!preserveObject)'));
  assert.ok(upload.includes('xhCloudUploadBusy'));
  assert.ok(upload.includes('xhCloudMimeForFile(file)'));
  assert.ok(upload.includes('xhCloudQueuePut(item)'));
  assert.ok(!upload.includes('catch(auditError){failed.push'));
});


test('citizen review and treasury RPC success is not misreported when audit logging fails', () => {
  const citizen = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  const reviewStart = citizen.indexOf('async function reviewCitizenApplication');
  const walletStart = citizen.indexOf('async function submitWalletAdjustment');
  const review = citizen.slice(reviewStart, walletStart);
  const wallet = citizen.slice(walletStart);
  assert.ok(review.includes('let auditWarning'));
  assert.ok(review.includes('catch(auditError)'));
  assert.ok(review.includes('申请已批准并签发公民证'));
  assert.ok(wallet.includes('let auditWarning'));
  assert.ok(wallet.includes('账目已成功登记，但审计日志写入失败'));
  assert.ok(!review.includes("catch(auditError){alert('审核未完成"));
  assert.ok(!wallet.includes("catch(auditError){status.textContent='办理失败"));
});


test('cloud archive retry queue persists across app restarts and reconciles completed uploads', () => {
  const storage = readFileSync('app/src/main/assets/js/storage.js', 'utf8');
  assert.ok(storage.includes("const XH_UPLOAD_QUEUE_DB='xh_cloud_upload_queue_v1'"));
  assert.ok(storage.includes("createObjectStore('uploads',{keyPath:'id'})"));
  assert.ok(storage.includes("createIndex('owner_id','owner_id',{unique:false})"));
  assert.ok(storage.includes('async function xhCloudQueuePut(item)'));
  assert.ok(storage.includes('async function xhCloudQueueList(ownerId)'));
  assert.ok(storage.includes('async function xhCloudQueueDelete(id)'));
  assert.ok(storage.includes('async function xhCloudQueueRefresh(ownerId)'));
  assert.ok(storage.includes('await xhCloudQueueRefresh(xhProfile().id)'));
  assert.ok(storage.includes("item.status==='completed'"));
  assert.ok(storage.includes('preserveObject=true'));
  assert.ok(storage.includes('!preserveObject'));
  assert.ok(storage.includes('/rest/v1/file_records?select=id&object_path=eq.'));
  assert.ok(storage.includes("item.last_error=e.message"));
  assert.ok(storage.includes('本机持久化队列不可用'));
  assert.ok(storage.includes('function retryFailedCloudUploads()'));
});


test('keyed localization translates core static home labels without touching nested or user-entered content', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const source = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  for (const key of ['brand.title','home.stats.title','home.search.label','home.services.title','home.services.all','home.services.state','home.services.governance','home.services.citizen','home.latest.title','home.quick.title','home.card.institutions.title','home.card.institutions.description','home.card.symbols.title','home.card.symbols.description','home.card.laws.title','home.card.laws.description','home.card.election.title','home.card.election.description','home.card.notices.title','home.card.notices.description','home.card.citizen.title','home.card.citizen.description','home.card.feedback.title','home.card.feedback.description','home.card.files.title','home.card.files.description','home.card.admin.title','home.card.admin.description','home.card.officialDocs.title','home.card.officialDocs.description','home.card.parliament.title','home.card.parliament.description','home.card.audit.title','home.card.audit.description','home.card.planner.title','home.card.planner.description','home.card.community.title','home.card.community.description','home.card.notifications.title','home.card.notifications.description','home.card.workbench.title','home.card.workbench.description','home.card.presidentOffice.title','home.card.presidentOffice.description','home.card.cabinet.title','home.card.cabinet.description','home.card.governmentTasks.title','home.card.governmentTasks.description','home.card.meetings.title','home.card.meetings.description','home.card.voting.title','home.card.voting.description','home.card.archive.title','home.card.archive.description','home.card.communications.title','home.card.communications.description']) {
    assert.ok(html.includes('data-i18n="'+key+'"'), 'missing static UI key: '+key);
    assert.ok(source.includes('"'+key+'"'), 'missing translation dictionary key: '+key);
  }
  assert.ok(source.includes("node.parentElement?.closest('[data-i18n]')"));
  assert.ok(source.includes("el.getAttribute('data-i18n')"));
  assert.ok(source.includes('"zh-HK"'));
  const keyedMatch = source.match(/const KEY_DICTIONARIES=(\{[\s\S]*?\});/);
  assert.ok(keyedMatch, 'keyed locale dictionaries must exist');
  const keyedDictionaries = JSON.parse(keyedMatch[1]);
  for (const locale of ['en-US','ru-RU','es-ES','zh-HK','zh-TW']) {
    for (const key of ["home.card.institutions.title","home.card.institutions.description","home.card.symbols.title","home.card.symbols.description","home.card.laws.title","home.card.laws.description","home.card.election.title","home.card.election.description","home.card.notices.title","home.card.notices.description","home.card.citizen.title","home.card.citizen.description","home.card.feedback.title","home.card.feedback.description","home.card.files.title","home.card.files.description","home.card.admin.title","home.card.admin.description","home.card.officialDocs.title","home.card.officialDocs.description","home.card.parliament.title","home.card.parliament.description","home.card.audit.title","home.card.audit.description","home.card.planner.title","home.card.planner.description","home.card.community.title","home.card.community.description","home.card.notifications.title","home.card.notifications.description","home.card.workbench.title","home.card.workbench.description","home.card.presidentOffice.title","home.card.presidentOffice.description","home.card.cabinet.title","home.card.cabinet.description","home.card.governmentTasks.title","home.card.governmentTasks.description","home.card.meetings.title","home.card.meetings.description","home.card.voting.title","home.card.voting.description","home.card.archive.title","home.card.archive.description","home.card.communications.title","home.card.communications.description","citizen.page.title","citizen.profile.save","citizen.application.submit","citizen.wallet.disclaimer","citizen.disclaimer","citizen.profile.displayName.placeholder"]) {
      assert.ok(keyedDictionaries[locale][key], locale+' missing keyed translation: '+key);
    }
  }
  for (const key of ["citizen.page.title","citizen.page.intro","citizen.link.messages","citizen.link.files","citizen.link.planner","citizen.profile.title","citizen.profile.displayName","citizen.profile.region","citizen.profile.region.placeholder","citizen.profile.bio","citizen.profile.bio.placeholder","citizen.profile.save","citizen.id.title","citizen.application.title","citizen.application.name","citizen.application.name.placeholder","citizen.application.region","citizen.application.region.placeholder","citizen.application.statement","citizen.application.statement.placeholder","citizen.application.submit","citizen.application.records","citizen.application.review","citizen.wallet.title","citizen.wallet.balance","citizen.wallet.disclaimer","citizen.wallet.transactions","citizen.wallet.treasury","citizen.wallet.target","citizen.wallet.target.placeholder","citizen.wallet.operation","citizen.wallet.amount","citizen.wallet.amount.placeholder","citizen.wallet.memo","citizen.wallet.memo.placeholder","citizen.wallet.confirm","citizen.disclaimer"]) assert.ok(html.includes('data-i18n="'+key+'"') || html.includes('data-i18n-placeholder="'+key+'"'), 'missing citizen page key: '+key);
  assert.ok(source.includes("window.xhT=(key,fallback='')=>KEY_DICTIONARIES[current]?.[key]||fallback"));
  const dynamicSource = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  for (const key of ["citizen.status.pending","citizen.status.approved","citizen.status.rejected","citizen.status.active","citizen.status.suspended","citizen.status.revoked","citizen.status.unknown","citizen.login.required","citizen.login.apply","citizen.login.cloud","citizen.not.registered","citizen.region.prefix","citizen.issued.prefix","citizen.application.required","citizen.application.state.processing","citizen.application.state.completed","citizen.application.state.resubmit","citizen.application.step.submitted","citizen.application.step.review","citizen.application.step.issued","citizen.application.step.ended","citizen.application.step.result","citizen.application.empty","citizen.wallet.account.prefix","citizen.wallet.transactions.empty","citizen.date.unavailable"]) {
    for (const locale of ['en-US','ru-RU','es-ES','zh-HK','zh-TW']) assert.ok(keyedDictionaries[locale][key], locale+' missing dynamic citizen translation: '+key);
    assert.ok(dynamicSource.includes("'"+key+"'"), 'citizen module does not use translation key: '+key);
  }
  for (const key of ["citizen.card.aria.prefix","citizen.card.aria.unissued","citizen.application.region.prefix","citizen.application.submitted.prefix","citizen.application.reviewed.prefix","citizen.application.reviewNote.prefix","citizen.load.failed"]) {
    for (const locale of ['en-US','ru-RU','es-ES','zh-HK','zh-TW']) assert.ok(keyedDictionaries[locale][key], locale+' missing citizen dynamic label: '+key);
    assert.ok(dynamicSource.includes("'"+key+"'"), 'citizen module does not use dynamic label: '+key);
  }
  assert.ok(dynamicSource.includes('new Intl.DateTimeFormat(locale'));
  assert.ok(source.includes("dispatchEvent(new CustomEvent('xh-language-change'"));
  assert.ok(dynamicSource.includes("addEventListener('xh-language-change'"));
  assert.ok(source.includes('"zh-TW"'));
});


test('homepage static controls use delegated events instead of inline handlers', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const home = html.slice(html.indexOf('<section id="home"'), html.indexOf('<section id="workbench"'));
  const navigation = readFileSync('app/src/main/assets/js/navigation.js', 'utf8');
  assert.doesNotMatch(home, /\son(?:click|input|change|submit)\s*=/i);
  assert.match(home, /data-home-page="institutions"/);
  assert.match(home, /data-home-filter="state"/);
  assert.match(home, /data-home-search-input="true"/);
  assert.match(navigation, /data-home-page/);
  assert.match(navigation, /data-home-filter/);
  assert.match(navigation, /data-home-search-input/);
  assert.match(navigation, /document\.addEventListener\('click'/);
  assert.match(navigation, /document\.addEventListener\('input'/);
});


test('unified personal case center is wired to existing pages and cloud records', () => {
 const html=readFileSync('app/src/main/assets/index.html','utf8');
 const pages=readFileSync('app/src/main/assets/js/archive-planner.js','utf8');
 const navigation=readFileSync('app/src/main/assets/js/navigation.js','utf8');
 const moduleSource=readFileSync('app/src/main/assets/js/case-center.js','utf8');
 const css=readFileSync('app/src/main/assets/style-cases.css','utf8');
 assert.match(html,/<section id="caseCenter" class="page">/);
 assert.match(html,/data-home-page="caseCenter"/);
 assert.match(html,/js\/case-center\.js/);
 assert.match(pages,/'caseCenter'/);
 assert.match(navigation,/if\(id==='caseCenter'\)loadCaseCenter\(\)/);
 for(const table of ['citizen_applications','feedback','parliament_items','planner_tasks','user_notifications','wallet_transactions']) assert.ok(moduleSource.includes(table));
 assert.match(moduleSource,/user_id=eq\./);
 assert.match(moduleSource,/owner_id=eq\./);
 assert.match(moduleSource,/submitted_by=eq\./);
 assert.match(moduleSource,/addEventListener\('click'/);
 assert.match(css,/#caseCenter/);
 assert.doesNotMatch(html.slice(html.indexOf('<section id="caseCenter"'),html.indexOf('<section id="workbench"')),/\son(?:click|input|change|submit)\s*=/i);
});

test('national unified search indexes public records and owner-scoped private sources', () => {
 const html=readFileSync('app/src/main/assets/index.html','utf8');
 const pages=readFileSync('app/src/main/assets/js/archive-planner.js','utf8');
 const nav=readFileSync('app/src/main/assets/js/navigation.js','utf8');
 const search=readFileSync('app/src/main/assets/js/global-search.js','utf8');
 const css=readFileSync('app/src/main/assets/style-global-search.css','utf8');
 assert.match(html,/<section id="searchCenter" class="page">/);
 assert.match(html,/js\/global-search\.js/);
 assert.match(pages,/'searchCenter'/);
 assert.match(pages,/data-global-search-more/);
 assert.match(nav,/if\(id==='searchCenter'\)loadGlobalSearch\(\)/);
 for(const source of ['laws','official_docs','notices','election','institutions','national_symbols','file_records','parliament_items','user_notifications'])assert.ok(search.includes(source));
 assert.match(search,/owner_id=eq\./);
 assert.match(search,/submitted_by=eq\./);
 assert.match(search,/user_id=eq\./);
 assert.match(search,/xh_global_search_history/);
 assert.match(search,/addEventListener\('click'/);
 assert.match(css,/#searchCenter/);
});


test('home portal follows the reference hierarchy and keeps citizen identity and wallet inside citizen services', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const homeStart = html.indexOf('<section id="home"');
  const homeEnd = html.indexOf('<section id="caseCenter"', homeStart);
  const home = html.slice(homeStart, homeEnd);
  const welcomeEnd = home.indexOf('<section class="home-stats"');
  assert.ok(home.includes('PUBLIC SERVICE CENTER · XUANHUA'));
  assert.ok(home.includes('政务服务总览'));
  assert.ok(welcomeEnd > home.indexOf('home-welcome'));
  assert.ok(!home.slice(0, welcomeEnd).includes('data-home-page="citizenId"'));
  assert.ok(!home.slice(0, welcomeEnd).includes('data-home-page="wallet"'));
  const personalStart = home.indexOf('data-service-group="personal"');
  const personalEnd = home.indexOf('</details>', personalStart);
  const personal = home.slice(personalStart, personalEnd);
  assert.ok(personal.includes('data-home-page="citizenId"'));
  assert.ok(personal.includes('data-home-page="wallet"'));
  const quick = home.slice(home.indexOf('QUICK ACCESS'));
  assert.ok(!quick.includes('data-home-page="citizenId"'));
  assert.ok(!quick.includes('data-home-page="wallet"'));
  assert.ok(quick.includes('data-home-page="searchCenter"'));
  assert.ok(quick.includes('data-home-page="caseCenter"'));
  assert.ok(quick.includes('data-home-page="parliament"'));
  assert.ok(!home.slice(0, welcomeEnd).includes('symbols/national-emblem.webp'));
  assert.ok(quick.includes('data-home-page="notices"'));
});

test('Android in-app updater verifies official release source and APK SHA-256 before system installation', () => {
  const updater = readFileSync('app/src/main/assets/js/app-updater.js', 'utf8');
  const activity = readFileSync('app/src/main/java/org/xuanhua/digital/MainActivity.java', 'utf8');
  const bridge = readFileSync('app/src/main/java/org/xuanhua/digital/NativeBridge.java', 'utf8');
  const manifest = readFileSync('app/src/main/AndroidManifest.xml', 'utf8');
  const workflow = readFileSync('.github/workflows/android-apk.yml', 'utf8');
  assert.ok(updater.includes('/storage/v1/object/public/xuanhua-app-updates/latest.json'));
  assert.ok(updater.includes('manifest.sha256'));
  assert.ok(updater.includes('manifest.apk_url'));
  assert.ok(updater.includes('manifest.sha256'));
  assert.ok(updater.includes('NativeBridge.startApkUpdate'));
  assert.ok(updater.includes('NativeBridge.installDownloadedApk'));
  assert.ok(activity.includes('DownloadManager'));
  assert.ok(activity.includes('ibrqaasjhcqduyrucmpj.supabase.co'));
  assert.ok(activity.includes('/storage/v1/object/public/xuanhua-app-updates/'));
  assert.ok(activity.includes('MessageDigest.getInstance("SHA-256")'));
  assert.ok(activity.includes('ACTION_MANAGE_UNKNOWN_APP_SOURCES'));
  assert.ok(activity.includes('FileProvider.getUriForFile'));
  assert.ok(bridge.includes('startApkUpdate(String url,String sha,String version)'));
  assert.ok(manifest.includes('REQUEST_INSTALL_PACKAGES'));
  assert.ok(workflow.includes('softprops/action-gh-release@v2'));
  assert.ok(workflow.includes('SUPABASE_SERVICE_ROLE_KEY'));
  assert.ok(workflow.includes('latest.json'));
  assert.ok(workflow.includes('xuanhua-app-updates'));
  assert.ok(workflow.includes('contents: write'));
  assert.ok(workflow.includes('SHA-256:'));
});

test('homepage visual redesign keeps the official two-line name, paired controls, and readable mobile layout', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const styles = readFileSync('app/src/main/assets/style.css', 'utf8');
  const redesign = readFileSync('app/src/main/assets/style-home-redesign.css', 'utf8');
  const hero = html.slice(html.indexOf('<header class="hero xh-cover">'), html.indexOf('</header>'));
  assert.match(hero, /<span class="masthead-star"/);
  const markStart = hero.indexOf('class="masthead-mark"');
  const brand = hero.slice(markStart, hero.indexOf('</div>', markStart));
  assert.ok(!brand.includes('<img'));
  assert.equal((brand.match(/class="masthead-star"/g) || []).length, 2);
  assert.ok(hero.includes('苏维埃属社会主义联邦共和国联盟</span><span>玄华社会主义人民联邦共和国'));
  assert.match(hero, /<div class="masthead-actions">[\s\S]*?<div class="masthead-language">[\s\S]*?<select id="languagePicker"[\s\S]*?<\/div><button class="masthead-account"/);
  assert.ok(hero.includes('class="masthead-actions"'), 'language and account controls must share one symmetric row wrapper');
  assert.ok(!hero.includes('class="masthead-controls"'));
  assert.ok(hero.indexOf('id="languagePicker"') < hero.indexOf('id="mastheadAccountStatus"'));
  assert.ok(styles.indexOf('style-home-redesign.css') > styles.indexOf('style-document-studio.css'));
  assert.ok(redesign.includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
  assert.ok(redesign.includes('grid-template-columns:minmax(0,1fr) minmax(0,1fr)'));
  assert.ok(redesign.includes('.masthead-controls .language-control{'));
  assert.ok(redesign.includes('.masthead-controls .masthead-account{'));
  assert.ok(redesign.includes('#home .home-service-group:not([open])>.home-grid{display:none!important}'));
  assert.ok(redesign.includes('prefers-reduced-motion'));
});


test('signed-in account page hides the empty login shell and uses compact update layout', () => {
  const accounts = readFileSync('app/src/main/assets/js/accounts.js', 'utf8');
  const styles = readFileSync('app/src/main/assets/style-home-redesign.css', 'utf8');
  const gradle = readFileSync('app/build.gradle', 'utf8');
  assert.ok(accounts.includes("document.getElementById('accountPanel').hidden=signedIn"));
  assert.ok(accounts.includes("document.getElementById('accountWorkspace').hidden=!(me&&session)"));
  assert.ok(styles.includes('#admin #accountPanel[hidden]{display:none!important}'));
  assert.ok(styles.includes('#admin #accountWorkspace{display:grid;gap:12px'));
  assert.ok(styles.includes('#admin .app-update-panel .status{min-height:0'));
  assert.ok(styles.includes('#home .home-service-group>summary.home-group-heading::-webkit-details-marker{display:none}'));
  assert.ok(gradle.includes('System.getenv("XH_BUILD_NUMBER")'));
  assert.ok(gradle.includes('500000 + ciBuildNumber'));
  assert.ok(gradle.includes('versionCode ciVersionCode'));
  assert.ok(gradle.includes('versionName ciVersionName'));
  const workflow = readFileSync('.github/workflows/android-apk.yml', 'utf8');
  assert.ok(workflow.includes('GITHUB_RUN_NUMBER * 1000 + GITHUB_RUN_ATTEMPT'));
  assert.ok(workflow.includes('XH_BUILD_NUMBER=$BUILD_NUMBER'));
  assert.ok(workflow.includes('APK version mismatch'));
  assert.ok(workflow.includes('name: xuanhua-digital-platform-${{ steps.release_meta.outputs.version }}'));
  const buildNumber = (run, attempt) => run * 1000 + attempt;
  assert.notEqual(buildNumber(12, 1), buildNumber(13, 1));
  assert.notEqual(buildNumber(12, 1), buildNumber(12, 2));
});

test('citizen application success is not misreported when audit logging fails', () => {
  const source = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  const start = source.indexOf('async function submitCitizenApplication()');
  const end = source.indexOf('async function loadCitizenReviewQueue()', start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.ok(handler.indexOf("await xhApi('/rest/v1/citizen_applications'") < handler.indexOf("try{await xhAudit('citizen.application.submit'"));
  assert.match(handler, /catch\(auditError\).*申请已提交，但审计日志写入失败/s);
  assert.match(handler, /申请已提交，等待总管理员审核/);
});


test('citizen registry, applications, wallet balance and ledger load independently', () => {
  const source = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  const start = source.indexOf('async function loadCitizenServices()');
  const end = source.indexOf('async function loadOfficialAccountApplication', start);
  const loader = source.slice(start, end);
  assert.ok(loader.includes('Promise.allSettled(['));
  assert.ok(loader.includes("registryResult.status==='rejected'"));
  assert.ok(loader.includes("appsResult.status==='rejected'"));
  assert.ok(loader.includes("accountResult.status==='rejected'"));
  assert.ok(loader.includes("txResult.status==='rejected'"));
  assert.ok(loader.includes("registryResult.status==='rejected'?'unavailable'"));
  assert.ok(loader.includes('其他可用服务仍可正常查看'));
  assert.ok(!loader.includes('Promise.all(['));
});


test('language picker remains visible and service card icon/text columns never overlap', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const homeStyles = readFileSync('app/src/main/assets/style-home.css', 'utf8');
  const redesign = readFileSync('app/src/main/assets/style-home-redesign.css', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  const hero = html.slice(html.indexOf('<header class="hero xh-cover">'), html.indexOf('</header>'));
  assert.match(hero, /<select id="languagePicker"/);
  assert.ok(i18n.includes("picker.innerHTML=LANGUAGES.map"));
  assert.ok(i18n.includes("picker.addEventListener('change',()=>applyLanguage(picker.value))"));
  assert.ok(homeStyles.includes('.masthead-brand>.masthead-copy{'));
  assert.ok(!homeStyles.includes('.masthead-brand>div{grid-area:title;'));
  assert.ok(redesign.includes('.hero.xh-cover .masthead-brand>.masthead-actions{'));
  assert.ok(redesign.includes('grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important'));
  assert.ok(redesign.includes('.hero.xh-cover .masthead-actions .language-control>#languagePicker{'));
  assert.ok(redesign.includes('.hero.xh-cover .masthead-actions>.masthead-account{'));
  assert.ok(redesign.includes('visibility:visible!important'));
  assert.ok(redesign.includes('#home .home-service-group>.home-grid>.home-item{'));
  assert.ok(redesign.includes('grid-column:1!important'));
  assert.ok(redesign.includes('grid-column:2!important'));
  assert.ok(redesign.includes('grid-row:1 / 3!important'));
});


test('every operational workspace has its own contextual navigation header', () => {
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const navigation = readFileSync('app/src/main/assets/js/navigation.js', 'utf8');
  const pageIds = [...html.matchAll(/<section id="([^"]+)" class="page"/g)].map((match) => match[1]);
  const contextBlock = navigation.match(/const PAGE_CONTEXT=\{([\s\S]*?)\};/);
  assert.ok(contextBlock, 'PAGE_CONTEXT must be defined');
  const contextIds = new Set([...contextBlock[1].matchAll(/([A-Za-z]\w*):\[/g)].map((match) => match[1]));
  const intentionallyContextFree = new Set(['symbols', 'institutions']);
  const missing = pageIds.filter((id) => !intentionallyContextFree.has(id) && !contextIds.has(id));
  assert.deepEqual(missing, [], 'Each operational workspace should expose its own context title and description');
  for (const id of ['workbench', 'citizenId', 'wallet', 'governmentTasks']) {
    assert.ok(contextIds.has(id), id + ' must have a dedicated workspace context');
  }
});


test('README documents the same dynamic APK version scheme as Gradle and CI', () => {
  const readme = readFileSync('README.md', 'utf8');
  const gradle = readFileSync('app/build.gradle', 'utf8');
  const workflow = readFileSync('.github/workflows/android-apk.yml', 'utf8');
  assert.match(readme, /1\.\d+\.<构建编号>/);
  assert.ok(readme.includes('GITHUB_RUN_NUMBER') && readme.includes('GITHUB_RUN_ATTEMPT'));
  assert.ok(readme.includes('500000 + 构建编号'));
  const readmeVersion = readme.match(/1\.(\d+)\.<构建编号>/);
  const gradleVersion = gradle.match(/ciVersionName = "1\.(\d+)\.\$\{ciBuildNumber\}"/);
  assert.ok(readmeVersion && gradleVersion && readmeVersion[1] === gradleVersion[1], 'README and Gradle must use the same version series');
  assert.ok(gradle.includes('ciVersionCode = 500000 + ciBuildNumber'));
  assert.ok(workflow.includes('GITHUB_RUN_NUMBER * 1000 + GITHUB_RUN_ATTEMPT'));
  assert.ok(workflow.includes('APK version mismatch'));
});


test('official permission replacement is atomic and independently reports audit failures', () => {
  const accounts = readFileSync('app/src/main/assets/js/accounts.js', 'utf8');
  const migration = readFileSync('supabase/migrations/20261212020725_atomic_official_scope_replacement.sql', 'utf8');
  const start = accounts.indexOf('async function savePersonScopes(id)');
  const end = accounts.indexOf('async function togglePerson(id)', start);
  assert.ok(start >= 0 && end > start);
  const handler = accounts.slice(start, end);
  assert.ok(handler.includes("'/rest/v1/rpc/xh_replace_official_scopes'"));
  assert.ok(!handler.includes("'/rest/v1/role_scopes?user_id="));
  assert.match(handler, /catch\(auditError\).*权限已成功保存，但审计日志写入失败/s);
  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path=''/i);
  assert.match(migration, /p\.role='superadmin' and p\.active/);
  assert.match(migration, /p\.role='official'/);
  assert.ok(migration.includes('delete from public.role_scopes'));
  assert.ok(migration.includes('insert into public.role_scopes'));
  assert.ok(migration.includes('grant execute on function public.xh_replace_official_scopes'));
});


test('cross-platform adapter centralizes native file and backup capabilities', () => {
  const adapter = readFileSync('app/src/main/assets/js/platform.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const files = readFileSync('app/src/main/assets/js/files.js', 'utf8');
  const accounts = readFileSync('app/src/main/assets/js/accounts.js', 'utf8');
  const storage = readFileSync('app/src/main/assets/js/storage.js', 'utf8');
  const navigation = readFileSync('app/src/main/assets/js/navigation.js', 'utf8');
  assert.ok(html.indexOf('js/platform.js') < html.indexOf('js/i18n.js'));
  for (const method of ['pickFile','listImportedFiles','openImportedFile','deleteImportedFile','pickBackup','exportBackup','saveCloudFile']) {
    assert.ok(adapter.includes(method), 'platform adapter must expose ' + method);
  }
  assert.ok(adapter.includes('XuanhuaNative'));
  assert.ok(adapter.includes('global.NativeBridge'));
  assert.ok(files.includes('XHPlatform.listImportedFiles()'));
  assert.ok(files.includes('XHPlatform.openImportedFile(id)'));
  assert.ok(accounts.includes('XHPlatform.exportBackup('));
  assert.ok(accounts.includes('XHPlatform.pickBackup()'));
  assert.ok(storage.includes('XHPlatform.saveCloudFile('));
  assert.ok(navigation.includes('XHPlatform.listImportedFiles()'));
  assert.doesNotMatch(files, /NativeBridge\.(?:pickFile|listImportedFiles|openImportedFile|deleteImportedFile)/);
  assert.doesNotMatch(accounts, /NativeBridge\.(?:exportBackup|pickBackup)/);
  assert.doesNotMatch(storage, /NativeBridge\.saveCloudFile/);
  assert.doesNotMatch(navigation, /NativeBridge\.listImportedFiles/);
});


test('Capacitor workspace pins matching native runtimes and keeps the existing Android application identity', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const config = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
  const workflow = readFileSync('.github/workflows/ios-simulator.yml', 'utf8');
  assert.equal(pkg.dependencies['@capacitor/core'], '9.1.1');
  assert.equal(pkg.dependencies['@capacitor/ios'], pkg.dependencies['@capacitor/core']);
  assert.equal(pkg.dependencies['@capacitor/android'], pkg.dependencies['@capacitor/core']);
  assert.equal(pkg.devDependencies['@capacitor/cli'], pkg.dependencies['@capacitor/core']);
  assert.equal(config.appId, 'org.xuanhua.digital');
  assert.equal(config.webDir, 'app/src/main/assets');
  assert.ok(workflow.includes('runs-on: macos-latest'));
  assert.ok(workflow.includes('node-version: "24"'));
  assert.ok(workflow.includes('npx cap add ios'));
  assert.ok(workflow.includes('npx cap sync ios'));
  assert.ok(workflow.includes('CODE_SIGNING_ALLOWED=NO'));
  assert.ok(!workflow.includes('ExportOptions.plist'));
});


test('iOS native bridge implements every shared platform method and is compiled into the app target', () => {
  const adapter = readFileSync('app/src/main/assets/js/platform.js', 'utf8');
  const native = readFileSync('native/ios/CapacitorView.swift', 'utf8');
  const workflow = readFileSync('.github/workflows/ios-simulator.yml', 'utf8');
  const methods = ['pickFile','listImportedFiles','openImportedFile','deleteImportedFile','pickBackup','exportBackup','saveCloudFile'];
  for (const method of methods) {
    assert.ok(adapter.includes(method), 'JS adapter exposes ' + method);
    assert.ok(native.includes('CAPPluginMethod(name: "' + method + '"'), 'iOS plugin declares ' + method);
    assert.match(native, new RegExp('func ' + method + '\\('), 'iOS plugin implements ' + method);
  }
  assert.ok(native.includes('bridge?.registerPluginInstance(XuanhuaNativePlugin())'));
  assert.ok(native.includes('public let jsName = "XuanhuaNative"'));
  assert.ok(native.includes('maxFileBytes = 20 * 1024 * 1024'));
  assert.ok(native.includes('maxCloudBytes = 8 * 1024 * 1024'));
  assert.ok(native.includes('maxFileCount = 200'));
  assert.ok(native.includes('maxTotalBytes = 100 * 1024 * 1024'));
  assert.ok(workflow.includes('cp native/ios/CapacitorView.swift ios/App/App/CapacitorView.swift'));
  assert.ok(workflow.includes('xcrun simctl install'));
  assert.ok(workflow.includes('xcrun simctl launch'));
  assert.ok(workflow.includes('xuanhua-ios-simulator.png'));
  assert.ok(native.includes('startAccessingSecurityScopedResource()'));
  assert.ok(native.includes('documentPickerWasCancelled'));
});


test('platform adapter routes iOS plugin calls, unwraps results, and preserves Android bridge arguments', async () => {
  const source = readFileSync('app/src/main/assets/js/platform.js', 'utf8');
  const iosCalls = [];
  const iosWindow = {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: {
        XuanhuaNative: {
          pickFile: async (...args) => { iosCalls.push(['pickFile', ...args]); return { ok: true, name: 'notice.pdf' }; },
          listImportedFiles: async (...args) => { iosCalls.push(['listImportedFiles', ...args]); return { value: [{ id: '1', name: 'notice.pdf', size: 42 }] }; },
          openImportedFile: async (...args) => { iosCalls.push(['openImportedFile', ...args]); return { completed: true }; },
          deleteImportedFile: async (...args) => { iosCalls.push(['deleteImportedFile', ...args]); return { deleted: true }; },
          pickBackup: async (...args) => { iosCalls.push(['pickBackup', ...args]); return { raw: '{"format":"xh-backup-v4"}' }; },
          exportBackup: async (...args) => { iosCalls.push(['exportBackup', ...args]); return { completed: true }; },
          saveCloudFile: async (...args) => { iosCalls.push(['saveCloudFile', ...args]); return { completed: true }; }
        }
      }
    }
  };
  vm.runInNewContext(source, { window: iosWindow, Promise, Error, JSON, Object, Array, String, Number });
  assert.deepEqual(await iosWindow.XHPlatform.listImportedFiles(), [{ id: '1', name: 'notice.pdf', size: 42 }]);
  await iosWindow.XHPlatform.openImportedFile('file-7');
  await iosWindow.XHPlatform.deleteImportedFile('file-7');
  await iosWindow.XHPlatform.exportBackup('backup-json');
  await iosWindow.XHPlatform.saveCloudFile('cloud.pdf', 'application/pdf', 'YQ==');
  assert.equal(JSON.stringify(iosCalls.find((x) => x[0] === 'openImportedFile')), JSON.stringify(['openImportedFile', { id: 'file-7' }]));
  assert.equal(JSON.stringify(iosCalls.find((x) => x[0] === 'deleteImportedFile')), JSON.stringify(['deleteImportedFile', { id: 'file-7' }]));
  assert.equal(JSON.stringify(iosCalls.find((x) => x[0] === 'exportBackup')), JSON.stringify(['exportBackup', { raw: 'backup-json' }]));
  assert.equal(JSON.stringify(iosCalls.find((x) => x[0] === 'saveCloudFile')), JSON.stringify(['saveCloudFile', { name: 'cloud.pdf', mime: 'application/pdf', base64: 'YQ==' }]));

  const androidCalls = [];
  const androidWindow = { NativeBridge: {
    listImportedFiles: () => '[{"id":"legacy-1","name":"old.txt","size":3}]',
    openImportedFile: (id) => { androidCalls.push(['openImportedFile', id]); },
    exportBackup: (raw) => { androidCalls.push(['exportBackup', raw]); }
  } };
  vm.runInNewContext(source, { window: androidWindow, Promise, Error, JSON, Object, Array, String, Number });
  assert.equal(JSON.stringify(await androidWindow.XHPlatform.listImportedFiles()), JSON.stringify([{ id: 'legacy-1', name: 'old.txt', size: 3 }]));
  await androidWindow.XHPlatform.openImportedFile('legacy-1');
  await androidWindow.XHPlatform.exportBackup('legacy-backup');
  assert.deepEqual(androidCalls, [['openImportedFile', 'legacy-1'], ['exportBackup', 'legacy-backup']]);

  const webWindow = {};
  vm.runInNewContext(source, { window: webWindow, Promise, Error, JSON, Object, Array, String, Number });
  await assert.rejects(webWindow.XHPlatform.pickFile(), /尚未实现/);
});


test('homepage quick-access labels and chevrons use non-floating flex alignment', () => {
  const css = readFileSync('app/src/main/assets/style-home-redesign.css', 'utf8');
  assert.match(css, /#home \.quick-row button\{[^}]*display:flex/s);
  assert.match(css, /#home \.quick-row button span\{float:none/);
  assert.match(css, /#home \.quick-row button span:first-child\{flex:1 1 auto/);
  assert.match(css, /#home \.quick-row button span:last-child\{flex:0 0 auto/);
});


test('treasury wallet RPC enforces a per-transaction limit at the database boundary', () => {
  const migration = readFileSync('supabase/migrations/20261212033230_bound_wallet_adjustment_amount.sql', 'utf8');
  assert.match(migration, /p_delta>100000000/);
  assert.match(migration, /p_delta < -100000000/);
  assert.match(migration, /p_delta is null/);
  assert.match(migration, /p_user_id is null/);
  assert.match(migration, /p\.role='superadmin' and p\.active/);
  assert.match(migration, /for update/);
  assert.match(migration, /insert into public\.wallet_transactions/);
  assert.match(migration, /revoke all on function public\.xh_wallet_adjust/);
  assert.match(migration, /grant execute on function public\.xh_wallet_adjust/);
});


test('wallet UI does not fabricate an account number or show an unopened wallet as zero balance', () => {
  const citizen = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  assert.ok(citizen.includes("const walletAccount=account?.[0]||null;"));
  assert.ok(citizen.includes("const walletBalance=walletAccount?Number(walletAccount.balance):NaN;"));
  assert.ok(citizen.includes("walletAccount&&Number.isFinite(walletBalance)"));
  assert.ok(citizen.includes("walletAccount?'余额数据异常':'尚未开通'"));
  assert.ok(citizen.includes("citizenT('citizen.wallet.account.prefix','账户状态：')+'未开通，领取有效公民证后自动开通'"));
  assert.ok(!citizen.includes("p.id.slice(0,8).toUpperCase()"));
});


test('official identity applications are separate from naturalization and require server-side review', () => {
  const migration = readFileSync('supabase/migrations/20261213005404_official_account_application_workflow.sql', 'utf8');
  const citizen = readFileSync('app/src/main/assets/js/citizen.js', 'utf8');
  const accounts = readFileSync('app/src/main/assets/js/accounts.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  assert.ok(migration.includes('create table if not exists public.official_account_applications'));
  assert.ok(migration.includes("where status='pending'"));
  assert.ok(migration.includes('official_account_applications_one_pending_per_user'));
  assert.ok(migration.includes("p.role='citizen' and p.active"));
  assert.ok(migration.includes("p.role='superadmin' and p.active"));
  assert.ok(migration.includes("update public.profiles set role='official',department=v_app.requested_department"));
  assert.ok(migration.includes('delete from public.role_scopes where user_id=v_app.user_id'));
  assert.ok(migration.includes("'official_application.review'"));
  assert.ok(migration.includes('create or replace function private.xh_submit_official_account_application'));
  assert.ok(migration.includes('create or replace function private.xh_review_official_account_application'));
  assert.match(migration, /create or replace function public\.xh_submit_official_account_application[\s\S]*?security invoker/i);
  assert.match(migration, /create or replace function public\.xh_review_official_account_application[\s\S]*?security invoker/i);
  assert.ok(migration.includes('revoke all on function private.xh_review_official_account_application(uuid,boolean,text) from public,anon'));

  assert.ok(citizen.includes('xh_submit_official_account_application'));
  assert.ok(citizen.includes('loadOfficialAccountApplication'));
  assert.ok(citizen.includes('submit-official-account-application'));
  assert.ok(accounts.includes('xh_review_official_account_application'));
  assert.ok(accounts.includes('loadOfficialAccountReviewQueue'));
  assert.ok(accounts.includes('official-review-history'));
  assert.ok(accounts.includes('status=in.(approved,rejected)'));
  assert.ok(html.includes('officialAccountApplicationForm'));
  assert.ok(html.includes('officialAccountReviewQueue'));
  assert.ok(i18n.includes('Official role application'));
  assert.ok(i18n.includes('官方身分申請'));
  assert.ok(i18n.includes('官方身份申請'));
  assert.ok(!citizen.includes("/rest/v1/citizen_applications?select=id,requested_department"));
});

test('government task center renders scoped task cards and all declared filters', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const css = readFileSync('app/src/main/assets/style-workspaces.css', 'utf8');
  assert.match(executive, /function renderGovernmentTasksList\(\)/);
  assert.match(executive, /filter==='active'[\s\S]*filter==='submitted'[\s\S]*filter==='overdue'[\s\S]*filter==='completed'/);
  assert.match(executive, /governmentTaskActionButtons\(row\)/);
  assert.match(executive, /openGovernmentTaskDossier\(this\.dataset\.id\)/);
  assert.match(executive, /escapeText\(row\.title/);
  assert.match(html, /data-task-filter="all"/);
  assert.match(html, /data-task-filter="submitted"/);
  assert.match(css, /\.government-task-card\{/);
  assert.match(css, /\.government-task-progress-track/);
});

test('governance task rows and audit history require active official status for assignees', () => {
  const migration = readFileSync('supabase/migrations/20261213005411_restrict_governance_task_access_to_active_officials.sql', 'utf8');
  assert.match(migration, /create policy governance_tasks_read_scoped[\s\S]*?assigned_to = \(select auth\.uid\(\)\)[\s\S]*?p\.active = true[\s\S]*?p\.role = 'official'/);
  assert.match(migration, /create policy governance_tasks_update_scoped[\s\S]*?with check[\s\S]*?p\.active = true[\s\S]*?p\.role = 'official'/);
  assert.match(migration, /create policy "audit logs scoped read"[\s\S]*?module='governance_tasks'[\s\S]*?task\.assigned_to = \(select auth\.uid\(\)\)[\s\S]*?p\.active = true[\s\S]*?p\.role = 'official'/);
});

test('government task center separates explicitly assigned personal tasks', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  assert.match(executive, /function governmentTaskIsMine\(row\)/);
  assert.match(executive, /filter==='mine'\)return governmentTaskIsMine\(row\)/);
  assert.match(html, /data-task-filter="mine"/);
  for (const locale of ['My tasks', 'Мои задачи', 'Mis tareas', '我的任務']) {
    assert.ok(i18n.includes(locale), 'Missing personal-task filter translation: ' + locale);
  }
});

test('task cards distinguish department-wide and individually assigned work', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  assert.match(executive, /承办方式：'[\s\S]*row\.assigned_to\?'个人指定':'部门统筹'/);
  assert.match(html, /data-task-filter="mine"[^>]*>分派给我</);
  for (const label of ['Assigned to me', 'Назначено мне', 'Asignadas a mí', '指派給我']) {
    assert.ok(i18n.includes(label), 'Missing task assignment translation: ' + label);
  }
});

test('only the superadministrator can assign an active official from the selected department', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const migration = readFileSync('supabase/migrations/20261208145417_governance_task_center_workflow.sql', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  assert.match(executive, /p\.role==='superadmin'/);
  assert.match(executive, /profiles\?select=id,username,display_name&role=eq\.official&active=eq\.true&department=eq\./);
  assert.match(executive, /assigned_to:assignee\|\|null/);
  assert.match(html, /governmentTaskAssigneeField/);
  assert.match(migration, /assigned_to is not null and not exists[\s\S]*p\.active=true and p\.role='official' and p\.department=new\.assigned_department/);
  for (const label of ['Specific assignee (optional)', 'Конкретный исполнитель (необязательно)', 'Responsable específico (opcional)', '具體承辦人員（選填）']) {
    assert.ok(i18n.includes(label), 'Missing assignee control translation: ' + label);
  }
});

test('department task overview renders permission-scoped status counts and recent dossiers', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const css = readFileSync('app/src/main/assets/style-workspaces.css', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  assert.ok(executive.includes('function renderGovernmentTaskDepartmentBoard(sourceRows)'));
  assert.ok(executive.includes('rows.filter(x=>x.assigned_department===p.department)'));
  assert.ok(executive.includes('当前账户经云端权限允许读取的任务记录'));
  assert.ok(executive.includes("departmentRows.filter(x=>x.status==='submitted_for_review')"));
  assert.ok(executive.includes('openGovernmentTaskDossier(this.dataset.id)'));
  assert.ok(html.includes('id="governmentTaskDepartmentStats"'));
  assert.ok(html.includes('id="governmentTaskDepartmentList"'));
  assert.ok(css.includes('.department-task-stats{'));
  for (const label of ['Department execution overview', 'Обзор работы отдела', 'Resumen de ejecución del departamento', '部門執行總覽']) {
    assert.ok(i18n.includes(label), 'Missing department overview translation: ' + label);
  }
});

test('government task workflow prevents duplicate actions and stale task loads', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  assert.ok(executive.includes('xhGovernmentTaskLoadToken=0'));
  assert.ok(executive.includes('const token=++xhGovernmentTaskLoadToken'));
  assert.ok(executive.includes('if(token!==xhGovernmentTaskLoadToken)return'));
  assert.ok(executive.includes('const xhGovernmentTaskBusy=new Set()'));
  assert.ok(executive.includes('xhGovernmentTaskBusy.has(id)'));
  assert.ok(executive.includes("if(!allowed[action])"));
  assert.ok(executive.includes("patch.status='submitted_for_review';patch.progress=100"));
  assert.ok(executive.includes("patch.status=action==='return'?'returned':'completed'"));
  assert.ok(executive.includes("button.disabled=busy;"));
  assert.ok(executive.includes("button.setAttribute('aria-busy','true')"));
  assert.ok(executive.includes("button.removeAttribute('aria-busy')"));
  assert.ok(i18n.includes('Continue corrections'));
  assert.ok(i18n.includes('Продолжить исправление'));
  assert.ok(i18n.includes('Continuar correcciones'));
});

test('executive task summary and dossier history cannot overwrite newer task data', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  assert.ok(executive.includes('xhGovernmentTaskSummaryToken=0'));
  const summaryStart = executive.indexOf('async function loadGovernmentTaskSummary(){');
  const summaryEnd = executive.indexOf('function renderCabinetSummary()', summaryStart);
  const summary = executive.slice(summaryStart, summaryEnd);
  assert.ok(summary.includes('const token=++xhGovernmentTaskSummaryToken'));
  assert.ok(summary.includes('if(token!==xhGovernmentTaskSummaryToken)return'));
  assert.ok(!summary.includes('xhGovernmentTasks='));
  assert.ok(executive.includes('xhGovernmentTaskDossierToken=0'));
  assert.ok(executive.includes('if(token!==xhGovernmentTaskDossierToken||overlay.hidden)return'));
  assert.ok(executive.includes('if(!row){'));
  assert.ok(executive.includes("&id=eq.'+encodeURIComponent(id)+'&limit=1"));
  assert.ok(executive.includes('当前账户无权查看该任务，或任务已不存在。'));
  assert.ok(executive.includes('if(token===xhGovernmentTaskDossierToken&&!overlay.hidden)'));
});

test('notification inbox scopes reads to the signed-in account and guards stale requests', () => {
  const community = readFileSync('app/src/main/assets/js/community.js', 'utf8');
  const core = readFileSync('app/src/main/assets/js/app-core.js', 'utf8');
  assert.ok(community.includes('xhNotificationLoadToken'));
  assert.ok(community.includes('if(token!==xhNotificationLoadToken||xhProfile()?.id!==userId)return'));
  assert.ok(community.includes("&user_id=eq.'+encodeURIComponent(userId)"));
  assert.ok(community.includes('const xhNotificationBusy=new Set()'));
  assert.ok(community.includes('openGovernmentTaskDossier(this.dataset.taskId)'));
  assert.ok(community.includes("x.category==='task'&&x.source_id"));
  assert.ok(community.includes("&user_id=eq.'+encodeURIComponent(p.id)+'&read_at=is.null"));
  assert.ok(community.includes('Prefer:\'return=representation\''));
  assert.ok(core.includes("?user_id=eq.'+encodeURIComponent(p.id)+'&read_at=is.null"));
  assert.ok(core.includes('xhNotificationBatchBusy'));
  assert.ok(core.includes('ids.has(x.id)'));
});

test('government task register supports safe local search and scoped filters', () => {
  const executive = readFileSync('app/src/main/assets/js/executive.js', 'utf8');
  const html = readFileSync('app/src/main/assets/index.html', 'utf8');
  const css = readFileSync('app/src/main/assets/style-workspaces.css', 'utf8');
  const renderStart = executive.indexOf('function renderGovernmentTasksList(){');
  const renderEnd = executive.indexOf('function governmentTaskActionButtons', renderStart);
  const render = executive.slice(renderStart, renderEnd);
  assert.ok(render.includes('governmentTaskSearch'));
  assert.ok(render.includes('governmentTaskPriorityFilter'));
  assert.ok(render.includes('governmentTaskDepartmentFilter'));
  assert.ok(render.includes('row.title,row.description,row.assigned_department,row.progress_note,row.review_note'));
  assert.ok(render.includes("row.priority!==priorityFilter"));
  assert.ok(render.includes("row.assigned_department!==departmentFilter"));
  assert.ok(executive.includes("taskDepartmentFilter.hidden=!(xhProfile()?.role==='superadmin')"));
  assert.ok(html.includes('id="governmentTaskSearch"'));
  assert.ok(html.includes('id="governmentTaskPriorityFilter"'));
  assert.ok(html.includes('id="governmentTaskDepartmentFilter"'));
  assert.ok(css.includes('.task-filter-tools'));
  assert.ok(html.includes('id="governmentTaskResultCount"'));
  assert.ok(html.includes('onclick="resetGovernmentTaskFilters()"'));
  assert.ok(executive.includes('function resetGovernmentTaskFilters()'));
  assert.ok(executive.includes("window.xhT?window.xhT('task.filters.count'"));
  assert.ok(executive.includes("replace('{shown}',String(visible.length))"));
});

test('government task filters are localized across all supported languages', () => {
  const i18n = readFileSync('app/src/main/assets/js/i18n.js', 'utf8');
  for (const locale of ['en-US', 'ru-RU', 'es-ES', 'zh-HK', 'zh-TW']) {
    assert.ok(i18n.includes('DICTIONARIES[\"' + locale + '\"]'));
    assert.ok(i18n.includes('KEY_DICTIONARIES[\"' + locale + '\"][\"task.filters.count\"]'));
  }
  for (const label of ['搜索任务标题、部门或办理说明', '全部优先级', '全部可见部门', '清除筛选']) {
    assert.ok(i18n.includes(label));
  }
});

test('Android CI toolchain matches AGP 9.4 and compile SDK 37', () => {
  const workflow = readFileSync('.github/workflows/android-apk.yml', 'utf8');
  const rootGradle = readFileSync('build.gradle', 'utf8');
  const appGradle = readFileSync('app/build.gradle', 'utf8');
  assert.ok(rootGradle.includes("version '9.4.1'"));
  assert.ok(appGradle.includes('compileSdk 37'));
  assert.ok(workflow.includes('platforms;android-37'));
  assert.ok(workflow.includes('build-tools;36.0.0'));
  assert.ok(workflow.includes('gradle-version: \"9.6.0\"'));
});
