// Static pages share their navigation, animation and production tools.
window.siteCopy = (chinese, english) => document.documentElement.lang === 'en' ? english : chinese;

const languageSwitch = document.getElementById('language-switch');
const otherEdition = languageSwitch.getAttribute('href');
function updateLanguageDestination() {
  const stage = document.querySelector('.stage');
  const chapter = document.getElementById('closing').inert ? stage.dataset.chapter : 'closing';
  languageSwitch.href = otherEdition + (chapter && chapter !== 'opening' ? '#' + chapter : '');
}
languageSwitch.addEventListener('focus', updateLanguageDestination);
languageSwitch.addEventListener('pointerdown', updateLanguageDestination);
languageSwitch.addEventListener('click', updateLanguageDestination);
