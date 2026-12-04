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
