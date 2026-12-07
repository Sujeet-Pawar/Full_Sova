# SOVA-WAF browser extension (Mode C)

1. Start the gateway on `http://127.0.0.1:8444`.
2. Chrome → Extensions → Developer mode → Load unpacked → this folder.
3. Options: engine URL and API key (`sova-inspect-key`).

YouTube and other media hosts skip deep inspection (range/videoplayback). JWT headers are not sent as attack evidence; the engine redacts them before ML.

The MAIN-world script wraps fetch, asynchronous XHR and forms. Unique request IDs
prevent concurrent requests to the same URL from sharing verdicts. The isolated-world
relay keeps the API key out of the page. OFF indicates the engine is unavailable.

Limits: this is a browsing aid, not a tamper-proof WAF. A page can observe or spoof
the postMessage bridge, alter MAIN-world hooks, or use network paths outside these hooks.
A per-page nonce cannot authenticate messages against scripts running in that same page.
Navigation checks may finish after traffic has reached the destination. Synchronous XHR
is rejected. Challenges stop the hooked request; PoW completion is implemented on the
reverse-proxy path. Load-unpacked and YouTube playback still require live verification.
