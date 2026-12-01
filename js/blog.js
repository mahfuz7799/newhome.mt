// Insights listing: category filter, search and "Load more". Works on the pre-rendered cards in /blog.
(() => {
  const allCards = () => [...document.querySelectorAll("#posts .post-card")];
  if (!allCards().length && !document.querySelector(".blog-hero")) return;

  const chips = [...document.querySelectorAll(".cats .chip")];
  const search = document.getElementById("q");
  const more = document.getElementById("more");
  const empty = document.getElementById("empty");
  const count = document.getElementById("count");
  const featured = document.getElementById("featured");
  const ALL = "All Articles";
  let category = ALL;
  let term = "";
  let limit = 6;

  function render() {
    const needle = term.trim().toLowerCase();
    const filtering = category !== ALL || needle !== "";
    const cards = allCards();
    const matches = cards.filter(
      (c) =>
        // On the plain view the featured article already appears in the hero above the grid.
        (filtering || c.dataset.featured !== "1") &&
        (category === ALL || c.dataset.cat === category) &&
        (!needle || c.dataset.search.includes(needle)),
    );
    cards.forEach((c) => {
      c.hidden = true;
    });
    matches.slice(0, limit).forEach((c) => {
      c.hidden = false;
    });
    if (more) more.hidden = matches.length <= limit;
    if (empty) empty.hidden = matches.length > 0;
    if (count) {
      count.textContent = matches.length
        ? `Showing ${Math.min(limit, matches.length)} of ${matches.length} article${matches.length === 1 ? "" : "s"}`
        : "";
    }
    // The featured article only makes sense on the unfiltered view.
    if (featured) featured.hidden = filtering;
  }

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      category = chip.dataset.cat;
      limit = 6;
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      render();
    });
  });

  if (search) {
    search.addEventListener("input", () => {
      term = search.value;
      limit = 6;
      render();
    });
  }

  if (more) {
    more.addEventListener("click", () => {
      limit += 6;
      render();
    });
  }

  render();
})();
