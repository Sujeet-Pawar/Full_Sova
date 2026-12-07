// Isolated-world relay. The API key stays in the service worker.
window.addEventListener('message', (event) => {
  const d = event.data;
  if (event.source !== window || d?.type !== 'SOVA_INSPECT' || !event.ports[0]) return;
  const reply = event.ports[0];
  chrome.runtime.sendMessage({ type: 'inspect', payload: d.payload }, (verdict) => {
    const error = chrome.runtime.lastError;
    reply.postMessage(error ? { action: 'allow', offline: true } : verdict);
    reply.close();
  });
});
