chrome.storage.sync.get({ enabled: true, engine: "http://127.0.0.1:8444" }, (s) => {
  document.getElementById("enabled").checked = s.enabled;
  document.getElementById("engine").textContent = s.engine;
});
document.getElementById("enabled").addEventListener("change", (e) => {
  chrome.storage.sync.set({ enabled: e.target.checked });
});
