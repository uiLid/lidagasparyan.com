# lidagasparyan.com

Portfolio of Lida Gasparyan, senior product and graphic designer, Yerevan.

- `index.html` and one folder per page (for example `case-copilot/`) are the built site (English and Russian). Images are in `img/`. Rebuild with `source/build.py` (EXT=1), then `source/make_static.py`, then `source/split_ru.py` (splits the full pages into one page per URL and writes the Russian pages under `ru/`; run it only on full, unsplit pages). For a small text change, edit both the English page and its `ru/` copy.
- `source/` holds the editable source (`src.html`), the build script and the screenshots.

Deploy: GitHub Pages, Netlify or Cloudflare Pages, with the publish directory set to the repository root.
