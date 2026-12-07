document.getElementById("request").textContent = new URLSearchParams(location.search).get("request") || "unknown";

const params = new URLSearchParams(location.search);
if (params.get('action') === 'challenge') {
  document.title = document.querySelector('h1').textContent = 'Challenge required by SOVA-WAF';
}
document.getElementById('reason').textContent = params.get('rule')
  ? 'Matched firewall rule: ' + params.get('rule') : 'The request crossed the firewall decision threshold.';
