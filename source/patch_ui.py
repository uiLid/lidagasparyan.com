"""Header fit fix + new CTA banner for every built page (EN and RU). Idempotent.
Run from the repository root: python3 source/patch_ui.py
"""
import glob, re

CSS = r"""<style id="ui-v2">
.site-header.wide>.wrap{max-width:min(1400px,calc(100vw - 32px))!important}
.site-header.two-row .wrap{display:grid!important;grid-template-columns:minmax(0,1fr) auto;row-gap:6px;flex-wrap:wrap}
.site-header.two-row .site-nav{grid-column:1/-1;grid-row:2;justify-self:start;max-width:100%;overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none}
.site-header.two-row .site-nav::-webkit-scrollbar{display:none}
.site-header.two-row .site-nav a:not(.btn){white-space:nowrap;flex:none}
.cta2{position:relative;isolation:isolate;overflow:hidden;margin-top:clamp(56px,8vw,96px);border-radius:calc(var(--r) * 2);color:#fff;
 background:radial-gradient(120% 140% at 100% 0%,#5DBA4B 0%,#35822A 42%,#173F12 100%)}
.cta2::before{content:"";position:absolute;inset:0;z-index:-1;background-image:radial-gradient(rgba(255,255,255,.16) 1px,transparent 1.6px);background-size:18px 18px;
 -webkit-mask-image:linear-gradient(110deg,transparent 30%,#000 75%);mask-image:linear-gradient(110deg,transparent 30%,#000 75%)}
.cta2-in{position:relative;padding:clamp(28px,5vw,64px);display:grid;gap:18px;max-width:780px}
.cta2-pill{display:inline-flex;align-items:center;gap:10px;width:fit-content;padding:7px 14px 7px 10px;border-radius:999px;background:rgba(255,255,255,.12);
 border:1px solid rgba(255,255,255,.22);font:600 .78rem/1 var(--mono,ui-monospace,monospace);letter-spacing:.08em;text-transform:uppercase}
.cta2-pill i{width:9px;height:9px;border-radius:50%;background:#C9F7B9;box-shadow:0 0 0 0 rgba(201,247,185,.7);animation:cta2-pulse 2s infinite}
.cta2 h2{font:700 clamp(2rem,4.6vw,3.6rem)/1.02 var(--display);letter-spacing:-.03em;max-width:17ch;color:#fff}
.cta2 h2 em{font-style:normal;color:#C9F7B9}
.cta2-in>p{font-size:clamp(1rem,1.4vw,1.15rem);line-height:1.55;color:rgba(255,255,255,.82);max-width:56ch}
.cta2-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}
.cta2-btn{display:inline-flex;align-items:center;gap:10px;padding:13px 20px;border-radius:999px;text-decoration:none;font-weight:600;color:#fff;
 border:1.5px solid rgba(255,255,255,.5);transition:background .25s,color .25s,transform .25s,border-color .25s}
.cta2-btn:hover{border-color:#fff;background:rgba(255,255,255,.1);transform:translateY(-2px)}
.cta2-btn.main{background:#fff;color:#1E5517;border-color:#fff}
.cta2-btn.main:hover{background:#C9F7B9;border-color:#C9F7B9;color:#173F12}
.cta2-btn.main svg{transition:transform .25s}.cta2-btn.main:hover svg{transform:translateX(4px)}
.cta2-note{font:500 .8rem/1.4 var(--mono,ui-monospace,monospace)!important;letter-spacing:.04em;color:rgba(255,255,255,.62)!important}
.cta2-star{position:absolute;z-index:-1;right:clamp(-120px,-6vw,-40px);top:50%;width:clamp(260px,34vw,460px);height:auto;color:#C9F7B9;opacity:.22;
 transform:translateY(-58%);animation:cta2-spin 48s linear infinite;pointer-events:none}
.cta2:hover .cta2-star{opacity:.32}
.cta2-marquee{border-top:1px solid rgba(255,255,255,.16);overflow:hidden;padding:14px 0;
 -webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
.cta2-marquee>div{display:flex;width:max-content;animation:cta2-run 38s linear infinite}
.cta2-marquee span{display:inline-flex;align-items:center;gap:22px;padding-right:22px;font:600 clamp(.95rem,1.4vw,1.1rem)/1 var(--display);white-space:nowrap;color:rgba(255,255,255,.9)}
.cta2-marquee span b{color:#C9F7B9;font-weight:700}
@keyframes cta2-pulse{0%{box-shadow:0 0 0 0 rgba(201,247,185,.7)}70%{box-shadow:0 0 0 10px rgba(201,247,185,0)}100%{box-shadow:0 0 0 0 rgba(201,247,185,0)}}
@keyframes cta2-spin{to{transform:translateY(-58%) rotate(360deg)}}
@keyframes cta2-run{to{transform:translateX(-50%)}}
@media (max-width:640px){.cta2-pill{font-size:.66rem;letter-spacing:.03em}.cta2-star{right:-90px;top:auto;bottom:40px;transform:none;opacity:.14;animation:none}.cta2-btn{flex:1 1 auto;justify-content:center}}
@media (prefers-reduced-motion:reduce){.cta2-pill i,.cta2-star,.cta2-marquee>div{animation:none}}
</style>"""

JS = r"""<script id="ui-v2-js">(function(){var h=document.querySelector('.site-header');if(!h)return;var w=h.querySelector('.wrap'),n=h.querySelector('.site-nav'),a=h.querySelector('.header-actions');
function over_(){var vw=document.documentElement.clientWidth,o=w.scrollWidth>w.clientWidth+1||(n&&n.scrollWidth>n.clientWidth+1);if(a){var r=a.getBoundingClientRect();if(r.right>vw-2||r.right>w.getBoundingClientRect().right+1)o=true;}return o;}
function fit(){h.classList.remove('two-row','wide');if(!over_())return;h.classList.add('wide');if(!over_())return;h.classList.remove('wide');if(document.documentElement.clientWidth>760)h.classList.add('two-row');}
fit();addEventListener('resize',fit);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);setTimeout(fit,300);})();</script>"""

STAR = ('<svg class="cta2-star" viewBox="0 0 100 100" aria-hidden="true"><g fill="currentColor">'
        + "".join(f'<rect x="44" y="4" width="12" height="92" rx="6" transform="rotate({a} 50 50)"/>' for a in (0, 60, 120))
        + "</g></svg>")
ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'

TXT = {
    "en": dict(pill="Available for work · Remote, worldwide",
               h_home='Let’s build something <em>people love to use.</em>',
               p="Open to full-time remote or in-house roles and to freelance projects: product design, UI/UX, design systems, websites and branding.",
               book="Book a call", cv="CV", note="Yerevan · UTC+4 · English, Russian, Armenian",
               words=["Product design", "UI/UX", "Design systems", "Dashboards", "Framer websites", "Branding", "Onboarding", "Prototypes"],
               pfx=""),
    "ru": dict(pill="Открыта к работе · удалённо, по всему миру",
               h_home='Давайте сделаем продукт, <em>которым приятно пользоваться.</em>',
               p="Рассматриваю полную занятость удалённо или в офисе и фриланс-проекты: продуктовый дизайн, UI/UX, дизайн-системы, сайты и брендинг.",
               book="Записаться на звонок", cv="Резюме", note="Ереван · UTC+4 · английский, русский, армянский",
               words=["Продуктовый дизайн", "UI/UX", "Дизайн-системы", "Дашборды", "Сайты на Framer", "Брендинг", "Онбординг", "Прототипы"],
               pfx="/ru"),
}


def banner(lang, heading):
    t = TXT[lang]
    run = "".join(f"<span>{w}<b>✱</b></span>" for w in t["words"])
    return (f'<section class="cta2" aria-labelledby="cta2-h">{STAR}<div class="cta2-in">'
            f'<span class="cta2-pill"><i aria-hidden="true"></i>{t["pill"]}</span>'
            f'<h2 id="cta2-h">{heading}</h2><p>{t["p"]}</p>'
            f'<div class="cta2-actions"><a class="cta2-btn main" href="{t["pfx"]}/book/">{t["book"]}{ARROW}</a>'
            f'<a class="cta2-btn" href="https://www.linkedin.com/in/lidagasparyan" target="_blank" rel="noopener">LinkedIn</a>'
            f'<a class="cta2-btn" href="/cv/">{t["cv"]}</a></div>'
            f'<p class="cta2-note">{t["note"]}</p></div>'
            f'<div class="cta2-marquee" aria-hidden="true"><div>{run}{run}</div></div></section>')


n = 0
for f in glob.glob("**/index.html", recursive=True):
    s = open(f, encoding="utf-8").read()
    if 'class="site-header"' not in s:
        continue
    ru = f.startswith("ru/")
    lang = "ru" if ru else "en"
    o = s
    if 'id="ui-v2"' not in s:
        s = s.replace('<button class="skip"', CSS + '<button class="skip"', 1)
    if 'id="ui-v2-js"' not in s:
        s = s.replace("</header>", "</header>" + JS, 1)
    # CTA banner
    def repl(m):
        h2 = m.group(1).strip()
        is_home = "Open to full-time" in h2 or "Открыта к предложениям" in h2
        return banner(lang, TXT[lang]["h_home"] if is_home else h2)
    s = re.sub(r'<div class="cta">\s*<h2>(.*?)</h2>\s*<a class="btn" href="[^"]*">[^<]*</a>\s*</div>', repl, s, flags=re.S)
    if ru:
        # language button shows the target language in the static HTML too
        s = s.replace('<button aria-label="Switch language to Russian" class="icon-btn lang-btn" id="lang" title="Русский" type="button">RU</button>',
                      '<button aria-label="Switch language to English" class="icon-btn lang-btn" id="lang" title="English" type="button">EN</button>')
        # shorter header button so the Russian header fits
        s = s.replace('<a class="btn primary small" data-nav="book" href="/ru/book/">Записаться на звонок</a>',
                      '<a class="btn primary small" data-nav="book" href="/ru/book/">Созвониться</a>')
    if s != o:
        open(f, "w", encoding="utf-8").write(s)
        n += 1
print("patched", n, "pages")
