#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""De0 Research GitRank — GitHub 트렌딩 / 오픈소스 순위 수집기.

수집 섹션
  - daily     : https://github.com/trending?since=daily   (HTML 파싱)
  - weekly    : https://github.com/trending?since=weekly  (HTML 파싱)
  - monthly   : https://github.com/trending?since=monthly (HTML 파싱)
  - overall   : GitHub Search API  stars:>50000           (상위 30)
  - ai_skills : GitHub Search API  AI 에이전트/스킬 관련 쿼리 4종 병합 → 상위 20

출력: <repo>/data/trending.json
  - 한 섹션이 실패하면 기존 파일의 해당 섹션 값을 유지한다(부분 성공 허용).
  - 모든 섹션이 실패하고 기존 데이터도 없으면 종료 코드 1.

인증
  - GITHUB_TOKEN 환경변수가 있으면 Search API Authorization 헤더에 사용한다(Actions 기본).
  - 없고 gh CLI 가 로그인되어 있으면 `gh api` 로 대체 호출한다.
  - 둘 다 없으면 비인증 호출(분당 10회 제한).
"""
from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "data", "trending.json")
KST = timezone(timedelta(hours=9))
UA = "De0-GitRank-Trending-Fetcher/1.0 (+https://github.com/Baro222/de0-gitrank)"

TRENDING_BASE = "https://github.com/trending"
API_SEARCH = "https://api.github.com/search/repositories"

# overall / ai_skills 검색 결과에 language_color 가 없어서 쓰는 대표 언어 색상
LANG_COLORS = {
    "Python": "#3572A5", "TypeScript": "#3178c6", "JavaScript": "#f1e05a",
    "Go": "#00ADD8", "Rust": "#dea584", "Java": "#b07219", "C": "#555555",
    "C++": "#f34b7d", "C#": "#178600", "Shell": "#89e051", "Dart": "#00B4AB",
    "Ruby": "#701516", "PHP": "#4F5D95", "Kotlin": "#A97BFF", "Swift": "#F05138",
    "HTML": "#e34c26", "CSS": "#563d7c", "MDX": "#fcb32c", "Vue": "#41b883",
    "Jupyter Notebook": "#DA5B0B", "Svelte": "#ff3e00", "Zig": "#ec915c",
    "Lua": "#000080", "Scala": "#c22d40", "Elixir": "#6e4a7e", "Haskell": "#5e5086",
    "Objective-C": "#438eff", "R": "#198CE7", "Perl": "#0298c3", "Nix": "#7e7eff",
}
DEFAULT_LANG_COLOR = "#4F6B63"

AI_QUERIES = [
    "topic:ai-agent",
    "topic:claude-code",
    "topic:llm-skills",
    '"agent skills" in:name,description',
]

ART_RE = re.compile(r'<article\b[^>]*class="[^"]*Box-row[^"]*"[^>]*>(.*?)</article>', re.S)
SVG_RE = re.compile(r"<svg\b.*?</svg>", re.S)
TAG_RE = re.compile(r"<[^>]+>")


# --------------------------------------------------------------------------- #
# HTTP helpers
# --------------------------------------------------------------------------- #
def http_get(url: str, headers: dict | None = None, timeout: int = 30, retries: int = 3) -> str:
    hdrs = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"}
    if headers:
        hdrs.update(headers)
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                return raw.decode("utf-8", errors="replace")
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            print(f"[warn] GET {url} 실패 ({attempt}/{retries}): {exc}", file=sys.stderr)
            time.sleep(1.5 * attempt)
    raise RuntimeError(f"GET failed: {url}: {last_err}")


def api_search(query: str, per_page: int = 30) -> list[dict]:
    """GitHub repository search API 호출 → items 목록."""
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        url = API_SEARCH + "?" + urllib.parse.urlencode(
            {"q": query, "sort": "stars", "order": "desc", "per_page": per_page}
        )
        body = http_get(
            url,
            headers={
                "Accept": "application/vnd.github+json",
                "Authorization": f"Bearer {token}",
                "X-GitHub-Api-Version": "2022-11-28",
            },
        )
        return json.loads(body).get("items", [])

    # 로컬 실행 편의: gh CLI 인증을 빌려 호출
    if shutil.which("gh"):
        try:
            r = subprocess.run(
                [
                    "gh", "api", "-X", "GET", "search/repositories",
                    "-f", f"q={query}", "-f", "sort=stars", "-f", "order=desc",
                    "-f", f"per_page={per_page}",
                ],
                capture_output=True, text=True, timeout=60,
            )
            if r.returncode == 0:
                return json.loads(r.stdout).get("items", [])
            print(f"[warn] gh api 실패: {r.stderr.strip()[:200]}", file=sys.stderr)
        except Exception as exc:  # noqa: BLE001
            print(f"[warn] gh api 예외: {exc}", file=sys.stderr)

    # 비인증 fallback
    url = API_SEARCH + "?" + urllib.parse.urlencode(
        {"q": query, "sort": "stars", "order": "desc", "per_page": per_page}
    )
    body = http_get(url, headers={"Accept": "application/vnd.github+json"})
    return json.loads(body).get("items", [])


# --------------------------------------------------------------------------- #
# Parsers
# --------------------------------------------------------------------------- #
def _clean(s: str) -> str:
    s = TAG_RE.sub(" ", s)
    s = html.unescape(s)
    return " ".join(s.split())


def _to_int(s: str | None) -> int:
    if not s:
        return 0
    return int(re.sub(r"[^\d]", "", s) or 0)


def parse_trending(page: str, period_label: str) -> list[dict]:
    """GitHub Trending HTML → 리포지토리 목록."""
    items: list[dict] = []
    for idx, seg in enumerate(ART_RE.findall(page), start=1):
        m = re.search(r'<h2[^>]*>.*?<a[^>]*href="/([^/"?\s]+)/([^/"?\s]+)"', seg, re.S)
        if not m:
            continue
        owner, repo = m.group(1), m.group(2)

        dm = re.search(r'<p[^>]*class="[^"]*col-9[^"]*"[^>]*>(.*?)</p>', seg, re.S)
        desc = _clean(dm.group(1)) if dm else ""

        lm = re.search(r'itemprop="programmingLanguage"[^>]*>([^<]+)<', seg)
        language = html.unescape(lm.group(1)).strip() if lm else None

        cm = re.search(r'repo-language-color"[^>]*background-color:\s*(#[0-9A-Fa-f]{3,8})', seg)
        color = cm.group(1) if cm else (LANG_COLORS.get(language or "", DEFAULT_LANG_COLOR))

        plain = SVG_RE.sub("", seg)
        sm = re.search(r'href="/[^"]+/stargazers"[^>]*>\s*([\d,]+)\s*</a>', plain)
        fm = re.search(r'href="/[^"]+/forks"[^>]*>\s*([\d,]+)\s*</a>', plain)
        pm = re.search(r"([\d,]+)\s*stars\s+(?:today|this week|this month)", plain)

        items.append({
            "rank": idx,
            "owner": owner,
            "repo": repo,
            "full_name": f"{owner}/{repo}",
            "url": f"https://github.com/{owner}/{repo}",
            "description": desc,
            "language": language,
            "language_color": color,
            "stars_total": _to_int(sm.group(1) if sm else None),
            "forks": _to_int(fm.group(1) if fm else None),
            "stars_period": _to_int(pm.group(1) if pm else None),
            "period_label": period_label,
        })
    # rank 는 빠진 항목이 있으면 다시 매긴다
    for i, it in enumerate(items, start=1):
        it["rank"] = i
    return items


def from_api_item(it: dict, rank: int) -> dict:
    full = it.get("full_name", "")
    owner, _, repo = full.partition("/")
    lang = it.get("language")
    return {
        "rank": rank,
        "owner": owner,
        "repo": repo,
        "full_name": full,
        "url": it.get("html_url") or f"https://github.com/{full}",
        "description": " ".join((it.get("description") or "").split()),
        "language": lang,
        "language_color": LANG_COLORS.get(lang or "", DEFAULT_LANG_COLOR),
        "stars_total": int(it.get("stargazers_count") or 0),
        "forks": int(it.get("forks_count") or 0),
        "stars_period": None,
        "period_label": None,
    }


# --------------------------------------------------------------------------- #
# Section fetchers
# --------------------------------------------------------------------------- #
def fetch_trending(since: str, period_label: str) -> list[dict]:
    url = f"{TRENDING_BASE}?since={since}"
    page = http_get(url)
    items = parse_trending(page, period_label)
    if not items:
        raise RuntimeError(f"trending page returned 0 repositories ({url})")
    return items


def fetch_overall() -> list[dict]:
    items = api_search("stars:>50000", per_page=30)
    items = sorted(items, key=lambda x: -int(x.get("stargazers_count") or 0))[:30]
    if not items:
        raise RuntimeError("overall search returned 0 repositories")
    return [from_api_item(it, i) for i, it in enumerate(items, start=1)]


def fetch_ai_skills() -> list[dict]:
    merged: dict[str, dict] = {}
    errors = []
    for q in AI_QUERIES:
        try:
            items = api_search(q, per_page=30)
            for it in items:
                merged[it["full_name"]] = it
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{q}: {exc}")
        time.sleep(1.0)  # search API 분당 한도 보호
    if not merged:
        raise RuntimeError("ai_skills search returned 0 repositories: " + "; ".join(errors))
    top = sorted(merged.values(), key=lambda x: -int(x.get("stargazers_count") or 0))[:20]
    return [from_api_item(it, i) for i, it in enumerate(top, start=1)]


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def load_existing() -> dict:
    try:
        with open(OUT_PATH, encoding="utf-8") as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return {}


def collect_languages(data: dict) -> list[str]:
    seen: dict[str, int] = {}
    for key in ("daily", "weekly", "monthly", "overall", "ai_skills"):
        for it in data.get(key, []) or []:
            lang = it.get("language")
            if lang:
                seen[lang] = seen.get(lang, 0) + 1
    return [k for k, _ in sorted(seen.items(), key=lambda kv: (-kv[1], kv[0]))]


def main() -> int:
    existing = load_existing()
    data: dict = {k: existing.get(k, []) for k in ("daily", "weekly", "monthly", "overall", "ai_skills")}

    jobs = [
        ("daily", lambda: fetch_trending("daily", "오늘")),
        ("weekly", lambda: fetch_trending("weekly", "이번 주")),
        ("monthly", lambda: fetch_trending("monthly", "이번 달")),
        ("overall", fetch_overall),
        ("ai_skills", fetch_ai_skills),
    ]
    ok_count = 0
    for key, fn in jobs:
        try:
            items = fn()
            data[key] = items
            ok_count += 1
            print(f"[ok] {key}: {len(items)} repos")
        except Exception as exc:  # noqa: BLE001
            prev = len(data.get(key) or [])
            print(f"[fail] {key}: {exc} — 이전 데이터 {prev}건 유지", file=sys.stderr)

    if ok_count == 0 and not any(data.get(k) for k in data):
        print("[fatal] 모든 섹션 실패, 기존 데이터도 없음", file=sys.stderr)
        return 1

    now_kst = datetime.now(KST)
    data["updated_at_kst"] = now_kst.strftime("%Y-%m-%d %H:%M KST")
    data["updated_at_iso"] = now_kst.isoformat(timespec="seconds")
    data["updated_at_utc"] = now_kst.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    data["counts"] = {k: len(data.get(k) or []) for k in ("daily", "weekly", "monthly", "overall", "ai_skills")}
    data["languages"] = collect_languages(data)

    ordered = {
        "updated_at_kst": data["updated_at_kst"],
        "updated_at_iso": data["updated_at_iso"],
        "updated_at_utc": data["updated_at_utc"],
        "counts": data["counts"],
        "languages": data["languages"],
        "daily": data["daily"],
        "weekly": data["weekly"],
        "monthly": data["monthly"],
        "overall": data["overall"],
        "ai_skills": data["ai_skills"],
    }
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    tmp = OUT_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(ordered, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, OUT_PATH)
    print(f"[done] wrote {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes) · counts={ordered['counts']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
