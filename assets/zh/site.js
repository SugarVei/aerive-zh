(() => {
  const script = document.currentScript;
  const home = new URL('../../', script.src);
  const portfolio = script.hasAttribute('data-portfolio');
  let config;

  // A fixed base keeps the parent page's lazy assets in place when the iframe
  // changes the address bar to the booking route.
  const base = document.querySelector('base');
  if (base) base.href = home.href;

  async function request(path, options = {}) {
    if (!portfolio) return fetch(new URL(path, home), options);
    // The portfolio already publishes its browser API key in this same-origin module.
    // Database privileges and data validation are enforced by the Edge Function.
    config ??= import('/config.js');
    const { SUPABASE_URL, SUPABASE_KEY } = await config;
    const endpoint = new URL('/functions/v1/vault-aerive/' + path, SUPABASE_URL);
    const headers = new Headers(options.headers);
    headers.set('apikey', SUPABASE_KEY);
    return fetch(endpoint, { ...options, headers, credentials: 'omit' });
  }

  window.aeriveSite = Object.freeze({ home: home.href, booking: new URL('sterna/', home).pathname, portfolio, request });
})();
