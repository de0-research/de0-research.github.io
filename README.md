# De0 Research · GitRank v3

GitHub 트렌딩(오늘·이번 주·이번 달·전체 기간)과 누적 스타 랭킹, AI 에이전트·스킬 리포지토리를
한 화면에서 보는 정적 홈페이지입니다. 모든 프로젝트를 **한국어 한 줄 설명 + 디제로 한줄평(왜 떴나·주의할 점·설치 난이도·대체/유사)** 과
함께 보여 주고, 2~3개를 골라 나란히 비교할 수 있습니다.

- 배포: GitHub Pages — https://baro222.github.io/de0-gitrank/
- 무료 서브도메인 준비: `netlify.toml` 포함 — https://de0-gitrank.netlify.app/ (Netlify 연결 시)
- 데이터: `data/trending.json` (매일 11:00 / 23:00 KST GitHub Actions 자동 갱신)
- 구성: 제로 빌드 순수 HTML/CSS/JS (`index.html` · `styles.css` · `app.js` · `config.js`) + `assets/`

## v3 기능

- **비교함(Compare)**: 행·카드·상세 모달의 `+비교` 버튼으로 최대 3개 선택 → 하단 플로팅 비교 바 →
  비교 모달에서 아바타·카테고리·언어·라이선스·이용 요금·인증/키·설치 난이도·누적 스타·기간 증가·포크·열린 이슈·최근 업데이트·스타 추이·디제로 한줄평(왜 떴나·주의할 점·대체/유사)을 나란히 비교.
  `비교 링크 복사` 로 `?compare=owner/repo,owner/repo` 링크를 공유하면 열자마자 비교 모달이 열립니다.
- **디제로 한줄평 + 설치 난이도 배지**: `data/ko_cache.json` 의 `why_hot` · `caveat` · `difficulty`(쉬움/보통/어려움) · `alt` 를
  유니크 리포 78개 전수에 채웠고, 상세 모달의 「왜 떴나」·「주의할 점」·「설치 난이도」·「대체 / 유사」 섹션과 표의 난이도 배지로 보여 줍니다.
  캐시에 없는 새 리포는 `scripts/fetch_trending.py` 가 라이선스·인증·카테고리 기반 휴리스틱으로 안전하게 채웁니다.
- **TOP 3 하이라이트 카드**: 트렌딩(오늘·이번 주·이번 달)과 AI · Skills 상단에 딥그린·라임 시그니처 카드 3장
  (메달·아바타·한 줄 설명·증가 스타·인증/난이도/요금 배지·빠른 `+비교`·상세 진입). 모바일은 가로 스크롤.
- **일별 스타 추이 스파크라인**: `trending.json` 의 `star_history`(날짜 → `{full_name: stars_total}`, 최근 14일)를 읽어
  순수 SVG 로 그립니다(테마 연동, 점 호버 툴팁). 실측이 2일치 이하이면 가짜 곡선 없이 점과 점선 + `수집 중(기준점)` 배지,
  3일치부터 선·영역 그래프. 상세 모달과 비교 모달에 표시합니다.
- **OG 이미지 + SEO**: `assets/og-image.png`(1200×630, 딥그린 `#121E1B` + 라임 `#D2F07A`), `og:title/description/image` · `twitter:card=summary_large_image` ·
  `meta description` · `JSON-LD(WebApplication)` · `canonical` · `sitemap.xml` · `robots.txt`.
- **공유·저장함**: `현재 필터 공유 링크 복사`(`?tab=&period=&q=&lang=…`), `내 저장함 공유 링크 복사`(`?saved=owner/repo,…`),
  저장함 JSON 내보내기/불러오기. 공유받은 저장함은 내 저장함을 덮어쓰지 않고 「내 저장함에 모두 추가」 버튼을 제공합니다.
- **UI/UX**: 스크롤 고정(sticky) 테이블 헤더, 키보드(`/` 검색 · `↑`/`↓` 행 이동 · `Enter` 상세 · `Esc` 닫기),
  로딩 스켈레톤(shimmer), 에러/빈 상태 안내, 라이트/다크 모드, 모바일 카드 뷰(959px 미만).
- `t.me` 링크 0건 유지, 푸터 `De0 Research 비공개 채널 입장 문의: @de0_research · @baroro_20 DM` 유지.

### v2 기능 (유지)

라이트 기본 + 다크 토글(`localStorage`), 히어로 배너(`assets/hero_banner.png`), 상단 내비 5탭(트렌딩·전체 검색·AI · Skills·스타 랭킹·저장함),
기간 전환(오늘·이번 주·이번 달·전체 기간), 언어·이용 요금·인증·카테고리 필터 + 정렬, 데스크톱 테이블 뷰 / 모바일 카드 뷰,
1~3위 메달·순위 변동(`▲▼` `신규` `기준`), 상세 모달(`git clone` 복사·저장·GitHub 링크), TOP 10 분석 카드(가로 막대 차트).

## 주소(도메인) 바꾸기 — 한 곳만 수정

사이트 주소의 단일 소스는 **`config.js` 의 `siteUrl`** 한 곳입니다(런타임 공유 링크가 이 값을 사용).

```bash
# 예: Netlify 무료 서브도메인으로 전환
python3 scripts/set_domain.py https://de0-gitrank.netlify.app/
```

이 스크립트가 `config.js` 와 함께 `index.html` 의 canonical·`og:url`·`og:image`·`twitter:image`·JSON-LD,
`sitemap.xml` 의 `<loc>`·`<lastmod>`, `robots.txt` 의 Sitemap 줄을 한 번에 새 주소로 바꿉니다.
(`assets/og-image.png` 하단 주소 문구는 이미지라서 새 주소로 만들려면 문구를 바꿔 다시 생성합니다.)

### Netlify 무료 서브도메인 연결 (0원, 1분)

1. https://app.netlify.com → **Add new site** → **Import an existing project** → GitHub → `Baro222/de0-gitrank` 선택
2. Build command 비움 · Publish directory `.` (`netlify.toml` 이 그대로 적용됩니다)
3. **Site configuration → Site details → Change site name** → `de0-gitrank` → **`https://de0-gitrank.netlify.app/`**
4. 위 `python3 scripts/set_domain.py https://de0-gitrank.netlify.app/` 실행 후 커밋·푸시하면 공유 링크·OG·sitemap 까지 새 주소로 전환됩니다.
5. GitHub Pages `https://baro222.github.io/de0-gitrank/` 는 그대로 유지됩니다(둘 다 같은 저장소를 바라봄).

`netlify.toml` 에는 보안 헤더(`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`)와
캐시 헤더(`/data/*`, `/config.js`, `/index.html`, `/app.js`, `/styles.css` 재검증, `/assets/*` 1일)를 넣어 두었습니다.

## 데이터 수집

`scripts/fetch_trending.py` 가 아래 소스를 수집하고 `data/trending.json` 을 갱신합니다.

| 섹션 | 출처 |
|---|---|
| `daily` / `weekly` / `monthly` | `https://github.com/trending?since=daily\|weekly\|monthly` HTML 파싱 |
| `overall` | GitHub Search API `stars:>50000` 정렬 `stars` 상위 30 |
| `ai_skills` | GitHub Search API `topic:ai-agent`, `topic:claude-code`, `topic:llm-skills`, `"agent skills" in:name,description` 병합 상위 20 |

### 데이터 보강 (v2 → v3)

1. **저장소 메타**: 유니크 리포 전수에 GitHub REST API(`/repos/{owner}/{repo}`)로
   `license`(SPDX) · `avatar_url` · `topics` · `pushed_at` · `open_issues_count` 를 보강합니다.
   (`GITHUB_TOKEN` 이 있으면 토큰 인증, 없으면 `gh api`, 둘 다 없으면 비인증 — 실패한 리포는 이전 값 유지)
2. **한국어 설명·한줄평 캐시** (`data/ko_cache.json`, version 2): 리포별
   `desc_ko`(한국어 한 줄 설명) · `why_hot`(왜 떴나) · `caveat`(주의할 점) · `difficulty`(쉬움/보통/어려움) · `alt`(대체/유사) ·
   `category` · `pricing` · `auth` 와 근거 한 줄(`pricing_note`, `auth_note`)을 캐시합니다.
   캐시에 없는 새 리포는 휴리스틱으로 채우고, 이전 `trending.json` 의 값을 우선 재사용합니다.
3. **순위 변동**: 실행 시점의 섹션별 순위를 스냅샷으로 남기고 직전 스냅샷과 비교해 `rank_delta` · `is_new` 를 기록합니다.
   스냅샷은 `trending.json` 의 `snapshots`(최근 14일)에 함께 저장되고 `data/history/YYYY-MM-DD.json` 에도 기록됩니다.
4. **일별 스타 추이**: 실행할 때마다 `star_history[YYYY-MM-DD] = {full_name: stars_total}` 를 남깁니다(최근 14일).
   `data/history/YYYY-MM-DD.json` 의 `stars` 와 합쳐지며, 2026-12-31 이전 값은 git 이력의 `trending.json` 에서 백필했습니다.
5. **단일 리포가 한 섹션에서 실패해도** 기존 파일의 해당 섹션 값을 유지합니다(부분 성공 허용).

```bash
# 로컬 실행 (gh CLI 로그인 또는 GITHUB_TOKEN 사용)
python3 scripts/fetch_trending.py
```

## 자동 갱신

`.github/workflows/update.yml` (수정하지 않고 그대로 호환)

- `schedule: cron '0 2,14 * * *'` → 11:00 KST · 23:00 KST
- `workflow_dispatch` 로 수동 실행 가능
- `scripts/**` 변경이 `main` 에 푸시되면 즉시 1회 실행
- `data/trending.json` 변경이 있을 때만 커밋·푸시

## QA

`scripts/qa_v3.py`(Playwright, `python3 scripts/qa_v3.py <URL> <OUT_DIR> <TAG>`)로 1440px/390px 가로 넘침 0, 콘솔·페이지 에러 0, 실패 요청 0, 비교함→비교 모달→`?compare=` 재진입,
상세 모달 4섹션·스파크라인, OG/JSON-LD/canonical, 키보드 이동, 라이트/다크, 저장함 공유·JSON 내보내기/불러오기,
`sitemap.xml`·`robots.txt` 200 을 검증합니다. 결과: `qa_v3_report.json`, 스크린샷 `qa_v3_*.png`.

## 안내

De0 Research 비공개 채널 입장을 희망하면 인스타그램 `@de0_research` 또는 스레드 `@baroro_20` 로 DM 주세요.
