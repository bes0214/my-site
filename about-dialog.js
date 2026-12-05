(() => {
  const dialog = document.getElementById('about-dialog');
  const trigger = document.getElementById('open-about');
  const tabs = Array.from(dialog.querySelectorAll('[role="tab"]'));

  function selectTab(selected) {
    for (const tab of tabs) {
      const active = selected === tab;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      selectTab(target);
      target.focus();
    });
  }
  function openAbout() {
    selectTab(tabs[0]);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  trigger.addEventListener('click', openAbout);
  dialog.querySelector('.about-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog && !dialog.querySelector('.about-wrap').contains(event.target)) {
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }));
})();

(() => {
  const about = document.getElementById('about-dialog');
  const trigger = document.getElementById('wecom-button');
  const preview = document.getElementById('wecom-preview');
  const cards = document.getElementById('contact-cards');
  let hideTimer;

  function hidePreview() {
    clearTimeout(hideTimer);
    if (preview.hidePopover && preview.matches(':popover-open')) preview.hidePopover();
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hidePreview, 140);
  }

  function showPreview(event) {
    if (event.pointerType !== 'mouse' || cards.open || !preview.showPopover) return;
    clearTimeout(hideTimer);
    const anchor = trigger.getBoundingClientRect();
    const gap = 4, margin = 6;
    const roomAbove = anchor.top - gap - margin;
    const roomBelow = innerHeight - anchor.bottom - gap - margin;
    preview.style.maxHeight = Math.max(roomAbove, roomBelow) + 'px';
    preview.showPopover();
    const box = preview.getBoundingClientRect();
    const top = box.height <= roomAbove + 0.5 ? anchor.top - box.height - gap : anchor.bottom + gap;
    preview.style.top = Math.max(margin, top) + 'px';
    preview.style.left = Math.max(margin, Math.min(anchor.left, innerWidth - box.width - margin)) + 'px';
    // Keep the QR codes in view when the viewport clips the tops of the portraits.
    preview.scrollTop = preview.scrollHeight;
  }

  function openCards() {
    hidePreview();
    cards.showModal();
    cards.scrollTop = 0;
  }

  trigger.addEventListener('pointerenter', showPreview);
  trigger.addEventListener('pointerleave', scheduleHide);
  preview.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  preview.addEventListener('pointerleave', scheduleHide);
  about.addEventListener('scroll', hidePreview);
  window.addEventListener('resize', hidePreview);
  about.addEventListener('close', hidePreview);
  about.querySelector('.about-tabs').addEventListener('focusin', hidePreview);
  about.addEventListener('keydown', event => {
    if (event.key === 'Escape' && preview.hidePopover && preview.matches(':popover-open')) {
      event.preventDefault();
      hidePreview();
    }
  });
  trigger.addEventListener('click', openCards);
  document.getElementById('footer-contact').addEventListener('click', openCards);
  cards.querySelector('.contact-close').addEventListener('click', () => cards.close());
  cards.addEventListener('click', event => {
    if (event.target !== cards) return;
    const box = cards.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) cards.close();
  });
})();
