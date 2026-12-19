(() => {
  const button = document.querySelector('.join-copy-button');
  if (!button) return;
  const label = button.textContent;
  let timer;
  button.addEventListener('click', async () => {
    const value = button.dataset.copy || '';
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const field = document.createElement('textarea');
        field.value = value;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.append(field);
        field.select();
        document.execCommand('copy');
        field.remove();
      }
      button.textContent = '已复制群号';
    } catch {
      button.textContent = '群号：' + value;
    }
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = label; }, 1800);
  });
})();
