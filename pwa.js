const connection = document.getElementById('connection');
const install = document.getElementById('install-app');
const guide = document.getElementById('install-guide');

if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) guide.hidden = true;

function showConnection() {
  connection.hidden = navigator.onLine;
}

showConnection();
window.addEventListener('online', showConnection);
window.addEventListener('offline', showConnection);

let installPrompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  install.hidden = false;
  guide.hidden = true;
});

install.addEventListener('click', async () => {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = undefined;
  install.hidden = true;
  try {
    const choice = await prompt.prompt();
    guide.hidden = choice.outcome === 'accepted';
  } catch {
    guide.hidden = false;
  }
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Installation is optional and ordinary online search still works.
  });
}
