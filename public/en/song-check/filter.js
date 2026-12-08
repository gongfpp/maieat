const input = document.querySelector("#song-search");
const empty = document.querySelector("#search-empty");
const normalize = (value) => value.normalize("NFKC").toLowerCase();
const rows = Array.from(document.querySelectorAll("[data-song]"), (element) => ({
  element,
  text: normalize(element.dataset.song),
}));

input.closest(".search").hidden = false;
input.addEventListener("input", () => {
  const terms = normalize(input.value).trim().split(/\s+/);
  let visible = 0;
  for (const { element, text } of rows) {
    const matches = terms.every((term) => text.includes(term));
    element.hidden = !matches;
    if (matches) visible += 1;
  }
  empty.textContent = visible ? "" : "No match in this 10-song list.";
});
