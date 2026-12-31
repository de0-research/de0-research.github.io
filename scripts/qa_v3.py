# -*- coding: utf-8 -*-
"""De0 GitRank v3 — 라이브/로컬 Playwright QA.

사용: python3 qa_v3.py <URL> <OUT_DIR> [--full]
검증: 콘솔/페이지 에러 0 · 실패 요청 0 · 1440/390 가로 넘침 0 · 비교함(3개→모달→URL 재진입)
      · TOP3 · 상세 모달(왜 떴나·주의할 점·난이도·대체/유사·스파크라인·복사) · OG/JSON-LD/canonical
      · sitemap/robots 200 · 키보드 이동 · 라이트/다크 · 저장함 공유/JSON · t.me 0 · 푸터
"""
import json
import os
import re
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/outputs/de0-gitrank"
TAG = sys.argv[3] if len(sys.argv) > 3 else "v3"

report = {"url": URL, "console_errors": [], "page_errors": [], "failed_requests": [], "checks": {}}
C = report["checks"]


def norm(link):
    """config.js 의 siteUrl(운영 주소) 로 만들어진 공유 링크를 현재 QA 대상 주소로 바꾼다."""
    import re as _re
    return _re.sub(r"^https?://[^/]+/de0-gitrank/", URL.rstrip("/") + "/", link)


def hook(pg, label):
    pg.on("console", lambda m: report["console_errors"].append(label + ": " + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: report["page_errors"].append(label + ": " + str(e)))
    pg.on("requestfailed", lambda r: report["failed_requests"].append(label + ": " + r.url + " :: " + str(r.failure)))


with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--font-render-hinting=none"])

    # ------------------------------------------------------------ desktop 1440 (light)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1,
                        locale="ko-KR", color_scheme="light", permissions=["clipboard-read", "clipboard-write"])
    pg = ctx.new_page()
    hook(pg, "desktop")
    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_selector("#repoTbody .repo-row")
    pg.wait_for_timeout(600)

    C["desktop"] = pg.evaluate("""() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        rows: document.querySelectorAll('#repoTbody .repo-row').length,
        cards: document.querySelectorAll('#cardList .repo-card').length,
        top3: document.querySelectorAll('#top3Grid .top3-card').length,
        top3Visible: !document.getElementById('top3Section').hidden,
        skeletonHidden: document.getElementById('skeleton').hidden,
        tableHidden: document.getElementById('tableCard').hidden,
        updated: document.getElementById('updatedAt').textContent,
        theme: document.documentElement.getAttribute('data-theme'),
        compareBtns: document.querySelectorAll('[data-compare]').length,
        diffPills: document.querySelectorAll('.repo-row .diff-pill').length,
        sparkSvgInDom: document.querySelectorAll('.spark-svg').length,
        tmeLinks: document.querySelectorAll('a[href*="t.me"]').length,
        footerDm: document.querySelector('.footer-dm-body') ? document.querySelector('.footer-dm-body').textContent.trim() : '',
        metaDesc: document.querySelector('meta[name="description"]').content.length,
        canonical: document.querySelector('link[rel="canonical"]').href,
        ogImage: document.querySelector('meta[property="og:image"]').content,
        ogTitle: document.querySelector('meta[property="og:title"]').content,
        twitterCard: document.querySelector('meta[name="twitter:card"]').content,
        jsonLd: (() => { try { const j = JSON.parse(document.getElementById('jsonLd').textContent); return j['@type'] + '|' + j.url; } catch (e) { return 'ERR ' + e; } })(),
        theadPos: getComputedStyle(document.querySelector('.repo-table thead th')).position,
        theadTop: getComputedStyle(document.querySelector('.repo-table thead th')).top,
    })""")
    pg.screenshot(path=f"{OUT}/qa_{TAG}_desktop_light.png", full_page=True)

    # sticky header check: scroll down and see thead within viewport
    pg.evaluate("window.scrollTo(0, 1500)")
    pg.wait_for_timeout(350)
    C["sticky"] = pg.evaluate("""() => {
        const th = document.querySelector('.repo-table thead th');
        const r = th.getBoundingClientRect();
        const tb = document.querySelector('.topbar').getBoundingClientRect();
        return {thTop: Math.round(r.top), thVisible: r.top >= 0 && r.top < 200, topbarBottom: Math.round(tb.bottom), scrollY: Math.round(window.scrollY)};
    }""")
    pg.evaluate("window.scrollTo(0, 0)")
    pg.wait_for_timeout(200)

    # keyboard: ArrowDown x2 -> .is-kb, Enter -> modal, Escape -> closed
    pg.keyboard.press("ArrowDown")
    pg.keyboard.press("ArrowDown")
    pg.wait_for_timeout(150)
    kb = pg.evaluate("""() => { const el = document.querySelector('.is-kb'); return {hl: !!el, full: el ? el.getAttribute('data-full') : null}; }""")
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(350)
    kb["modalOpen"] = pg.evaluate("() => document.getElementById('repoModal').open")
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(350)
    kb["modalClosedByEsc"] = pg.evaluate("() => !document.getElementById('repoModal').open")
    # '/' focuses search
    pg.keyboard.press("/")
    pg.wait_for_timeout(150)
    kb["slashFocus"] = pg.evaluate("() => document.activeElement && document.activeElement.id === 'searchInput'")
    C["keyboard"] = kb
    pg.evaluate("document.activeElement && document.activeElement.blur()")

    # detail modal from first row
    pg.click("#repoTbody .repo-row")
    pg.wait_for_timeout(400)
    C["modal"] = pg.evaluate("""() => {
        const mc = document.getElementById('modalContent');
        const txt = mc.textContent;
        return {
            open: document.getElementById('repoModal').open,
            hasWhy: txt.includes('왜 떴나'),
            hasCaveat: txt.includes('주의할 점'),
            hasDiff: txt.includes('설치 난이도'),
            hasAlt: txt.includes('대체 / 유사'),
            whyLen: (mc.querySelector('.m-review-item .m-review-p') || {}).textContent ? mc.querySelector('.m-review-item .m-review-p').textContent.length : 0,
            sparkSvg: mc.querySelectorAll('.spark-svg').length,
            sparkDots: mc.querySelectorAll('.spark-dot').length,
            sparkBadge: mc.querySelector('.spark-badge') ? mc.querySelector('.spark-badge').textContent : '',
            diffPill: mc.querySelector('.diff-pill') ? mc.querySelector('.diff-pill').textContent : '',
            hasCompareBtn: !!document.getElementById('modalCompare'),
            cloneCmd: (document.getElementById('cloneCmd') || {}).textContent || '',
            altText: (mc.querySelectorAll('.m-review-item .m-review-p')[2] || {}).textContent || '',
        };
    }""")
    pg.click("#copyBtn")
    pg.wait_for_timeout(250)
    C["modal"]["copyBtnText"] = pg.evaluate("() => document.getElementById('copyBtn').textContent")
    # add to compare from modal
    pg.click("#modalCompare")
    pg.wait_for_timeout(250)
    C["modal"]["compareBtnAfter"] = pg.evaluate("() => document.getElementById('modalCompare').textContent")
    pg.click("#modalClose")
    pg.wait_for_timeout(300)

    # compare flow: add 2 more rows (total 3), check bar, 4th click blocked toast
    pg.click("#repoTbody .repo-row:nth-child(2) .cmp-btn")
    pg.wait_for_timeout(200)
    pg.click("#repoTbody .repo-row:nth-child(3) .cmp-btn")
    pg.wait_for_timeout(200)
    pg.click("#repoTbody .repo-row:nth-child(4) .cmp-btn")
    pg.wait_for_timeout(250)
    C["compare_bar"] = pg.evaluate("""() => ({
        visible: !document.getElementById('compareBar').hidden,
        chips: document.querySelectorAll('#compareChips .cmp-chip').length,
        openBtn: document.getElementById('compareOpenBtn').textContent,
        openDisabled: document.getElementById('compareOpenBtn').disabled,
        toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent,
        pressed: document.querySelectorAll('.repo-row .cmp-btn[aria-pressed="true"]').length,
        bodyPad: getComputedStyle(document.body).paddingBottom,
    })""")
    pg.click("#compareOpenBtn")
    pg.wait_for_timeout(450)
    C["compare_modal"] = pg.evaluate("""() => {
        const cm = document.getElementById('compareModal');
        const tbl = document.querySelector('#compareContent .cmp-table');
        const labels = Array.from(document.querySelectorAll('#compareContent .cmp-k')).map(x => x.textContent);
        return {
            open: cm.open,
            title: document.getElementById('compareTitle').textContent,
            cols: document.querySelectorAll('#compareContent thead th').length - 1,
            rows: tbl ? tbl.querySelectorAll('tbody tr').length : 0,
            labels: labels,
            hasWhy: labels.includes('왜 떴나'),
            hasCaveat: labels.includes('주의할 점'),
            hasDiff: labels.includes('설치 난이도'),
            hasTrend: labels.includes('스타 추이'),
            sparkSvg: document.querySelectorAll('#compareContent .spark-svg').length,
            scrollW: document.querySelector('#compareContent .cmp-scroll').scrollWidth,
            clientW: document.querySelector('#compareContent .cmp-scroll').clientWidth,
            url: window.location.href,
        };
    }""")
    pg.screenshot(path=f"{OUT}/qa_{TAG}_compare.png", full_page=False)
    # copy compare link -> clipboard
    pg.click("#compareLinkBtn")
    pg.wait_for_timeout(300)
    cmp_link = norm(pg.evaluate("() => navigator.clipboard.readText()"))
    C["compare_link"] = cmp_link
    pg.click("#compareDoneBtn")
    pg.wait_for_timeout(300)
    C["after_compare_close"] = pg.evaluate("() => !document.getElementById('compareModal').open")
    ctx.close()

    # ------------------------------------------------------------ re-enter via compare URL (new context, clean storage)
    ctx2 = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="ko-KR")
    pg2 = ctx2.new_page()
    hook(pg2, "reenter")
    pg2.goto(cmp_link, wait_until="networkidle")
    pg2.wait_for_timeout(900)
    C["reenter"] = pg2.evaluate("""() => ({
        url: window.location.href,
        modalOpen: document.getElementById('compareModal').open,
        cols: document.querySelectorAll('#compareContent thead th').length - 1,
        barChips: document.querySelectorAll('#compareChips .cmp-chip').length,
        title: document.getElementById('compareTitle').textContent,
    })""")
    ctx2.close()

    # ------------------------------------------------------------ filter/view share URL re-enter + saved share
    ctx3 = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="ko-KR",
                         permissions=["clipboard-read", "clipboard-write"], accept_downloads=True)
    pg3 = ctx3.new_page()
    hook(pg3, "share")
    pg3.goto(URL, wait_until="networkidle")
    pg3.wait_for_selector("#repoTbody .repo-row")
    pg3.wait_for_timeout(500)
    # filter: lang=Python + period weekly via UI
    pg3.click('#periodTabs .period[data-period="weekly"]')
    pg3.wait_for_timeout(300)
    pg3.select_option("#filterLang", "Python")
    pg3.wait_for_timeout(300)
    pg3.click("#shareViewBtn")
    pg3.wait_for_timeout(300)
    view_link = norm(pg3.evaluate("() => navigator.clipboard.readText()"))
    C["view_share_link"] = view_link
    pg3.goto(view_link, wait_until="networkidle")
    pg3.wait_for_selector("#repoTbody .repo-row")
    pg3.wait_for_timeout(500)
    C["view_reenter"] = pg3.evaluate("""() => ({
        periodActive: (document.querySelector('#periodTabs .period.is-active') || {}).textContent,
        lang: document.getElementById('filterLang').value,
        rows: document.querySelectorAll('#repoTbody .repo-row').length,
        top3: document.querySelectorAll('#top3Grid .top3-card').length,
        heading: document.getElementById('listHeading').textContent,
    })""")

    # saved: save 2 projects, saved tab, share link, export json, re-enter saved link in fresh context
    pg3.goto(URL, wait_until="networkidle")
    pg3.wait_for_selector("#repoTbody .repo-row")
    pg3.wait_for_timeout(400)
    pg3.click("#repoTbody .repo-row:nth-child(1) .save-btn")
    pg3.click("#repoTbody .repo-row:nth-child(2) .save-btn")
    pg3.wait_for_timeout(200)
    pg3.click('#mainNav .navtab[data-tab="saved"]')
    pg3.wait_for_timeout(400)
    C["saved_tab"] = pg3.evaluate("""() => ({
        rows: document.querySelectorAll('#repoTbody .repo-row').length,
        toolsVisible: !document.getElementById('savedTools').hidden,
        count: document.querySelector('.nav-count[data-count="saved"]').textContent,
    })""")
    pg3.click("#savedShareBtn")
    pg3.wait_for_timeout(300)
    saved_link = norm(pg3.evaluate("() => navigator.clipboard.readText()"))
    C["saved_share_link"] = saved_link
    with pg3.expect_download() as dl:
        pg3.click("#savedExportBtn")
    download = dl.value
    export_path = f"{OUT}/qa_{TAG}_saved_export.json"
    download.save_as(export_path)
    C["export"] = {"filename": download.suggested_filename, "bytes": os.path.getsize(export_path),
                   "content": json.load(open(export_path, encoding="utf-8"))}
    # import into new context
    ctx4 = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="ko-KR")
    pg4 = ctx4.new_page()
    hook(pg4, "saved")
    pg4.goto(URL, wait_until="networkidle")
    pg4.wait_for_selector("#repoTbody .repo-row")
    pg4.wait_for_timeout(400)
    pg4.click('#mainNav .navtab[data-tab="saved"]')
    pg4.wait_for_timeout(300)
    pg4.set_input_files("#savedImportInput", export_path)
    pg4.wait_for_timeout(500)
    C["import"] = pg4.evaluate("""() => ({
        count: document.querySelector('.nav-count[data-count="saved"]').textContent,
        rows: document.querySelectorAll('#repoTbody .repo-row').length,
        toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent,
    })""")
    # saved share link in fresh context
    pg4.goto(saved_link, wait_until="networkidle")
    pg4.wait_for_selector("#repoTbody .repo-row")
    pg4.wait_for_timeout(500)
    C["saved_share_reenter"] = pg4.evaluate("""() => ({
        tab: (document.querySelector('#mainNav .navtab.is-active') || {}).textContent.trim(),
        heading: document.getElementById('listHeading').textContent,
        rows: document.querySelectorAll('#repoTbody .repo-row').length,
        noticeVisible: !document.getElementById('sharedNotice').hidden,
        notice: document.getElementById('sharedNoticeText').textContent,
        localSavedCount: document.querySelector('.nav-count[data-count="saved"]').textContent,
    })""")
    ctx4.close()

    # dark mode toggle + screenshot
    pg3.goto(URL, wait_until="networkidle")
    pg3.wait_for_selector("#repoTbody .repo-row")
    pg3.wait_for_timeout(400)
    pg3.click("#themeToggle")
    pg3.wait_for_timeout(400)
    C["dark"] = pg3.evaluate("""() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        bg: getComputedStyle(document.body).backgroundColor,
        ink: getComputedStyle(document.body).color,
        stored: localStorage.getItem('de0-gitrank-theme'),
        themeColorMeta: document.querySelector('meta[name="theme-color"]').content,
        sparkStrokeAfterTheme: (() => { const el = document.querySelector('.spark-line'); return el ? getComputedStyle(el).stroke : 'no-spark-in-dom'; })(),
    })""")
    pg3.screenshot(path=f"{OUT}/qa_{TAG}_desktop_dark.png", full_page=True)
    # compare modal in dark
    pg3.click("#repoTbody .repo-row:nth-child(1) .cmp-btn")
    pg3.click("#repoTbody .repo-row:nth-child(2) .cmp-btn")
    pg3.wait_for_timeout(250)
    pg3.click("#compareOpenBtn")
    pg3.wait_for_timeout(400)
    pg3.screenshot(path=f"{OUT}/qa_{TAG}_compare_dark.png", full_page=False)
    ctx3.close()

    # ------------------------------------------------------------ mobile 390
    ctxm = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR",
                         is_mobile=True, has_touch=True, permissions=["clipboard-read", "clipboard-write"])
    pgm = ctxm.new_page()
    hook(pgm, "mobile")
    pgm.goto(URL, wait_until="networkidle")
    pgm.wait_for_selector("#cardList .repo-card")
    pgm.wait_for_timeout(600)
    C["mobile"] = pgm.evaluate("""() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        cards: document.querySelectorAll('#cardList .repo-card').length,
        top3: document.querySelectorAll('#top3Grid .top3-card').length,
        top3ScrollW: document.getElementById('top3Grid').scrollWidth,
        top3ClientW: document.getElementById('top3Grid').clientWidth,
        tableVisible: getComputedStyle(document.getElementById('tableCard')).display,
        cardDisplay: getComputedStyle(document.getElementById('cardList')).display,
        cmpBtns: document.querySelectorAll('#cardList .cmp-btn').length,
    })""")
    pgm.screenshot(path=f"{OUT}/qa_{TAG}_mobile.png", full_page=True)
    # mobile modal
    pgm.click("#cardList .repo-card:nth-child(1)")
    pgm.wait_for_timeout(450)
    C["mobile_modal"] = pgm.evaluate("""() => ({
        open: document.getElementById('repoModal').open,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        scrollW: document.querySelector('#repoModal .modal-card').scrollWidth,
        clientW: document.querySelector('#repoModal .modal-card').clientWidth,
        sparkSvg: document.querySelectorAll('#modalContent .spark-svg').length,
    })""")
    pgm.screenshot(path=f"{OUT}/qa_{TAG}_mobile_modal.png", full_page=False)
    pgm.click("#modalClose")
    pgm.wait_for_timeout(300)
    # mobile compare
    pgm.click("#cardList .repo-card:nth-child(1) .cmp-btn")
    pgm.click("#cardList .repo-card:nth-child(2) .cmp-btn")
    pgm.wait_for_timeout(300)
    pgm.click("#compareOpenBtn")
    pgm.wait_for_timeout(450)
    C["mobile_compare"] = pgm.evaluate("""() => ({
        open: document.getElementById('compareModal').open,
        pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        modalScrollW: document.querySelector('#compareModal .modal-card').scrollWidth,
        modalClientW: document.querySelector('#compareModal .modal-card').clientWidth,
    })""")
    pgm.screenshot(path=f"{OUT}/qa_{TAG}_mobile_compare.png", full_page=False)
    ctxm.close()

    # ------------------------------------------------------------ HTTP resources
    req = ctx2.request if False else b.new_context().request
    for path in ("sitemap.xml", "robots.txt", "assets/og-image.png", "config.js", "netlify.toml"):
        try:
            r = req.get(URL.rstrip("/") + "/" + path)
            C.setdefault("http", {})[path] = r.status
        except Exception as exc:  # noqa: BLE001
            C.setdefault("http", {})[path] = "ERR " + str(exc)
    b.close()

report["ok"] = (
    not report["console_errors"] and not report["page_errors"] and not report["failed_requests"]
    and not C["desktop"]["overflow"] and not C["mobile"]["overflow"]
)
print(json.dumps(report, ensure_ascii=False, indent=1))
with open(f"{OUT}/qa_{TAG}_report.json", "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=1)
