const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, statSync } = require('node:fs');
const { dirname, relative, resolve } = require('node:path');
const { marked } = require('marked');

const root = resolve(__dirname, '..');
// 部署封包內的 README 以完整網址連到同一版本的文件，這些檔案也要存在。
const VERSION = `v${require('../package.json').version}`;
const REPOSITORY = new RegExp(`^https://github\\.com/speedtwcloud/SCResDash/(?:blob|raw|tree)/${VERSION.replaceAll('.', '\\.')}/`, 'i');
const list = (...patterns) => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...patterns], {
  cwd: root,
  encoding: 'utf8',
}).split('\0').filter(file => file && existsSync(resolve(root, file)));
const files = list('*.md');

const documents = new Map();
function tokens(file) {
  if (!documents.has(file)) documents.set(file, marked.lexer(readFileSync(file, 'utf8')));
  return documents.get(file);
}

const plainText = (items) => items.map(item => (item.tokens ? plainText(item.tokens) : item.text ?? '')).join('');

// GitHub 由標題產生錨點：轉小寫、移除標點、空白改為連字號，重複的標題加上編號。
const anchorsByFile = new Map();
function anchors(file) {
  if (anchorsByFile.has(file)) return anchorsByFile.get(file);
  const found = new Set();
  marked.walkTokens(tokens(file), (token) => {
    if (token.type === 'html') for (const [, id] of token.text.matchAll(/\s(?:id|name)="([^"]+)"/g)) found.add(id);
    if (token.type !== 'heading') return;
    const slug = plainText(token.tokens).trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replaceAll(' ', '-');
    let name = slug;
    for (let count = 1; found.has(name); count++) name = `${slug}-${count}`;
    found.add(name);
  });
  anchorsByFile.set(file, found);
  return found;
}

function problem(source, href) {
  const [, address, anchor] = /^([^#]*)(?:#(.*))?$/s.exec(href);
  const name = decodeURIComponent(address.replace(REPOSITORY, '').replace(/\?.*$/s, ''));
  const target = REPOSITORY.test(address) ? resolve(root, name) : name ? resolve(dirname(source), name) : source;
  if (!existsSync(target)) return '找不到檔案或目錄';
  if (!anchor || !target.endsWith('.md') || !statSync(target).isFile()) return '';
  return anchors(target).has(decodeURIComponent(anchor)) ? '' : `${relative(root, target).replaceAll('\\', '/')} 沒有這個標題`;
}

let checked = 0;
let broken = 0;
for (const file of files) {
  const source = resolve(root, file);
  marked.walkTokens(tokens(source), (token) => {
    if (token.type !== 'link' && token.type !== 'image') return;
    const { href } = token;
    if (!href || (/^(?:[a-z][a-z\d+.-]*:|\/|\?)/i.test(href) && !REPOSITORY.test(href))) return;

    checked++;
    let reason;
    try {
      reason = problem(source, href);
    } catch {
      reason = '網址格式不正確';
    }
    if (!reason) return;
    console.error(`${file}: ${href}（${reason}）`);
    broken++;
  });
}

// 專案規則、代理設定和程式也會直接寫出文件路徑。搬動文件後漏改，agent 就會找不到檔案。
// 生成的 wiki、各版說明、測試與第三方檔案不檢查；連結已在上方檢查，版本範本 vX.Y.Z 不是實際檔案。
const DOCUMENT_PATH = /(?<![\w./(-])(?:docs|contributing|openwiki)\/[\w./-]+\.md\b/g;
const sources = list('*.md', '*.toml', '*.js', '*.json', '*.yml', '*.yaml', ':!openwiki', ':!docs/releases', ':!tests', ':!public/vendor', ':!package-lock.json');
// 站長看到的說明要和安裝的版本一致，所以儲存庫的檔案連結只能指向版本標籤，不能指向分支。
// docs/ 可以引用舊版的文件，其他檔案要跟著目前版本；程式用 ${version} 組成的網址不必改版號。
const VERSIONED_LINK = /github\.com\/speedtwcloud\/SCResDash\/(?:blob|raw|tree|archive)\/([^/\s)"'`]+)/gi;
let mentions = 0;
for (const file of sources) {
  const text = readFileSync(resolve(root, file), 'utf8');
  for (const [link, ref] of text.matchAll(VERSIONED_LINK)) {
    if (ref === VERSION || ref === 'v${version}' || (file.startsWith('docs/') && /^v\d+\.\d+\.\d+$/.test(ref))) continue;
    console.error(`${file}: ${link}（要連到 ${VERSION}）`);
    broken++;
  }
  for (const [path] of text.matchAll(DOCUMENT_PATH)) {
    if (path.includes('vX.Y.Z')) continue;
    mentions++;
    if (existsSync(resolve(root, path))) continue;
    console.error(`${file}: ${path}（找不到文字中提到的文件）`);
    broken++;
  }
}

// 英文建置指南重複了中文頁的指令與設定範例。只改一邊時，另一種語言的站長會照著過期的指令安裝。
const ENGLISH_GUIDE = 'docs/SETUP.en.md';
const commands = (file) => {
  const lines = [];
  marked.walkTokens(tokens(resolve(root, file)), (token) => {
    if (token.type !== 'code' || !token.lang) return;
    // 說明文字各用自己的語言，不列入比對。
    for (const line of token.text.split('\n')) lines.push(line.trim().replace(/^#.*/, '').replace(/echo (["']).*?\1/g, 'echo'));
  });
  return lines.filter(Boolean);
};
const chineseCommands = new Set(files.filter(file => /^docs\/(?:SETUP|setup\/[\w-]+)\.md$/.test(file)).flatMap(commands));
for (const line of commands(ENGLISH_GUIDE)) {
  if (chineseCommands.has(line)) continue;
  console.error(`${ENGLISH_GUIDE}: ${line}（中文建置文件沒有這一行指令）`);
  broken++;
}

if (broken) {
  console.error(`有 ${broken} 個問題：連結或文件路徑找不到檔案、目錄或標題、連結沒有指向目前版本，或兩種語言的安裝指令不一致。`);
  process.exitCode = 1;
} else {
  console.log(`已檢查 ${checked} 個 Markdown 連結與 ${mentions} 個文件路徑，檔案與標題均存在。`);
}
