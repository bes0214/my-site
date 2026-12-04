// Static pages share their navigation, animation and production tools.
window.siteCopy = (chinese, english) => document.documentElement.lang === 'en' ? english : chinese;

const languageSwitch = document.getElementById('language-switch');
const otherEdition = languageSwitch.getAttribute('href');
const stage = document.querySelector('.stage');
const closingPage = document.getElementById('closing');
function updateLanguageDestination() {
  const chapter = closingPage.inert ? stage.dataset.chapter : 'closing';
  languageSwitch.href = otherEdition + (chapter && chapter !== 'opening' ? '#' + chapter : '');
}
stage.addEventListener('chapterchange', updateLanguageDestination);
new MutationObserver(updateLanguageDestination).observe(closingPage, {attributes:true, attributeFilter:['inert']});
updateLanguageDestination();
languageSwitch.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.altKey || event.shiftKey) return;
  const chapter = languageSwitch.hash.slice(1);
  if (chapter) {
    event.preventDefault();
    location.assign(otherEdition + '#switch-language-' + chapter);
  }
});
