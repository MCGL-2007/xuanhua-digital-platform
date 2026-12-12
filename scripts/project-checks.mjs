import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { Script } from 'node:vm';

export function extractInlineScripts(html) {
  return [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim().length > 0);
}

export function findDuplicateIds(html) {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((match) => match[1]);
  const seen = new Set();
  const duplicates = new Set();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  return [...duplicates];
}

export function validateProject(root = process.cwd()) {
  const errors = [];
  const asset = (path) => root + '/app/src/main/assets/' + path;
  const nativeActivityPath = root + '/app/src/main/java/org/xuanhua/digital/MainActivity.java';
  const nativeActivity = readFileSync(nativeActivityPath, 'utf8');
  for (const guard of [
    'WebSettings.MIXED_CONTENT_NEVER_ALLOW',
    'setAllowFileAccessFromFileURLs(false)',
    'setAllowUniversalAccessFromFileURLs(false)',
    'setJavaScriptCanOpenWindowsAutomatically(false)',
    'setSupportMultipleWindows(false)',
    'uri.getPort() == -1',
    'uri.getUserInfo() == null'
  ]) {
    if (!nativeActivity.includes(guard)) errors.push('Android WebView 安全基线缺失：' + guard);
  }

  const html = readFileSync(asset('index.html'), 'utf8');
  const jsDirectory = asset('js');
  const jsFiles = readdirSync(jsDirectory).filter((name) => name.endsWith('.js')).sort();
  const appSource = jsFiles.map((name) => readFileSync(jsDirectory + '/' + name, 'utf8')).join('\n');
  const constitution = JSON.parse(readFileSync(asset('constitution.json'), 'utf8'));
  const officialName = '苏维埃属社会主义联邦共和国联盟·玄华社会主义人民联邦共和国';
  const institutionCatalog = readFileSync(root + '/supabase/institution_catalog_draft.txt', 'utf8');

  if (!html.includes('<title>' + officialName + '｜玄华数字政务平台</title>')) errors.push('应用正式国家名称未统一');
  if (html.includes('全国最高委员会')) errors.push('应用仍残留已取消的全国最高委员会');
  if (html.includes('中央行政委员会会议')) errors.push('会议类型仍残留旧机构名称');
  if (!html.includes('联邦总统 · 兼任全国行政委员会主席')) errors.push('总统兼任全国行政委员会主席信息缺失');
  if (institutionCatalog.includes('全国最高委员会')) errors.push('机构初始目录仍包含已取消机构');
  if (!institutionCatalog.includes('全国行政委员会')) errors.push('机构初始目录缺少全国行政委员会');
  if (constitution.title !== officialName + '宪法') errors.push('宪法阅读器正式名称未统一');
  if (JSON.stringify(constitution).includes('苏维埃属社会主联邦共和国联盟')) errors.push('宪法仍残留联盟名称错字');
  const constitutionArticles = (constitution.books || []).flatMap((book) => book.articles || []);
  const stateNameArticle = constitutionArticles.find((article) => article.number === '第二条');
  const presidentOfficeArticle = constitutionArticles.find((article) => article.number === '第六十五条');
  if (!stateNameArticle?.body.includes('国家的正式名称为' + officialName)) errors.push('宪法第二条未载明完整国家名称');
  if (!presidentOfficeArticle?.body.includes('全国行政委员会主席由联邦总统兼任')) errors.push('宪法未确认总统兼任全国行政委员会主席');

  if (!html.includes('home-identity') || !existsSync(asset('symbols/national-emblem.webp'))) errors.push('国家门户首页身份区域或国徽资源缺失');
  for (const navigation of ['const xhPageStack=[\'home\']', 'function goBack()', 'window.handleNativeBack', 'function canNavigateBack()']) {
    if (!appSource.includes(navigation)) errors.push('页面层级导航能力缺失：' + navigation);
  }
  if (!nativeActivity.includes('window.handleNativeBack ? window.handleNativeBack() : false')) errors.push('Android 系统返回键未接入应用内页面返回');
  for (const cloudFeature of ['async function uploadCloudFile(retryOnly=false)', 'async function loadCloudFiles()', 'async function downloadCloudFile(', 'async function deleteCloudFile(']) {
    if (!appSource.includes(cloudFeature)) errors.push('云端文件中心关键操作缺失：' + cloudFeature);
  }
  if (!html.includes('<link rel="stylesheet" href="style.css">')) errors.push('本地样式表入口缺失');
  const styleEntry = asset('style.css');
  if (!existsSync(styleEntry)) errors.push('style.css 不存在');
  else {
    const styleSource = readFileSync(styleEntry, 'utf8');
    const styleModules = [...styleSource.matchAll(/@import\s+url\(['"]([^'"]+\.css)['"]\);/g)].map((match) => match[1]);
    if (!styleModules.length) errors.push('主样式表未引用分层样式模块');
    for (const name of styleModules) {
      if (!existsSync(asset(name))) errors.push('样式模块缺失：' + name);
    }
  }

  for (const id of ['home', 'institutions', 'symbols', 'laws', 'admin', 'archive']) {
    const pattern = new RegExp('<section\\b[^>]*\\bid="' + id + '"');
    if (!pattern.test(html)) errors.push('关键页面缺失：' + id);
  }

  const duplicateIds = findDuplicateIds(html);
  if (duplicateIds.length) errors.push('HTML 存在重复 id：' + duplicateIds.join(', '));

  const scriptRefs = [...html.matchAll(/<script\s+src="js\/([^"]+\.js)"><\/script>/g)].map((match) => match[1]);
  if (!scriptRefs.length) errors.push('未找到外部 JavaScript 模块入口');
  for (const name of scriptRefs) {
    if (!existsSync(jsDirectory + '/' + name)) errors.push('脚本模块缺失：' + name);
  }
  jsFiles.forEach((name) => {
    const source = readFileSync(jsDirectory + '/' + name, 'utf8');
    try { new Script(source, { filename: 'js/' + name }); }
    catch (error) { errors.push('JavaScript 模块 ' + name + ' 语法错误：' + error.message); }
  });
  try { new Script(appSource, { filename: 'app.combined.js' }); }
  catch (error) { errors.push('前端模块合并后存在全局声明冲突或语法错误：' + error.message); }

  const articles = (constitution.books || []).flatMap((book) => book.articles || []);
  if (articles.length !== 135) errors.push('宪法条文数量应为 135，实际为 ' + articles.length);
  const numbers = articles.map((article) => article.number);
  if (numbers.some((number) => !number) || new Set(numbers).size !== numbers.length) errors.push('宪法条文编号缺失或重复');

  const symbols = asset('symbols');
  for (const name of ['national-flag.webp', 'national-emblem.webp', 'president-flag.webp', 'organization-chart.webp']) {
    if (!existsSync(symbols + '/' + name)) errors.push('国家资料资源缺失：' + name);
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, summary: { externalScripts: scriptRefs.length, pageIds: (html.match(/<section\b[^>]*\bid=/gi) || []).length, constitutionArticles: articles.length } };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const result = validateProject();
  if (!result.ok) {
    for (const error of result.errors) console.error('ERROR: ' + error);
    process.exitCode = 1;
  } else console.log('玄华工程静态校验通过：', result.summary);
}
