# manil.app

Personal site of Manil Shrestha. Static HTML, CSS and JavaScript with no build step, served by GitHub Pages at [manil.app](https://manil.app).

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The whole site: hero, about, research, papers, path, contact |
| `css/style.css` | Design system: white and ink with Nepal flag crimson and blue on a 12-column grid; Archivo and JetBrains Mono; light and dark themes |
| `js/chaos.js` | Fig. 01, a live Lorenz-attractor ensemble (RK4) drawn on the hero canvas |
| `js/main.js` | Theme toggle, menu, paper filters/sort, citation chart, ticker |
| `404.html` | “Lost in phase space” page (GitHub Pages serves it automatically) |
| `about.html`, `projects.html`, `publications.html`, `contact.html` | Redirects from the old multi-page site to the new sections |
| `assets/` | Favicons and `og.png`, the social share image |

## Updating citations

The paper list in `index.html` is the single source of truth.

1. **Per-paper counts:** edit `data-cites` on each `<li class="paper">` and the visible `<b>` count beside it. The ticker and the citation/h-index/publication stats recompute from these values.
2. **Citations per year:** edit the rows of the `chart-table` inside `<figure class="chart">`. The bar chart is drawn from that table.
3. **Research section:** the citation counts in the `refs` lists are typed by hand, so update them too.
4. Update the “December 2026” notes (`data-asof` on the ticker and the line under the stats).

To add a paper, copy an existing `<li class="paper">`. Set `data-year`, `data-cites`, `data-tags` (any of `security safety grounding verification clinical explainability`) and, if it should appear in the ticker, a short `data-sym`.

## Shipping CSS/JS changes

GitHub Pages lets browsers cache files for 10 minutes. After editing `css/style.css`, `js/main.js` or `js/chaos.js`, bump the `?v=` number on their links in `index.html` and `404.html` so returning visitors get the new files immediately.

## Preview locally

```sh
python -m http.server 8000
# then open http://localhost:8000
```
