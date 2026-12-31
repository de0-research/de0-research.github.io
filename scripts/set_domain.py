#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""De0 Research · GitRank — 사이트 주소(도메인) 일괄 전환.

사용법:
    python3 scripts/set_domain.py https://de0-gitrank.netlify.app/

하는 일
  1) config.js 의 siteUrl 을 새 주소로 바꾼다(런타임 공유 링크의 단일 소스).
  2) index.html 의 canonical · og:url · og:image · twitter:image · JSON-LD url/image 를 새 주소로 맞춘다.
  3) sitemap.xml 의 <loc>·<lastmod>, robots.txt 의 Sitemap 줄을 새 주소로 맞춘다.

주소는 https:// 로 시작하고 끝에 / 가 붙은 형태로 정규화한다.
"""
from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = timezone(timedelta(hours=9))
OLD_HOST_RE = re.compile(r"official|baro222\.github\.io/de0-gitrank|de0-gitrank\.netlify\.app|de0-gitrank\.pages\.dev", re.I)


def normalize(url: str) -> str:
    url = url.strip()
    if not re.match(r"^https?://", url):
        url = "https://" + url
    if not url.endswith("/"):
        url += "/"
    return url


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    site = normalize(sys.argv[1])
    old = None
    cfg_path = os.path.join(ROOT, "config.js")
    with open(cfg_path, encoding="utf-8") as f:
        cfg = f.read()
    m = re.search(r'siteUrl:\s*"([^"]+)"', cfg)
    if m:
        old = m.group(1)
    cfg = re.sub(r'(siteUrl:\s*)"[^"]+"', lambda mm: mm.group(1) + json.dumps(site, ensure_ascii=False), cfg, count=1)
    with open(cfg_path, "w", encoding="utf-8") as f:
        f.write(cfg)

    old = old or site
    old_no_slash = old.rstrip("/")
    site_no_slash = site.rstrip("/")

    # index.html — static SEO 태그 갱신
    hp = os.path.join(ROOT, "index.html")
    with open(hp, encoding="utf-8") as f:
        html = f.read()
    html = html.replace(old, site)
    # 과거 주소 흔적이 남아 있으면 함께 정리
    for pat in (r"https://baro222\.github\.io/de0-gitrank/", r"https://de0-gitrank\.netlify\.app/", r"https://de0-gitrank\.pages\.dev/"):
        if pat != re.escape(site) + "/":
            html = re.sub(pat, site, html)
    with open(hp, "w", encoding="utf-8") as f:
        f.write(html)

    today = datetime.now(KST).strftime("%Y-%m-%d")
    sm = os.path.join(ROOT, "sitemap.xml")
    if os.path.exists(sm):
        with open(sm, encoding="utf-8") as f:
            s = f.read()
        s = re.sub(r"<loc>[^<]+</loc>", f"<loc>{site}</loc>", s)
        s = re.sub(r"<lastmod>[^<]+</lastmod>", f"<lastmod>{today}</lastmod>", s)
        with open(sm, "w", encoding="utf-8") as f:
            f.write(s)

    rb = os.path.join(ROOT, "robots.txt")
    if os.path.exists(rb):
        with open(rb, encoding="utf-8") as f:
            r = f.read()
        r = re.sub(r"(?m)^Sitemap:.*$", f"Sitemap: {site}sitemap.xml", r)
        with open(rb, "w", encoding="utf-8") as f:
            f.write(r)

    print(f"[set_domain] {old_no_slash} -> {site_no_slash}")
    print("  updated: config.js, index.html, sitemap.xml, robots.txt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
