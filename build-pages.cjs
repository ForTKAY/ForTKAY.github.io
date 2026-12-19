const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const out = path.join(__dirname, '_site');
// Only replace a directory created by this builder, never a user directory or link.
const marker = path.join(out, '.tkay-build');
if (fs.existsSync(out)) {
  if (!fs.lstatSync(out).isDirectory() || !fs.existsSync(marker)) {
    throw new Error('已有非构建目录 _site，已停止，以免覆盖文件。');
  }
  fs.rmSync(out, { recursive: true });
}
fs.mkdirSync(out);
fs.writeFileSync(marker, 'TKAY Pages build\n');

function copy(relative) {
  const source = path.join(__dirname, relative);
  const target = path.join(out, relative);
  const info = fs.lstatSync(source);
  if (info.isSymbolicLink()) return;
  if (info.isDirectory()) {
    fs.mkdirSync(target, {recursive:true});
    for (const name of fs.readdirSync(source)) {
      if (!/^[.~]/.test(name)) copy(path.join(relative,name));
    }
  } else if (info.isFile()) {
    if (relative.startsWith('docs' + path.sep) && !/\.(md|markdown|png|jpe?g|gif|webp|avif|svg|mp3|ogg|wav|mp4|webm|pdf)$/i.test(relative)) return;
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.copyFileSync(source, target);
  }
}

// Build directly into the artifact; local snapshots are not a publishing source.
execFileSync(process.execPath, [path.join(__dirname,'sync-docs.cjs'),'--pages'], {stdio:'inherit'});
for (const entry of ['assets','scripts','styles','content/members.js','docs']) copy(entry);
const snapshot = fs.readFileSync(path.join(out,'content/articles.js'),'utf8');
const {revision,posts} = JSON.parse(snapshot.slice(snapshot.indexOf('=')+1).trim().replace(/;$/, ''));
const html = fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
// Keep relative paths for both repository subpaths and root domains.
const entry = html.replace('src="content/articles.js"', `src="content/articles.js?v=${revision}"`);
if (entry === html) throw new Error('入口未引用文章索引');
fs.writeFileSync(path.join(out,'index.html'),entry);
for (const post of posts) fs.accessSync(path.join(out,'docs',post.path));
// Keep the custom domain in every artifact so scheduled/deploy rebuilds never drop it.
fs.writeFileSync(path.join(out, 'CNAME'), 'tkay.h-s.tech\n');
console.log('Pages 静态站点已生成：_site/');
