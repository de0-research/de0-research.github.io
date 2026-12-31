# De0 Research · GitRank v2

GitHub 트렌딩(오늘·이번 주·이번 달·전체 기간)과 누적 스타 랭킹, AI 에이전트·스킬 리포지토리를
한 화면에서 보는 정적 홈페이지입니다. 모든 프로젝트를 **한국어 한 줄 설명**과 함께 보여 주고,
아바타·메달·순위 변동·라이선스·이용 요금·인증 조건을 정리해 한눈에 비교할 수 있습니다.

- 배포: GitHub Pages — https://baro222.github.io/de0-gitrank/
- 데이터: `data/trending.json` (매일 11:00 / 23:00 KST GitHub Actions 자동 갱신)
- 구성: 제로 빌드 순수 HTML/CSS/JS (`index.html` · `styles.css` · `app.js`) + `assets/hero_banner.png`

## v2 기능

- **라이트 모드 기본 + 다크 모드 토글** (`localStorage` 에 기억, 첫 화면 깜빡임 없이 적용)
- **맞춤 히어로 배너**: De0 Research 딥그린·라임·시안 감성의 21:9 일러스트(`assets/hero_banner.png`, 텍스트 없음)와
  날짜·요약 지표(일간 트렌딩 수, 오늘 합계 ★, 누적 1위, AI·Skills 1위)
- **상단 내비게이션**: `트렌딩` · `전체 검색` · `AI · Skills` · `스타 랭킹` · `저장함` + 통합 검색창(`/` 단축키) + 라이트/다크 토글
- **기간 전환**: `오늘` · `이번 주` · `이번 달` · `전체 기간`
- **필터·정렬**: 언어 · 이용 요금 · 인증 여부 · 카테고리 드롭다운, 정렬(순위 · 누적 스타 · 기간 증가)
- **데스크톱 테이블 뷰**: 순위(1~3위 금·은·동 메달 + 순위 변동 `▲1` `▼2` `신규`) | 프로젝트(아바타 + 이름 + 한국어 한 줄 설명) | 언어 | 라이선스 · 이용 | 인증 · 키 | 누적 스타 | 오늘 증가 | 저장
- **모바일 카드 뷰**: 같은 정보를 카드로 재배치 (900px 미만)
- **상세 보기 모달**: 아바타 · 카테고리 · 한국어/영문 설명 · 순위 · 누적 스타 · 기간 증가 · 포크 · 라이선스 · 최근 업데이트 · 열린 이슈 · 이용 요금·인증 배지와 근거 · 토픽 · 복사 버튼이 있는 `git clone` 명령어 · 저장 토글 · GitHub에서 보기
- **TOP 10 분석 카드**: 접기/펼치기. 접힌 상태에서도 결론 한 줄(예: "오늘 새 별 최다 — … +1,777★")을 보여 주고, 펼치면 가로 막대 차트(SVG, 테마 연동)
- **저장함**: 브라우저 `localStorage` 에 저장한 프로젝트 모아 보기

## 데이터 수집

`scripts/fetch_trending.py` 가 아래 소스를 수집하고 `data/trending.json` 을 갱신합니다.

| 섹션 | 출처 |
|---|---|
| `daily` / `weekly` / `monthly` | `https://github.com/trending?since=daily\|weekly\|monthly` HTML 파싱 |
| `overall` | GitHub Search API `stars:>50000` 정렬 `stars` 상위 30 |
| `ai_skills` | GitHub Search API `topic:ai-agent`, `topic:claude-code`, `topic:llm-skills`, `"agent skills" in:name,description` 병합 상위 20 |

### v2 데이터 보강

1. **저장소 메타**: 유니크 리포 전수에 GitHub REST API(`/repos/{owner}/{repo}`)로
   `license`(SPDX) · `avatar_url` · `topics` · `pushed_at` · `open_issues_count` 를 보강합니다.
   (`GITHUB_TOKEN` 이 있으면 토큰 인증, 없으면 `gh api`, 둘 다 없으면 비인증 — 실패한 리포는 이전 값 유지)
2. **한국어 설명·분류 캐시** (`data/ko_cache.json`): 리포별 `desc_ko`(한국어 한 줄 설명),
   `category`(AI·에이전트 / 개발도구 / 문서·데이터 / 영상·디자인 / 보안 / 웹·인프라 / 기타),
   `pricing`(무료 / 부분 유료 / 미확인), `auth`(불필요 / 선택 / 로그인 필요 / API 키 필요 / 미확인)와
   각 근거 한 줄(`pricing_note`, `auth_note`)을 캐시합니다. 캐시에 없는 새 리포는 라이선스·토픽·설명
   휴리스틱과 템플릿으로 채우고, 이전 `trending.json` 의 값을 우선 재사용합니다.
3. **순위 변동**: 실행 시점의 섹션별 순위를 스냅샷으로 남기고, 직전 스냅샷과 비교해
   각 항목에 `rank_delta`(+면 상승, -면 하락, 0이면 유지) · `is_new`(신규 진입)를 기록합니다.
   스냅샷은 `trending.json` 의 `snapshots`(최근 14일)에 함께 저장되어 워크플로가
   `data/trending.json` 만 커밋해도 다음 갱신부터 비교가 이어지고, `data/history/YYYY-MM-DD.json`
   파일로도 기록됩니다. 첫 스냅샷뿐이면 `baseline: true` 로 표시되고 화면에는 `기준` 배지가 나옵니다.

```bash
# 로컬 실행 (gh CLI 로그인 또는 GITHUB_TOKEN 사용)
python3 scripts/fetch_trending.py
```

## 자동 갱신

`.github/workflows/update.yml`

- `schedule: cron '0 2,14 * * *'` → 11:00 KST · 23:00 KST
- `workflow_dispatch` 로 수동 실행 가능
- `scripts/**` 변경이 `main` 에 푸시되면 즉시 1회 실행
- `data/trending.json` 변경이 있을 때만 커밋·푸시

## 안내

De0 Research 비공개 채널 입장을 희망하면 인스타그램 `@de0_research` 또는 스레드 `@baroro_20` 로 DM 주세요.
