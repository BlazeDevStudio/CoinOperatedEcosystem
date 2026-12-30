"""Package the supplied LPB source intact, with native Blaze fallback dialogs."""
import re
from zipfile import ZipFile


def owner_portal(archive, base):
    folder = "PORTAL DESIGN/15.3 BLUE/"
    with ZipFile(archive) as source:
        template = source.read(folder + "15.3 BLUE HTML.txt").decode("utf-8-sig")
        css = source.read(folder + "15.3 BLUE CSS.css").decode("utf-8-sig")
        gif = next(n for n in source.namelist() if n.lower().endswith("/insertcoin.gif"))
        animation = source.read(gif)

    raw_template, raw_css = template, css

    def opening(marker):
        return re.search(r'<div\b[^>]*' + re.escape(marker) + r'[^>]*>', template).group()

    # Keep the owner's card, announcement, action rows, button classes and modal frame.
    # Render only guest functions with a corresponding router handler.
    def action(marker, button, label, theme=""):
        tag = opening('id="' + marker + '"')
        original = template.split(tag, 1)[1]
        classes = re.search(r'<button\b[^>]*class="([^"]+)"', original).group(1)
        attr = ' data-theme="' + theme + '"' if theme else ''
        return f'{tag}<div class="col-md-12"><button type="button" class="{classes}" id="{button}"{attr}>{label}</button></div></div>'

    card = opening('class="card shadow mt-5"').replace("<div ", '<main ').replace('card shadow', 'shell card shadow')
    alert = opening('class="alert alert-danger')
    coin = action("insert_coin_animation", "insert", "Insert Coin", "coin_label")
    rates = action("pfuncwifi", "view-rates", "Wi-Fi rates", "buy_label")
    pause = action("pcheck", "pause", "Pause time")
    pause = pause.replace('</button>', '</button><button type="button" class="btn button-rnd" id="resume">Resume time</button>')
    modal = opening('class="modal-content" style="box-shadow: 1px 1px 5px #0000FF')
    head = base.split("<body>", 1)[0]
    html = head + f"""<body><div class="container text-center">{card}
<header data-part="header">{alert}<marquee data-theme="tagline">Insert a coin to connect.</marquee></div>
<h1 data-theme="brand">Blaze PisoWiFi</h1></header>
<section class="hero-card" data-part="purchase"><div id="state" role="status">Connecting</div><small>IP <span id="client-ip">…</span> · MAC <span id="client-mac">…</span></small><div id="timesign">Time remaining</div><b id="time">00:00</b><div id="rate"></div>{coin}</section>
<div data-part="session-controls" id="pause-controls">{pause}</div>
<output data-part="session-message" id="session-msg" aria-live="polite"></output>
<section data-part="rates">{rates}<dialog id="rates-panel"><h2 data-theme="buy_label">Wi-Fi rates</h2><p id="rate-detail"></p><button id="close-rates">Close rates</button></dialog></section>
<dialog data-part="coin-dialog" id="coin-panel" aria-labelledby="coin-title">{modal}<button class="close" aria-label="Close coin window">×</button><h2 id="coin-title" data-theme="coin_label">Insert Coin</h2>
<img class="coin-animation" alt="" src="coin-insert.gif"><label>Coin slot <select id="slot"></select></label><button class="action primary" id="open" disabled>Open coin slot</button><button type="button" id="done">Done</button><output id="message" aria-live="polite"></output></div></dialog>
<!--VOUCHER--><section data-part="details" id="details"><h2 data-theme="details_title">Connection details</h2><small>Portal host</small><div id="gateway"></div></section>
<footer data-part="footer" class="footer"><span data-theme="footer">Powered by Blaze PisoWiFi</span><a class="operator" href="/admin/">Operator sign-in</a></footer></main></div><script src="/customer.js"></script></body></html>"""
    css += """
*{box-sizing:border-box}body{margin:0;background:var(--bg,#000);color:var(--text,#fff);font:16px/1.45 system-ui,sans-serif}.container{text-align:center;padding:30px 12px}
.shell{position:relative;isolation:isolate;max-width:500px;margin:auto;padding:12px 14px 20px;border:1px solid}.shell>*{position:relative}
.shell:before,.shell:after{pointer-events:none}.shell:before{display:none}.shell:after{inset:0;width:auto;height:auto;background:transparent;box-shadow:0 0 22px #0000ff;filter:none}
.alert{border:1px solid;padding:.45rem}.shell h1{font-size:1.35rem;margin:18px 0 4px}.shell h2{font-size:1.05rem}
#state{color:var(--accent2,cyan);font-weight:750}#timesign,small{font-size:.78rem;text-transform:uppercase}
#time{display:block;color:var(--accent2,cyan);font-size:2.5rem;font-variant-numeric:tabular-nums}#rate{margin-bottom:18px}
button,select,input{font:inherit;padding:.6rem .8rem;border-radius:4px}button{cursor:pointer}button:disabled{opacity:.48;cursor:default}
.shell .button-rnd{min-width:0!important;width:min(100%,300px);max-width:100%!important;letter-spacing:.055em}
#pause:disabled,#resume:disabled{display:none}#pause:disabled:has(+ #resume:disabled){display:inline-block}
#voucher-panel,.footer,#details{margin:1.1rem auto 0}#voucher-panel input{width:min(60%,205px)}
dialog{color:white;background:#000;border:2px solid #f00;border-radius:16px;padding:1rem;width:min(92vw,400px);text-align:center;max-height:90vh;overflow:auto}
dialog::backdrop{background:#000a}.modal-content{padding:1rem}.close{float:right}.coin-animation{display:block;max-width:100%;max-height:22vh;margin:auto}dialog label,output,.operator{display:block;margin:.5rem auto;overflow-wrap:anywhere}a{color:var(--accent2,cyan)}
[hidden]{display:none!important}@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important}marquee{display:block}}
"""
    # The supplied stylesheet has fixed palette values. Bind the two accent colors
    # so publishing designer changes still updates the imported template.
    css = re.sub(r"#0000ff\b", "var(--accent,#0000ff)", css, flags=re.I)
    css = css.replace('var(--accent,var(--accent,#0000ff))', 'var(--accent,#0000ff)')
    return html, css, animation, raw_template, raw_css
