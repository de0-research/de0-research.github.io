# De0 Research · GitRank

GitHub 트렌딩(일간·주간·월간)과 오픈소스 누적 스타 순위, AI 에이전트·스킬 관련 리포지토리를 한 화면에서 보는 정적 홈페이지입니다.

- 배포: GitHub Pages — https://baro222.github.io/de0-gitrank/
- 데이터: `data/trending.json` (매일 11:00 / 23:00 KST GitHub Actions 자동 갱신)
- 구성: 제로 빌드 순수 HTML/CSS/JS (`index.html` · `styles.css` · `app.js`)

## 데이터 수집

`scripts/fetch_trending.py` 가 아래 소스를 수집해 `data/trending.json` 을 갱신합니다.

| 섹션 | 출처 |
|---|---|
| `daily` / `weekly` / `monthly` | `https://github.com/trending?since=daily\|weekly\|monthly` HTML 파싱 |
| `overall` | GitHub Search API `stars:>50000` 정렬 `stars` 상위 30 |
| `ai_skills` | GitHub Search API `topic:ai-agent`, `topic:claude-code`, `topic:llm-skills`, `"agent skills" in:name,description` 병합 상위 20 |

```bash
# 로컬 실행 (GITHUB_TOKEN 이 있으면 Search API 인증에 사용)
GITHUB_TOKEN=... python3 scripts/fetch_trending.py
```

## 자동 갱신

`.github/workflows/update.yml`

- `schedule: cron '0 2,14 * * *'` → 11:00 KST · 23:00 KST
- `workflow_dispatch` 로 수동 실행 가능
- `data/trending.json` 변경이 있을 때만 커밋·푸시

## 안내

De0 Research 비공개 채널 입장을 희망하면 인스타그램 `@de0_research` 또는 스레드 `@baroro_20` 로 DM 주세요.
