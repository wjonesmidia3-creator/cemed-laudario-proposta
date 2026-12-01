"""Formatting + chart helpers (pt-BR) for the monthly closing PDFs."""
from markupsafe import Markup, escape
import math

DASH = "—"


def num(v):
    if v is None or v == "":
        return None
    if isinstance(v, dict):
        v = v.get("value")
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if math.isnan(f):
        return None
    return f


def _br(s):
    # 1,234.56 -> 1.234,56
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def f_int(v):
    v = num(v)
    if v is None:
        return DASH
    return _br(f"{round(v):,}")


def f_dec(v, d=2):
    v = num(v)
    if v is None:
        return DASH
    return _br(f"{v:,.{d}f}")


def f_money(v, d=None):
    v = num(v)
    if v is None:
        return DASH
    if d is None:
        d = 0 if abs(v) >= 1000 else 2
    return "R$ " + _br(f"{v:,.{d}f}")


def f_pct(v, d=2):
    v = num(v)
    if v is None:
        return DASH
    return _br(f"{v:,.{d}f}") + "%"


def f_compact(v):
    """90.626 -> ('90,6', 'mil')"""
    v = num(v)
    if v is None:
        return (DASH, "")
    if abs(v) >= 1_000_000:
        return (_br(f"{v/1_000_000:,.1f}"), "mi")
    if abs(v) >= 10_000:
        return (_br(f"{v/1000:,.1f}"), "mil")
    return (f_int(v), "")


FORMATS = {
    "int": f_int,
    "money": f_money,
    "money2": lambda v: f_money(v, 2),
    "money0": lambda v: f_money(v, 0),
    "pct": f_pct,
    "dec": f_dec,
}


def fmt(v, kind):
    return FORMATS.get(kind, f_int)(v)


def pct_change(cur, prev):
    cur, prev = num(cur), num(prev)
    if cur is None or prev is None or prev == 0:
        return None
    return (cur - prev) / abs(prev) * 100


def delta_chip(cur, prev, good=1, small=False, suffix=""):
    """good: +1 higher is better, -1 lower is better, 0 neutral."""
    ch = pct_change(cur, prev)
    if ch is None:
        c, p = num(cur), num(prev)
        if c is not None and (p is None or p == 0) and c > 0 and p == 0:
            return Markup('<span class="chip new">novo</span>')
        return Markup("")
    if abs(ch) < 0.5:
        return Markup(f'<span class="chip flat">= estável{suffix}</span>')
    up = ch > 0
    arrow = "▲" if up else "▼"
    if good == 0:
        cls = "neu"
    else:
        cls = "good" if (up and good > 0) or (not up and good < 0) else "bad"
    txt = f_dec(abs(ch), 0 if abs(ch) >= 10 else 1) + "%"
    return Markup(f'<span class="chip {cls}">{arrow} {txt}{suffix}</span>')


def safe(s):
    return Markup(s or "")


# --------------------------------------------------------------------- charts
def _nice_max(m):
    if m <= 0:
        return 1
    e = 10 ** math.floor(math.log10(m))
    for k in (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10):
        if k * e >= m:
            return k * e
    return 10 * e


def _tick_label(v, money=False):
    if v >= 1000:
        s = _br(f"{v/1000:,.1f}").rstrip("0").rstrip(",") + "k"
    else:
        s = _br(f"{v:,.0f}") if v >= 10 or v == 0 else _br(f"{v:,.1f}")
    return ("R$ " + s) if money else s


def bar_chart(values, *, width=520, height=150, start_day=1, month="11",
              color="#0B2A8C", hl=None, hl_color="#E8611A", money=False,
              peak=True, bf_marker=False, unit_label="", labels=None, peak_dates=None):
    """Daily bar chart as inline SVG. hl = (first_idx, last_idx) highlighted."""
    vals = [num(v) or 0 for v in (values or [])]
    if not vals or max(vals) <= 0:
        return Markup('<div class="nochart">Sem série diária disponível para o período.</div>')
    n = len(vals)
    pad_l, pad_r, pad_t, pad_b = 40, 8, 18, 20
    cw, ch = width - pad_l - pad_r, height - pad_t - pad_b
    vmax = _nice_max(max(vals))
    slot = cw / n
    bw = max(2.0, slot * 0.66)
    out = [f'<svg viewBox="0 0 {width} {height}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Inter" >']
    for i in range(4):
        tv = vmax * i / 3
        y = pad_t + ch - ch * i / 3
        out.append(f'<line x1="{pad_l}" x2="{width-pad_r}" y1="{y:.1f}" y2="{y:.1f}" stroke="#E6E9F2" stroke-width="0.8"/>')
        out.append(f'<text x="{pad_l-6}" y="{y+3:.1f}" font-size="8" fill="#8A93AD" text-anchor="end">{_tick_label(tv, money)}</text>')
    if bf_marker and n >= 27:
        x = pad_l + slot * 26
        out.append(f'<rect x="{x:.1f}" y="{pad_t-4}" width="{slot:.1f}" height="{ch+4}" fill="#111" opacity="0.07"/>')
    pk = max(range(n), key=lambda i: vals[i])
    for i, v in enumerate(vals):
        h = ch * v / vmax
        x = pad_l + slot * i + (slot - bw) / 2
        y = pad_t + ch - h
        c = hl_color if hl and hl[0] <= i <= hl[1] else color
        out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{bw:.1f}" height="{max(h,0.6):.1f}" rx="1.2" fill="{c}"/>')
    if peak:
        x = pad_l + slot * pk + slot / 2
        y = pad_t + ch - ch * vals[pk] / vmax
        lab = (f_money(vals[pk]) if money else f_int(vals[pk])) + " em " + (peak_dates[pk] if peak_dates else f"{start_day+pk:02d}/{month}")
        anchor = "end" if pk > n * 0.7 else ("start" if pk < n * 0.3 else "middle")
        out.append(f'<text x="{x:.1f}" y="{max(y-5, 9):.1f}" font-size="8.5" font-weight="700" fill="#E8611A" text-anchor="{anchor}">pico {lab}</text>')
    if labels:
        for i, lab in labels.items():
            x = pad_l + slot * i + slot / 2
            out.append(f'<text x="{x:.1f}" y="{height-6}" font-size="8" fill="#8A93AD" text-anchor="middle">{lab}</text>')
    for d in ([] if labels else sorted({1, 10, 20, 27 if bf_marker else 30, n})):
        if d > n:
            continue
        x = pad_l + slot * (d - 1) + slot / 2
        lab = f"{start_day+d-1:02d}/{month}"
        if bf_marker and d == 27:
            lab = "27/11 · BF"
        out.append(f'<text x="{x:.1f}" y="{height-6}" font-size="8" fill="#8A93AD" text-anchor="middle">{lab}</text>')
    out.append("</svg>")
    return Markup("".join(out))


def hbars(items, *, kind="money", color="#0B2A8C", hl_color="#E8611A", hl_names=()):
    """items: list of (label, value). HTML horizontal bars."""
    items = [(l, num(v) or 0) for l, v in items if num(v)]
    if not items:
        return Markup("")
    mx = max(v for _, v in items) or 1
    tot = sum(v for _, v in items) or 1
    rows = []
    for l, v in items:
        c = hl_color if l in hl_names else color
        rows.append(
            f'<div class="hb"><div class="hb-l">{escape(l)}</div>'
            f'<div class="hb-t"><div class="hb-f" style="width:{v/mx*100:.1f}%;background:{c}"></div></div>'
            f'<div class="hb-v">{fmt(v, kind)} <small>{f_dec(v/tot*100,0)}%</small></div></div>')
    return Markup("".join(rows))
