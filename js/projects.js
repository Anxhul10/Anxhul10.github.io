/* Filter project cards by category tag. */
(() => {
  const buttons = document.querySelectorAll(".filters .filter");
  const cards = document.querySelectorAll(".projects .project");
  if (!buttons.length) return;

  // show how many projects each filter has
  buttons.forEach((btn) => {
    const f = btn.dataset.filter;
    const n = f === "all"
      ? cards.length
      : [...cards].filter((c) => c.dataset.tags.split(" ").includes(f)).length;
    btn.insertAdjacentHTML("beforeend", ` <span class="count">${n}</span>`);
  });

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.filter;
      buttons.forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on);
      });
      cards.forEach((card) => {
        const show = f === "all" || card.dataset.tags.split(" ").includes(f);
        card.hidden = !show;
        if (show) {
          card.classList.remove("pop");
          void card.offsetWidth; // restart animation
          card.classList.add("pop");
        }
      });
    });
  });
})();
