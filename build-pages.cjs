const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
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
const origin = 'https://tkay.h-s.tech';
const markdown = require('./assets/markdown-it.min.js')({html:false,linkify:true,breaks:false,typographer:true});
const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const stripTags = value => String(value).replace(/<[^>]+>/g,' ').replace(/&[a-z#\d]+;/gi,' ').replace(/\s+/g,' ').trim();
function parsePost(post){
  const source = post.source || '';
  const match = source.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  const data = {};
  if (match) {
    for (const line of match[1].split('\n')) {
      const item = line.match(/^\s*([\w-]+|标题|作者|日期)\s*[:：]\s*(.*?)\s*$/);
      if (!item) continue;
      const key = ({'标题':'title','作者':'author','日期':'date'})[item[1]] || item[1].toLowerCase();
      data[key] = item[2].replace(/^("|')(.*)\1$/,'$2');
    }
  }
  const body = match ? source.slice(match[0].length).trim() : source;
  const heading = body.match(/^\s*#\s+(.+?)\s*$/m);
  const first = heading && body.slice(0,heading.index).trim() === '';
  const title = data.title || (first && heading[1]) || post.file.replace(/\.(md|markdown)$/i,'');
  const markdownBody = first && heading[1] === title ? body.slice(heading[0].length) : body;
  const isoDate = /^(\d{2})-(\d{2})-(\d{2})$/.exec(data.date || '');
  const lastmod = isoDate ? `20${isoDate[1]}-${isoDate[2]}-${isoDate[3]}` : '';
  return {data, title, markdownBody, lastmod};
}
function resolveRelative(html, post){
  const dir = 'docs/' + post.path.split('/').slice(0,-1).map(encodeURIComponent).join('/') + '/';
  return html.replace(/\b(src|href)="([^"]+)"/g, (whole, attr, url) => {
    if (/^(#|\/|[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) return whole;
    return `${attr}="${escapeHtml(dir + url)}"`;
  });
}
const staticArticles = posts.map(post => {
  const parsed = parsePost(post);
  const slug = crypto.createHash('sha1').update(post.path).digest('hex').slice(0,10);
  const url = `${origin}/articles/${slug}/`;
  const appUrl = `${origin}/#articles/${encodeURIComponent(post.path)}`;
  const rendered = resolveRelative(markdown.render(parsed.markdownBody), post);
  const description = stripTags(rendered).slice(0,150) + (stripTags(rendered).length > 150 ? '…' : '');
  const published = parsed.lastmod ? `<meta property="article:published_time" content="${parsed.lastmod}">` : '';
  const ld = JSON.stringify({
    '@context':'https://schema.org','@type':'BlogPosting',headline:parsed.title,
    description,datePublished:parsed.lastmod || undefined,dateModified:parsed.lastmod || undefined,
    inLanguage:'zh-CN',mainEntityOfPage:url,
    author:{'@type':parsed.data.author && !/TKAY STUDIO/i.test(parsed.data.author) ? 'Person' : 'Organization',name:parsed.data.author || 'TKAY STUDIO'},
    publisher:{'@type':'Organization',name:'TKAY STUDIO',url:origin+'/'},
    isPartOf:{'@type':'WebSite',name:'TKAY STUDIO',url:origin+'/'}
  });
  const page = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(parsed.title)}｜${escapeHtml(post.category)}｜TKAY STUDIO</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${url}">
<link rel="icon" href="/assets/mark-nav.svg" type="image/svg+xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="TKAY STUDIO">
<meta property="og:title" content="${escapeHtml(parsed.title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${url}">
${published}
<script type="application/ld+json">${ld.replace(/</g,'\\u003c')}</script>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#232150;color:#eceafe;font:17px/1.85 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
header.site,main,footer.site{width:min(100% - 36px,760px);margin:auto}header.site{padding:28px 0 8px;display:flex;justify-content:space-between;gap:16px;align-items:center}
header.site a{color:#fff;text-decoration:none;font-weight:700;letter-spacing:.04em}nav a{font-weight:500;opacity:.82;margin-left:18px}
main{padding:24px 0 48px}.card{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:clamp(22px,5vw,40px);margin-bottom:22px;backdrop-filter:blur(14px)}
.cat{display:inline-block;font-size:13px;letter-spacing:.12em;color:#c9c5ff;margin:0 0 10px}h1{font-size:clamp(26px,5vw,38px);line-height:1.3;margin:0 0 12px}
.byline{font-size:14px;color:#c9c5ff;margin:0}.byline span+span:before{content:"·";margin:0 8px;opacity:.6}
article img{max-width:100%;height:auto;border-radius:12px}article a{color:#bfe0ff}article pre{overflow:auto;padding:14px;border-radius:12px;background:rgba(0,0,0,.24)}article blockquote{margin:1em 0;padding-left:14px;border-left:3px solid #8f89e8;color:#d6d3f5}
.back{display:inline-block;margin-top:8px;color:#fff;text-decoration:none;border-bottom:1px solid rgba(255,255,255,.45)}footer.site{padding:0 0 36px;font-size:13px;color:#c9c5ff}footer.site a{color:inherit}
</style>
</head>
<body>
<header class="site"><a href="${origin}/">TKAY STUDIO</a><nav><a href="${origin}/#articles">文章</a><a href="${origin}/#about">关于</a><a href="${origin}/#join">加入我们</a></nav></header>
<main>
<article class="card">
<p class="cat">${escapeHtml(post.category)}</p>
<h1>${escapeHtml(parsed.title)}</h1>
${(parsed.data.author||parsed.data.date)?`<p class="byline">${parsed.data.author?`<span>${escapeHtml(parsed.data.author)}</span>`:''}${parsed.data.date?`<span>${escapeHtml(parsed.data.date)}</span>`:''}</p>`:''}
<div class="post-body">${rendered}</div>
<p><a class="back" href="${appUrl}">在官网阅读本文 →</a></p>
</article>
<p><a class="back" href="${origin}/#articles">← 返回全部文章</a></p>
</main>
<footer class="site">Tech Support By <a href="https://h-s.tech" rel="noopener">HIGHLIGHT Studio™</a> © 2026 · <a href="${origin}/">tkay.h-s.tech</a></footer>
</body>
</html>`;
  const dir = path.join(out,'articles',slug);
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'index.html'),page);
  return {post,title:parsed.title,data:parsed.data,slug,url,description,lastmod:parsed.lastmod};
});
const fallback = `<noscript><section style="position:relative;z-index:5;margin:24px auto;max-width:760px;padding:24px;border-radius:20px;background:#232150;color:#eceafe;font-family:system-ui,sans-serif;line-height:1.8"><h1>TKAY STUDIO（tkaystudio）</h1><p>TKAY STUDIO 是一家成立于 2022 年 1 月 1 日的专业《我的世界》（Minecraft）工作室，由手写笔与 dianZD 共同设计及开发，HIGHLIGHT Studio™ 提供技术支持。</p><h2>文章</h2><ul>${staticArticles.map(a=>`<li><a href="/articles/${a.slug}/">${escapeHtml(a.title)}</a>（${escapeHtml(a.post.category)}）</li>`).join('')}</ul><p><a href="https://dianZD.h-s.tech/">dianZD</a> · <a href="https://h-s.tech">HIGHLIGHT Studio™</a></p></section></noscript>`;
const siteMap = `https://tkay.h-s.tech/sitemap.xml`;
fs.writeFileSync(path.join(out,'robots.txt'),`User-agent: *\nAllow: /\n\nSitemap: ${siteMap}\n`);
const lastmod = staticArticles.map(a=>a.lastmod).filter(Boolean).sort().at(-1) || new Date().toISOString().slice(0,10);
const urls = [`<url><loc>${origin}/</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>`,...staticArticles.map(a=>`<url><loc>${escapeHtml(a.url)}</loc>${a.lastmod?`<lastmod>${a.lastmod}</lastmod>`:''}<changefreq>monthly</changefreq><priority>0.7</priority></url>`)];
fs.writeFileSync(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>\n`);
const indexNowKey = 'b7f3e9a1c4d26f80a5e83c1d9b74f602';
fs.writeFileSync(path.join(out,indexNowKey+'.txt'),indexNowKey+'\n');
// Keep relative paths for both repository subpaths and root domains.
const entry = html.replace('src="content/articles.js"', `src="content/articles.js?v=${revision}"`).replace('<!-- TKAY-SEO-FALLBACK -->',fallback);
if (!entry.includes(`content/articles.js?v=${revision}`) || !entry.includes('<noscript>')) throw new Error('入口SEO内容注入失败');
fs.writeFileSync(path.join(out,'index.html'),entry);
console.log(`已生成 ${staticArticles.length} 个文章静态页、sitemap.xml 与 robots.txt`);
for (const post of posts) fs.accessSync(path.join(out,'docs',post.path));
// Keep the custom domain in every artifact so scheduled/deploy rebuilds never drop it.
fs.writeFileSync(path.join(out, 'CNAME'), 'tkay.h-s.tech\n');
console.log('Pages 静态站点已生成：_site/');
