(() => {
  if (['127.0.0.1', 'localhost'].includes(location.hostname) && ['8443', '8444'].includes(location.port) &&
      !location.pathname.startsWith('/p/')) return;
  const nativeFetch = window.fetch;
  const youtubePage = location.hostname === 'youtube.com' || location.hostname.endsWith('.youtube.com');
  if (youtubePage) return;
  function inspect(payload) {
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const finish = verdict => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(verdict || { action: 'allow' });
      };
      const timer = setTimeout(() => finish({ action: 'allow', offline: true }), 5000);
      channel.port1.onmessage = event => finish(event.data);
      window.postMessage({ type: 'SOVA_INSPECT', payload }, '*', [channel.port2]);
    });
  }
  const permitted = v => v.action === 'allow' || v.action === 'flag';
  function binaryContent(headers) {
    const type = new Headers(headers).get('content-type') || '';
    return /^(application\/(x-protobuf|protobuf|octet-stream|grpc(?:\+proto)?)|audio\/|video\/|image\/)/i.test(type);
  }
  async function bodyText(body) {
    if (body == null) return '';
    if (body instanceof FormData) return new URLSearchParams([...body.entries()].map(([k,v]) =>
      [k, typeof v === 'string' ? v : v.name])).toString().replaceAll('+', '%20');
    if (body instanceof Blob) return body.slice(0, 1000000).text();
    return String(body).slice(0, 1000000);
  }
  window.fetch = async function(input, init) {
    const request = new Request(input, init);
    const headers = Object.fromEntries(request.headers.entries());
    const body = ['GET','HEAD'].includes(request.method) || binaryContent(headers) ? '' : (await request.clone().text()).slice(0,1000000);
    const verdict = await inspect({ method: request.method, url: request.url, headers, body });
    if (!permitted(verdict)) throw new TypeError('SOVA blocked or challenged this request');
    return nativeFetch.call(this, request);
  };
  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;
  const setHeader = XMLHttpRequest.prototype.setRequestHeader;
  const abort = XMLHttpRequest.prototype.abort;
  const requests = new WeakMap();
  XMLHttpRequest.prototype.open = function(method, url, async = true, ...rest) {
    requests.set(this, { method, url: new URL(url, location.href).href, async, headers: {} });
    return open.call(this, method, url, async, ...rest);
  };
  XMLHttpRequest.prototype.setRequestHeader = function(k,v) {
    const state = requests.get(this);
    if (state) state.headers[k] = v;
    return setHeader.call(this,k,v);
  };
  XMLHttpRequest.prototype.abort = function() {
    requests.delete(this);
    return abort.call(this);
  };
  XMLHttpRequest.prototype.send = function(body) {
    const state = requests.get(this);
    if (!state || !state.async) throw new Error('SOVA requires asynchronous XHR');
    (binaryContent(state.headers) ? Promise.resolve('') : bodyText(body)).then(text => inspect({ ...state, body: text })).then(verdict => {
      if (requests.get(this) !== state) return;
      if (permitted(verdict)) send.call(this, body);
      else { abort.call(this); this.dispatchEvent(new Event('error')); }
    });
  };
  const nativeSubmit = HTMLFormElement.prototype.submit;
  const pending = new WeakSet();
  const approved = new WeakSet();
  async function guardForm(form, submitter, interactive = false) {
    if (pending.has(form)) return;
    pending.add(form);
    try {
      const data = new FormData(form);
      for (const field of form.elements) {
        if (field.type === 'password' && field.name) data.delete(field.name);
      }
      if (submitter?.name) data.append(submitter.name, submitter.value);
      const method = ((submitter?.hasAttribute('formmethod') && submitter.formMethod) || form.method || 'GET').toUpperCase();
      const url = new URL((submitter?.hasAttribute('formaction') && submitter.formAction) || form.action || location.href);
      const body = await bodyText(data);
      if (method === 'GET') url.search = body;
      const verdict = await inspect({ method, url: url.href, headers: {'content-type': 'application/x-www-form-urlencoded'}, body: method === 'GET' ? '' : body });
      if (permitted(verdict)) {
        if (interactive) {
          approved.add(form);
          try { HTMLFormElement.prototype.requestSubmit.call(form, submitter || undefined); }
          finally { approved.delete(form); }
        } else nativeSubmit.call(form);
      } else if (verdict.action === 'challenge') alert('SOVA challenged this form submission');
    } finally { pending.delete(form); }
  }
  HTMLFormElement.prototype.submit = function() { void guardForm(this); };
  document.addEventListener('invalid', event => {
    const field = event.target;
    if (field instanceof HTMLInputElement && field.type === 'email' && field.validity.typeMismatch) {
      void inspect({method: 'POST', url: location.origin + location.pathname,
        headers: {'content-type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({email: field.value}).toString().replaceAll('+', '%20')});
    }
  }, true);
  document.addEventListener('submit', event => {
    if (!(event.target instanceof HTMLFormElement)) return;
    if (approved.delete(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void guardForm(event.target, event.submitter, true);
  }, true);
})();
