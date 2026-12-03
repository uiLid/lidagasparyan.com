"""Split the single-page build into real per-page HTML and generate /ru/ pages.

Run from the repository root on full (unsplit) built pages:
    python3 source/split_ru.py
Each <route>/index.html keeps only its own [data-route] section. Russian pages are
pre-translated with the site's RU dictionary and written to ru/<route>/index.html.
"""
import re, json, html, copy, datetime
from bs4 import BeautifulSoup, NavigableString, Comment

SITE = "https://lidagasparyan.com"
ROOT_HTML = open("index.html", encoding="utf-8").read()
ROUTES = re.findall(r'data-route="([^"]+)"', ROOT_HTML)
NOINDEX = {"case-groundline"}


def path_of(route, ru=False):
    p = "/" if route == "home" else f"/{route}/"
    return ("/ru" + p) if ru else p


def file_of(route, ru=False):
    base = "index.html" if route == "home" else f"{route}/index.html"
    return ("ru/" + base) if ru else base


# ---------- RU dictionary
i = ROOT_HTML.find("var RU = {")
RU, _ = json.JSONDecoder().raw_decode(ROOT_HTML[i + len("var RU = "):])
RU_JSON_SPAN = (i + len("var RU = "), i + len("var RU = ") + _)


def norm(t):
    return re.sub(r"\s+", " ", t).strip()


def tr(t):
    return RU.get(norm(t))


# ---------- facts gathered from the full page
full = BeautifulSoup(ROOT_HTML, "html.parser")
src_by_key = {im["data-src-key"]: im.get("src") for im in full.select("img[data-src-key]") if im.get("src")}
cover = {}
for a in full.select('a.card[href^="#"]'):
    im = a.find("img")
    if im and im.get("src"):
        cover.setdefault(a["href"][1:], im["src"])

# ---------- JS patches (applied to the raw HTML text of every page)
JS_PATCHES = [
    # language comes from the page, not from storage or the browser
    ("try { var sv = localStorage.getItem('lg-lang'); if (sv === 'ru' || sv === 'en') lang = sv; else if ((navigator.language || '').toLowerCase().indexOf('ru') === 0) lang = 'ru'; } catch (e) {}",
     "lang = document.documentElement.getAttribute('data-lang') === 'ru' ? 'ru' : 'en';"),
    # the RU/EN button opens the same page in the other language
    ("lang = lang === 'ru' ? 'en' : 'ru';\n    try { localStorage.setItem('lg-lang', lang); } catch (e) {}\n    apply();",
     "var p = location.pathname; location.href = (lang === 'ru' ? (p.replace(/^\\/ru(\\/|$)/, '/')) : ('/ru' + p)) + location.hash;"),
    # router: one page per file; old /#route links jump to the real page
    ("var routes = {}, pages = document.querySelectorAll('[data-route]');",
     "var ROUTES = " + json.dumps(ROUTES) + ", PFX = document.documentElement.getAttribute('data-lang') === 'ru' ? '/ru' : '';\n  var routes = {}, pages = document.querySelectorAll('[data-route]');"),
    ("var r = (location.hash || '').replace('#', '') || 'home';",
     "var r = (location.hash || '').replace('#', '') || pages[0].getAttribute('data-route');"),
    ("if (!routes[r]) r = 'home';",
     "if (!routes[r]) { if (ROUTES.indexOf(r) > -1) { location.replace(PFX + (r === 'home' ? '/' : '/' + r + '/')); return; } r = pages[0].getAttribute('data-route'); }"),
    # case pages: cover comes from data-cover, CTA buttons link to real pages
    ("var card = document.querySelector('a.card[href=\"#' + route + '\"] img');",
     "var card = (function () { var c = page.getAttribute('data-cover'); return c ? { getAttribute: function () { return c; } } : null; })();"),
    ("a1.href = '#book';", "a1.href = (document.documentElement.getAttribute('data-lang') === 'ru' ? '/ru' : '') + '/book/';"),
    ("a2.href = '#contact';", "a2.href = (document.documentElement.getAttribute('data-lang') === 'ru' ? '/ru' : '') + '/contact/';"),
]
DROP_SCRIPT = '<script>(function(){var r=document.documentElement.getAttribute("data-initial");if(r&&r!=="home"&&!location.hash)history.replaceState(null,"",location.pathname+"#"+r)})()</script>'

RU_TITLES = {
    "home": "Лида Гаспарян | Senior Product Designer (UI/UX), Армения — портфолио",
    "work": "Портфолио UI/UX и продуктового дизайна: кейсы | Лида Гаспарян",
    "shop": "Шаблоны Framer и книги для печати | Магазин Лиды Гаспарян",
    "merch": "Be You мерч и книги: значки, футболки, Vision Board 2027 | Лида Гаспарян",
    "about": "Обо мне: Лида Гаспарян, Senior Product Designer в Ереване",
    "contact": "Контакты: Лида Гаспарян, продуктовый дизайнер",
    "book": "Записаться на звонок с Лидой Гаспарян",
    "leadership": "Лидерство: команды на стартап-саммите и в кафе | Лида Гаспарян",
    "design-system": "Дизайн-система (атомарный дизайн, v1) | Лида Гаспарян",
}
RU_DESC = {
    "home": "Портфолио Лиды Гаспарян, Senior Product Designer (UI/UX) из Еревана: 9+ лет в дизайне SaaS, e-commerce и AI-продуктов, сайты, дизайн-системы и брендинг. Открыта к удалённой работе и фрилансу.",
    "work": "Кейсы по продуктовому, UI/UX, веб- и бренд-дизайну от Лиды Гаспарян: SaaS-дашборды, AI-инструменты, e-commerce, дизайн-системы и сайты.",
    "shop": "Шаблоны сайтов на Framer для SaaS, портфолио и кафе, а также армянские развивающие книги для детей для печати. Мгновенная загрузка через Gumroad.",
    "merch": "Мерч и книги Be You от дизайнера Лиды Гаспарян: значки, футболки, сумки, книга «My First Armenian Letters» на Amazon, Vision Board 2027 и книги головоломок.",
}


def trim(t, n=155):
    t = norm(t)
    if len(t) <= n:
        return t
    return t[:n].rsplit(" ", 1)[0].rstrip(",;:.") + "."


def rewrite_links(soup, ru):
    pfx = "/ru" if ru else ""
    for a in soup.find_all(href=True):
        h = a["href"]
        if h.startswith("#") and h[1:] in ROUTES:
            a["href"] = pfx + path_of(h[1:])
        elif ru:
            m = re.fullmatch(r"/([a-z0-9-]*)/?", h)
            if m and (m.group(1) == "" or m.group(1) in ROUTES):
                a["href"] = "/ru" + path_of(m.group(1) or "home")


SKIP_TAGS = {"script", "style", "pre"}
SKIP_IDS = {"book-result", "f-day", "f-time"}


def translate(soup):
    body = soup
    for s in list(body.find_all(string=True)):
        if isinstance(s, Comment):
            continue
        if any(p.name in SKIP_TAGS or (p.get("id") in SKIP_IDS) for p in s.parents if p.name):
            continue
        t = tr(s)
        if t:
            m = re.match(r"^(\s*)[\s\S]*?(\s*)$", str(s))
            s.replace_with(NavigableString(m.group(1) + t + m.group(2)))
    for e in body.find_all(True):
        for a in ("alt", "aria-label", "placeholder", "title"):
            if e.has_attr(a):
                t = tr(e[a])
                if t:
                    e[a] = t


def set_meta(head_html, route, ru):
    en_url, ru_url = SITE + path_of(route), SITE + path_of(route, True)
    url = ru_url if ru else en_url
    h = head_html
    alts = (f'<link rel="alternate" hreflang="en" href="{en_url}"><link rel="alternate" hreflang="ru" href="{ru_url}">'
            f'<link rel="alternate" hreflang="x-default" href="{en_url}">')
    h = re.sub(r'<link rel="alternate" hreflang="[^"]*" href="[^"]*">', "", h)
    h = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">' + alts, h, count=1)
    if route in NOINDEX:
        h = re.sub(r'<meta name="robots" content="[^"]*">', '<meta name="robots" content="noindex,follow">', h)
    if not ru:
        return h
    t = re.search(r"<title>([^<]*)</title>", h).group(1)
    d = re.search(r'<meta name="description" content="([^"]*)"', h).group(1)
    t_ru = RU_TITLES.get(route)
    if not t_ru:
        page = full.select_one(f'[data-route="{route}"]')
        h1 = page.find("h1") if page else None
        h1t = norm(h1.get_text(" ")) if h1 else route
        t_ru = f"{tr(h1t) or h1t} | Кейс Лиды Гаспарян, продуктового дизайнера"
    d_ru = RU_DESC.get(route) or tr(html.unescape(d))
    if not d_ru:
        page = full.select_one(f'[data-route="{route}"]')
        p = page.select_one(".lead") or page.find("p") if page else None
        d_ru = trim(tr(p.get_text(" ")) or html.unescape(d)) if p else html.unescape(d)
    e = lambda x: html.escape(x, quote=True)
    h = re.sub(r"<title>[^<]*</title>", f"<title>{e(t_ru)}</title>", h, count=1)
    for pat in [r'(<meta name="description" content=")[^"]*"', r'(<meta property="og:description" content=")[^"]*"', r'(<meta name="twitter:description" content=")[^"]*"']:
        h = re.sub(pat, lambda m: m.group(1) + e(d_ru) + '"', h, count=1)
    for pat in [r'(<meta property="og:title" content=")[^"]*"', r'(<meta name="twitter:title" content=")[^"]*"']:
        h = re.sub(pat, lambda m: m.group(1) + e(t_ru) + '"', h, count=1)
    h = re.sub(r'(<meta property="og:url" content=")[^"]*"', lambda m: m.group(1) + ru_url + '"', h, count=1)
    if 'property="og:locale"' not in h:
        h = h.replace('<meta property="og:type"', '<meta property="og:locale" content="ru_RU"><meta property="og:type"', 1)
    h = re.sub(r'("item": ?")' + re.escape(SITE) + r'/(?!ru/)', lambda m: m.group(1) + SITE + "/ru/", h)
    return h


def build(route, ru):
    src = open(file_of(route), encoding="utf-8").read()
    src = src.replace(DROP_SCRIPT, "")
    for a, b in JS_PATCHES:
        if a in src:
            src = src.replace(a, b)
    if not ru:  # English pages do not need the 2,000-line Russian dictionary
        i = src.find("var RU = {")
        if i > -1:
            _, n = json.JSONDecoder().raw_decode(src[i + len("var RU = "):])
            src = src[: i + len("var RU = ")] + "{}" + src[i + len("var RU = ") + n:]
    hi = src.find('<button class="skip"')
    assert hi > 0, route
    head, body = src[:hi], src[hi:]
    soup = BeautifulSoup(body, "html.parser")
    for sec in soup.select("[data-route]"):
        if sec["data-route"] != route:
            sec.decompose()
    page = soup.select_one(f'[data-route="{route}"]')
    page["class"] = list(dict.fromkeys((page.get("class") or []) + ["on"]))
    if route in cover:
        page["data-cover"] = cover[route]
    for im in soup.select("img[data-use]"):
        if not im.get("src") and src_by_key.get(im["data-use"]):
            im["src"] = src_by_key[im["data-use"]]
    rewrite_links(soup, ru)
    if ru:
        translate(soup)
    head = set_meta(head, route, ru)
    head = re.sub(r'<html lang="[^"]*"', f'<html lang="{"ru" if ru else "en"}" data-lang="{"ru" if ru else "en"}"', head, count=1)
    return head + soup.decode(formatter="minimal")


if __name__ == "__main__":
    import os
    out = {}
    for r in ROUTES:
        out[file_of(r)] = build(r, False)
        out[file_of(r, True)] = build(r, True)
    for f, s in out.items():
        os.makedirs(os.path.dirname(f) or ".", exist_ok=True)
        open(f, "w", encoding="utf-8").write(s)
    # sitemap with both languages
    today = datetime.date.today().isoformat()
    rows = []
    for r in ROUTES:
        if r in NOINDEX:
            continue
        en, ru = SITE + path_of(r), SITE + path_of(r, True)
        pr = "1.0" if r == "home" else "0.7"
        alt = f'<xhtml:link rel="alternate" hreflang="en" href="{en}"/><xhtml:link rel="alternate" hreflang="ru" href="{ru}"/>'
        rows.append(f"<url><loc>{en}</loc><lastmod>{today}</lastmod><priority>{pr}</priority>{alt}</url>")
        rows.append(f"<url><loc>{ru}</loc><lastmod>{today}</lastmod><priority>{pr}</priority>{alt}</url>")
    extra = [l for l in open("sitemap.xml").read().splitlines() if "<loc>" in l and not any(f"<loc>{SITE}{path_of(r)}</loc>" in l for r in ROUTES)]
    open("sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
                                    + "\n".join(rows + extra) + "\n</urlset>\n")
    print("pages:", len(out), "sitemap urls:", len(rows) + len(extra))
