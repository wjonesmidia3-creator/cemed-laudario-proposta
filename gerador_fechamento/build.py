"""Build monthly-closing HTML per client from data/<slug>.json + narratives."""
import json, os, re, sys
from jinja2 import Environment, FileSystemLoader
from markupsafe import Markup
from fmt import *

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("DATA_DIR") or os.path.join(HERE, "meses", "2026-11", "dados")

META_M = [
    ("spend", "Investimento", "money", 0),
    ("conversations", "Conversas iniciadas", "int", 1),
    ("cost_per_conversation", "Custo por conversa", "money2", -1),
    ("leads", "Leads", "int", 1),
    ("cost_per_lead", "Custo por lead", "money2", -1),
    ("results", "Resultados (todos os objetivos)", "int", 1),
    ("reach", "Alcance", "int", 1),
    ("impressions", "Impressões", "int", 1),
    ("link_clicks", "Cliques no link", "int", 1),
    ("clicks", "Cliques (todos)", "int", 1),
    ("ctr", "CTR", "pct", 1),
    ("cpc", "Custo por clique", "money2", -1),
    ("cpm", "CPM (custo por mil impressões)", "money2", -1),
    ("frequency", "Frequência", "dec", 0),
]
GADS_M = [
    ("spend", "Investimento", "money", 0),
    ("clicks", "Cliques", "int", 1),
    ("impressions", "Impressões", "int", 1),
    ("ctr", "CTR", "pct", 1),
    ("cpc", "CPC médio", "money2", -1),
    ("conversions", "Conversões", "dec1", 1),
    ("cost_per_conversion", "Custo por conversão", "money2", -1),
    ("conversion_value", "Valor de conversão", "money", 1),
]
IG_M = [
    ("followers_total", "Seguidores (fim do mês)", "int", 1),
    ("followers_gained", "Novos seguidores", "int", 1),
    ("reach", "Alcance", "int", 1),
    ("views", "Visualizações", "int", 1),
    ("organic_reach", "Alcance orgânico", "int", 1),
    ("paid_reach", "Alcance pago", "int", 0),
    ("profile_visits", "Visitas ao perfil", "int", 1),
    ("website_clicks", "Cliques no link/site", "int", 1),
    ("interactions", "Interações", "int", 1),
    ("likes", "Curtidas", "int", 1),
    ("comments", "Comentários", "int", 1),
    ("shares", "Compartilhamentos", "int", 1),
    ("saves", "Salvamentos", "int", 1),
    ("posts_count", "Posts no feed", "int", 0),
    ("reels_count", "Reels", "int", 0),
    ("stories_count", "Stories", "int", 0),
]
FB_M = [
    ("page_reach", "Alcance da página", "int", 1),
    ("views", "Visualizações", "int", 1),
    ("followers_total", "Seguidores", "int", 1),
    ("new_followers", "Novos seguidores", "int", 1),
    ("engagement", "Engajamento", "int", 1),
    ("posts_count", "Publicações", "int", 0),
    ("messages_new", "Novas conversas na página", "int", 1),
]
LABELS = {  # for dynamic blocks (GMB / YouTube / ChatGPT Ads)
    "views_search": ("Visualizações na Pesquisa", "int", 1), "views_maps": ("Visualizações no Maps", "int", 1),
    "search_views": ("Visualizações na Pesquisa", "int", 1), "maps_views": ("Visualizações no Maps", "int", 1),
    "total_views": ("Visualizações do perfil", "int", 1), "profile_views": ("Visualizações do perfil", "int", 1),
    "views": ("Visualizações", "int", 1), "calls": ("Ligações", "int", 1), "website_clicks": ("Cliques no site", "int", 1),
    "direction_requests": ("Pedidos de rota", "int", 1), "directions": ("Pedidos de rota", "int", 1),
    "conversations": ("Conversas", "int", 1), "bookings": ("Agendamentos", "int", 1),
    "total_interactions": ("Interações com o perfil", "int", 1), "interactions": ("Interações", "int", 1),
    "subscribers_total": ("Inscritos (total)", "int", 1), "subscribers_gained": ("Inscritos ganhos", "int", 1),
    "subscribers_lost": ("Inscritos perdidos", "int", -1), "watch_time_minutes": ("Tempo assistido (min)", "int", 1),
    "watch_time_hours": ("Tempo assistido (h)", "dec1", 1), "avg_view_duration_seconds": ("Duração média (s)", "int", 1),
    "likes": ("Curtidas", "int", 1), "comments": ("Comentários", "int", 1), "shares": ("Compartilhamentos", "int", 1),
    "videos_published": ("Vídeos publicados", "int", 0),
    "spend": ("Investimento", "money", 0), "impressions": ("Impressões", "int", 1), "clicks": ("Cliques", "int", 1),
    "ctr": ("CTR", "pct", 1), "cpc": ("CPC", "money2", -1), "cpm": ("CPM", "money2", -1),
    "conversions": ("Conversões", "int", 1), "cost_per_conversion": ("Custo por conversão", "money2", -1),
    "reach": ("Alcance", "int", 1), "rating": ("Nota média", "dec1", 1), "reviews_total": ("Avaliações (total)", "int", 1),
    "new_reviews": ("Novas avaliações", "int", 1), "avg_view_duration_s": ("Duração média da view (s)", "int", 1),
    "avg_view_pct": ("% médio do vídeo assistido", "pct", 1), "average_rating": ("Nota média", "dec1", 1),
}
FORMATS["dec1"] = lambda v: f_dec(v, 1)

BF_WORDS = re.compile(r"black|\bbf\b|blackfriday|black ?week|cyber|esquenta", re.I)


def g(d, *path):
    for p in path:
        if d is None:
            return None
        if isinstance(d, dict):
            d = d.get(p)
        else:
            return None
    return d


OVR = {}


def to_markup(o):
    if isinstance(o, str):
        return Markup(o)
    if isinstance(o, list):
        return [to_markup(x) for x in o]
    if isinstance(o, tuple):
        return tuple(to_markup(x) for x in o)
    if isinstance(o, dict):
        return {k: to_markup(v) for k, v in o.items()}
    return o


def rows_for(block, metrics, keep=None):
    rows = []
    for key, label, kind, good in metrics:
        label = OVR.get(key, label)
        if keep and key not in keep:
            continue
        o, n = num(g(block, "oct", key)), num(g(block, "nov", key))
        if o is None and n is None:
            continue
        if key in ("leads", "cost_per_lead", "conversion_value", "conversions", "cost_per_conversion") and not o and not n:
            continue
        rows.append(dict(label=label, old=fmt(o, kind), new=fmt(n, kind), delta=delta_chip(n, o, good)))
    return rows


def dyn_rows(block):
    rows = []
    keys = list(dict.fromkeys(list((block.get("nov") or {}).keys()) + list((block.get("oct") or {}).keys())))
    for k in keys:
        if k in ("subscribers_net", "watch_time_minutes", "cpa", "all_conversions_value", "subscribers_lost"):
            continue
        o, n = num(g(block, "oct", k)), num(g(block, "nov", k))
        if o is None and n is None:
            continue
        label, kind, good = LABELS.get(k, (k.replace("_", " ").capitalize(), "int", 1))
        rows.append(dict(label=label, old=fmt(o, kind), new=fmt(n, kind), delta=delta_chip(n, o, good)))
    return rows


def kpi(block, key, label, kind="int", good=1, note=None, compact=False):
    n, o = num(g(block, "nov", key)), num(g(block, "oct", key))
    if compact and n is not None and n >= 10000:
        v, u = f_compact(n)
    else:
        v, u = fmt(n, kind), ""
    d = delta_chip(n, o, good)
    if o is not None and not note:
        note_txt = f"out: {fmt(o, kind)}"
        d = Markup(f"{d} <span>{note_txt}</span>") if d else Markup(f"<span>{note_txt}</span>")
    elif note:
        d = Markup(f"{d} <span>{note}</span>")
    return dict(v=v, u=u, l=label, d=d)


def is_bf_name(name):
    return bool(BF_WORDS.search(name or ""))


def rt_label(rt):
    r = (rt or "").lower()
    if "messaging" in r or "conversa" in r:
        return "conversas"
    if "link" in r or "clique" in r:
        return "cliques no link"
    if "profile visit" in r or "visita" in r:
        return "visitas ao perfil"
    if "lead" in r:
        return "leads"
    if "purchase" in r or "compra" in r:
        return "compras"
    return r


def camp_rows(camps, bf_names=(), limit=12):
    camps = sorted(camps or [], key=lambda c: -(num(c.get("spend")) or 0))
    out = []
    for c in camps[:limit]:
        rt = rt_label(c.get("result_type"))
        out.append(dict(
            name=c.get("name"), acc=c.get("account_short"), results=f_int(c.get("results")), rtype=rt,
            cpr=f_money(c.get("cost_per_result"), 2), spend=f_money(c.get("spend"), 2), reach=f_int(c.get("reach")),
            impr=f_int(c.get("impressions")), ctr=f_pct(c.get("ctr")), cpc=f_money(c.get("cpc"), 2),
            cpm=f_money(c.get("cpm"), 2), freq=f_dec(c.get("frequency")),
            bf=(c.get("name") in bf_names) or is_bf_name(c.get("name")),
        ))
    return out, camps[limit:]


def split_sections(secs, min_rows=13):
    secs = [s for s in secs if s.get("rows")]
    total = sum(len(s["rows"]) + 1 for s in secs)
    if total < min_rows:
        return (secs, [])
    if len(secs) == 1:
        rows = secs[0]["rows"]
        h = (len(rows) + 1) // 2
        return ([dict(title=secs[0]["title"], rows=rows[:h])], [dict(title=secs[0]["title"] + " (cont.)", rows=rows[h:])])
    best, acc = None, 0
    for i in range(1, len(secs)):
        left = sum(len(s["rows"]) + 1 for s in secs[:i])
        diff = abs(total - 2 * left)
        if best is None or diff < best[0]:
            best = (diff, i)
    i = best[1]
    return (secs[:i], secs[i:])


def build_client(slug, narr):
    d = json.load(open(os.path.join(DATA, f"{slug}.json")))
    n = to_markup(narr)
    OVR.clear(); OVR.update(narr.get("labels", {}))
    c = dict(client=n.get("display") or d.get("client"), n=n, slug=slug)
    counter = {"p": 1, "s": 0}

    def next_page():
        counter["p"] += 1
        return counter["p"]

    def sec(label):
        counter["s"] += 1
        return Markup(f"<span>{counter['s']:02d}</span> {label}")

    c["next_page"], c["sec"] = next_page, sec
    c["split"] = split_sections

    meta, gads, ig = d.get("meta_ads"), d.get("google_ads"), d.get("instagram")
    fbs = [f for f in (d.get("facebook") or []) if f and (num(g(f, "nov", "page_reach")) or num(g(f, "nov", "views")))]
    if meta and not (meta.get("nov") or meta.get("campaigns_nov")):
        meta = None
    if gads and (not gads.get("nov") or n.get("hide_google")):
        gads = None
    if ig and not ig.get("nov"):
        ig = None
    bfd = d.get("black_friday") or {}
    bf_on = bool(bfd.get("did_black_friday")) and not n.get("bf_off")
    bf_names = {x.get("name") for x in (bfd.get("campaigns") or [])}

    srcs = []
    if meta: srcs.append("Meta Ads")
    if gads: srcs.append("Google Ads")
    if ig: srcs.append("Instagram Business")
    if fbs: srcs.append("Página do Facebook")
    if g(d, "google_my_business", "nov"): srcs.append("Google Meu Negócio")
    if g(d, "youtube", "nov"): srcs.append("YouTube")
    if g(d, "chatgpt_ads", "nov"): srcs.append("ChatGPT Ads")
    c["sources"] = ", ".join(srcs)

    # ---------------- top KPIs (narrative picks) ----------------
    blocks = {"meta": meta, "google": gads, "ig": ig, "fb": fbs[0] if fbs else None,
              "gmb": d.get("google_my_business"), "yt": d.get("youtube"), "gpt": d.get("chatgpt_ads")}
    c["top_kpis"] = [kpi(blocks[b], k, l, kind, good, compact=(kind == "int")) for b, k, l, kind, good in n["kpis"]]

    # ---------------- resumo sections ----------------
    secs = []
    if meta:
        secs.append(dict(title="Anúncios · Meta Ads", rows=rows_for(meta, META_M, n.get("resumo_meta_keep",
            {"spend", "conversations", "cost_per_conversation", "leads", "cost_per_lead", "reach", "impressions", "link_clicks", "ctr", "cpc"}))))
    if gads:
        secs.append(dict(title="Anúncios · Google Ads", rows=rows_for(gads, GADS_M, {"spend", "clicks", "impressions", "ctr", "cpc", "conversions", "cost_per_conversion"})))
    if ig:
        secs.append(dict(title="Instagram" + (f" · @{ig.get('handle')}" if ig.get("handle") else ""),
                         rows=rows_for(ig, IG_M, {"followers_total", "followers_gained", "reach", "views", "profile_visits", "interactions"})))
    for fb in fbs:
        secs.append(dict(title="Facebook · " + (fb.get("page") or "página"), rows=rows_for(fb, FB_M, {"page_reach", "views", "new_followers"})))
    for key, title in (("google_my_business", "Google Meu Negócio"), ("youtube", "YouTube"), ("chatgpt_ads", "ChatGPT Ads")):
        b = d.get(key)
        if b and (b.get("nov") or b.get("oct")):
            r = dyn_rows(b)[: n.get("resumo_dyn_rows", 4)]
            if r:
                secs.append(dict(title=title, rows=r))
    c["resumo_sections"] = [s for s in secs if s["rows"]]

    # ---------------- resumo chart ----------------
    rc = narr.get("resumo_chart")
    c["resumo_chart"] = None
    if rc:
        src, key, title, cap, money = rc[:5]
        vals = g(blocks[src], *key)
        if rc[5:] and rc[5] == "octnov":
            octv = g(blocks[src], *rc[6])
            if vals and octv:
                allv = list(octv) + list(vals)
                labels = {0: "01/10", 14: "15/10", 30: "31/10", len(octv): "01/11", len(octv) + 14: "15/11", len(allv) - 1: "30/11"}
                c["resumo_chart"] = dict(title=title, cap=cap, svg=bar_chart(allv, width=560, height=130, money=money, hl=(len(octv), len(allv) - 1), labels=labels, peak_dates=["%02d/10" % (i + 1) for i in range(len(octv))] + ["%02d/11" % (i + 1) for i in range(len(vals))]),
                                         legend=[("Outubro", "#0B2A8C"), ("Novembro", "#E8611A")])
        elif vals:
            c["resumo_chart"] = dict(title=title, cap=cap, svg=bar_chart(vals, width=560, height=130, money=money,
                                     hl=(19, 29) if bf_on else None, hl_color="#0C0C10" if bf_on else "#E8611A", bf_marker=bf_on),
                                     legend=[("01 a 19/11", "#0B2A8C"), ("Semana da Black · 20 a 30/11", "#0C0C10")] if bf_on else [("Novembro", "#0B2A8C")])

    # ---------------- Meta page ----------------
    c["meta"] = None
    if meta and not n.get("hide_meta_page"):
        mk = n.get("meta_kpis") or [("spend", "Investido em novembro", "money", 0), ("conversations", "Conversas iniciadas", "int", 1),
                                     ("cost_per_conversation", "Custo por conversa", "money2", -1), ("reach", "Pessoas alcançadas", "int", 1)]
        accs = meta.get("accounts") or []
        camps_nov = meta.get("campaigns_nov") or []
        if len({cc.get("account") for cc in camps_nov}) > 1:
            for cc in camps_nov:
                cc["account_short"] = cc.get("account")
        rows, rest = camp_rows(camps_nov, bf_names)
        tot = None
        if camps_nov:
            tot = dict(results=n.get("camp_total_results") or f_int(sum(num(x.get("results")) or 0 for x in camps_nov)),
                       spend=f_money(sum(num(x.get("spend")) or 0 for x in camps_nov), 2),
                       reach=f_int(sum(num(x.get("reach")) or 0 for x in camps_nov)) + "*",
                       impr=f_int(sum(num(x.get("impressions")) or 0 for x in camps_nov)))
        cap = f"{len(camps_nov)} campanhas com veiculação em novembro, ordenadas por investimento."
        if rest:
            cap += f" As {len(rest)} menores (R$ {f_dec(sum(num(x.get('spend')) or 0 for x in rest))}) estão somadas apenas no total."
        if bf_on and any(r["bf"] for r in rows):
            cap += " Linhas marcadas com BLACK são as ações de Black Friday."
        daily = meta.get("daily_nov") or {}
        dkey = n.get("meta_chart_key") or ("conversations" if any(num(x) for x in (daily.get("conversations") or [])) else "spend")
        dvals = daily.get(dkey)
        chart_title = {"conversations": "Conversas por dia", "spend": "Investimento por dia", "results": "Resultados por dia", "leads": "Leads por dia"}.get(dkey, dkey)
        oct_rows, _ = camp_rows(meta.get("campaigns_oct"), (), limit=n.get("oct_camp_limit", 6))
        c["meta"] = dict(
            kpis=[kpi(meta, k, l, kind, good, compact=(kind == "int")) for k, l, kind, good in mk],
            camps=rows, camp_total=tot, camp_cap=cap,
            chart=bar_chart(dvals, width=330, height=135, money=(dkey == "spend"), hl=(19, 29) if bf_on else None,
                            hl_color="#0C0C10", bf_marker=bf_on) if dvals else bar_chart([]),
            chart_title=chart_title, chart_cap="Novembro, dia a dia" + (" · em preto, a semana da Black" if bf_on else ""),
            split=hbars([(x.get("name"), x.get("spend")) for x in sorted(camps_nov, key=lambda x: -(num(x.get("spend")) or 0))[:7]],
                        hl_names={r["name"] for r in rows if r["bf"]}, hl_color="#0C0C10"),
            oct_camps=oct_rows if n.get("show_oct_camps", True) else None,
            note=("*Alcance somado entre campanhas pode contar a mesma pessoa mais de uma vez. " if camps_nov else "") + (n.get("meta_note") or ""),
        )

    # ---------------- Google page ----------------
    c["google"] = None
    if gads:
        gk = n.get("google_kpis") or [("spend", "Investido em novembro", "money", 0), ("clicks", "Cliques no anúncio", "int", 1),
                                       ("cpc", "Custo por clique", "money2", -1), ("conversions", "Conversões", "dec1", 1)]
        camps = sorted(gads.get("campaigns_nov") or [], key=lambda x: -(num(x.get("spend")) or 0))[:8]
        kws = sorted(gads.get("keywords_nov") or [], key=lambda x: -(num(x.get("clicks")) or 0))[:n.get("kw_limit", 10)]
        dv = g(gads, "daily_nov", "clicks") or g(gads, "daily_nov", "spend")
        if dv and len([x for x in dv if num(x)]) < 8:
            dv = None
        c["google"] = dict(
            kpis=[kpi(gads, k, l, kind, good) for k, l, kind, good in gk],
            sections=[] if n.get("google_hide_cmp") else [dict(title="Google Ads · " + ", ".join(a.get("name", "") if isinstance(a, dict) else str(a) for a in (gads.get("accounts") or [])), rows=rows_for(gads, GADS_M))],
            camps=[dict(name=x.get("name"), spend=f_money(x.get("spend"), 2), clicks=f_int(x.get("clicks")), impr=f_int(x.get("impressions")),
                        ctr=f_pct(x.get("ctr")), cpc=f_money(x.get("cpc"), 2), conv=f_dec(x.get("conversions"), 1),
                        cpa=f_money(x.get("cost_per_conversion"), 2), bf=is_bf_name(x.get("name")) or x.get("name") in bf_names) for x in camps],
            kws=[dict(kw=x.get("keyword") or x.get("term"), clicks=f_int(x.get("clicks")), impr=f_int(x.get("impressions")),
                      ctr=f_pct(x.get("ctr")) if x.get("ctr") is not None else (f_pct((num(x.get("clicks")) or 0) / num(x.get("impressions")) * 100) if num(x.get("impressions")) else DASH),
                      cost=f_money(x.get("cost"), 2), conv=f_dec(x.get("conversions"), 1)) for x in kws],
            kw_title=n.get("kw_title", "Palavras-chave / termos com mais cliques"),
            chart=bar_chart(dv, width=560, height=110, hl=(19, 29) if bf_on else None, hl_color="#0C0C10", bf_marker=bf_on) if dv else None,
            chart_title="Cliques por dia" if g(gads, "daily_nov", "clicks") else "Investimento por dia", chart_cap="Novembro, dia a dia",
            note=n.get("google_note"),
        )

    # ---------------- Social page ----------------
    c["social"] = None
    if ig or fbs:
        sk = n.get("social_kpis")
        kp = [kpi(blocks[b], k, l, kind, good, compact=(kind == "int")) for b, k, l, kind, good in sk] if sk else []
        sections = []
        if ig:
            sections.append(dict(title="Instagram" + (f" · @{ig.get('handle')}" if ig.get("handle") else ""), rows=rows_for(ig, IG_M)))
        for fb in fbs:
            sections.append(dict(title="Facebook · " + (fb.get("page") or ""), rows=rows_for(fb, FB_M)))
        ch = None
        dv = g(ig, "daily_reach_nov") if ig else None
        title = "Alcance diário no Instagram"
        if not dv and fbs:
            dv, title = fbs[0].get("daily_reach_nov"), "Alcance diário da página no Facebook"
        aud = []
        a = (ig or {}).get("audience") or {}
        GEN = {"female": "Mulheres", "male": "Homens", "unknown": "Não informado", "F": "Mulheres", "M": "Homens", "U": "Não informado"}
        if a.get("gender"):
            gsrc = a["gender"].get("counts") or a["gender"]
            items = [(GEN.get(k, k), v) for k, v in gsrc.items() if not isinstance(v, dict)]
            aud.append(dict(title="Gênero do público", cap="Seguidores do Instagram", html=hbars(items, kind="int")))
        if a.get("age"):
            aud.append(dict(title="Faixa etária", cap="Seguidores do Instagram", html=hbars(list((a.get("age_counts") or a["age"]).items())[:7], kind="int")))
        if a.get("top_cities") and len(aud) < 2:
            tc = a["top_cities"]
            items = [(x.get("city") or x.get("name"), x.get("followers") or x.get("value") or x.get("count")) for x in tc] if tc and isinstance(tc[0], dict) else []
            if items:
                aud.append(dict(title="Principais cidades", cap="Seguidores do Instagram", html=hbars(items[:6], kind="int")))
        if n.get("hide_audience"):
            aud = []
        c["social"] = dict(kpis=kp, sections=[s for s in sections if s["rows"]],
                           chart=bar_chart(dv, width=560, height=115, hl=(19, 29) if bf_on else None, hl_color="#0C0C10", bf_marker=bf_on) if dv else None,
                           chart_title=title, chart_cap="Pessoas alcançadas por dia em novembro",
                           legend=[("01 a 19/11", "#0B2A8C"), ("20 a 30/11 · semana da Black", "#0C0C10")] if (bf_on and dv) else None,
                           audience=aud[:2], note=n.get("social_note"))

    # ---------------- posts ----------------
    c["posts"] = None
    posts = (ig or {}).get("top_posts_nov") or []
    if posts and not n.get("hide_posts"):
        out = []
        P8 = posts[:8]
        top_views = max(range(len(P8)), key=lambda i: num(P8[i].get("views")) or 0)
        top_eng = max(range(len(P8)), key=lambda i: num(P8[i].get("engagement_rate")) or 0)
        top_int = max(range(len(P8)), key=lambda i: num(P8[i].get("interactions")) or 0)
        if top_eng == top_views: top_eng = -1
        if top_int in (top_views, top_eng): top_int = -1
        for i, p in enumerate(P8):
            dt = (p.get("date") or "")[:10]
            day, mon = (dt[8:10], {"10": "OUT", "11": "NOV", "12": "DEZ"}.get(dt[5:7], dt[5:7])) if len(dt) == 10 else ("—", "")
            ms = []
            for k, lab in (("views", "views"), ("reach", "alcance"), ("interactions", "interações"), ("likes", "curtidas"), ("comments", "coment."), ("shares", "compart."), ("saves", "salv.")):
                if num(p.get(k)) is not None and len(ms) < 5:
                    ms.append((f_int(p.get(k)), lab))
            if num(p.get("engagement_rate")) is not None:
                ms.append((f_pct(p.get("engagement_rate"), 1), "eng."))
            cap = (p.get("caption") or "").strip() or "(sem legenda)"
            isbf = bf_on and bool(re.search(r"black|promo|descont|oferta|condi[cç][aã]o especial", cap, re.I))
            tag = "Black Friday" if isbf else ("Mais visto" if i == top_views else ("Maior engajamento" if i == top_eng else ("Mais interações" if i == top_int else f"Top {i+1}")))
            out.append(dict(day=day, mon=mon, type={"carousel": "Carrossel", "carousel_album": "Carrossel", "carrossel": "Carrossel", "image": "Foto", "imagem": "Foto", "video": "Reels", "reels": "Reels", "reel": "Reels"}.get((p.get("type") or "").lower(), (p.get("type") or ""))[:9],
                            caption=cap[:170], ms=ms[:6], tag=n.get("post_tags", {}).get(i, tag), bf=isbf))
        c["posts"] = out

    # ---------------- other channels ----------------
    others = []
    gmb = d.get("google_my_business")
    if gmb and (gmb.get("nov") or gmb.get("oct")):
        o = dict(title="Google Meu Negócio · perfil da empresa", sections=[dict(title="Perfil no Google", rows=dyn_rows(gmb))])
        rv = gmb.get("reviews") or {}
        rvr = [dict(label=LABELS.get(k, (k.replace('_', ' ').capitalize(),))[0], old="", new=fmt(v, LABELS.get(k, ("", "dec1"))[1]), delta="")
               for k, v in rv.items() if num(v) is not None]
        if rvr:
            o["sections"].append(dict(title="Avaliações", rows=rvr))
        sk = gmb.get("search_keywords_nov") or []
        if sk:
            o["table"] = dict(head=["Termo buscado no Google", "Buscas"], rows=[[x.get("keyword") or x.get("term"), f_int(x.get("value") or x.get("count") or x.get("impressions"))] for x in sk[:8]])
        others.append(o)
    yt = d.get("youtube")
    if yt and (yt.get("nov") or yt.get("oct")) and dyn_rows(yt):
        o = dict(title="YouTube", sections=[dict(title="Canal", rows=dyn_rows(yt))])
        tv = yt.get("top_videos_nov") or []
        if tv:
            o["table"] = dict(head=["Vídeo", "Views", "Duração média", "% assistido"], rows=[[(x.get("title") or "")[:70], f_int(x.get("views")), (f_int(x.get("avg_view_duration_s")) + " s") if x.get("avg_view_duration_s") is not None else DASH, f_pct(x.get("avg_view_pct"), 1)] for x in tv[:narr.get("yt_videos", 5)]])
        others.append(o)
    gpt = d.get("chatgpt_ads")
    if gpt and (gpt.get("nov") or gpt.get("oct")) and dyn_rows(gpt):
        o = dict(title="ChatGPT Ads · anúncios no ChatGPT", sections=[dict(title="Conta", rows=dyn_rows(gpt))])
        cp = gpt.get("campaigns_nov") or []
        if cp:
            o["table"] = dict(head=["Campanha", "Investido", "Impressões", "Cliques", "Conversões"],
                              rows=[[x.get("name"), f_money(x.get("spend"), 2), f_int(x.get("impressions")), f_int(x.get("clicks")), f_int(x.get("conversions"))] for x in cp[:6]])
        o["note"] = n.get("gpt_note")
        others.append(o)
    ta = (meta or {}).get("top_ads_nov") or []
    if ta and c.get("meta") and n.get("top_ads_on_meta"):
        tas = sorted(ta, key=lambda x: -(num(x.get("spend")) or 0))[:8]
        c["meta"]["top_ads"] = [dict(name=x.get("ad") or x.get("name"), results=f_int(x.get("results")), cpr=f_money(x.get("cost_per_result"), 2),
                                     spend=f_money(x.get("spend"), 2), reach=f_int(x.get("reach")), ctr=f_pct(x.get("ctr"))) for x in tas]
        c["meta"]["oct_camps"] = None
        ta = []
    if ta and not n.get("hide_top_ads"):
        ta = sorted(ta, key=lambda x: -(num(x.get("spend")) or 0))[:10]
        others.insert(0, dict(title="Meta Ads · anúncios (criativos) com mais investimento", table=dict(
            head=["Anúncio", "Resultados", "Custo/res.", "Investido", "Alcance", "CTR", "CPC"],
            rows=[[x.get("ad") or x.get("name"), f_int(x.get("results")), f_money(x.get("cost_per_result"), 2), f_money(x.get("spend"), 2),
                   f_int(x.get("reach")), f_pct(x.get("ctr")), f_money(x.get("cpc"), 2)] for x in ta]), note=n.get("top_ads_note")))
    for eb in narr.get("extra_blocks", []):
        o = dict(title=Markup(eb["title"]), note=Markup(eb.get("note", "")) if eb.get("note") else None, h_old=eb.get("h_old"), h_new=eb.get("h_new"))
        if eb.get("rows"):
            o["sections"] = [dict(title=eb.get("sec", eb["title"]), rows=[dict(label=r[0], old=fmt(r[1], r[3]), new=fmt(r[2], r[3]), delta=delta_chip(r[2], r[1], r[4])) for r in eb["rows"]])]
        if eb.get("table"):
            o["table"] = dict(head=eb["table"][0], rows=eb["table"][1])
        if eb.get("kpis"):
            o["kpis"] = [dict(v=k[0], u=k[1], l=k[2], d=Markup(k[3]) if len(k) > 3 else "") for k in eb["kpis"]]
            o["kcls"] = eb.get("kcls", "")
        others.append(o)
    c["others"] = others or None
    names = [o["title"].split(" · ")[0] for o in others]
    c["others_sub"] = ", ".join(names)
    c["others_eyebrow"] = n.get("others_eyebrow") or "Outros canais"
    c["others_title"] = Markup(n.get("others_title") or "Google, YouTube <em>e novos canais</em>")
    if n.get("others_sub"):
        c["others_sub"] = n["others_sub"]

    # ---------------- Black Friday ----------------
    c["bf"] = None
    if bf_on:
        bcs = []
        for x in (bfd.get("campaigns") or []):
            rt = rt_label(x.get("result_type"))
            bcs.append(dict(name=x.get("name"), period=x.get("period"), platform=x.get("platform"), results=f_int(x.get("results")), rtype=rt,
                            cpr=f_money(x.get("cost_per_result"), 2), spend=f_money(x.get("spend"), 2), reach=f_int(x.get("reach")),
                            impr=f_int(x.get("impressions")), ctr=f_pct(x.get("ctr")), cpc=f_money(x.get("cpc"), 2)))
        w = dict(bfd.get("window") or {}); w.update(narr.get("bf_window_override", {}))
        win = []
        for kb, kr, title, kind, good in (("meta_spend_per_day_bf", "meta_spend_per_day_rest", "Investimento Meta / dia", "money", 0),
                                          ("meta_results_per_day_bf", "meta_results_per_day_rest", n.get("bf_results_label", "Resultados Meta / dia"), "dec1", 1),
                                          ("ig_reach_per_day_bf", "ig_reach_per_day_rest", "Alcance Instagram / dia", "int", 1)):
            if num(w.get(kb)) is not None and num(w.get(kr)) is not None:
                win.append(dict(title=title, bf=fmt(w[kb], kind), rest=fmt(w[kr], kind), d=delta_chip(w[kb], w[kr], good, suffix=" na semana da Black")))
        spend_bf = sum(num(x.get("spend")) or 0 for x in (bfd.get("campaigns") or []))
        res_bf = sum(num(x.get("results")) or 0 for x in (bfd.get("campaigns") or []))
        reach_bf = sum(num(x.get("reach")) or 0 for x in (bfd.get("campaigns") or []))
        bk = [dict(v=k[0], u=k[1], l=k[2], d="") for k in n.get("bf_kpis")] if n.get("bf_kpis") else None
        if bk is None:
            bk = []
            if spend_bf:
                bk.append(dict(v=f_money(spend_bf, 2), u="", l="investidos nas campanhas Black/promo", d=""))
            if res_bf:
                bk.append(dict(v=f_int(res_bf), u="", l=n.get("bf_res_label", "resultados gerados"), d=""))
            if res_bf and spend_bf:
                bk.append(dict(v=f_money(spend_bf / res_bf, 2), u="", l="custo médio por resultado", d=""))
            if reach_bf:
                v, u = f_compact(reach_bf)
                bk.append(dict(v=v, u=u, l="pessoas alcançadas", d=""))
        bposts = []
        for p in [p for p in (bfd.get("posts") or []) if not (p.get("caption") or "").startswith("(")][:narr.get("bf_posts_n", 4)]:
            dt = (p.get("date") or "")[:10]
            ms = [(f_int(p.get(k)), lab) for k, lab in (("views", "views"), ("reach", "alcance"), ("interactions", "interações")) if num(p.get(k)) is not None]
            bposts.append(dict(day=dt[8:10] or "—", mon="NOV" if dt[5:7] == "11" else dt[5:7], type=(p.get("type") or "")[:9],
                               caption=(p.get("caption") or "")[:150], ms=ms))
        bfdv = g(meta, "daily_nov", "spend") if meta else None
        ev = [dict(text=Markup(e[0]), strength=e[1] if len(e) > 1 else "forte") for e in narr["bf_evidence"]] if narr.get("bf_evidence") else (bfd.get("evidence") or [])
        c["bf"] = dict(rest_label=narr.get("bf_rest_label", "01 a 19/11"), kpis=bk[:4], camps=bcs[:6], window=win, evidence=ev, posts=bposts,
                       chart=bar_chart(bfdv, width=560, height=95, hl=(19, 29), hl_color="#F5B82E", color="#3A3A48", money=True, bf_marker=True) if (bfdv and n.get("bf_chart", True)) else None,
                       chart_title="Investimento Meta Ads por dia", chart_cap="Em amarelo, a semana da Black (20 a 30/11)")

    ints = []
    for i in d.get("integrations") or []:
        nm = {"facebook_ads": "Meta Ads", "google_adwords": "Google Ads", "instagram_business": "Instagram", "facebook": "Facebook",
              "google_my_business": "Google Meu Negócio", "youtube": "YouTube", "chatgpt_ads": "ChatGPT Ads"}.get(i.get("slug"), i.get("slug"))
        ok = "" if i.get("data_ok", True) else " (sem dados)"
        ints.append(f"{nm} · {i.get('name')}{ok}")
    c["integrations"] = ints
    c["warnings"] = n.get("warnings_public", "")
    return c


def render(slug, narr, out_html):
    env = Environment(loader=FileSystemLoader(HERE), autoescape=True)
    tpl = env.get_template("template.html.j2")
    c = build_client(slug, narr)
    html = tpl.render(c=c)
    open(out_html, "w").write(html)
    return out_html


if __name__ == "__main__":
    from narratives import NARR
    for slug in sys.argv[1:] or NARR.keys():
        print(render(slug, NARR[slug], os.path.join(HERE, f"{slug}.html")))
