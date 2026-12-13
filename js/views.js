
/*
 * Portfolio view counter powered by Cloudflare Workers + D1.
 */

(() => {
  const badge = document.getElementById("views");
  const out = document.getElementById("view-count");

  if (!badge || !out) return;

  const API_URL = "https://portfolio-view-counter.anxhul10.workers.dev";

  fetch(`${API_URL}/visit`, {
    method: "POST",
    cache: "no-store"
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Counter API error: ${response.status}`);
      }

      return response.json();
    })
    .then((data) => {
      if (data.total == null) return;

      out.textContent = Number(data.total).toLocaleString("en-IN");
      badge.hidden = false;
    })
    .catch((error) => {
      console.error("Failed to load portfolio views:", error);
      // Keep the badge hidden if the request fails.
    });
})();
