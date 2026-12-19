(() => {
  const list = document.querySelector('.member-list');
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }
  for (const [name, image, subtitle, bio] of window.tkayMembers) {
    const card = element('details');
    const summary = element('summary');
    const avatar = element('span', name[0]);
    avatar.className = 'member-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    if (image) {
      const img = element('img');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove());
      img.src = `assets/members/${image}.png`;
      avatar.append(img);
    }
    const label = element('span');
    label.append(element('strong', name), element('span', subtitle));
    summary.append(avatar, label);
    const description = element('p', bio);
    card.append(summary, description);
    list.append(card);
    let animation;
    summary.addEventListener('click', event => {
      if (!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      event.preventDefault();
      const expand = !card.open || card.classList.contains('closing');
      const from = card.getBoundingClientRect().height;
      animation?.cancel();
      card.open = true;
      card.classList.toggle('closing', !expand);
      const full = card.getBoundingClientRect().height;
      const to = expand ? full : full - description.getBoundingClientRect().height;
      animation = card.animate([{height: from + 'px'}, {height: to + 'px'}], {
        duration: expand ? 340 : 260, easing: 'cubic-bezier(.22,.72,.24,1)'
      });
      animation.onfinish = () => {
        card.open = expand;
        card.classList.remove('closing');
        animation = null;
      };
    });
  }
})();
