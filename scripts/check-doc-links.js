const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { marked } = require('marked');

const root = resolve(__dirname, '..');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.md'], {
  cwd: root,
  encoding: 'utf8',
}).split('\0').filter(Boolean);

let checked = 0;
let broken = 0;
for (const file of files) {
  const sourcePath = resolve(root, file);
  if (!existsSync(sourcePath)) continue;
  const sourceUrl = pathToFileURL(sourcePath);
  marked.walkTokens(marked.lexer(readFileSync(sourcePath, 'utf8')), (token) => {
    if (token.type !== 'link' && token.type !== 'image') return;
    const href = token.href;
    if (/^(?:[a-z][a-z\d+.-]*:|\/|#|\?)/i.test(href) || !href) return;

    checked++;
    try {
      if (existsSync(fileURLToPath(new URL(href, sourceUrl)))) return;
    } catch {
      // 無法轉成檔案路徑的相對連結也會列入報告。
    }
    console.error(`${file}: ${href}`);
    broken++;
  });
}

if (broken) {
  console.error(`有 ${broken} 個 Markdown 相對連結找不到檔案或目錄。`);
  process.exitCode = 1;
} else {
  console.log(`已檢查 ${checked} 個 Markdown 相對連結，目標均存在。`);
}
