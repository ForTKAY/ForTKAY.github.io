(() => {
  const MEMBER_IMAGES = {
    // Document image numbers follow each biography. The two custom avatars have named keys.
    2: 'https://picui.ogmua.cn/s1/2026/12/19/6b268c907fdc8.webp',
    3: 'https://picui.ogmua.cn/s1/2026/12/19/6b268c94ce35d.webp',
    4: 'https://picui.ogmua.cn/s1/2026/12/19/6b268c98efbbc.webp',
    5: 'https://picui.ogmua.cn/s1/2026/12/19/6b268c9be05e2.webp',
    6: 'https://picui.ogmua.cn/s1/2026/12/19/6b268c9f2bae3.webp',
    7: 'https://picui.ogmua.cn/s1/2026/12/19/6b268ca3773dd.webp',
    8: 'https://picui.ogmua.cn/s1/2026/12/19/6b268ca5f3a57.webp',
    9: 'https://picui.ogmua.cn/s1/2026/12/19/6b268ca978f46.webp',
    10: 'https://picui.ogmua.cn/s1/2026/12/19/6b268caeabd52.webp',
    shouxiebi: 'assets/members/10.webp',
    12: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cb5e1504.webp',
    13: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cba5bb7c.webp',
    14: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cbf31f86.webp',
    15: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cc314efc.webp',
    16: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cc76edb8.webp',
    17: 'https://picui.ogmua.cn/s1/2026/12/19/6b268ccb7f8d5.webp',
    18: 'https://picui.ogmua.cn/s1/2026/12/19/6b268ccf44df2.webp',
    19: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cd482c13.webp',
    20: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cd821e3a.webp',
    21: 'https://picui.ogmua.cn/s1/2026/12/19/6b268cdd31816.webp',
    wandaren: 'https://picui.ogmua.cn/s1/2026/12/19/6b268ce0a07d3.webp'
  };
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
    const imageUrl = image ? MEMBER_IMAGES[image] : '';
    if (imageUrl) {
      const img = element('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => img.remove());
      img.src = imageUrl;
      avatar.append(img);
    }
    const label = element('span');
    label.append(element('strong', name), element('span', subtitle));
    summary.append(avatar, label);
    const description = element('p', bio);
    window.linkDianZD(description);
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
