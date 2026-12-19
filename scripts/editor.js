(() => {
  const OWNER = 'ForTKAY';
  const REPO = 'ForTKAY.github.io';
  const API = 'https://api.github.com';
  const KEY_ENVELOPE = {"iterations":210000,"salt":"MJgdIkrL4p0+E7w/01S8IA==","iv":"n1byIC02A+CUeklP","data":"Jgn58vD2lVP+D4hXUYMm1aVeU7kHYVFE5xwTNlMJj2OX7p0IUV5lWS3zZcW6IbHn8gHkmabF3oE="};
  const DEFAULT_CATEGORIES = ['产品', '新闻', '活动', '文章'];

  const $ = id => document.getElementById(id);
  const form = $('editor-form');
  if (!form) return;

  const lockPanel = $('editor-lock');
  const lockForm = $('editor-lock-form');
  const passwordInput = $('editor-password');
  const unlockButton = $('editor-unlock');
  const lockStatus = $('editor-lock-status');
  const relockButton = $('editor-relock');
  const fields = $('editor-fields');
  const categorySelect = $('editor-category');
  const articleSelect = $('editor-article');
  const titleInput = $('editor-title-input');
  const authorInput = $('editor-author-input');
  const dateInput = $('editor-date-input');
  const contentInput = $('editor-content');
  const preview = $('editor-preview');
  const saveButton = $('editor-save');
  const resetButton = $('editor-reset');
  const deleteButton = $('editor-delete');
  const deleteConfirm = $('editor-delete-confirm');
  const deleteConfirmButton = $('editor-delete-confirm-btn');
  const deleteCancelButton = $('editor-delete-cancel');
  const deleteConfirmDesc = $('editor-delete-confirm-desc');
  const statusNode = $('editor-status');
  const parser = window.markdownit ? window.markdownit({html:false,linkify:true,breaks:false,typographer:true}) : null;

  let token = '';
  let branch = 'main';
  let connected = false;
  let unlocked = false;
  let busy = false;
  let editingPath = null;

  const option = (value, label) => {
    const node = document.createElement('option');
    node.value = value;
    node.textContent = label;
    return node;
  };

  function setStatus(node, message, kind = '') {
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('is-error', kind === 'error');
    node.classList.toggle('is-ok', kind === 'ok');
  }

  function fromBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  async function decryptKey(password) {
    if (!globalThis.crypto?.subtle) throw new Error('当前环境无法校验密码，请使用现代浏览器通过 https 打开。');
    try {
      const material = await crypto.subtle.importKey(
        'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
      );
      const key = await crypto.subtle.deriveKey(
        {name:'PBKDF2', salt:fromBase64(KEY_ENVELOPE.salt), iterations:KEY_ENVELOPE.iterations, hash:'SHA-256'},
        material, {name:'AES-GCM', length:256}, false, ['decrypt']
      );
      const plain = await crypto.subtle.decrypt(
        {name:'AES-GCM', iv:fromBase64(KEY_ENVELOPE.iv)}, key, fromBase64(KEY_ENVELOPE.data)
      );
      return new TextDecoder().decode(plain);
    } catch {
      throw new Error('密码不正确，请重试。');
    }
  }

  function today() {
    const d = new Date();
    const part = value => String(value).padStart(2, '0');
    return `${part(d.getFullYear() % 100)}-${part(d.getMonth() + 1)}-${part(d.getDate())}`;
  }

  function parseSource(source) {
    const text = String(source || '').replace(/\r\n?/g, '\n');
    const data = {};
    let body = text;
    const match = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    if (match) {
      for (const line of match[1].split('\n')) {
        const hit = line.match(/^\s*([\w-]+|标题|作者|日期)\s*[:：]\s*(.*?)\s*$/);
        if (!hit) continue;
        const key = ({标题:'title', 作者:'author', 日期:'date'})[hit[1]] || hit[1].toLowerCase();
        data[key] = hit[2].replace(/^("|')(.*)\1$/, '$2');
      }
      body = text.slice(match[0].length);
    }
    let title = data.title || '';
    const heading = body.match(/^\s*#\s+(.+?)\s*$/m);
    if (heading && body.slice(0, heading.index).trim() === '') {
      if (!title) title = heading[1];
      body = body.slice(heading.index + heading[0].length);
    }
    return {title, author: data.author || '', date: data.date || '', body: body.trim()};
  }

  function buildSource() {
    const title = titleInput.value.trim();
    const author = authorInput.value.trim();
    const date = dateInput.value.trim();
    const body = contentInput.value.replace(/\r\n?/g, '\n').trim();
    const meta = ['---'];
    if (title) meta.push('title: ' + title);
    if (author) meta.push('author: ' + author);
    if (date) meta.push('date: ' + date);
    meta.push('---');
    return `${meta.join('\n')}\n${title ? `# ${title}\n\n` : ''}${body}\n`;
  }

  function fileSlug(title) {
    const cleaned = title
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*#%{}^~[\]`]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^\.+|\.+$/g, '')
      .trim()
      .slice(0, 64)
      .trim();
    return cleaned || '未命名文章';
  }

  function categories() {
    const set = new Set(DEFAULT_CATEGORIES);
    for (const name of window.tkayDocs?.categories || []) {
      if (typeof name === 'string' && name.trim() && !/[\\/]/.test(name)) set.add(name.trim());
    }
    return [...set];
  }

  function postsFor(category) {
    return (window.tkayDocs?.posts || []).filter(post => post.category === category);
  }

  function titleOf(post) {
    const data = parseSource(post.source);
    return data.title || post.file.replace(/\.(md|markdown)$/i, '');
  }

  function fillCategories() {
    const current = categorySelect.value;
    const list = categories();
    categorySelect.replaceChildren(...list.map(name => option(name, name)));
    categorySelect.value = list.includes(current) ? current : (list.includes('文章') ? '文章' : list[0]);
  }

  function fillArticles(preselect = '__new__') {
    const list = postsFor(categorySelect.value);
    articleSelect.replaceChildren(option('__new__', '＋ 新建文章'));
    for (const post of list) articleSelect.append(option(post.path, titleOf(post)));
    articleSelect.value = [...articleSelect.options].some(item => item.value === preselect) ? preselect : '__new__';
  }

  function ensureArticleOption(path, title) {
    if (![...articleSelect.options].some(item => item.value === path)) {
      articleSelect.append(option(path, title));
    }
  }

  function renderPreview() {
    const source = contentInput.value.trim();
    if (!source) {
      preview.hidden = true;
      preview.replaceChildren();
      return;
    }
    if (parser) {
      preview.innerHTML = parser.render(source);
      window.linkDianZD(preview);
    }
    else preview.textContent = source;
    preview.hidden = false;
  }

  function currentArticle() {
    const path = articleSelect.value;
    if (!path || path === '__new__') return null;
    return (window.tkayDocs?.posts || []).find(post => post.path === path) || null;
  }

  function hideDeleteConfirm(focusBack = false) {
    if (!deleteConfirm || deleteConfirm.hidden) return;
    deleteConfirm.hidden = true;
    deleteButton.setAttribute('aria-expanded', 'false');
    if (focusBack && !deleteButton.disabled) deleteButton.focus();
  }

  function refreshDeleteButton() {
    const available = Boolean(connected && !busy && currentArticle());
    deleteButton.disabled = !available;
    deleteConfirmButton.disabled = !available;
    deleteCancelButton.disabled = busy;
    deleteButton.title = available ? '删除当前文章' : '仅可删除已经保存在仓库中的文章';
    if (!available && !busy) hideDeleteConfirm(false);
  }

  function loadSelectedArticle() {
    const path = articleSelect.value;
    hideDeleteConfirm(false);
    if (!path || path === '__new__') {
      editingPath = null;
      titleInput.value = '';
      authorInput.value = 'TKAY STUDIO';
      dateInput.value = today();
      contentInput.value = '';
      renderPreview();
      refreshDeleteButton();
      return;
    }
    const post = (window.tkayDocs?.posts || []).find(item => item.path === path);
    if (!post) {
      editingPath = null;
      setStatus(statusNode, '在这份页面快照中没有找到这篇文章，请刷新页面后再试。', 'error');
      refreshDeleteButton();
      return;
    }
    const data = parseSource(post.source);
    editingPath = path;
    titleInput.value = data.title || post.file.replace(/\.(md|markdown)$/i, '');
    authorInput.value = data.author || 'TKAY STUDIO';
    dateInput.value = data.date || today();
    contentInput.value = data.body;
    renderPreview();
    refreshDeleteButton();
  }

  function setSaveBusy(state) {
    busy = state;
    saveButton.disabled = state || !connected;
    resetButton.disabled = state;
    refreshDeleteButton();
  }

  async function api(path, options = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`
    };
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await fetch(API + path, {
      ...options,
      headers: {...headers, ...(options.headers || {})},
      cache: 'no-store'
    });
    let data = null;
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(data?.message || `GitHub 请求失败（${response.status}）`);
      error.status = response.status;
      if (response.status === 401) error.message = '内置凭据无效或已过期，请更新编辑页脚本。';
      if (response.status === 403) error.message = '内置凭据没有该仓库的写入权限，或请求暂时被 GitHub 拒绝：' + error.message;
      throw error;
    }
    return data;
  }

  async function authenticate(keyText) {
    token = keyText;
    const user = await api('/user');
    if (String(user.login).toLowerCase() !== OWNER.toLowerCase()) {
      throw new Error(`内置凭据属于 ${user.login}，不是 ${OWNER} 专属账号。`);
    }
    const repo = await api(`/repos/${OWNER}/${REPO}`);
    if (!repo.permissions?.push) throw new Error(`内置凭据没有 ${OWNER}/${REPO} 的写入权限。`);
    branch = repo.default_branch || 'main';
  }

  async function enterEditor(value) {
    const keyText = await decryptKey(value);
    unlocked = true;
    connected = false;
    token = keyText;
    lockPanel.hidden = true;
    form.hidden = false;
    relockButton.hidden = false;
    fields.disabled = true;
    saveButton.disabled = true;
    passwordInput.value = '';
    setStatus(lockStatus, '');
    setStatus(statusNode, '正在连接 GitHub 发布服务…');
    fillCategories();
    fillArticles();
    loadSelectedArticle();
    try {
      await authenticate(keyText);
      connected = true;
      fields.disabled = false;
      saveButton.disabled = false;
      refreshDeleteButton();
      setStatus(statusNode, `已连接 ${OWNER} / ${REPO}，可以开始编辑。`, 'ok');
    } catch (error) {
      token = '';
      connected = false;
      setStatus(statusNode, 'GitHub 连接失败：' + error.message, 'error');
    }
  }

  function lockEditor(focus = true, message = '') {
    token = '';
    connected = false;
    unlocked = false;
    editingPath = null;
    busy = false;
    hideDeleteConfirm(false);
    form.hidden = true;
    lockPanel.hidden = false;
    relockButton.hidden = true;
    fields.disabled = true;
    saveButton.disabled = true;
    resetButton.disabled = false;
    refreshDeleteButton();
    passwordInput.value = '';
    setStatus(statusNode, '');
    setStatus(lockStatus, message);
    if (focus) passwordInput.focus();
  }

  function toBase64(text) {
    return bytesToBase64(new TextEncoder().encode(text));
  }

  function applyLocalDelete(path) {
    const snapshot = window.tkayDocs || {categories:[], posts:[]};
    const names = [...DEFAULT_CATEGORIES];
    for (const name of snapshot.categories || []) {
      if (name && !names.includes(name)) names.push(name);
    }
    const next = {
      revision: 'local-' + Date.now(),
      categories: names,
      posts: (snapshot.posts || []).filter(post => post.path !== path)
    };
    if (window.tkayArticles?.applyLocalSnapshot) window.tkayArticles.applyLocalSnapshot(next);
    else window.tkayDocs = next;
  }

  function applyLocalUpdate(path, sourceText) {
    const snapshot = window.tkayDocs || {categories:[], posts:[]};
    const [category, ...rest] = path.split('/');
    const posts = [
      {category, file: rest.join('/'), path, source: sourceText.replace(/\r\n?/g, '\n'), mtime: Date.now()},
      ...(snapshot.posts || []).filter(post => post.path !== path)
    ];
    const names = [...DEFAULT_CATEGORIES];
    for (const name of [...(snapshot.categories || []), category]) {
      if (name && !names.includes(name)) names.push(name);
    }
    const next = {revision: 'local-' + Date.now(), categories: names, posts};
    if (window.tkayArticles?.applyLocalSnapshot) window.tkayArticles.applyLocalSnapshot(next);
    else window.tkayDocs = next;
  }

  function openDeleteConfirm() {
    if (!connected || busy) return;
    const article = currentArticle();
    if (!article) return;
    const title = titleOf(article);
    deleteConfirmDesc.textContent = `将删除《${title}》（docs/${article.path}）。文章页会立即移除，GitHub 上的文件也会被删除，且无法撤销。`;
    deleteConfirm.hidden = false;
    deleteButton.setAttribute('aria-expanded', 'true');
    deleteConfirmButton.focus();
  }

  async function deleteSelectedArticle() {
    if (!connected || busy) return;
    const article = currentArticle();
    if (!article) {
      hideDeleteConfirm(false);
      return;
    }
    const path = article.path;
    const title = titleOf(article);
    hideDeleteConfirm(false);
    setSaveBusy(true);
    setStatus(statusNode, `正在删除《${title}》并提交到 GitHub…`);
    try {
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const endpoint = `/repos/${OWNER}/${REPO}/contents/docs/${encoded}`;
      let existing = null;
      try {
        existing = await api(endpoint + `?ref=${encodeURIComponent(branch)}`);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      if (!existing) throw new Error('GitHub 仓库中没有找到这篇文章，可能已经被删除，请刷新页面查看最新文章列表。');
      if (existing.type !== 'file' || !existing.sha) throw new Error('目标路径不是文章文件，无法删除。');
      await api(endpoint, {
        method: 'DELETE',
        body: JSON.stringify({message: `docs: 删除文章《${title}》`, sha: existing.sha, branch})
      });
      applyLocalDelete(path);
      fillArticles('__new__');
      loadSelectedArticle();
      setStatus(statusNode, `已删除《${title}》，文章页已即时更新，点击「返回文章」即可看到。GitHub Pages 也会自动重新发布给其他访客。`, 'ok');
    } catch (error) {
      setStatus(statusNode, '删除失败：' + error.message, 'error');
    } finally {
      setSaveBusy(false);
    }
  }

  fillCategories();
  fillArticles();
  loadSelectedArticle();

  categorySelect.addEventListener('change', () => {
    if (!connected) return;
    const keepDraft = articleSelect.value === '__new__' && !editingPath;
    const draft = keepDraft ? {
      title: titleInput.value,
      author: authorInput.value,
      date: dateInput.value,
      content: contentInput.value
    } : null;
    fillArticles('__new__');
    if (draft) {
      editingPath = null;
      titleInput.value = draft.title;
      authorInput.value = draft.author;
      dateInput.value = draft.date;
      contentInput.value = draft.content;
      renderPreview();
    } else {
      loadSelectedArticle();
    }
    setStatus(statusNode, '');
  });

  articleSelect.addEventListener('change', () => {
    if (!connected) return;
    loadSelectedArticle();
    setStatus(statusNode, '');
  });

  contentInput.addEventListener('input', renderPreview);

  lockForm.addEventListener('submit', async event => {
    event.preventDefault();
    const value = passwordInput.value;
    if (!value) {
      setStatus(lockStatus, '请输入访问密码。', 'error');
      passwordInput.focus();
      return;
    }
    unlockButton.disabled = true;
    setStatus(lockStatus, '正在验证密码…');
    try {
      await enterEditor(value);
    } catch (error) {
      setStatus(lockStatus, error.message, 'error');
      passwordInput.select();
    } finally {
      unlockButton.disabled = false;
    }
  });

  relockButton.addEventListener('click', () => lockEditor(true));

  resetButton.addEventListener('click', () => {
    if (!connected) return;
    hideDeleteConfirm(false);
    editingPath = null;
    articleSelect.value = '__new__';
    titleInput.value = '';
    authorInput.value = 'TKAY STUDIO';
    dateInput.value = today();
    contentInput.value = '';
    renderPreview();
    refreshDeleteButton();
    setStatus(statusNode, '');
    titleInput.focus();
  });

  deleteButton.addEventListener('click', openDeleteConfirm);

  deleteConfirmButton.addEventListener('click', deleteSelectedArticle);

  deleteCancelButton.addEventListener('click', () => hideDeleteConfirm(true));

  form.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !deleteConfirm.hidden && !busy) {
      event.preventDefault();
      hideDeleteConfirm(true);
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!connected || busy) return;
    const title = titleInput.value.trim();
    if (!title) {
      setStatus(statusNode, '请先填写文章标题。', 'error');
      titleInput.focus();
      return;
    }
    const category = categorySelect.value;
    let target = editingPath;
    if (!target) {
      const filename = `${fileSlug(title)}.md`;
      target = `${category}/${filename}`;
      const conflict = postsFor(category).some(post => post.file === filename) ||
        (window.tkayDocs?.posts || []).some(post => post.path === target);
      if (conflict) {
        setStatus(statusNode, '这个分类下已经有同名文章，请在「文章」下拉中打开它编辑，或者换一个标题。', 'error');
        return;
      }
    }

    const sourceText = buildSource();
    setSaveBusy(true);
    setStatus(statusNode, '正在保存并提交到 GitHub…');
    try {
      const encoded = target.split('/').map(encodeURIComponent).join('/');
      const endpoint = `/repos/${OWNER}/${REPO}/contents/docs/${encoded}`;
      let existing = null;
      try {
        existing = await api(endpoint + `?ref=${encodeURIComponent(branch)}`);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      if (existing && existing.type !== 'file') throw new Error('目标路径不是文章文件，无法保存。');
      if (!editingPath && existing) throw new Error('这个分类下已经有同名文章，请换一个标题或在列表里选择已有文章。');
      const payload = {
        message: `docs: ${editingPath ? '更新' : '新增'}文章《${title}》`,
        content: toBase64(sourceText),
        branch
      };
      if (existing?.sha) payload.sha = existing.sha;
      await api(endpoint, {method: 'PUT', body: JSON.stringify(payload)});
      editingPath = target;
      ensureArticleOption(target, title);
      articleSelect.value = target;
      applyLocalUpdate(target, sourceText);
      setStatus(statusNode, '已保存并推送到 GitHub，文章页已即时更新，点击「返回文章」即可看到。GitHub Pages 也会自动重新发布给其他访客。', 'ok');
    } catch (error) {
      setStatus(statusNode, '保存失败：' + error.message, 'error');
    } finally {
      setSaveBusy(false);
    }
  });

  window.addEventListener('hashchange', () => {
    if (location.hash === '#editor' && !unlocked) passwordInput.focus();
    else if (location.hash !== '#editor' && unlocked) lockEditor(false);
  });
})();
