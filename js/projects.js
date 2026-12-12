/* Filter project cards by category tag. The button marked .active on load is the default view. */
(() => {
  const buttons = document.querySelectorAll(".filters .filter");
  const cards = document.querySelectorAll(".projects .project");
  if (!buttons.length) return;

  const matches = (card, f) => f === "all" || card.dataset.tags.split(" ").includes(f);

  // show how many projects each filter has
  buttons.forEach((btn) => {
    const n = [...cards].filter((c) => matches(c, btn.dataset.filter)).length;
    btn.insertAdjacentHTML("beforeend", ` <span class="count">${n}</span>`);
  });

  function apply(btn, animate) {
    const f = btn.dataset.filter;
    buttons.forEach((b) => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on);
    });
    cards.forEach((card) => {
      const show = matches(card, f);
      card.hidden = !show;
      // Featured view follows the hand-picked order in data-rank; other views keep page order.
      card.style.order = f === "featured" && card.dataset.rank ? card.dataset.rank : "";
      if (show && animate) {
        card.classList.remove("pop");
        void card.offsetWidth; // restart animation
        card.classList.add("pop");
      }
    });
  }

  buttons.forEach((btn) => btn.addEventListener("click", () => apply(btn, true)));
  apply(document.querySelector(".filters .filter.active") || buttons[0], false);
})();
