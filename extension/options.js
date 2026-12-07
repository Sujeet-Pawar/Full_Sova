chrome.storage.sync.get({ engine: "http://127.0.0.1:8444", apiKey: "sova-inspect-key" }, (s) => {
  document.getElementById("engine").value = s.engine;
  document.getElementById("apiKey").value = s.apiKey;
});

document.getElementById("save").onclick = async () => {
  const status = document.getElementById("ok");
  try {
    const url = new URL(document.getElementById("engine").value.trim());
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
      throw new Error("Use HTTPS for a hosted engine.");
    }
    if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
      throw new Error("Enter only the engine address, without a path or credentials.");
    }
    const apiKey = document.getElementById("apiKey").value.trim();
    status.textContent = "Checking connection. A sleeping server may take a minute.";
    const response = await fetch(url.origin + "/api/inspect", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(90000),
      headers: {"Content-Type": "application/json", "X-Api-Key": apiKey},
      body: JSON.stringify({method: "GET", url: "https://example.invalid/sova-connection-check"})
    });
    if (response.status === 401) throw new Error("The engine rejected the API key.");
    if (!response.ok || !(await response.json()).request_id) throw new Error("Inspection service unavailable.");
    await chrome.storage.sync.set({engine: url.origin, apiKey});
    await chrome.action.setBadgeText({ text: "" });
    status.textContent = "Connected and saved.";
  } catch (error) {
    status.textContent = error.message;
  }
};
