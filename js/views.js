/*
 * Portfolio view counter, read from GoatCounter's public counter API.
 * Needs "Allow using the visitor counter" turned on in GoatCounter's settings;
 * until then (or if the request fails / is blocked) the badge stays hidden.
 */
(() => {
  const badge = document.getElementById("views");
  const out = document.getElementById("view-count");
  if (!badge || !out) return;

  // Count for the homepage ("/"). GoatCounter's TOTAL endpoint lags behind,
  // and this is a one-page site, so "/" holds every visit.
  fetch("https://anxhul10.goatcounter.com/counter/" + encodeURIComponent("/") + ".json")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      if (!data || data.count == null) return;
      out.textContent = data.count; // already formatted, e.g. "1,234"
      badge.hidden = false;
    })
    .catch(() => {
      /* keep hidden */
    });
})();
