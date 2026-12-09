"""Ready-made designs for the pictures and videos agents make.

An agent gives the words and picks a layout for each slide or scene; this module turns that
into the web page the renderer photographs or films. The layouts carry the design: large type
that is sized to fill its slide, the brand's colours, typefaces and logo, an icon, a progress
bar, and for videos the timing, the safe area and the motion. Nothing here talks to the
network or the database: `brand` is handed in, and what comes back is one self-contained page.
"""
import html as _html
import json
import re


class DesignError(ValueError):
    """Something in the slides or scenes an agent can fix; the message says what."""


STYLES = ("glow", "bold", "paper")
SLIDE_KINDS = ("cover", "point", "list", "steps", "number", "compare", "quote", "cta")
SCENE_KINDS = ("hook", "statement", "list", "number", "chat", "cta")

# Simple line icons, drawn on a 24 by 24 grid.
ICONS = {
    "shield": '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.800-1-8-4.500-8-9V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
    "lock": '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    "key": '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3M14 9l2 2"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "phone": '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18h2"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7l8.500 6 8.500-6"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    "chart": '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    "check": '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',
    "users": '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c.5-3.500 3-5.500 6.500-5.500s6 2 6.500 5.500"/><circle cx="17" cy="9" r="2.500"/><path d="M17.500 14.500c2.300.3 3.700 1.800 4 4.500"/>',
    "bolt": '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    "dollar": '<circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1.200-1.600-1.800-3-1.800-1.700 0-3 .9-3 2.300 0 3.200 6 1.500 6 4.700 0 1.400-1.300 2.300-3 2.300-1.500 0-2.700-.7-3.200-2M12 5.500v13"/>',
    "calendar": '<rect x="3.500" y="5" width="17" height="15" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
    "cloud": '<path d="M7 18a4 4 0 0 1-.5-8A5.500 5.500 0 0 1 17 9.500 4.300 4.300 0 0 1 17 18z"/>',
    "server": '<rect x="3" y="4" width="18" height="7" rx="1.500"/><rect x="3" y="13" width="18" height="7" rx="1.500"/><path d="M7 7.500h.01M7 16.500h.01"/>',
    "eye": '<path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "star": '<path d="M12 3l2.700 5.600 6.100.8-4.500 4.200 1.100 6-5.400-3-5.400 3 1.100-6L3.200 9.400l6.100-.8z"/>',
    "alert": '<path d="M12 3l9.500 17h-19z"/><path d="M12 10v4M12 17h.01"/>',
    "rocket": '<path d="M12 15l-3-3c1-5 4-8 9-9 0 5-3 8-6 12z"/><path d="M9 12l-4 1 2 2M12 15l-1 4-2-2"/><circle cx="15" cy="9" r="1.300"/>',
    "heart": '<path d="M12 20s-7.500-4.500-7.500-10A4.300 4.300 0 0 1 12 7.500 4.300 4.300 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10z"/>',
    "tools": '<path d="M14.500 6.500a4 4 0 0 0-5.300 5.300L3 18l3 3 6.200-6.200a4 4 0 0 0 5.300-5.300l-2.500 2.500-2.500-.5-.5-2.500z"/>',
    "wifi": '<path d="M2.500 9a14 14 0 0 1 19 0M5.500 12.500a9.500 9.500 0 0 1 13 0M8.500 16a5 5 0 0 1 7 0"/><path d="M12 19.500h.01"/>',
    "megaphone": '<path d="M4 10v4h3l8 4V6l-8 4z"/><path d="M18 9.500a3.500 3.500 0 0 1 0 5M7 14l1 5h2.500"/>',
    "lightbulb": '<path d="M9 17h6M10 20h4"/><path d="M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.9.400-1.600 1-2.100A6 6 0 0 0 12 3z"/>',
}

_DEFAULT = {"background": "#0b1020", "text": "#f4f6fb", "accent": "#4cc9f0", "second_accent": "#ffb703"}
_FALLBACK = "Inter, 'Open Sans', Roboto, 'Liberation Sans', Arial, sans-serif"
_HEX = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


def _colour(v, fallback):
    v = str(v or "").strip()
    return v if _HEX.match(v) else fallback


def _font(v):
    v = re.sub(r"[^A-Za-z0-9 ,'-]", "", str(v or "")).strip()
    return ("'%s', " % v.replace("'", "") if v else "") + _FALLBACK


def _txt(v, limit, what):
    """Plain text from an agent, checked for length so a slide stays readable."""
    s = re.sub(r"\s+", " ", str(v or "")).strip()
    if len(s) > limit:
        raise DesignError("%s is %d characters; keep it to %d or fewer. Fewer words read better on a slide." % (what, len(s), limit))
    return s


def _rich(s):
    """Escape, then turn *words* into the highlighted span."""
    return re.sub(r"\*([^*\n]{1,80})\*", r'<span class="hl">\1</span>', _html.escape(s, quote=False))


def _icon(name):
    name = str(name or "").strip().lower()
    if not name:
        return ""
    if name not in ICONS:
        raise DesignError("icon \"%s\" is not one of: %s." % (name, ", ".join(sorted(ICONS))))
    return ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" '
            'stroke-linejoin="round">%s</svg>' % ICONS[name])


_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.500 12.500l5 5L20 7"/></svg>'
_CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'


def _items(v, what, most=5, limit=64):
    if isinstance(v, str):
        v = [x for x in re.split(r"\s*[\n;]\s*", v) if x]
    if not isinstance(v, list) or not v:
        raise DesignError("%s needs a list of 2 to %d short lines." % (what, most))
    if len(v) > most:
        raise DesignError("%s has %d lines; use %d or fewer, or split it across two." % (what, len(v), most))
    return [_txt(x, limit, "A line in %s" % what) for x in v if str(x).strip()]


def _as_list(v, what):
    if isinstance(v, str):
        try:
            v = json.loads(v)
        except ValueError:
            raise DesignError("%s must be a list of objects." % what)
    if not isinstance(v, list) or not all(isinstance(x, dict) for x in v):
        raise DesignError("%s must be a list of objects." % what)
    return v


def _vars(brand, style):
    b = _colour(brand.get("background"), _DEFAULT["background"])
    t = _colour(brand.get("text"), _DEFAULT["text"])
    a = _colour(brand.get("accent"), _DEFAULT["accent"])
    a2 = _colour(brand.get("second_accent"), _DEFAULT["second_accent"] if not brand.get("accent") else a)
    if style == "paper":      # a light page: the brand's dark colour becomes the ink
        return ("--b:#f5f6fa;--t:%s;--a:color-mix(in srgb,%s 72%%,#000);--a2:color-mix(in srgb,%s 80%%,#000);--raw:%s;" % (b, a, a2, a))
    return "--b:%s;--t:%s;--a:%s;--a2:%s;--raw:%s;" % (b, t, a, a2, a)


_BASE_CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html{font-size:1vw}
body{background:var(--b);color:var(--t);font-family:%(body)s;-webkit-font-smoothing:antialiased}
:root{%(vars)s--panel:color-mix(in srgb,var(--t) 7%%,var(--b));--line:color-mix(in srgb,var(--t) 18%%,var(--b));
 --mut:color-mix(in srgb,var(--t) 62%%,var(--b));--soft:color-mix(in srgb,var(--t) 84%%,var(--b))}
h1,h2,.num,.hd{font-family:%(head)s}
.hl{color:var(--a)}
.glow{position:absolute;inset:0;background:radial-gradient(90rem 70rem at 88%% 4%%,color-mix(in srgb,var(--a) 34%%,transparent),transparent 62%%),
 radial-gradient(80rem 60rem at 0%% 100%%,color-mix(in srgb,var(--a2) 16%%,transparent),transparent 60%%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(color-mix(in srgb,var(--t) 5%%,transparent) 1px,transparent 1px),
 linear-gradient(90deg,color-mix(in srgb,var(--t) 5%%,transparent) 1px,transparent 1px);background-size:9rem 9rem}
.eyebrow{font-weight:700;font-size:calc(2.800rem*var(--k));letter-spacing:.18em;text-transform:uppercase;color:var(--a)}
h1{font-weight:800;line-height:1.04;letter-spacing:-.015em;font-size:calc(10.500rem*var(--k));overflow-wrap:break-word}
h2{font-weight:800;line-height:1.06;letter-spacing:-.01em;font-size:calc(8.200rem*var(--k));overflow-wrap:break-word}
.lead{font-size:calc(4.300rem*var(--k));line-height:1.36;color:var(--soft)}
.ico{width:calc(14rem*var(--k));height:calc(14rem*var(--k));border-radius:calc(3.400rem*var(--k));display:grid;place-items:center;color:var(--a);
 background:color-mix(in srgb,var(--a) 14%%,transparent);border:1px solid color-mix(in srgb,var(--a) 50%%,transparent)}
.ico svg{width:56%%;height:56%%}
.rows{display:flex;flex-direction:column;gap:calc(1.800rem*var(--k))}
.row{display:flex;align-items:center;gap:calc(2.600rem*var(--k));background:var(--panel);border:1px solid var(--line);border-radius:2.400rem;
 padding:calc(2.300rem*var(--k)) calc(3rem*var(--k));font-size:calc(4rem*var(--k));font-weight:600;line-height:1.24}
.row .mk{flex:none;width:calc(6rem*var(--k));height:calc(6rem*var(--k));border-radius:50%%;display:grid;place-items:center;
 background:color-mix(in srgb,var(--a) 16%%,transparent);color:var(--a);font-weight:800;font-size:calc(3.300rem*var(--k))}
.row .mk svg{width:58%%;height:58%%}
.num{font-weight:800;font-size:calc(27rem*var(--k));line-height:.92;color:var(--a);letter-spacing:-.03em}
.src{font-size:2.300rem;color:var(--mut)}
.cmp{display:flex;flex-direction:column;gap:calc(2.200rem*var(--k))}
.side{border-radius:2.600rem;padding:calc(2.800rem*var(--k)) calc(3.200rem*var(--k));border:1px solid var(--line);background:var(--panel)}
.side.win{border-color:var(--a);background:color-mix(in srgb,var(--a) 10%%,var(--b))}
.side b{display:block;font-size:calc(3rem*var(--k));letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin-bottom:calc(1.400rem*var(--k))}
.side.win b{color:var(--a)}
.side div{display:flex;align-items:center;gap:1.800rem;font-size:calc(3.700rem*var(--k));font-weight:600;line-height:1.3;margin-top:calc(.9rem*var(--k))}
.side div svg{flex:none;width:calc(3.400rem*var(--k));height:calc(3.400rem*var(--k));color:var(--mut)}
.side.win div svg{color:var(--a)}
.qm{font-family:Georgia,'DejaVu Serif',serif;font-size:calc(26rem*var(--k));line-height:.6;color:var(--a);height:calc(10rem*var(--k))}
.qt{font-size:calc(6rem*var(--k));line-height:1.22;font-weight:700}
.by{font-size:calc(3.400rem*var(--k));color:var(--mut);font-weight:600}
.btn{align-self:flex-start;background:var(--a);color:var(--b);font-weight:800;font-size:calc(4.500rem*var(--k));
 padding:calc(2.300rem*var(--k)) calc(5.200rem*var(--k));border-radius:1.800rem}
.site{font-size:calc(3.800rem*var(--k));font-weight:600;color:var(--soft)}
"""

_FIT_JS = """
function fit(){document.querySelectorAll('[data-fit]').forEach(function(box){
  var inner=box.firstElementChild,host=box.closest('[data-k]')||box,k=parseFloat(box.getAttribute('data-fit'))||1.150;
  for(var i=0;i<24;i++){host.style.setProperty('--k',k.toFixed(3));
    if(inner.offsetHeight<=box.clientHeight&&inner.scrollWidth<=box.clientWidth+1)break;k-=0.04;if(k<0.5)break}})}
fit();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);
"""


# ---------------------------------------------------------------- carousels and single pictures

_SLIDE_CSS = """
.slide{position:relative;width:100vw;height:100vh;overflow:hidden;display:flex;flex-direction:column;padding:6rem 7.500rem 5.500rem;background:var(--b);color:var(--t);--k:1}
.slide>header,.slide>main,.slide>footer{position:relative}
header{display:flex;align-items:center;height:7rem;flex:none}
header img{height:8.600rem;max-width:40rem;object-fit:contain;object-position:left}
.plate{background:%(dark)s;border-radius:2.600rem;padding:calc(2rem*var(--k)) calc(4rem*var(--k));display:inline-flex}
header b{font-weight:800;font-size:3.700rem}
header span{margin-left:auto;font-size:2.900rem;color:var(--mut);font-weight:700}
main{flex:1;min-height:0;display:flex;align-items:center;margin:2.500rem 0}
main>.in{width:100%%;display:flex;flex-direction:column;gap:calc(3rem*var(--k))}
footer{display:flex;align-items:center;gap:3rem;height:5rem;flex:none}
.bar{flex:1;height:.7rem;border-radius:1rem;background:var(--line)}
.bar i{display:block;height:100%%;border-radius:1rem;background:linear-gradient(90deg,var(--a),var(--a2))}
.sw{font-weight:800;font-size:3rem;color:var(--a);display:flex;align-items:center;gap:1rem}
.sw svg{width:4rem;height:4rem}
.k-cta main>.in{align-items:center;text-align:center}.k-cta .btn{align-self:center}
.k-cta .logo{height:calc(20rem*var(--k));max-width:70rem;object-fit:contain}
.k-cta .plate .logo{height:calc(15rem*var(--k))}
.k-number main>.in{gap:calc(1.800rem*var(--k))}
/* bold: the first and last slides are a block of the accent colour */
.inv{--t:%(dark)s;--mut:color-mix(in srgb,%(dark)s 70%%,var(--raw));--soft:color-mix(in srgb,%(dark)s 88%%,var(--raw));--line:color-mix(in srgb,%(dark)s 28%%,var(--raw));
 --panel:color-mix(in srgb,%(dark)s 9%%,var(--raw));background:linear-gradient(140deg,var(--raw),color-mix(in srgb,var(--raw) 62%%,var(--a2)))}
.inv .glow,.inv .grid{display:none}
.inv .eyebrow,.inv .sw{color:%(dark)s}
.inv .hl{background:%(dark)s;color:var(--raw);padding:0 .14em;border-radius:.12em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.inv .btn{background:%(dark)s;color:var(--raw)}
.inv .bar i{background:%(dark)s}
.inv .ico{color:%(dark)s;background:color-mix(in srgb,%(dark)s 12%%,transparent);border-color:color-mix(in srgb,%(dark)s 45%%,transparent)}
"""

_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M13 5l7 7-7 7"/></svg>'


def _slide_body(s, i, brand):
    kind = str(s.get("kind") or "").strip().lower()
    where = "Slide %d" % (i + 1)
    if kind not in SLIDE_KINDS:
        raise DesignError("%s: kind must be one of %s." % (where, ", ".join(SLIDE_KINDS)))
    eyebrow = _txt(s.get("eyebrow"), 34, "%s eyebrow" % where)
    title = _txt(s.get("title"), 70 if kind in ("cover", "cta") else 60, "%s title" % where)
    text = _txt(s.get("text"), 150, "%s text" % where)
    icon = _icon(s.get("icon"))
    out = []
    if icon and kind in ("cover", "point", "list", "steps", "number"):
        out.append('<div class="ico">%s</div>' % icon)
    if eyebrow:
        out.append('<div class="eyebrow">%s</div>' % _html.escape(eyebrow))
    if kind in ("cover", "point"):
        if not title:
            raise DesignError("%s needs a title." % where)
        out.append("<h1>%s</h1>" % _rich(title) if kind == "cover" else "<h2>%s</h2>" % _rich(title))
        if text:
            out.append('<p class="lead">%s</p>' % _rich(text))
    elif kind in ("list", "steps"):
        if title:
            out.append("<h2>%s</h2>" % _rich(title))
        rows = _items(s.get("points") or s.get("steps") or s.get("items"), "%s points" % where)
        out.append('<div class="rows">%s</div>' % "".join(
            '<div class="row"><span class="mk">%s</span><span>%s</span></div>' % (str(n + 1) if kind == "steps" else _CHECK, _rich(r))
            for n, r in enumerate(rows)))
    elif kind == "number":
        number = _txt(s.get("number"), 9, "%s number" % where)
        source = _txt(s.get("source"), 90, "%s source" % where)
        if not number or not (title or text):
            raise DesignError("%s needs a number and a title saying what it counts." % where)
        if not source:
            raise DesignError("%s shows a figure, so it needs a source (who measured it, and the year), or \"our own records\" when the "
                              "business's own data says so. With no source, use a point slide and leave the figure out." % where)
        out.append('<div class="num">%s</div>' % _html.escape(number))
        if title:
            out.append("<h2>%s</h2>" % _rich(title))
        if text:
            out.append('<p class="lead">%s</p>' % _rich(text))
        out.append('<div class="src">Source: %s</div>' % _html.escape(source))
    elif kind == "compare":
        if title:
            out.append("<h2>%s</h2>" % _rich(title))
        sides = []
        for key, cls, mark in (("left", "side", _CROSS), ("right", "side win", _CHECK)):
            d = s.get(key) if isinstance(s.get(key), dict) else None
            if not d:
                raise DesignError("%s needs left and right, each with a title and 1 to 3 points. Left is the old way, right the better way." % where)
            pts = _items(d.get("points"), "%s %s points" % (where, key), most=3, limit=52)
            sides.append('<div class="%s"><b>%s</b>%s</div>' % (cls, _html.escape(_txt(d.get("title"), 28, "%s %s title" % (where, key))),
                                                                  "".join("<div>%s<span>%s</span></div>" % (mark, _rich(p)) for p in pts)))
        out.append('<div class="cmp">%s</div>' % "".join(sides))
    elif kind == "quote":
        quote = _txt(s.get("quote") or title, 170, "%s quote" % where)
        by = _txt(s.get("by"), 60, "%s by" % where)
        if not quote or not by:
            raise DesignError("%s needs the quote and who said it (by). Only quote words a real person said or wrote." % where)
        out.append('<div class="qm">&ldquo;</div><div class="qt">%s</div><div class="by">%s</div>' % (_rich(quote), _html.escape(by)))
    else:   # cta
        if not title:
            raise DesignError("%s needs a title that says what to do next." % where)
        logo = brand.get("logo")
        if logo:      # on a light or coloured slide the logo sits on a dark plate so it stays readable
            out.insert(0, ('<div class="plate"><img class="logo" src="%s"></div>' if s.get("_plate") else '<img class="logo" src="%s">') % logo)
        out.append("<h1>%s</h1>" % _rich(title))
        if text:
            out.append('<p class="lead">%s</p>' % _rich(text))
        button = _txt(s.get("button"), 28, "%s button" % where)
        if button:
            out.append('<div class="btn">%s</div>' % _html.escape(button))
        site = _txt(s.get("website") or brand.get("website"), 60, "%s website" % where)
        if site:
            out.append('<div class="site">%s</div>' % _html.escape(site))
    return kind, "".join(out)


def carousel(slides, brand, style="glow"):
    """The page for a set of slides. Each becomes one picture."""
    slides = _as_list(slides, "slides")
    style = str(style or "glow").strip().lower()
    if style not in STYLES:
        raise DesignError("style must be one of %s." % ", ".join(STYLES))
    n = len(slides)
    if not 1 <= n <= 10:
        raise DesignError("Give 1 to 10 slides.")
    if n >= 3:
        if str(slides[0].get("kind")).lower() != "cover":
            raise DesignError("A carousel opens with a cover slide: the claim or question that earns the swipe.")
        if str(slides[-1].get("kind")).lower() != "cta":
            raise DesignError("A carousel ends with a cta slide: what to do next.")
    name = _html.escape(_txt(brand.get("name"), 80, "The business name"))
    logo = brand.get("logo") or ""
    head = ('<img src="%s">' % logo) if logo else ("<b class=\"hd\">%s</b>" % name)
    dark = _colour(brand.get("background"), _DEFAULT["background"])
    parts = []
    for i, s in enumerate(slides):
        inv = style == "bold" and str(s.get("kind")).lower() in ("cover", "cta")
        light = inv or style == "paper"
        kind, body = _slide_body(dict(s, _plate=light), i, brand)
        count = "<span>%d / %d</span>" % (i + 1, n) if n > 1 else ""
        foot = ""
        if n > 1:
            foot = ('<footer><div class="bar"><i style="width:%.1f%%"></i></div>%s</footer>'
                    % ((i + 1) * 100.0 / n, '<div class="sw">Swipe %s</div>' % _ARROW if i < n - 1 else ""))
        mark = ("<b class=\"hd\">%s</b>" % name) if light else head
        top = "<header>%s%s</header>" % ("" if kind == "cta" and logo else mark, count)
        parts.append('<section class="slide k-%s%s" data-k><div class="glow"></div><div class="grid"></div>%s'
                     '<main data-fit="%s"><div class="in">%s</div></main>%s</section>'
                     % (kind, " inv" if inv else "", top, "1.300" if kind in ("cover", "cta") else "1.180", body, foot))
    css = (_BASE_CSS % {"vars": _vars(brand, style), "head": _font(brand.get("heading_font")), "body": _font(brand.get("body_font"))}
           + _SLIDE_CSS % {"dark": dark})
    return ("<!doctype html><html><head><meta charset=\"utf-8\"><style>%s</style></head><body>%s<script>%s</script></body></html>"
            % (css, "".join(parts), _FIT_JS))


# ---------------------------------------------------------------------------------------- reels

_REEL_CSS = """
body{width:100vw;height:100vh;overflow:hidden}
.glow{animation:drift 40s linear both}
@keyframes drift{to{transform:scale(1.250) translate(-4rem,3rem)}}
.scene{position:absolute;left:6.500vw;right:6.500vw;top:12vh;bottom:20vh;opacity:0;--k:1;display:flex;align-items:center;
 animation:show var(--len) linear var(--at) both}
.scene.first{opacity:1;animation:hide .35s linear calc(var(--len) - .35s) both}
.scene.last{animation:in .45s ease var(--at) both}
@keyframes show{0%%{opacity:0}7%%{opacity:1}93%%{opacity:1}100%%{opacity:0}}
@keyframes in{from{opacity:0}to{opacity:1}}
@keyframes hide{to{opacity:0}}
.scene>.box{width:100%%;height:100%%;display:flex;align-items:center}
.scene>.box>.in{width:100%%;display:flex;flex-direction:column;gap:calc(3.400rem*var(--k))}
.rise{animation:rise .6s cubic-bezier(.2,.8,.2,1) calc(var(--at) + var(--d,0s)) both}
.scene.first .rise{animation:none}
@keyframes rise{from{opacity:0;transform:translateY(5rem)}to{opacity:1;transform:none}}
.pop{animation:pop .5s cubic-bezier(.2,1.400,.4,1) calc(var(--at) + var(--d,0s)) both}
@keyframes pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
h1{font-size:calc(12.500rem*var(--k))}h2{font-size:calc(10.500rem*var(--k))}
.lead{font-size:calc(5.200rem*var(--k))}
.eyebrow{font-size:calc(3.400rem*var(--k))}
.row{font-size:calc(4.800rem*var(--k))}
.num{font-size:calc(34rem*var(--k))}
.s-cta .in{align-items:center;text-align:center}.s-cta .btn{align-self:center;animation:pulse 1.400s ease-in-out calc(var(--at) + 1s) infinite alternate both}
@keyframes pulse{from{box-shadow:0 0 0 transparent}to{box-shadow:0 0 9rem color-mix(in srgb,var(--a) 70%%,transparent)}}
.s-cta .logo{height:calc(26rem*var(--k));max-width:76rem;object-fit:contain}
.btn{font-size:calc(5.400rem*var(--k))}.site{font-size:calc(4.600rem*var(--k))}
/* chat: a phone with a conversation typed out in real time */
.s-chat>.box{flex-direction:column;align-items:stretch;gap:3rem}
.s-chat .cap{flex:none;text-align:center}.s-chat .cap h2{font-size:8.400rem}
.phone{position:relative;flex:1;min-height:0;margin:0 0 -22vh;border-radius:9rem 9rem 0 0;background:#0b0f17;border:.4rem solid #2b3550;border-bottom:0;
 box-shadow:0 6rem 14rem rgba(0,0,0,.6);overflow:hidden;color:#eef2f9;display:flex;flex-direction:column}
.phone .who{flex:none;display:flex;align-items:center;gap:2.400rem;padding:5rem 4.500rem 2.600rem;border-bottom:1px solid #1d2740}
.phone .av{width:9.500rem;height:9.500rem;border-radius:50%%;background:color-mix(in srgb,var(--raw) 18%%,#0b0f17);border:1px solid var(--raw);color:var(--raw);
 display:grid;place-items:center;font-weight:800;font-size:4.400rem}
.phone .nm{font-weight:700;font-size:4.200rem}.phone .st{font-size:2.900rem;color:#8fa0bd;display:flex;align-items:center;gap:1.200rem}
.phone .st i{width:1.500rem;height:1.500rem;border-radius:50%%;background:#4ade80}
.view{position:relative;flex:1;min-height:0;overflow:hidden}
.thread{position:absolute;left:0;right:0;top:0;padding:2.600rem 3.600rem 0;display:flex;flex-direction:column;gap:2.200rem}
.m{max-width:86%%;padding:2.300rem 3.200rem;border-radius:4rem;font-size:4.700rem;line-height:1.32;opacity:0;animation:msg .3s cubic-bezier(.2,1.300,.4,1) calc(var(--at) + var(--d)) both}
@keyframes msg{from{opacity:0;transform:translateY(3rem) scale(.94)}to{opacity:1;transform:none}}
.me{align-self:flex-end;background:var(--raw);color:#04121c;font-weight:600;border-bottom-right-radius:1.200rem;transform-origin:100%% 100%%}
.it{align-self:flex-start;background:#1a2338;border:1px solid #27324d;border-bottom-left-radius:1.200rem;transform-origin:0 100%%}
.it .hl{color:var(--raw);font-weight:700}.me .hl{color:inherit}
.dots{align-self:flex-start;height:0;position:relative}
.dots div{position:absolute;left:0;top:0;display:flex;gap:1.200rem;padding:3rem 3.400rem;border-radius:4rem;border-bottom-left-radius:1.200rem;background:#1a2338;border:1px solid #27324d;
 opacity:0;animation:dshow var(--dl) linear calc(var(--at) + var(--d)) both}
@keyframes dshow{0%%,100%%{opacity:0}12%%,88%%{opacity:1}}
.dots i{width:1.800rem;height:1.800rem;border-radius:50%%;background:#8fa0bd}
.field{flex:none;margin:2rem 3.600rem 0;height:9.400rem;border-radius:5rem;border:1px solid #2b3550;background:#111829;display:flex;align-items:center;padding:0 4rem;
 font-size:4rem;white-space:nowrap;overflow:hidden}
.field .ph{color:#5f6f8c}
.pad{flex:none;height:22vh}
"""

_CHAT_JS = """
(function(){var chats=%s;
function step(){var now=performance.now()/1000;
  chats.forEach(function(c){var t=now-c.at,root=document.getElementById(c.id);if(!root)return;
    var typed=root.querySelector('.typed'),ph=root.querySelector('.ph'),thread=root.querySelector('.thread'),view=root.querySelector('.view'),s='';
    c.type.forEach(function(y){if(t>=y[0]&&t<y[2])s=y[3].slice(0,Math.round(y[3].length*Math.min(1,(t-y[0])/(y[1]-y[0]))))});
    typed.textContent=s;ph.style.display=s?'none':'inline';
    var off=0,els=thread.children;
    for(var i=0;i<els.length;i++){var e=els[i],a=parseFloat(e.getAttribute('data-at'));if(isNaN(a))continue;
      var h=e.classList.contains('dots')?e.firstElementChild.offsetHeight:e.offsetHeight,need=e.offsetTop+h+18-view.clientHeight;
      if(need>0){var u=Math.max(0,Math.min(1,(t-a)/0.35));off=Math.max(off,need*u*u*(3-2*u))}}
    thread.style.transform='translateY('+(-off)+'px)'});
  requestAnimationFrame(step)}
requestAnimationFrame(step)})();
"""


def _chat(s, where, at, sid):
    """A conversation scene. Returns (html, seconds, data for the script)."""
    msgs = _as_list(s.get("messages"), "%s messages" % where)
    if not 2 <= len(msgs) <= 6:
        raise DesignError("%s needs 2 to 6 messages, alternating between the owner and the assistant." % where)
    name = _txt(s.get("name") or "Assistant", 24, "%s name" % where)
    role = _txt(s.get("role") or "online", 30, "%s role" % where)
    cur, rows, typing = 0.5, [], []
    for m in msgs:
        who = str(m.get("from") or "").strip().lower()
        text = _txt(m.get("text"), 170, "A message in %s" % where)
        if who not in ("owner", "assistant") or not text:
            raise DesignError("Each message in %s needs from (owner or assistant) and text." % where)
        if who == "owner":
            start = cur + 0.5
            plain = text.replace("*", "")
            done = start + max(0.8, min(2.2, len(plain) * 0.045))
            sent = done + 0.15
            typing.append([round(start, 2), round(done, 2), round(sent, 2), plain])
            rows.append('<div class="m me" data-at="%.2f" style="--d:%.2fs">%s</div>' % (sent, sent, _rich(text)))
            cur = sent
        else:
            d0, shown = cur + 0.35, cur + 1.4
            rows.append('<div class="dots" data-at="%.2f"><div style="--d:%.2fs;--dl:%.2fs"><i></i><i></i><i></i></div></div>' % (d0, d0, shown - d0))
            rows.append('<div class="m it" data-at="%.2f" style="--d:%.2fs">%s</div>' % (shown, shown, _rich(text)))
            cur = shown + max(2.2, min(5.5, len(text.split()) * 0.28))
    length = cur + 0.4
    title = _txt(s.get("title"), 46, "%s title" % where)
    cap = '<div class="cap"><h2>%s</h2></div>' % _rich(title) if title else ""
    body = ('%s<div class="phone" id="%s"><div class="who"><div class="av">%s</div><div><div class="nm">%s</div><div class="st"><i></i>%s</div></div></div>'
            '<div class="view"><div class="thread">%s</div></div>'
            '<div class="field"><span class="typed"></span><span class="ph">Message %s</span></div><div class="pad"></div></div>'
            % (cap, sid, _html.escape(name[:1].upper()), _html.escape(name), _html.escape(role), "".join(rows), _html.escape(name)))
    return body, length, {"id": sid, "at": round(at, 2), "type": typing}


def _scene_body(s, i, brand):
    kind = str(s.get("kind") or "").strip().lower()
    where = "Scene %d" % (i + 1)
    if kind not in SCENE_KINDS:
        raise DesignError("%s: kind must be one of %s." % (where, ", ".join(SCENE_KINDS)))
    eyebrow = _txt(s.get("eyebrow"), 30, "%s eyebrow" % where)
    title = _txt(s.get("title"), 56, "%s title" % where)
    text = _txt(s.get("text"), 110, "%s text" % where)
    icon = _icon(s.get("icon"))
    out, d = [], [0.0]

    def add(tag, cls, inner, anim="rise", step=0.35):
        out.append('<%s class="%s %s" style="--d:%.2fs">%s</%s>' % (tag, cls, anim, d[0], inner, tag))
        d[0] += step

    words = len((title + " " + text).split())
    if kind in ("hook", "statement"):
        if not title:
            raise DesignError("%s needs a title." % where)
        if icon:
            add("div", "ico", icon, "pop")
        if eyebrow:
            add("div", "eyebrow", _html.escape(eyebrow))
        add("h1" if kind == "hook" else "h2", "", _rich(title))
        if text:
            add("p", "lead", _rich(text))
        length = max(3.0, min(6.5, 1.9 + words * 0.3))
    elif kind == "list":
        rows = _items(s.get("points") or s.get("items"), "%s points" % where, most=4, limit=44)
        if eyebrow:
            add("div", "eyebrow", _html.escape(eyebrow))
        if title:
            add("h2", "", _rich(title))
        d[0] += 0.2
        inner = ""
        for r in rows:
            inner += '<div class="row rise" style="--d:%.2fs"><span class="mk">%s</span><span>%s</span></div>' % (d[0], _CHECK, _rich(r))
            d[0] += 0.9
        out.append('<div class="rows">%s</div>' % inner)
        length = d[0] + 1.6
    elif kind == "number":
        number = _txt(s.get("number"), 9, "%s number" % where)
        source = _txt(s.get("source"), 90, "%s source" % where)
        if not number or not title:
            raise DesignError("%s needs a number and a title saying what it counts." % where)
        if not source:
            raise DesignError("%s shows a figure, so it needs a source (who measured it, and the year), or \"our own records\". With no "
                              "source, use a statement scene and leave the figure out." % where)
        add("div", "num", _html.escape(number), "pop")
        add("h2", "", _rich(title))
        add("div", "src", "Source: " + _html.escape(source))
        length = 4.2
    else:   # cta
        if not title:
            raise DesignError("%s needs a title that says what to do next." % where)
        if brand.get("logo"):
            out.append('<img class="logo pop" style="--d:0s" src="%s">' % brand["logo"])
            d[0] += 0.3
        add("h1", "", _rich(title))
        if text:
            add("p", "lead", _rich(text))
        button = _txt(s.get("button"), 26, "%s button" % where)
        if button:
            add("div", "btn", _html.escape(button))
        site = _txt(s.get("website") or brand.get("website"), 60, "%s website" % where)
        if site:
            add("div", "site", _html.escape(site))
        length = 4.6
    return kind, "".join(out), length


def reel(scenes, brand, style="glow"):
    """The page for a short tall video. Returns (page, seconds)."""
    scenes = _as_list(scenes, "scenes")
    style = str(style or "glow").strip().lower()
    if style not in STYLES:
        raise DesignError("style must be one of %s." % ", ".join(STYLES))
    n = len(scenes)
    if not 3 <= n <= 9:
        raise DesignError("Give 3 to 9 scenes: a hook, the middle, and a cta.")
    if str(scenes[0].get("kind")).lower() not in ("hook", "chat"):
        raise DesignError("A reel opens with a hook scene (or a chat scene with a title): the words on screen in the first frame.")
    if str(scenes[-1].get("kind")).lower() != "cta":
        raise DesignError("A reel ends with a cta scene: what to do next.")
    at, parts, chats = 0.0, [], []
    for i, s in enumerate(scenes):
        where = "Scene %d" % (i + 1)
        if str(s.get("kind") or "").strip().lower() == "chat":
            body, length, data = _chat(s, where, at, "chat%d" % i)
            chats.append(data)
            kind, box = "chat", '<div class="box">%s</div>' % body
        else:
            kind, body, length = _scene_body(s, i, brand)
            box = '<div class="box" data-fit="1.150"><div class="in">%s</div></div>' % body
        cls = "first" if i == 0 else ("last" if i == n - 1 else "")
        parts.append('<section class="scene s-%s %s" data-k style="--at:%.2fs;--len:%.2fs">%s</section>' % (kind, cls, at, length, box))
        at += length - (0.15 if i < n - 1 else 0)
    total = int(at + 0.999)
    if total > 60:
        raise DesignError("These scenes run about %d seconds; a reel can be 60 at most. Cut a scene or shorten the words." % total)
    css = (_BASE_CSS % {"vars": _vars(brand, style), "head": _font(brand.get("heading_font")), "body": _font(brand.get("body_font"))}
           + _REEL_CSS % {})
    script = _FIT_JS + (_CHAT_JS % json.dumps(chats) if chats else "")
    page = ("<!doctype html><html><head><meta charset=\"utf-8\"><style>%s</style></head><body><div class=\"glow\"></div><div class=\"grid\"></div>"
            "%s<script>%s</script></body></html>" % (css, "".join(parts), script))
    return page, max(6, total)


# ------------------------------------------------------------------------- the creative guide
# Handed to agents by the content_guide tool, and installed as the creating-social-content skill
# (skills/agent-os/creating-social-content/SKILL.md is this text under a header; keep them the same).
GUIDE = r"""# Creating social content

You make pictures with `render_image` and videos with `render_video`. Both take a list of slides
or scenes and do the design for you. Your job is the part no layout can do: the idea and the words.

## 1. Before you write anything

Answer these in one line each. If you cannot, ask the owner one question; do not guess.
- **Who is this for?** One kind of person ("a dentist with six staff"), not "small businesses".
- **What is their problem, in their words?** What they would say out loud, not what we sell.
- **What should they do next?** One action.
Then call `brand_kit` and read how the business sounds.

## 2. Find the angle

The topic is not the idea. "Two-step sign-in" is a topic. "One password is all that protects your
payroll" is an idea. Write three opening lines using different patterns, then keep the strongest:
- **The uncomfortable truth:** "Your password is probably already for sale."
- **The question they would answer yes to:** "Still approving every invoice by hand?"
- **The mistake:** "The backup mistake that costs a week of work."
- **The contrast:** "Same stolen password. Different ending."
- **The moment:** "It's 6:42 AM and your inbox already has 40 emails."
- **The number** (only with a source you can name).
A good opening line is under ten words, names a problem or a stake, and never names the product.

## 3. Pick the shape of the piece

| The idea is... | Make | Built from |
|---|---|---|
| Something to learn, in steps | Carousel | cover, point, steps, list, cta |
| Old way against better way | Carousel | cover, compare, point, cta |
| A myth to correct | Carousel | cover (the myth), point (the truth), list, cta |
| A checklist to save | Carousel | cover, list, list, cta |
| What using the product feels like | Reel | hook, chat, statement, cta |
| An announcement or one sharp point | Reel | hook, statement, list, cta |
| One line worth sharing | Single picture | one cover or quote slide |

Rules that keep a feed from looking the same every day:
- Do not use the same structure twice in a row. Before you start, call `social_calendar` and look
  at the last three posts; use a different structure and a different style (glow, bold, paper).
- Never build a carousel from point slides alone. Use at least three different kinds.
- Give most slides an icon. Colour one or two words in each title with *stars*.
- In a reel, a `chat` scene is the most lifelike thing you can show. Write it the way two people
  actually text: short, specific, one idea per message.

## 4. Write it tight

- One idea per slide or scene. Titles of three to eight words.
- Cut every word that does not change the meaning. "In order to" is "to".
- Concrete beats general: "payroll, email, banking", not "important accounts".
- Write to one person: "you" and "your", never "businesses" or "users".
- The last slide or scene says exactly what to do next, and nothing else.

## 5. Be honest

This is where trust is won or lost. The owner approves what you write, and their name is on it.
- **No figure without a source.** A number slide needs who measured it and the year. If you
  cannot name the source, leave the figure out and make the point in words.
- **No ranking or sweeping claim without a source:** not "#1", "most", "always", "never",
  "guaranteed", "blocks all". Say what is true: "makes a stolen password far less useful".
- **No invented customers, quotes, reviews or results.** An example is labelled as an example.
- **Say only what the business really does.** If you are not sure it does something, ask.

## 6. The caption

Write one for each kind of account. The picture or video carries the idea; the caption adds
what it could not.
- First line: the hook again, in different words. It must work alone, since the rest is cut off.
- Then two to four short lines. End with the one action.
- LinkedIn: a little longer, plain and professional, 3 to 5 hashtags.
- Facebook: conversational, 3 to 5 hashtags.
- Instagram and TikTok: short. No link in the text (say "link in bio"). 8 to 10 hashtags.
- X: under 280 characters, 1 to 3 hashtags.
- YouTube Shorts: a title under 70 characters and a two-line description.

## 7. Check it before you draft the post

- Would the opening line make this exact person stop? If you would scroll past it, rewrite it.
- Could a competitor post the same thing unchanged? Then it is too general. Add what is specific.
- Does every figure and strong claim have a source on the slide?
- Is it a different structure and style from the last post?
- Is there exactly one thing to do next?

## Worked example: a carousel

```json
{"style": "bold", "slides": [
 {"kind": "cover", "icon": "lock", "eyebrow": "Security in 60 seconds",
  "title": "One password is *all* that protects your payroll.", "text": "Here is the two-minute fix."},
 {"kind": "compare", "title": "Same stolen password. *Different ending.*",
  "left": {"title": "Password only", "points": ["They sign in as you", "Email, banking, payroll open"]},
  "right": {"title": "With a second step", "points": ["They are asked for a code", "The code is on your phone"]}},
 {"kind": "steps", "eyebrow": "Turn it on today", "title": "Start with these *three.*",
  "points": ["Your email account", "Your bank and payroll", "Your accounting app"]},
 {"kind": "list", "icon": "clock", "title": "What it costs you",
  "points": ["Free on almost every service", "Ten minutes to set up", "A few seconds per sign-in"]},
 {"kind": "cta", "title": "Want it set up *for your whole team?*", "text": "We do it in an afternoon.", "button": "Book a call"}]}
```

## Worked example: a reel

```json
{"music": "upbeat", "scenes": [
 {"kind": "hook", "title": "Your password got leaked. *Now what?*"},
 {"kind": "statement", "icon": "lock", "eyebrow": "The fix", "title": "A second step *stops them.*",
  "text": "Even with your password, they cannot get in."},
 {"kind": "list", "title": "Turn it on *today*", "points": ["Your email", "Your bank and payroll", "Your accounting app"]},
 {"kind": "cta", "title": "We set it up *for your team.*", "button": "Book a call"}]}
```

## Posting

Pass the file numbers to `draft_social_post`: `image_url` for one picture or a finished video,
`images` for a carousel, `video_job` for a video still rendering. Nothing is published until the
owner approves it; never say it was posted. When you show the owner your work, say in one line
what it is for and name anything in it that is an example.
"""
