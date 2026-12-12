/*
 * Portfolio view counter, read from GoatCounter's public counter API.
 * Needs "Allow adding visitor counts on your website" turned on in GoatCounter's settings.
 * Until then (or if the request fails / is blocked) the badge stays hidden.
 */
(() => {
  const badge = document.getElementById("views");
  const out = document.getElementById("view-count");

  if (!badge || !out) return;

  // Fetch the homepage ("/") view count.
  fetch("https://anxhul10.goatcounter.com/counter//.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      if (!data || data.count == null) return;

      out.textContent = data.count;
      badge.hidden = false;
    })
    .catch(() => {
      // Keep hidden if the request fails.
    });
})();