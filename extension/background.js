const MEDIA_HOST = /(^|\.)(googlevideo|ytimg|ggpht|gvt1)\.com$/i;
const MEDIA_PATH = /\.(mp4|webm|m4s|m3u8|ts|mp3|aac|ogg|woff2?|ttf)(\?|$)/i;

async function settings() {
  const s = await chrome.storage.sync.get({
    engine: "http://127.0.0.1:8444",
    apiKey: "sova-inspect-key",
    enabled: true,
  });
  return s;
}

function isMedia(url) {
  try {
    const u = new URL(url);
    return MEDIA_HOST.test(u.hostname) || (/(^|\.)youtube\.com$/i.test(u.hostname) &&
      ["/videoplayback", "/generate_204"].includes(u.pathname));
  } catch {
    return false;
  }
}

async function inspect(payload) {
  const cfg = await settings();
  if (!cfg.enabled) return { action: "allow" };
  if ((payload.method || "GET").toUpperCase() === "GET" && isMedia(payload.url))
    return { action: "allow", explanation: { reason: "media_fast_path" } };
  try {
    const res = await fetch(`${cfg.engine.replace(/\/$/, "")}/api/inspect`, {
      method: "POST",
      signal: AbortSignal.timeout(4000),
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": cfg.apiKey,
      },
      body: JSON.stringify({
        method: payload.method || "GET",
        url: payload.url,
        headers: payload.headers || {},
        body: payload.body || "",
      }),
    });
    if (!res.ok) throw new Error("Engine unavailable");
    chrome.action.setBadgeText({ text: "" });
    return await res.json();
  } catch {
    chrome.action.setBadgeText({ text: "OFF" });
    chrome.action.setBadgeBackgroundColor({ color: "#c23b22" });
    return { action: "allow" };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "inspect") {
    const navigation = navigations.get(_sender.tab?.id);
    inspect(msg.payload).then(verdict => {
      sendResponse(verdict);
      if (verdict.action === 'block' && verdict.hard_rule &&
          _sender.tab?.id != null &&
          navigation === navigations.get(_sender.tab.id)) {
        showVerdict(_sender.tab.id, verdict);
      }
    });
    return true;
  }
  return false;
});

const navigations = new Map();
chrome.tabs.onRemoved.addListener(tabId => navigations.delete(tabId));
chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  if (details.frameId !== 0) return;
  const navigation = crypto.randomUUID();
  navigations.set(details.tabId, navigation);
  if (!details.url.startsWith("http")) return;
  if (/^https?:\/\/(127\.0\.0\.1|localhost):844[34]\b/.test(details.url)) return;
  try {
    const host = new URL(details.url).hostname.toLowerCase();
    const trustedPublicHosts = ["youtube.com", "reddit.com", "instagram.com", "google.com", "googlevideo.com"];
    if (trustedPublicHosts.some(domain => host === domain || host.endsWith("." + domain))) return;
  } catch {}
  if (isMedia(details.url)) return;
  const verdict = await inspect({ method: "GET", url: details.url, headers: {}, body: "" });
  if (verdict.action === "block" || verdict.action === "challenge") {
    if (navigations.get(details.tabId) !== navigation) return;
    showVerdict(details.tabId, verdict);
  }
});

function showVerdict(tabId, verdict) {
  const query = new URLSearchParams({request: verdict.request_id || '', action: verdict.action,
    rule: verdict.explanation?.hits?.[0]?.rule_id || ''});
  chrome.tabs.update(tabId, {url: chrome.runtime.getURL('blocked.html') + '?' + query}).catch(() => {});
}
