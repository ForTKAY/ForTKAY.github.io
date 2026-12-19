(() => {
  const list=document.querySelector('.article-list');
  const strip=document.querySelector('.category-strip');
  const form=document.querySelector('.doc-search');
  const input=form.querySelector('input');
  const page=document.querySelector('#articles');
  const dock=strip.parentElement;
  const heading=page.querySelector('.archive-head');
  const parser=window.markdownit({html:false,linkify:true,breaks:false,typographer:true});
  let src=window.tkayDocs||{categories:[],posts:[]};
  let publishedRevision=src.revision;
  let active=null;
  let reading=false;
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};

  // Only enrich rendered text, never rewrite source Markdown, URLs or editor fields.
  window.linkDianZD = root => {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode()){
      const node=walker.currentNode;
      if(node.data.includes('dianZD')&&!node.parentElement.closest('a,textarea,button'))nodes.push(node);
    }
    for(const node of nodes){
      node.replaceWith(...node.data.split(/(dianZD)/g).map(part=>{
        if(part!=='dianZD')return part;
        const link=el('a','',part);
        link.href='https://dianZD.h-s.tech/';link.target='_blank';link.rel='noopener noreferrer';return link;
      }));
    }
  };
  function metadata(source){
    const match=source.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    if(!match)return {data:{},body:source};
    const data={};
    for(const line of match[1].split('\n')){
      const m=line.match(/^\s*([\w-]+|标题|作者|日期)\s*[:：]\s*(.*?)\s*$/);
      if(!m)continue;
      const key=({标题:'title',作者:'author',日期:'date'})[m[1]]||m[1].toLowerCase();
      data[key]=m[2].replace(/^("|')(.*)\1$/,'$2');
    }
    return Object.keys(data).length?{data,body:source.slice(match[0].length).trim()}:{data:{},body:source};
  }
  function slideChip(target){
    if(!target)return;
    const r=target.getBoundingClientRect(),p=strip.getBoundingClientRect();
    strip.style.setProperty('--chip-width',r.width+'px');
    strip.style.setProperty('--chip-height',r.height+'px');
    strip.style.setProperty('--chip-x',r.left-p.left+strip.scrollLeft-strip.clientLeft-9+'px');
    strip.style.setProperty('--chip-y',r.top-p.top-strip.clientTop-6+'px');
  }
  function makeCategories(){
    strip.replaceChildren();
    for(const name of [null,...src.categories]){
      const button=el('button','category-chip',name??'全部');
      button.type='button';button.setAttribute('aria-pressed',String(name===active));
      button.addEventListener('click',()=>{
        if(name===active)return;
        list.classList.add('filtered');active=name;
        strip.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
        button.setAttribute('aria-pressed','true');strip.classList.add('sliding');
        slideChip(button);
        // 已完整显示的分类不滚动；分类过多时仅露出被遮挡的部分。
        if(strip.scrollWidth>strip.clientWidth){
          const left=button.offsetLeft-strip.scrollLeft;
          const right=left+button.offsetWidth-strip.clientWidth;
          const delta=left<0?left:right>0?right:0;
          if(delta)strip.scrollBy({left:delta,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        }
        render();
      });
      strip.append(button);
    }
    requestAnimationFrame(()=>slideChip(strip.querySelector('[aria-pressed=true]')));
  }
  function highlight(root,term){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    const pattern=new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
    for(const node of nodes){
      const parts=[];let start=0;
      for(const match of node.data.matchAll(pattern)){
        parts.push(node.data.slice(start,match.index),el('mark','',match[0]));start=match.index+match[0].length;
      }
      if(start)node.replaceWith(...parts,node.data.slice(start));
    }
  }
  const feedback=el('div','search-feedback');
  feedback.setAttribute('role','status');
  let detailPath=null, listTop=0;
  const pathFor=post=>post.path||post.category+'/'+post.file;
  const searchText=new WeakMap();
  function matches(post,title,data,body,term){
    if(!term)return true;
    if(!searchText.has(post)){
      // Inert markup keeps images from loading while searching the index.
      const template=el('template');
      template.innerHTML=parser.render(body);
      searchText.set(post,[post.category,title,data.author,data.date,template.content.textContent].join(' ').toLocaleLowerCase());
    }
    return searchText.get(post).includes(term);
  }
  function navigate(encoded){
    let path=null;
    if(encoded!==null){try{path=decodeURIComponent(encoded)}catch{path=''}}
    if(path===detailPath)return;
    const previous=detailPath;
    if(previous===null)listTop=page.scrollTop;
    detailPath=path;
    render();
    page.scrollTop=path===null?listTop:0;
    const target=path===null?[...list.querySelectorAll('.article-link')].find(a=>a.dataset.path===previous):list.querySelector('.article-return');
    target?.focus({preventScroll:true});
    syncDock();
  }
  function render(){
    const term=input.value.trim().toLocaleLowerCase();list.replaceChildren();let visible=0;
    feedback.remove();feedback.replaceChildren();
    const detail=detailPath!==null;
    heading.hidden=dock.hidden=detail;
    list.classList.toggle('reading',detail);
    if(detail){
      const back=el('a','article-return','返回文章列表');back.href='#articles';list.append(back);
    }
    for(const post of src.posts){
      if(detail?pathFor(post)!==detailPath:active!==null&&post.category!==active)continue;
      const {data,body}=metadata(post.source);
      const headingMatch=body.match(/^\s*#\s+(.+?)\s*$/m);
      const first=headingMatch&&body.slice(0,headingMatch.index).trim()==='';
      const title=data.title||(first&&headingMatch[1])||post.file.replace(/\.(md|markdown)$/i,'');
      if(!detail){
        if(!matches(post,title,data,body,term))continue;
        const link=el('a','article-link');
        link.dataset.path=pathFor(post);
        link.href='#articles/'+encodeURIComponent(link.dataset.path);
        link.append(el('span','',title));
        if(term)highlight(link,term);
        list.append(link);visible++;continue;
      }
      const article=el('article','article');
      const meta=el('header','glass-card article-meta');
      meta.append(el('span','article-category',post.category),el('h2','',title));
      if(data.author||data.date){const byline=el('p','article-byline');if(data.author)byline.append(el('span','',data.author));if(data.date)byline.append(el('span','',data.date));meta.append(byline)}
      const bodyCard=el('div','glass-card article-body');
      const copy=el('div','article-copy');
      copy.innerHTML=parser.render(first&&headingMatch[1]===title?body.slice(headingMatch[0].length):body);
      const rel=post.path||post.category+'/'+post.file;
      const base=new URL('docs/'+rel.split('/').map(encodeURIComponent).join('/'),document.baseURI);
      for(const node of copy.querySelectorAll('img[src],a[href]')){
        const key=node.tagName==='IMG'?'src':'href',url=node.getAttribute(key);
        if(/^(#|\/|[a-z][a-z\d+.-]*:|\/\/)/i.test(url))continue;
        try{
          node[key]=new URL(url,base).href;
        }catch{node.removeAttribute(key)}
      }
      bodyCard.append(copy);bodyCard.hidden=!copy.childElementCount;article.append(meta,bodyCard);
      window.linkDianZD(article);
      if(term)highlight(article,term);
      list.append(article);return;
    }
    if(detail){list.append(el('p','empty-results','这篇文章不存在，或已被移动。'));return}
    if(term){
      feedback.append(`${active??'全部分类'} · “${input.value.trim()}” 找到 ${visible} 篇`);
      const clear=el('button','','清空搜索');clear.onclick=()=>{input.value='';render();input.focus()};feedback.append(clear);
      if(!visible&&active!==null){const all=el('button','','搜索全部分类');all.onclick=()=>strip.firstElementChild.click();feedback.append(all)}
      list.before(feedback);
    }
    if(!visible)list.append(el('p','empty-results',term?'没有匹配的文章，试试其他关键词。':'这个分类还没有文章。'));
  }
  function syncDock(){
    if(page.hidden||dock.hidden)return;
    const limit=page.getBoundingClientRect().top+parseFloat(getComputedStyle(dock).top);
    dock.classList.toggle('is-floating',heading.getBoundingClientRect().bottom<=limit);
  }
  function update(next){
    const changed=JSON.stringify(next.categories)!==JSON.stringify(src.categories);
    src=next;window.tkayDocs=next;
    if(!src.categories.includes(active))active=null;
    if(changed)makeCategories();
    render();syncDock();
  }
  function readScript(file){
    return new Promise((resolve,reject)=>{
      const script=el('script');script.src=`content/${file}.js?v=${Date.now()}`;
      script.onload=()=>{script.remove();resolve()};script.onerror=()=>{script.remove();reject(Error('读取失败'))};
      document.head.append(script);
    });
  }
  async function refresh(){
    if(reading||document.hidden||page.hidden)return;reading=true;
    try{
      await readScript('docs-version');const version=window.tkayVersion;
      if(version?.error)throw Error(version.error);
      if(version?.revision&&version.revision!==publishedRevision){
        await readScript('articles');
        const incoming=window.tkayDocs;
        if(incoming?.posts){publishedRevision=incoming.revision||publishedRevision;update(incoming)}
      }
    }catch(error){console.warn('docs sync:',error.message)}
    finally{reading=false}
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();const hit=list.querySelector('mark')||list.querySelector('.article-link');
    if(input.value.trim())hit?.scrollIntoView({block:'center',behavior:'smooth'});else input.focus();
  });
  input.addEventListener('input',render);
  new ResizeObserver(()=>{strip.classList.remove('sliding');slideChip(strip.querySelector('[aria-pressed=true]'))}).observe(strip);
  page.addEventListener('scroll',syncDock,{passive:true});
  const observer=new ResizeObserver(syncDock);observer.observe(heading);observer.observe(page);
  new MutationObserver(()=>{strip.classList.remove('sliding');if(page.hidden)list.classList.remove('filtered');else{slideChip(strip.querySelector('[aria-pressed=true]'));syncDock()}}).observe(page,{attributes:true,attributeFilter:['hidden']});
  // 编辑保存后可先应用本地快照，不必等 Pages 发布完成。
  window.tkayArticles={navigate,applyLocalSnapshot(next){if(next?.posts)update(next)}};
  makeCategories();render();
  // 本地预览快速跟随保存；线上只在文章页可见时低频检查发布版本。
  setInterval(refresh,location.protocol==='file:'?1000:60000);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('hashchange',()=>requestAnimationFrame(refresh));
  if(location.protocol!=='file:')requestAnimationFrame(refresh);
})();
