const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const root = path.join(__dirname, 'docs');
const pages = process.argv.includes('--pages');
const output = path.join(__dirname, pages ? '_site/content' : 'content');
const preferred = ['产品','新闻','活动','文章'];
const rank = name => preferred.includes(name) ? preferred.indexOf(name) : preferred.length;
const watch = process.argv.includes('--watch');
let previous = new Map(), lastCategories, revision;

function write(name, text) {
  const target = path.join(output, name);
  const temp = target + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, text);
  fs.renameSync(temp, target);
}
function signal(error = '') {
  write('docs-version.js', `window.tkayVersion = ${JSON.stringify({revision,error})};\n`);
}
function sync() {
  const categories = new Set(), current = new Map();
  try {
    function scan(dir, prefix = '') {
      for (const item of fs.readdirSync(dir, {withFileTypes:true})) {
        if (/^[.~]/.test(item.name) || item.isSymbolicLink()) continue;
        const file = path.join(dir, item.name), relative = prefix + item.name;
        if (item.isDirectory()) {
          if (!prefix) categories.add(item.name);
          scan(file, relative + '/');
        } else if (item.isFile() && /\.(md|markdown)$/i.test(item.name)) {
          const category = prefix ? prefix.split('/')[0] : '文章';
          categories.add(category);
          const stat = fs.statSync(file);
          const key = [stat.mtimeMs,stat.ctimeMs,stat.size,stat.ino].join(':');
          const cached = previous.get(relative);
          if (cached?.key === key) { current.set(relative, cached); continue; }
          const bytes = fs.readFileSync(file);
          const encoding = bytes[0]===255 && bytes[1]===254 ? 'utf-16le' : bytes[0]===254 && bytes[1]===255 ? 'utf-16be' : 'utf-8';
          let source;
          try { source = new TextDecoder(encoding,{fatal:true}).decode(bytes); }
          catch { source = new TextDecoder('gb18030').decode(bytes); }
          current.set(relative, {key, post:{category, file:item.name, path:relative, source:source.replace(/\r\n?/g,'\n'),mtime:stat.mtimeMs}});
        }
      }
    }
    scan(root);
    const names = [...categories].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'zh'));
    const signature = JSON.stringify(names);
    if (lastCategories===signature && previous.size===current.size && [...current].every(([k,v])=>previous.get(k)===v)) return;
    const posts = [...current.values()].map(v=>v.post).sort((a,b)=>b.mtime-a.mtime||a.path.localeCompare(b.path,'zh'));
    revision = randomUUID();
    write('articles.js', `window.tkayDocs = ${JSON.stringify({revision,categories:names,posts})};\n`);
    signal();
    previous=current; lastCategories=signature;
    console.log(`已同步 ${names.length} 个分类，${posts.length} 篇文章`);
  } catch(error) {
    lastCategories=undefined;
    console.error(error.message);
    try { signal('同步失败，保留上次内容。请检查 docs 和启动窗口。'); } catch {}
    if(!watch) process.exitCode=1;
  }
}
fs.mkdirSync(output,{recursive:true});
sync();
if(watch){
  let timer;
  try {
    const watcher=fs.watch(root,{recursive:true},()=>{
      clearTimeout(timer); timer=setTimeout(sync,180);
    });
    watcher.on('error',err=>console.warn(err.message));
  } catch(err) {console.warn(err.message)}
  // Recover missed events and directory replacements; unchanged files reuse their text.
  setInterval(sync,5000);
}
