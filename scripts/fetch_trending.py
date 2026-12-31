#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""De0 Research GitRank v3 — GitHub 트렌딩 / 오픈소스 순위 수집기.

수집 섹션
  - daily     : https://github.com/trending?since=daily   (HTML 파싱)
  - weekly    : https://github.com/trending?since=weekly  (HTML 파싱)
  - monthly   : https://github.com/trending?since=monthly (HTML 파싱)
  - overall   : GitHub Search API  stars:>50000           (상위 30)
  - ai_skills : GitHub Search API  AI 에이전트/스킬 관련 쿼리 4종 병합 → 상위 20

v2 보강
  - 모든 리포에 GitHub REST API(`/repos/{owner}/{repo}`)로 license / avatar_url / topics /
    pushed_at / open_issues_count 보강(토큰 있으면 5,000 req/hr, 없으면 gh CLI → 비인증 fallback).
  - data/ko_cache.json 의 한국어 한 줄 설명(desc_ko)·디제로 한줄평(why_hot, caveat, difficulty, alt)과
    이용 요금·인증·카테고리 보정을 병합. 캐시에 없는 새 리포는 휴리스틱으로 채우고,
    이전 trending.json 의 값을 재사용한다.
  - 일별 스타 추이용 star_history(최근 14일, 날짜 → {full_name: stars_total})를
    trending.json 안에 누적한다(워크플로가 trending.json 만 커밋해도 이어짐).
  - 전일 스냅샷 대비 순위 변동(rank_delta: +면 상승, -면 하락, null)과 신규(is_new) 계산.
    스냅샷은 trending.json 의 `snapshots`(최근 14일)에 함께 저장해(워크플로가 trending.json 만
    커밋해도 다음 날 비교가 이어짐) `data/history/YYYY-MM-DD.json` 에도 기록한다.
  - 한 섹션이 실패하면 기존 파일의 해당 섹션 값을 유지한다(부분 성공 허용).
  - 모든 섹션이 실패하고 기존 데이터도 없으면 종료 코드 1.

인증
  - GITHUB_TOKEN 환경변수가 있으면 API Authorization 헤더에 사용한다(Actions 기본).
  - 없고 gh CLI 가 로그인되어 있으면 `gh api` 로 대체 호출한다.
  - 둘 다 없으면 비인증 호출(분당 한도 낮음 → 메타 보강은 실패해도 계속 진행).
"""
from __future__ import annotations

import hashlib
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
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
OUT_PATH = os.path.join(DATA_DIR, "trending.json")
HISTORY_DIR = os.path.join(DATA_DIR, "history")
KO_CACHE_PATH = os.path.join(DATA_DIR, "ko_cache.json")
KST = timezone(timedelta(hours=9))
UA = "De0-GitRank-Trending-Fetcher/2.0 (+https://github.com/Baro222/de0-gitrank)"
SCHEMA_VERSION = 3
SECTIONS = ("daily", "weekly", "monthly", "overall", "ai_skills")
SNAPSHOT_KEEP_DAYS = 14

TRENDING_BASE = "https://github.com/trending"
API_BASE = "https://api.github.com"
API_SEARCH = API_BASE + "/search/repositories"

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
    "Markdown": "#4F6B63", "MDX2": "#fcb32c",
}
DEFAULT_LANG_COLOR = "#4F6B63"

CATEGORIES = ("AI·에이전트", "개발도구", "문서·데이터", "영상·디자인", "보안", "웹·인프라", "기타")
PRICING_VALUES = ("무료", "부분 유료", "미확인")
AUTH_VALUES = ("불필요", "선택", "로그인 필요", "API 키 필요", "미확인")
DIFFICULTY_VALUES = ("쉬움", "보통", "어려움")

# 표준 라이선스 → 화면 라벨 (SPDX)
LICENSE_LABELS = {
    None: "미지정",
    "NOASSERTION": "커스텀",
    "Unlicense": "Unlicense",
}
OSI_FREE_LICENSES = {
    "MIT", "Apache-2.0", "AGPL-3.0", "GPL-2.0", "GPL-3.0", "LGPL-2.1", "LGPL-3.0",
    "BSD-2-Clause", "BSD-3-Clause", "ISC", "MPL-2.0", "Unlicense", "CC0-1.0",
    "CC-BY-4.0", "CC-BY-SA-4.0", "BSL-1.0", "Zlib", "0BSD", "EUPL-1.2",
}

AI_QUERIES = [
    "topic:ai-agent",
    "topic:claude-code",
    "topic:llm-skills",
    '"agent skills" in:name,description',
]

ART_RE = re.compile(r'<article\b[^>]*class="[^"]*Box-row[^"]*"[^>]*>(.*?)</article>', re.S)
SVG_RE = re.compile(r"<svg\b.*?</svg>", re.S)
TAG_RE = re.compile(r"<[^>]+>")

# ---- 분류 휴리스틱 키워드 (ko_cache.json 보정이 우선) -------------------------- #
CATEGORY_RULES = [
    ("보안", ("security", "pentest", "penetration", "vulnerab", "exploit", "hacking", "hacker",
             "osint", "cyber", "malware", "red team", "red-team", "bug-bounty")),
    ("영상·디자인", ("video", "motion", "design", "ui/ux", "ui ", "ux", "image", "art", "animation",
                  "render", "character", "3d", "figma", "photo", "audio", "music", "svg", "font",
                  "cinematic", "generative ui", "film")),
    ("문서·데이터", ("awesome", "book", "tutorial", "roadmap", "curriculum", "interview", "course",
                  "learn", "guide", "cheatsheet", "pdf", "ocr", "document", "markdown", "knowledge",
                  "lista", "list of", "resources")),
    ("웹·인프라", ("crawler", "crawl", "scrap", "deploy", "infra", "self-host", "selfhost",
                 "workflow automation", "automation platform", "linux", "kernel", "docker",
                 "kubernetes", "network", "proxy", "server", "cloud", "home assistant", "gateway",
                 "orchestration engine", "workflow")),
    ("AI·에이전트", (" ai", "ai ", "agent", "llm", "skill", "claude", "codex", "gemini", "gpt",
                   "prompt", "mcp", "rag", "model", "neural", "inference", "fine-tun", "diffusion",
                   "embedding", "copilot", "cursor", "deepseek", "openai", "anthropic", "harness")),
    ("개발도구", ("cli", "sdk", "library", "framework", "compiler", "algorithm", "api client",
                "developer", "coding", "code", "ide", "plugin", "tool", "reverse engineer")),
]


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
        except urllib.error.HTTPError as exc:
            last_err = exc
            # 인증/한도 오류는 재시도해도 같으므로 바로 실패
            if exc.code in (401, 403, 404, 422, 429):
                raise RuntimeError(f"GET {url} -> HTTP {exc.code}") from exc
            print(f"[warn] GET {url} 실패 ({attempt}/{retries}): {exc}", file=sys.stderr)
            time.sleep(1.5 * attempt)
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            print(f"[warn] GET {url} 실패 ({attempt}/{retries}): {exc}", file=sys.stderr)
            time.sleep(1.5 * attempt)
    raise RuntimeError(f"GET failed: {url}: {last_err}")


def _token() -> str:
    return os.environ.get("GITHUB_TOKEN", "").strip()


def api_get_json(path_or_url: str) -> dict:
    """GitHub REST GET (path 또는 전체 URL). 토큰 → gh CLI → 비인증 순."""
    url = path_or_url if path_or_url.startswith("http") else API_BASE + path_or_url
    token = _token()
    if token:
        body = http_get(url, headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "X-GitHub-Api-Version": "2022-11-28",
        })
        return json.loads(body)
    if shutil.which("gh"):
        try:
            r = subprocess.run(["gh", "api", path_or_url], capture_output=True, text=True, timeout=60)
            if r.returncode == 0:
                return json.loads(r.stdout)
            raise RuntimeError(f"gh api 실패: {r.stderr.strip()[:200]}")
        except RuntimeError:
            raise
        except Exception as exc:  # noqa: BLE001
            print(f"[warn] gh api 예외: {exc}", file=sys.stderr)
    body = http_get(url, headers={"Accept": "application/vnd.github+json"})
    return json.loads(body)


def api_search(query: str, per_page: int = 30) -> list[dict]:
    """GitHub repository search API 호출 → items 목록."""
    token = _token()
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
            # API 검색에서도 함께 오는 메타(있으면 메타 보강 단계에서 덮어씀)
            "_api": None,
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
        "_api": {
            "license": ((it.get("license") or {}) or {}).get("spdx_id"),
            "avatar_url": (it.get("owner") or {}).get("avatar_url"),
            "topics": it.get("topics") or [],
            "pushed_at": it.get("pushed_at"),
            "open_issues_count": it.get("open_issues_count"),
            "headers": None,
        },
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
# v2: 저장소 메타 보강 (license / avatar / topics / pushed_at / open_issues)
# --------------------------------------------------------------------------- #
def fetch_repo_meta(full_name: str) -> dict | None:
    try:
        j = api_get_json(f"/repos/{full_name}")
        return {
            "license": ((j.get("license") or {}) or {}).get("spdx_id"),
            "avatar_url": (j.get("owner") or {}).get("avatar_url"),
            "topics": j.get("topics") or [],
            "pushed_at": j.get("pushed_at"),
            "open_issues_count": j.get("open_issues_count"),
        }
    except Exception as exc:  # noqa: BLE001
        print(f"[warn] repo meta 실패 {full_name}: {exc}", file=sys.stderr)
        return None


def enrich_meta(data: dict, prev_map: dict[str, dict]) -> None:
    """모든 섹션의 유니크 리포에 메타를 채운다. 실패 시 이전 값 유지."""
    names: list[str] = []
    seen: set[str] = set()
    for sec in SECTIONS:
        for it in data.get(sec) or []:
            fn = it["full_name"]
            if fn not in seen:
                seen.add(fn)
                names.append(fn)

    # Search API 응답에 이미 있던 일부 메타를 기본값으로 사용
    meta: dict[str, dict] = {}
    for sec in SECTIONS:
        for it in data.get(sec) or []:
            if it["full_name"] in meta:
                continue
            api = it.get("_api")
            base = {}
            if api:
                base = {k: api.get(k) for k in ("license", "avatar_url", "topics", "pushed_at", "open_issues_count")}
            prev = prev_map.get(it["full_name"]) or {}
            for k in ("license", "avatar_url", "topics", "pushed_at", "open_issues_count"):
                if base.get(k) in (None, "", []) and prev.get(k) not in (None, "", []):
                    base[k] = prev.get(k)
            meta[it["full_name"]] = base

    # REST API 로 전수 보강 (4 worker)
    ok = 0
    fail = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(fetch_repo_meta, fn): fn for fn in names}
        for fut in as_completed(futs):
            fn = futs[fut]
            try:
                m = fut.result()
            except Exception:  # noqa: BLE001
                m = None
            if m:
                meta[fn] = m
                ok += 1
            else:
                fail += 1
    print(f"[meta] enriched {ok}/{len(names)} (fallback {fail})")

    for sec in SECTIONS:
        for it in data.get(sec) or []:
            it.pop("_api", None)
            m = meta.get(it["full_name"]) or {}
            it["license"] = m.get("license")
            it["license_label"] = LICENSE_LABELS.get(it["license"], it["license"] or "미지정")
            av = m.get("avatar_url")
            if not av:
                av = "https://avatars.githubusercontent.com/" + urllib.parse.quote(it["owner"]) + "?s=96"
            it["avatar_url"] = av
            it["topics"] = list(m.get("topics") or [])[:10]
            it["pushed_at"] = m.get("pushed_at")
            it["open_issues_count"] = m.get("open_issues_count")


# --------------------------------------------------------------------------- #
# v2: 한국어 설명 · 이용 요금 · 인증 · 카테고리
# --------------------------------------------------------------------------- #
def _desc_hash(s: str) -> str:
    return hashlib.md5(" ".join((s or "").split()).encode("utf-8")).hexdigest()[:12]


def load_ko_cache() -> dict:
    try:
        with open(KO_CACHE_PATH, encoding="utf-8") as f:
            j = json.load(f)
        return j.get("entries") or {}
    except Exception:  # noqa: BLE001
        return {}


def _classify_text(it: dict) -> str:
    text = " ".join([
        it.get("repo") or "", it.get("description") or "",
        " ".join(it.get("topics") or []),
    ]).lower()
    return " " + re.sub(r"[_\-/]", " ", text) + " "


def heuristic_category(text: str) -> str:
    for label, kws in CATEGORY_RULES:
        for kw in kws:
            if kw in text:
                return label
    return "기타"


def heuristic_pricing(it: dict, text: str) -> tuple[str, str]:
    lic = it.get("license")
    if any(k in text for k in (" cloud ", " hosted ", " subscription ", " pricing ", " credits ", "paid plan", "saas")):
        return "부분 유료", "셀프 호스팅·로컬 무료 · 클라우드·유료 기능 별도"
    if lic in OSI_FREE_LICENSES:
        return "무료", f"{lic} 오픈소스 — 코드·로컬 실행 무료"
    return "미확인", "라이선스 미지정 — 이용 조건 확인 필요"


def heuristic_auth(text: str) -> tuple[str, str]:
    if "api key" in text or "api_key" in text or "api token" in text or (" api " in text and " key " in text):
        return "API 키 필요", "실행에 서비스·모델 API 키 필요"
    if any(k in text for k in ("claude code", "codex", "cursor", "copilot", "gemini cli", "coding agent",
                               "agent skill", "agent skills", "login", "sign in", "subscription")):
        return "로그인 필요", "AI 코딩 에이전트·서비스 계정 로그인 필요"
    if any(k in text for k in (" self host", "selfhost", " self-host", " local ", " offline ", " cli ")):
        return "불필요", "로컬·CLI 실행 — 계정·키 불필요"
    return "미확인", "계정·키 필요 여부 확인 필요"


def heuristic_desc_ko(it: dict) -> str:
    text = _classify_text(it)
    lang = it.get("language") or "오픈소스"
    if " skill " in text or "skills " in text:
        subj = "AI 코딩 에이전트용 스킬"
    elif " agent " in text or "agents " in text:
        subj = "AI 에이전트"
    elif " llm " in text or " model " in text:
        subj = "LLM·모델 도구"
    elif " video " in text or " image " in text or " design " in text:
        subj = "영상·디자인 도구"
    elif " awesome " in text or " tutorial " in text or " list " in text:
        subj = "학습·자료 목록"
    elif " cli " in text:
        subj = "커맨드라인 도구"
    else:
        subj = f"{it.get('category') or '오픈소스'} 프로젝트"
    return f"{lang} 기반 {subj} — 자세한 설명은 상세 보기에서 영문 원문으로 확인하세요."


def heuristic_difficulty(it: dict) -> str:
    """설치 난이도 — 새 리포(캐시 없음)용 안전한 기본값."""
    cat = it.get("category")
    au = it.get("auth")
    if cat == "문서·데이터":
        return "쉬움"
    if cat == "보안":
        return "어려움"
    if au == "불필요":
        return "쉬움" if cat in ("개발도구", "AI·에이전트", "영상·디자인") else "보통"
    if cat in ("웹·인프라", "개발도구") and au in ("API 키 필요", "로그인 필요"):
        return "보통"
    return "보통"


def heuristic_why_hot(it: dict) -> str:
    cat = it.get("category") or "오픈소스"
    stars = int(it.get("stars_total") or 0)
    if stars > 0:
        return f"최근 GitHub 트렌딩에서 주목받은 {cat} 프로젝트 — 누적 스타 {stars:,}개."
    return f"최근 GitHub 트렌딩에서 주목받은 {cat} 프로젝트."


def heuristic_caveat(it: dict) -> str:
    lic = it.get("license")
    if not lic or lic == "NOASSERTION":
        return "라이선스가 표준으로 표기되지 않음 — 사용 전 저장소 원문 확인 필요."
    if it.get("auth") == "API 키 필요":
        return "실행에 API 키가 필요 — 발급·요금 정책 확인 필요."
    if it.get("auth") == "로그인 필요":
        return "AI 코딩 에이전트·서비스 로그인이 필요."
    if it.get("pricing") == "부분 유료":
        return "클라우드·유료 기능 별도 — 무료 범위 확인 필요."
    return "세부 요구 사항·라이선스는 저장소 문서 확인 필요."


def apply_ko_and_classify(data: dict, prev_map: dict[str, dict]) -> None:
    cache = load_ko_cache()
    hits = 0
    misses = 0
    for sec in SECTIONS:
        for it in data.get(sec) or []:
            fn = it["full_name"]
            prev = prev_map.get(fn) or {}
            entry = cache.get(fn) or {}

            # --- 한국어 설명: 캐시 → 이전 trending.json → 휴리스틱 ---
            ko = (entry.get("desc_ko") or "").strip()
            if not ko:
                ko = (prev.get("desc_ko") or "").strip()
            if ko:
                hits += 1
                it["desc_ko_source"] = "cache" if entry.get("desc_ko") else "prev"
            else:
                misses += 1
                it["desc_ko_source"] = "heuristic"
            it["desc_hash"] = _desc_hash(it.get("description") or "")

            text = _classify_text(it)

            # --- 카테고리 ---
            cat = entry.get("category")
            if cat not in CATEGORIES:
                cat = prev.get("category") if prev.get("category") in CATEGORIES else heuristic_category(text)
            it["category"] = cat

            # --- 이용 요금 ---
            pr = entry.get("pricing")
            pn = entry.get("pricing_note")
            if pr not in PRICING_VALUES:
                if prev.get("pricing") in PRICING_VALUES and not entry:
                    pr, pn = prev.get("pricing"), prev.get("pricing_note")
                else:
                    pr, pn = heuristic_pricing(it, text)
            it["pricing"] = pr
            it["pricing_note"] = pn or heuristic_pricing(it, text)[1]

            # --- 인증 ---
            au = entry.get("auth")
            an = entry.get("auth_note")
            if au not in AUTH_VALUES:
                if prev.get("auth") in AUTH_VALUES and not entry:
                    au, an = prev.get("auth"), prev.get("auth_note")
                else:
                    au, an = heuristic_auth(text)
            it["auth"] = au
            it["auth_note"] = an or heuristic_auth(text)[1]

            if not ko:
                ko = heuristic_desc_ko(it)
            it["desc_ko"] = ko

            # --- v3: 디제로 한줄평(왜 떴나 · 주의점 · 설치 난이도 · 대체/유사) ---
            # 캐시 → 이전 trending.json → 휴리스틱 순으로 채운다(신규 리포도 항상 값이 있음).
            why = (entry.get("why_hot") or prev.get("why_hot") or "").strip()
            it["why_hot"] = why or heuristic_why_hot(it)
            it["why_hot_source"] = "cache" if entry.get("why_hot") else ("prev" if prev.get("why_hot") else "heuristic")
            cav = (entry.get("caveat") or prev.get("caveat") or "").strip()
            it["caveat"] = cav or heuristic_caveat(it)
            it["caveat_source"] = "cache" if entry.get("caveat") else ("prev" if prev.get("caveat") else "heuristic")
            diff = entry.get("difficulty") if entry.get("difficulty") in DIFFICULTY_VALUES else (
                prev.get("difficulty") if prev.get("difficulty") in DIFFICULTY_VALUES else None)
            it["difficulty"] = diff or heuristic_difficulty(it)
            it["alt"] = (entry.get("alt") or prev.get("alt") or "").strip()
    print(f"[ko] cache hits {hits}, heuristic {misses}")


# --------------------------------------------------------------------------- #
# v2: 스냅샷 · 순위 변동
# --------------------------------------------------------------------------- #
def load_snapshots(existing: dict) -> dict[str, dict]:
    """data/history/*.json → trending.json snapshots 순으로 병합(최신 우선)."""
    snaps: dict[str, dict] = {}
    if os.path.isdir(HISTORY_DIR):
        for fn in sorted(os.listdir(HISTORY_DIR)):
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}\.json", fn):
                continue
            try:
                with open(os.path.join(HISTORY_DIR, fn), encoding="utf-8") as f:
                    j = json.load(f)
                secs = j.get("sections") or {}
                if secs and all(isinstance(secs.get(s), list) for s in SECTIONS):
                    snaps[fn[:10]] = {s: list(secs[s]) for s in SECTIONS}
            except Exception:  # noqa: BLE001
                continue
    raw = existing.get("snapshots") or {}
    if isinstance(raw, dict):
        for d, secs in raw.items():
            if re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d)) and isinstance(secs, dict):
                if all(isinstance(secs.get(s), list) for s in SECTIONS):
                    snaps[str(d)] = {s: list(secs[s]) for s in SECTIONS}
    return snaps


def apply_deltas(data: dict, snaps: dict[str, dict], today: str) -> tuple[str | None, bool]:
    prev_dates = sorted(d for d in snaps if d < today)
    prev_date = prev_dates[-1] if prev_dates else None
    prev = snaps.get(prev_date) if prev_date else None
    baseline = prev is None

    for sec in SECTIONS:
        prev_order = (prev or {}).get(sec) or []
        prev_idx = {fn: i + 1 for i, fn in enumerate(prev_order)}
        for i, it in enumerate(data.get(sec) or [], start=1):
            it["rank"] = i
            if baseline:
                it["rank_delta"] = None
                it["is_new"] = False
                continue
            p = prev_idx.get(it["full_name"])
            if p is None:
                it["rank_delta"] = None
                it["is_new"] = True
            else:
                it["rank_delta"] = int(p - i)  # +면 순위 상승
                it["is_new"] = False
    return prev_date, baseline


def today_star_map(data: dict) -> dict[str, int]:
    """오늘 스냅샷 기준 리포별 누적 스타 수."""
    out: dict[str, int] = {}
    for sec in SECTIONS:
        for it in data.get(sec) or []:
            fn = it["full_name"]
            if fn not in out and it.get("stars_total") is not None:
                out[fn] = int(it["stars_total"])
    return out


def load_star_history(existing: dict) -> dict[str, dict[str, int]]:
    """star_history: data/history/*.json 의 stars → trending.json star_history 순으로 병합."""
    hist: dict[str, dict[str, int]] = {}
    raw = existing.get("star_history") or {}
    if isinstance(raw, dict):
        for d, mp in raw.items():
            if re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d)) and isinstance(mp, dict):
                hist[str(d)] = {str(k): int(v) for k, v in mp.items() if isinstance(v, (int, float))}
    if os.path.isdir(HISTORY_DIR):
        for fn in sorted(os.listdir(HISTORY_DIR)):
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}\.json", fn):
                continue
            try:
                with open(os.path.join(HISTORY_DIR, fn), encoding="utf-8") as f:
                    j = json.load(f)
                stars = j.get("stars")
                if isinstance(stars, dict) and stars:
                    hist[fn[:10]] = {str(k): int(v) for k, v in stars.items() if isinstance(v, (int, float))}
            except Exception:  # noqa: BLE001
                continue
    return hist


def write_snapshot(today: str, data: dict, updated_at_kst: str, snaps: dict[str, dict],
                   star_history: dict[str, dict[str, int]] | None = None) -> dict[str, dict[str, int]]:
    snap = {s: [it["full_name"] for it in (data.get(s) or [])] for s in SECTIONS}
    snaps[today] = snap
    # 최근 14일만 유지
    for d in sorted(snaps)[:-SNAPSHOT_KEEP_DAYS]:
        snaps.pop(d, None)
    data["_snapshots"] = snaps

    hist = dict(star_history or {})
    hist[today] = today_star_map(data)
    for d in sorted(hist)[:-SNAPSHOT_KEEP_DAYS]:
        hist.pop(d, None)
    data["_star_history"] = hist

    os.makedirs(HISTORY_DIR, exist_ok=True)
    hp = os.path.join(HISTORY_DIR, f"{today}.json")
    tmp = hp + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"date": today, "updated_at_kst": updated_at_kst, "sections": snap, "stars": hist[today]}, f,
                  ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(tmp, hp)
    return hist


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
    for key in SECTIONS:
        for it in data.get(key, []) or []:
            lang = it.get("language")
            if lang:
                seen[lang] = seen.get(lang, 0) + 1
    return [k for k, _ in sorted(seen.items(), key=lambda kv: (-kv[1], kv[0]))]


def collect_categories(data: dict) -> list[str]:
    seen: dict[str, int] = {}
    for key in SECTIONS:
        for it in data.get(key, []) or []:
            c = it.get("category")
            if c:
                seen[c] = seen.get(c, 0) + 1
    order = {c: i for i, c in enumerate(CATEGORIES)}
    return [k for k, _ in sorted(seen.items(), key=lambda kv: (order.get(kv[0], 99), -kv[1]))]


def main() -> int:
    existing = load_existing()
    data: dict = {k: existing.get(k, []) for k in SECTIONS}

    prev_map: dict[str, dict] = {}
    for k in SECTIONS:
        for it in existing.get(k, []) or []:
            if it.get("full_name") and it["full_name"] not in prev_map:
                prev_map[it["full_name"]] = it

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

    # 1) REST 메타 보강
    enrich_meta(data, prev_map)

    # 2) 한국어 설명·분류
    apply_ko_and_classify(data, prev_map)

    now_kst = datetime.now(KST)
    today = now_kst.strftime("%Y-%m-%d")
    updated_at_kst = now_kst.strftime("%Y-%m-%d %H:%M KST")

    # 3) 스냅샷 대비 순위 변동
    snaps = load_snapshots(existing)
    prev_date, baseline = apply_deltas(data, snaps, today)

    data["updated_at_kst"] = updated_at_kst
    data["updated_at_iso"] = now_kst.isoformat(timespec="seconds")
    data["updated_at_utc"] = now_kst.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    data["counts"] = {k: len(data.get(k) or []) for k in SECTIONS}
    data["languages"] = collect_languages(data)
    data["categories"] = collect_categories(data)
    data["total_unique"] = len({it["full_name"] for k in SECTIONS for it in (data.get(k) or [])})

    # 4) 오늘 스냅샷 저장 (history 파일 + snapshots + star_history)
    star_history = load_star_history(existing)
    star_history = write_snapshot(today, data, updated_at_kst, snaps, star_history)

    ordered = {
        "schema": SCHEMA_VERSION,
        "updated_at_kst": data["updated_at_kst"],
        "updated_at_iso": data["updated_at_iso"],
        "updated_at_utc": data["updated_at_utc"],
        "snapshot_date": today,
        "prev_date": prev_date or today,
        "baseline": baseline,
        "counts": data["counts"],
        "total_unique": data["total_unique"],
        "languages": data["languages"],
        "categories": data["categories"],
        "snapshots": data["_snapshots"],
        "star_history": data["_star_history"],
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
    print(f"[done] wrote {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes) · counts={ordered['counts']} "
          f"· baseline={baseline} prev_date={ordered['prev_date']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
