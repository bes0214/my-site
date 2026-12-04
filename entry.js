// Set the entry position before the browser sees the chapter anchors.
(() => {
  history.scrollRestoration = 'manual';
  // A normal language-button click is the only navigation that uses this transient fragment.
  // It works across file URLs, where browsers can isolate each page's storage and window.name.
  const switchPrefix = '#switch-language-';
  const navigation = performance.getEntriesByType('navigation')[0];
  window.entryChapter = location.hash.startsWith(switchPrefix) && (!navigation || navigation.type === 'navigate')
    ? location.hash.slice(switchPrefix.length)
    : 'opening';

  window.clearEntryLocation = () => {
    const url = new URL(location.href);
    url.hash = '';
    if (url.searchParams.has('about')) url.searchParams.delete('about');
    if (url.searchParams.get('brief') === '1') url.searchParams.delete('brief');
    if (url.href === location.href) return;
    try {
      history.replaceState(history.state, '', url.href);
    } catch {
      // Some browsers restrict History API query changes on file URLs.
      location.replace(url.href);
    }
  };
  window.clearEntryLocation();

})();
