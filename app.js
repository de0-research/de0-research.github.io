/* De0 Research · GitRank v2 — 제로 빌드 프론트엔드 (라이트/다크 · 아바타 · 메달 · 순위 변동 · 상세 모달) */
(function () {
  'use strict';

  var DATA_URL = 'data/trending.json';
  var SAVED_KEY = 'de0-gitrank-saved-v1';
  var THEME_KEY = 'de0-gitrank-theme';
  var SECTIONS = ['daily', 'weekly', 'monthly', 'overall', 'ai_skills'];
  var PRICING_LIST = ['무료', '부분 유료', '미확인'];
  var AUTH_LIST = ['불필요', '선택', '로그인 필요', 'API 키 필요', '미확인'];
  var NAV_KEYS = ['trending', 'search', 'ai', 'star', 'saved'];

  var SECTION_META = {
    daily: {
      label: '오늘의 트렌딩', short: '일간', periodWord: '오늘', hasPeriod: true, metricLabel: '오늘 증가',
      source: 'GitHub Trending · daily (github.com/trending?since=daily)',
      heroTitle: '오늘의 GitHub 트렌딩',
      heroLead: '전 세계 개발자가 오늘 주목한 프로젝트를 한국어로 한눈에 — De0 Research · GitRank'
    },
    weekly: {
      label: '이번 주의 트렌딩', short: '주간', periodWord: '이번 주', hasPeriod: true, metricLabel: '이번 주 증가',
      source: 'GitHub Trending · weekly (github.com/trending?since=weekly)',
      heroTitle: '이번 주의 GitHub 트렌딩',
      heroLead: '이번 주 GitHub에서 가장 많이 사랑받은 프로젝트 — De0 Research · GitRank'
    },
    monthly: {
      label: '이번 달의 트렌딩', short: '월간', periodWord: '이번 달', hasPeriod: true, metricLabel: '이번 달 증가',
      source: 'GitHub Trending · monthly (github.com/trending?since=monthly)',
      heroTitle: '이번 달의 GitHub 트렌딩',
      heroLead: '이번 달 GitHub에서 가장 뜨거웠던 프로젝트 — De0 Research · GitRank'
    },
    overall: {
      label: '누적 스타 랭킹', short: '전체', periodWord: '', hasPeriod: false, metricLabel: '기간 증가',
      source: 'GitHub REST API · Search repositories (stars:>50000)',
      heroTitle: '전체 기간 GitHub 스타 랭킹',
      heroLead: 'GitHub 전체에서 누적 스타가 가장 많은 프로젝트 TOP 30 — De0 Research · GitRank'
    },
    ai_skills: {
      label: 'AI · Skills', short: 'AI', periodWord: '', hasPeriod: false, metricLabel: '기간 증가',
      source: 'GitHub REST API · Search repositories (topic:ai-agent · topic:claude-code · topic:llm-skills · "agent skills")',
      heroTitle: 'AI 에이전트 · 스킬',
      heroLead: 'AI 코딩 에이전트와 스킬 생태계에서 주목받는 프로젝트 — De0 Research · GitRank'
    },
    search: {
      label: '전체 검색', source: 'De0 GitRank 수집 데이터 전체 (GitHub Trending · GitHub REST API)',
      heroTitle: '전체 리포지토리 검색',
      heroLead: '모든 섹션에서 수집한 프로젝트를 한번에 검색합니다 — 검색어·언어·이용 요금·인증·카테고리로 걸러 보세요'
    },
    saved: {
      label: '저장함', source: '이 브라우저에 저장한 목록 (localStorage)',
      heroTitle: '내 저장함',
      heroLead: '이 브라우저에 저장한 프로젝트를 모아 봅니다 — 기기에만 저장됩니다'
    }
  };

  var BOOKMARK_SVG =
    '<svg class="bm bm--off" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M7 4h10a1 1 0 0 1 1 1v15l-6-3.6L6 20V5a1 1 0 0 1 1-1Z"/></svg>' +
    '<svg class="bm bm--on" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4h10a1 1 0 0 1 1 1v15l-6-3.6L6 20V5a1 1 0 0 1 1-1Z"/></svg>';

  var state = {
    data: null,
    tab: 'trending',
    period: 'daily',
    query: '',
    lang: '__all__',
    pricing: '__all__',
    auth: '__all__',
    category: '__all__',
    sort: 'rank',
    saved: loadSaved(),
    chartOpen: false,
    modalFull: null,
    pool: null,
    poolByFull: null
  };

  /* ---------------- utils ---------------- */
  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(v) { v = Number(v); return isNaN(v) ? 0 : v; }

  function fmtNum(n) {
    if (n == null || isNaN(n)) return '0';
    return Number(n).toLocaleString('ko-KR');
  }

  function trimZero(s) { return s.replace(/\.0$/, ''); }

  /* 독자 친화 반올림: 572,556 → 57.3만 */
  function fmtCompact(n) {
    n = Number(n) || 0;
    if (n >= 100000000) return trimZero((n / 100000000).toFixed(1)) + '억';
    if (n >= 10000) return trimZero((n / 10000).toFixed(1)) + '만';
    return fmtNum(n);
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '—';
    return m[1] + '-' + m[2] + '-' + m[3];
  }

  function shortDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) return String(s || '');
    return m[2] + '.' + m[3];
  }

  function koDateFromKst(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) return '';
    var dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var wd = ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()];
    return Number(m[1]) + '년 ' + Number(m[2]) + '월 ' + Number(m[3]) + '일 ' + wd + '요일';
  }

  function loadSaved() {
    try {
      var raw = window.localStorage.getItem(SAVED_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return typeof x === 'string'; });
    } catch (e) {
      return [];
    }
  }

  function persistSaved() {
    try { window.localStorage.setItem(SAVED_KEY, JSON.stringify(state.saved)); } catch (e) { /* ignore */ }
  }

  function isSaved(full) { return state.saved.indexOf(full) !== -1; }

  /* ---------------- theme ---------------- */
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { window.localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
    var btn = $('themeToggle');
    var dark = t === 'dark';
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.setAttribute('aria-label', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
    btn.title = dark ? '라이트 모드로 전환' : '다크 모드로 전환';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0C1614' : '#F7FAF8');
  }

  /* ---------------- view helpers ---------------- */
  function viewMeta() {
    if (state.tab === 'trending') return SECTION_META[state.period] || SECTION_META.daily;
    if (state.tab === 'ai') return SECTION_META.ai_skills;
    if (state.tab === 'star') return SECTION_META.overall;
    if (state.tab === 'search') return SECTION_META.search;
    return SECTION_META.saved;
  }

  function currentSection() {
    if (state.tab === 'trending') return state.period;
    if (state.tab === 'ai') return 'ai_skills';
    if (state.tab === 'star') return 'overall';
    return null;
  }

  function buildPool() {
    var d = state.data;
    var byFull = {};
    var list = [];
    if (!d) { state.pool = list; state.poolByFull = byFull; return; }
    for (var s = 0; s < SECTIONS.length; s++) {
      var sec = SECTIONS[s];
      var arr = d[sec] || [];
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        var ex = byFull[it.full_name];
        if (!ex) {
          var w = Object.assign({}, it);
          w._sec = sec;
          w._rank = it.rank;
          w._rankLabel = SECTION_META[sec].short;
          w._delta = it.rank_delta;
          w._isNew = !!it.is_new;
          w._medal = false;
          byFull[it.full_name] = w;
          list.push(w);
        } else {
          if (ex.stars_period == null && it.stars_period != null) {
            ex.stars_period = it.stars_period;
            ex.period_label = it.period_label;
          }
          if (!ex.desc_ko && it.desc_ko) ex.desc_ko = it.desc_ko;
          if (!ex.description && it.description) ex.description = it.description;
          if (it.rank < ex._rank) {
            ex._rank = it.rank;
            ex._rankLabel = SECTION_META[sec].short;
            ex._delta = it.rank_delta;
            ex._isNew = !!it.is_new;
            ex._sec = sec;
          }
        }
      }
    }
    state.pool = list;
    state.poolByFull = byFull;
  }

  function wrapSectionItem(it, sec) {
    var o = Object.assign({}, it);
    o._sec = sec;
    o._rank = it.rank;
    o._rankLabel = SECTION_META[sec].short;
    o._delta = it.rank_delta;
    o._isNew = !!it.is_new;
    o._medal = true;
    return o;
  }

  function savedView() {
    var out = [];
    for (var i = 0; i < state.saved.length; i++) {
      var it = state.poolByFull && state.poolByFull[state.saved[i]];
      if (!it) continue;
      var w = Object.assign({}, it);
      w._rank = out.length + 1;
      w._rankLabel = null;
      w._medal = false;
      w._noDelta = true;
      out.push(w);
    }
    return out;
  }

  function getBaseList() {
    if (!state.data) return [];
    if (state.tab === 'search') return state.pool.slice();
    if (state.tab === 'saved') return savedView();
    var sec = currentSection();
    var arr = (state.data[sec] || []);
    return arr.map(function (it) { return wrapSectionItem(it, sec); });
  }

  function getFiltered() {
    var base = getBaseList();
    var q = state.query.toLowerCase();
    var items = base.filter(function (it) {
      if (state.lang !== '__all__' && (it.language || '') !== state.lang) return false;
      if (state.pricing !== '__all__' && it.pricing !== state.pricing) return false;
      if (state.auth !== '__all__' && it.auth !== state.auth) return false;
      if (state.category !== '__all__' && it.category !== state.category) return false;
      if (!q) return true;
      var hay = [it.full_name, it.desc_ko || '', it.description || '', it.language || '',
        it.category || '', it.pricing || '', it.auth || '', (it.topics || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    var indexed = items.map(function (it, idx) { return { it: it, idx: idx }; });
    if (state.sort === 'total') {
      indexed.sort(function (a, b) { return (num(b.it.stars_total) - num(a.it.stars_total)) || (a.idx - b.idx); });
    } else if (state.sort === 'period') {
      indexed.sort(function (a, b) {
        var av = a.it.stars_period, bv = b.it.stars_period;
        if (av == null && bv == null) return a.idx - b.idx;
        if (av == null) return 1;
        if (bv == null) return -1;
        return (num(bv) - num(av)) || (a.idx - b.idx);
      });
    } else if (state.tab === 'search') {
      indexed.sort(function (a, b) {
        return (num(a.it._rank) - num(b.it._rank)) || (num(b.it.stars_total) - num(a.it.stars_total)) || (a.idx - b.idx);
      });
    }
    return indexed.map(function (x) { return x.it; });
  }

  /* ---------------- html fragments ---------------- */
  function avatarSrc(it) {
    var u = it.avatar_url;
    if (!u && it.owner) u = 'https://avatars.githubusercontent.com/' + encodeURIComponent(it.owner) + '?s=96';
    if (!u) return '';
    if (u.indexOf('avatars.githubusercontent.com') !== -1 && !/[?&]s=96/.test(u)) {
      u += (u.indexOf('?') === -1 ? '?' : '&') + 's=96';
    }
    return u;
  }

  function initials(owner) {
    var s = String(owner || '?').replace(/[^A-Za-z0-9가-힣]/g, '');
    return (s.slice(0, 2) || '?').toUpperCase();
  }

  function hueOf(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }

  function avatarHtml(it) {
    var owner = String(it.owner || '');
    var hue = hueOf(owner);
    var src = avatarSrc(it);
    return '<span class="avatar" aria-hidden="true" style="--av-bg:hsl(' + hue + ' 42% 34%)">' +
      '<span class="avatar-fb">' + escapeHtml(initials(owner)) + '</span>' +
      (src ? '<img src="' + escapeHtml(src) + '" alt="" width="48" height="48" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add(\'is-fallback\');this.remove();">' : '') +
      '</span>';
  }

  function pricingPill(p) {
    var cls = p === '무료' ? 'pill--free' : (p === '부분 유료' ? 'pill--paid' : 'pill--unknown');
    return '<span class="pill ' + cls + '">' + escapeHtml(p || '미확인') + '</span>';
  }

  function authPill(a) {
    var map = { '불필요': 'pill--free', '선택': 'pill--opt', '로그인 필요': 'pill--login', 'API 키 필요': 'pill--key', '미확인': 'pill--unknown' };
    return '<span class="pill ' + (map[a] || 'pill--unknown') + '">' + escapeHtml(a || '미확인') + '</span>';
  }

  function langHtml(it) {
    if (!it.language) return '<span class="lang-badge is-none">언어 없음</span>';
    return '<span class="lang-badge"><span class="dot" style="background:' + escapeHtml(it.language_color || '#4F6B63') + '"></span>' + escapeHtml(it.language) + '</span>';
  }

  function saveBtnHtml(full, saved) {
    return '<button class="save-btn" type="button" data-save="' + escapeHtml(full) + '" aria-pressed="' + (saved ? 'true' : 'false') +
      '" aria-label="' + (saved ? '저장 해제' : '저장') + '" title="' + (saved ? '저장 해제' : '저장') + '">' + BOOKMARK_SVG + '</button>';
  }

  function prevLabel() {
    var d = state.data || {};
    return d.prev_date ? shortDate(d.prev_date) : '전일';
  }

  function deltaHtml(it) {
    if (it._noDelta) return '';
    var d = state.data || {};
    var v = it._delta;
    if (v != null && !isNaN(v)) {
      v = Number(v);
      if (v > 0) return '<span class="delta delta--up" title="' + escapeHtml(prevLabel()) + ' 대비 ' + v + '계단 상승">▲' + v + '</span>';
      if (v < 0) return '<span class="delta delta--down" title="' + escapeHtml(prevLabel()) + ' 대비 ' + Math.abs(v) + '계단 하락">▼' + Math.abs(v) + '</span>';
      return '<span class="delta delta--same" title="' + escapeHtml(prevLabel()) + ' 대비 변동 없음">–</span>';
    }
    if (it._isNew) return '<span class="delta delta--new" title="직전 스냅샷에 없던 신규 진입">신규</span>';
    if (d.baseline) return '<span class="delta delta--base" title="' + escapeHtml(d.snapshot_date || '') + ' 기준 스냅샷 — 다음 갱신부터 전일 대비 변동 표시">기준</span>';
    return '';
  }

  function rankHtml(it) {
    var rank = it._rank != null ? it._rank : it.rank;
    if (it._medal !== false && rank >= 1 && rank <= 3) {
      return '<span class="rank-badge rank-badge--' + rank + '" aria-label="' + rank + '위">' + rank + '</span>';
    }
    if (state.tab === 'search' && it._rankLabel) {
      return '<span class="rank-num" title="' + escapeHtml(it._rankLabel + ' ' + rank + '위') + '">' + rank +
        '<em class="rank-sec">' + escapeHtml(it._rankLabel) + '</em></span>';
    }
    return '<span class="rank-num">' + rank + '</span>';
  }

  function periodHtml(it) {
    if (it.stars_period != null) {
      var showWord = !(state.tab === 'trending' && viewMeta().hasPeriod);
      var w = it.period_label || '';
      return '<span class="period-plus">+' + fmtNum(it.stars_period) + '★</span>' +
        (showWord && w ? '<span class="period-word">' + escapeHtml(w) + '</span>' : '');
    }
    return '<span class="period-none">—</span>';
  }

  function periodColLabel() {
    var m = viewMeta();
    if (state.tab === 'trending' && m.hasPeriod) return m.metricLabel;
    return '기간 증가';
  }

  function deltaNote() {
    var d = state.data;
    if (!d) return '';
    if (d.baseline) return '기준일 스냅샷 ' + shortDate(d.snapshot_date) + ' — 다음 갱신부터 전일 대비 순위 변동 표시';
    return '순위 변동: ' + shortDate(d.prev_date) + ' 대비';
  }

  /* ---------------- list ---------------- */
  function listHeading() {
    if (state.tab === 'trending') return SECTION_META[state.period].label;
    if (state.tab === 'ai') return 'AI · Skills 트렌딩';
    if (state.tab === 'star') return '누적 스타 랭킹';
    if (state.tab === 'saved') return '저장함';
    return state.query ? '‘' + state.query + '’ 검색 결과' : '전체 리포지토리';
  }

  function rowHtml(it) {
    var full = it.full_name;
    return '<tr class="repo-row" data-full="' + escapeHtml(full) + '" tabindex="0">' +
      '<td class="col-rank"><div class="rank-cell">' + rankHtml(it) + deltaHtml(it) + '</div></td>' +
      '<td class="col-proj"><div class="proj">' + avatarHtml(it) +
        '<div class="proj-text">' +
          '<div class="proj-title"><span class="proj-repo">' + escapeHtml(it.repo) + '</span>' +
            '<span class="proj-owner">' + escapeHtml(it.owner) + '</span>' +
            '<span class="cat-chip">' + escapeHtml(it.category || '기타') + '</span></div>' +
          '<p class="proj-desc' + (it.desc_ko ? '' : ' is-empty') + '">' + escapeHtml(it.desc_ko || '설명 준비 중입니다.') + '</p>' +
        '</div>' +
      '</div></td>' +
      '<td class="col-lang">' + langHtml(it) + '</td>' +
      '<td class="col-lic"><div class="lic"><span class="lic-name">' + escapeHtml(it.license_label || '미지정') + '</span>' + pricingPill(it.pricing) + '</div></td>' +
      '<td class="col-auth">' + authPill(it.auth) + '</td>' +
      '<td class="col-stars"><span class="star-total"><span class="star-ico">★</span>' + fmtNum(it.stars_total) + '</span></td>' +
      '<td class="col-period">' + periodHtml(it) + '</td>' +
      '<td class="col-save">' + saveBtnHtml(full, isSaved(full)) + '</td>' +
      '</tr>';
  }

  function cardHtml(it) {
    var full = it.full_name;
    return '<article class="repo-card" data-full="' + escapeHtml(full) + '" tabindex="0">' +
      '<div class="rc-head">' +
        '<div class="rc-rank">' + rankHtml(it) + deltaHtml(it) + '</div>' +
        avatarHtml(it) +
        '<div class="rc-title">' +
          '<div class="proj-title"><span class="proj-repo">' + escapeHtml(it.repo) + '</span>' +
            '<span class="proj-owner">' + escapeHtml(it.owner) + '</span></div>' +
          '<div class="rc-sub">' + langHtml(it) + '<span class="cat-chip">' + escapeHtml(it.category || '기타') + '</span></div>' +
        '</div>' +
        saveBtnHtml(full, isSaved(full)) +
      '</div>' +
      '<p class="rc-desc">' + escapeHtml(it.desc_ko || '설명 준비 중입니다.') + '</p>' +
      '<div class="rc-foot">' +
        '<div class="rc-pills">' + pricingPill(it.pricing) + authPill(it.auth) +
          '<span class="lic-name">' + escapeHtml(it.license_label || '미지정') + '</span></div>' +
        '<div class="rc-stats"><span class="star-total"><span class="star-ico">★</span>' + fmtNum(it.stars_total) + '</span>' + periodHtml(it) + '</div>' +
      '</div>' +
      '</article>';
  }

  function emptyHtml() {
    if (state.tab === 'saved' && state.saved.length === 0) {
      return '<p><strong>아직 저장한 프로젝트가 없습니다.</strong></p>' +
        '<p>목록의 저장 아이콘을 누르면 이 브라우저에 모여 여기에서 빠르게 다시 볼 수 있습니다.</p>';
    }
    if (state.query) {
      var msg = '<p><strong>‘' + escapeHtml(state.query) + '’</strong>에 맞는 프로젝트가 없습니다.</p>' +
        '<p>검색어를 줄이거나 필터를 초기화해 보세요.</p>';
      if (state.tab !== 'search') return msg + '<button type="button" class="btn" id="gotoSearchBtn">전체 검색에서 찾기</button>';
      return msg + '<button type="button" class="btn" id="clearFilterBtn">필터 초기화</button>';
    }
    return '<p><strong>조건에 맞는 프로젝트가 없습니다.</strong></p>' +
      '<p>필터를 바꿔 보세요.</p><button type="button" class="btn" id="clearFilterBtn">필터 초기화</button>';
  }

  function renderList() {
    var items = getFiltered();
    var base = getBaseList();
    var tbody = $('repoTbody');
    var cards = $('cardList');
    var empty = $('emptyState');

    $('listHeading').textContent = listHeading();

    var metaTxt = '표시 ' + fmtNum(items.length) + '개';
    if (items.length !== base.length) metaTxt += ' / 전체 ' + fmtNum(base.length) + '개';
    if (state.tab !== 'saved') metaTxt += ' · ' + deltaNote();
    $('listMeta').textContent = metaTxt;

    $('periodColBtn').textContent = periodColLabel();

    if (!items.length) {
      tbody.innerHTML = '';
      cards.innerHTML = '';
      empty.hidden = false;
      empty.innerHTML = emptyHtml();
      $('tableCard').style.display = '';
      return;
    }
    empty.hidden = true;
    empty.innerHTML = '';
    var rows = [], cs = [];
    for (var i = 0; i < items.length; i++) {
      rows.push(rowHtml(items[i]));
      cs.push(cardHtml(items[i]));
    }
    tbody.innerHTML = rows.join('');
    cards.innerHTML = cs.join('');
  }

  /* ---------------- chart ---------------- */
  function chartMetric() {
    var m = viewMeta();
    if (state.sort === 'total') return 'total';
    if (state.sort === 'period') return 'period';
    if (state.tab === 'trending' && m.hasPeriod) return 'period';
    return 'total';
  }

  function valueOf(it, metric) {
    if (metric === 'period') return it.stars_period != null ? num(it.stars_period) : 0;
    return num(it.stars_total);
  }

  function truncateToWidth(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    var lo = 0, hi = text.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid; else hi = mid - 1;
    }
    return text.slice(0, Math.max(1, lo)) + '…';
  }

  function renderChart() {
    var items = getFiltered();
    var meta = viewMeta();
    var metric = chartMetric();
    var summaryEl = $('chartSummary');
    var body = $('chartBody');

    var chartItems = items.slice().sort(function (a, b) {
      return valueOf(b, metric) - valueOf(a, metric);
    }).slice(0, 10);

    var isFiltered = state.query !== '' || state.lang !== '__all__' || state.pricing !== '__all__' ||
      state.auth !== '__all__' || state.category !== '__all__';

    if (!chartItems.length) {
      summaryEl.textContent = '표시할 분석 데이터가 없습니다';
    } else {
      var top = chartItems[0];
      var topVal = valueOf(top, metric);
      if (metric === 'period') {
        var sum = chartItems.reduce(function (s, it) { return s + valueOf(it, 'period'); }, 0);
        var pw = meta.periodWord || top.period_label || '기간';
        summaryEl.textContent = (isFiltered ? '조건에 맞는 결과 중 ' : '') +
          pw + ' 새 별 최다 — ' + top.full_name + ' +' + fmtCompact(topVal) + '★ · 상위 ' + chartItems.length + '개 합계 +' + fmtCompact(sum) + '★';
      } else {
        summaryEl.textContent = (isFiltered ? '조건에 맞는 결과 중 ' : '') +
          meta.label + ' 누적 스타 최다 — ' + top.full_name + ' ' + fmtCompact(topVal) + '★';
      }
    }

    $('chartToggle').setAttribute('aria-expanded', state.chartOpen ? 'true' : 'false');
    $('chartCtaText').textContent = state.chartOpen ? '접기' : '펼치기';
    body.hidden = !state.chartOpen;
    if (!state.chartOpen) return;

    var wrap = $('chartWrap');
    var titleEl = $('chartTitle');
    var subEl = $('chartSub');
    var sourceEl = $('chartSource');
    sourceEl.textContent = '출처: ' + meta.source;

    if (!chartItems.length) {
      titleEl.textContent = '표시할 데이터가 없습니다';
      subEl.textContent = state.tab === 'saved'
        ? '목록의 저장 아이콘을 누르면 여기에 모입니다.'
        : '검색어나 필터를 바꿔 보세요.';
      wrap.innerHTML = '<p class="chart-sub" style="padding:14px 0">차트를 그릴 항목이 없습니다.</p>';
      wrap.setAttribute('aria-label', '차트 데이터 없음');
      return;
    }

    var top = chartItems[0];
    var topVal = valueOf(top, metric);
    var metricName = metric === 'period' ? (meta.metricLabel || '기간 증가') : '누적 스타';
    var leadWord = metric === 'period' ? (meta.periodWord || top.period_label || '기간') : '누적';

    titleEl.innerHTML = (isFiltered ? '조건에 맞는 결과 중 ' : '') +
      '<span class="hl">' + escapeHtml(top.full_name) + '</span>' +
      (metric === 'period'
        ? ' — ' + escapeHtml(leadWord) + ' 새 별 최다 +' + fmtCompact(topVal) + '★'
        : ' — ' + escapeHtml(meta.label) + ' 누적 스타 최다 ' + fmtCompact(topVal) + '★');
    subEl.textContent = '지표: ' + metricName + ' · 단위 ★ · 막대는 지표가 큰 순서 상위 ' + chartItems.length +
      '개 (표시 ' + fmtNum(items.length) + '개 / 전체 ' + fmtNum(getBaseList().length) + '개)';

    var width = Math.max(280, Math.floor(wrap.clientWidth || 320));
    var narrow = width < 560;
    var rowH = narrow ? 30 : 34;
    var barH = narrow ? 11 : 13;
    var fontSize = narrow ? 11.5 : 13;
    var valueFont = narrow ? 11 : 12.5;
    var labelW = Math.floor(Math.min(width * 0.46, narrow ? 160 : 260));
    var valueW = narrow ? 52 : 70;
    var gapLabel = 8;
    var chartX = labelW + gapLabel;
    var barMaxW = Math.max(40, width - chartX - valueW - 4);
    var padTop = 2;
    var height = padTop * 2 + chartItems.length * rowH;
    var maxVal = Math.max.apply(null, chartItems.map(function (it) { return valueOf(it, metric); }).concat([1]));

    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    ctx.font = '600 ' + fontSize + 'px "Pretendard Variable", Pretendard, system-ui, sans-serif';

    var parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height +
      '" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' +
      escapeHtml(meta.label + ' TOP ' + chartItems.length + ' 가로 막대 차트') + '">');
    parts.push('<title>' + escapeHtml(meta.label + ' TOP ' + chartItems.length + ' · ' + metricName) + '</title>');

    for (var i = 0; i < chartItems.length; i++) {
      var it = chartItems[i];
      var val = valueOf(it, metric);
      var cy = padTop + i * rowH + rowH / 2;
      var label = (i + 1) + '. ' + it.full_name;
      var labelText = label;
      if (ctx.measureText(label).width > labelW - 2) {
        var shortLabel = (i + 1) + '. ' + it.repo;
        labelText = ctx.measureText(shortLabel).width <= labelW - 2 ? shortLabel : truncateToWidth(ctx, label, labelW - 2);
      }
      var barW = Math.max(2, Math.round((val / maxVal) * barMaxW));
      var isLead = i === 0;

      parts.push('<g>');
      parts.push('<text class="chart-label' + (isLead ? ' chart-label--lead' : '') + '" x="0" y="' + cy.toFixed(1) +
        '" dominant-baseline="central" font-size="' + fontSize + '" font-weight="' + (isLead ? 800 : 600) + '">' +
        escapeHtml(labelText) + '</text>');
      parts.push('<rect class="chart-bar' + (isLead ? ' chart-bar--lead' : '') + '" x="' + chartX + '" y="' + (cy - barH / 2).toFixed(1) +
        '" width="' + barW + '" height="' + barH + '" rx="' + (barH / 2) + '"></rect>');
      parts.push('<text class="chart-val' + (isLead ? ' chart-val--lead' : '') + '" x="' + (chartX + barW + 7) + '" y="' + cy.toFixed(1) +
        '" dominant-baseline="central" font-size="' + valueFont + '" font-weight="700">' +
        escapeHtml(fmtCompact(val)) + '</text>');
      parts.push('</g>');
    }
    parts.push('</svg>');
    wrap.innerHTML = parts.join('');
    wrap.setAttribute('aria-label', meta.label + ' TOP ' + chartItems.length + ' 가로 막대 차트. 1위 ' + top.full_name + ' ' + fmtNum(topVal));
  }

  /* ---------------- hero ---------------- */
  function renderHero() {
    var d = state.data;
    if (!d) return;
    $('heroDate').textContent = koDateFromKst(d.updated_at_kst);
    var vm = viewMeta();
    $('heroTitle').textContent = vm.heroTitle;
    $('heroLead').textContent = vm.heroLead;

    var daily = d.daily || [], overall = d.overall || [], ai = d.ai_skills || [];
    var todaySum = daily.reduce(function (s, it) { return s + num(it.stars_period); }, 0);
    var stats = [
      { k: '일간 트렌딩', v: fmtNum(daily.length) + '개', s: '오늘 GitHub Trending' },
      { k: '오늘 합계', v: '+' + fmtCompact(todaySum) + '★', s: 'TOP ' + daily.length + '개 새 별 합산' },
      { k: '누적 1위', v: overall[0] ? fmtCompact(overall[0].stars_total) + '★' : '-', s: overall[0] ? overall[0].full_name : '데이터 없음' },
      { k: 'AI · Skills 1위', v: ai[0] ? fmtCompact(ai[0].stars_total) + '★' : '-', s: ai[0] ? ai[0].full_name : '데이터 없음' }
    ];
    $('heroStats').innerHTML = stats.map(function (x) {
      return '<div class="hero-stat"><dt>' + escapeHtml(x.k) + '</dt><dd><span class="hs-val" title="' + escapeHtml(x.v) + '">' +
        escapeHtml(x.v) + '</span><span class="hs-sub" title="' + escapeHtml(x.s) + '">' + escapeHtml(x.s) + '</span></dd></div>';
    }).join('');
  }

  /* ---------------- toolbar ---------------- */
  function setOptions(sel, label, values, counts, current, allTotal) {
    var total = allTotal != null ? allTotal : 0;
    var html = '<option value="__all__">' + escapeHtml(label) + ' · 전체 (' + total + ')</option>';
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      html += '<option value="' + escapeHtml(v) + '">' + escapeHtml(label + ' · ' + v) + ' (' + (counts[v] || 0) + ')</option>';
    }
    sel.innerHTML = html;
    sel.value = current;
    sel.classList.toggle('is-active', current !== '__all__');
  }

  function renderFilterOptions() {
    var base = getBaseList();
    var langs = {}, prices = {}, auths = {}, cats = {};
    for (var i = 0; i < base.length; i++) {
      var it = base[i];
      if (it.language) langs[it.language] = (langs[it.language] || 0) + 1;
      if (it.pricing) prices[it.pricing] = (prices[it.pricing] || 0) + 1;
      if (it.auth) auths[it.auth] = (auths[it.auth] || 0) + 1;
      if (it.category) cats[it.category] = (cats[it.category] || 0) + 1;
    }
    var langVals = Object.keys(langs).sort(function (a, b) { return (langs[b] - langs[a]) || a.localeCompare(b); });
    if (state.lang !== '__all__' && !langs[state.lang]) state.lang = '__all__';
    if (state.pricing !== '__all__' && !prices[state.pricing]) state.pricing = '__all__';
    if (state.auth !== '__all__' && !auths[state.auth]) state.auth = '__all__';
    if (state.category !== '__all__' && !cats[state.category]) state.category = '__all__';

    var catOrder = (state.data && state.data.categories) ? state.data.categories.slice() : [];
    Object.keys(cats).forEach(function (c) { if (catOrder.indexOf(c) === -1) catOrder.push(c); });
    var catVals = catOrder.filter(function (c) { return cats[c]; });

    setOptions($('filterLang'), '언어', langVals, langs, state.lang, base.length);
    setOptions($('filterPricing'), '요금', PRICING_LIST, prices, state.pricing, base.length);
    setOptions($('filterAuth'), '인증', AUTH_LIST, auths, state.auth, base.length);
    setOptions($('filterCategory'), '카테고리', catVals, cats, state.category, base.length);
  }

  function updateSortDisabled() {
    var base = getBaseList();
    var anyPeriod = base.some(function (it) { return it.stars_period != null; });
    var sel = $('sortSelect');
    var opt = sel.querySelector('option[value="period"]');
    if (opt) opt.disabled = !anyPeriod;
    if (!anyPeriod && state.sort === 'period') state.sort = 'rank';
    sel.value = state.sort;
    sel.classList.toggle('is-active', state.sort !== 'rank');

    var pBtn = $('periodColBtn');
    if (pBtn) pBtn.disabled = !anyPeriod;

    var btns = document.querySelectorAll('.th-btn');
    for (var i = 0; i < btns.length; i++) {
      var s = btns[i].getAttribute('data-sort');
      var active = (s === 'rank' && state.sort === 'rank') || (s === 'total' && state.sort === 'total') || (s === 'period' && state.sort === 'period');
      btns[i].classList.toggle('is-sorted', active);
    }
  }

  function syncToolbarUI() {
    var pbtns = document.querySelectorAll('#periodTabs .period');
    for (var i = 0; i < pbtns.length; i++) {
      var on = pbtns[i].getAttribute('data-period') === state.period;
      pbtns[i].classList.toggle('is-active', on);
      pbtns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var filtersActive = state.lang !== '__all__' || state.pricing !== '__all__' || state.auth !== '__all__' || state.category !== '__all__';
    $('resetFilters').hidden = !(filtersActive || state.query !== '');
  }

  function syncNavUI() {
    var tabs = document.querySelectorAll('#mainNav .navtab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === state.tab;
      tabs[i].classList.toggle('is-active', on);
      if (on) tabs[i].setAttribute('aria-current', 'page'); else tabs[i].removeAttribute('aria-current');
    }
    $('periodTabs').hidden = state.tab !== 'trending';
    var fr = $('filterRow');
    fr.style.marginLeft = state.tab === 'trending' ? '' : '0';
  }

  function renderNavCounts() {
    var els = document.querySelectorAll('.nav-count');
    for (var i = 0; i < els.length; i++) {
      if (els[i].getAttribute('data-count') === 'saved') els[i].textContent = fmtNum(state.saved.length);
    }
  }

  /* ---------------- modal ---------------- */
  function findViewItem(full) {
    var base = getBaseList();
    for (var i = 0; i < base.length; i++) if (base[i].full_name === full) return base[i];
    if (state.poolByFull && state.poolByFull[full]) return state.poolByFull[full];
    for (var s = 0; s < SECTIONS.length; s++) {
      var arr = (state.data && state.data[SECTIONS[s]]) || [];
      for (var j = 0; j < arr.length; j++) if (arr[j].full_name === full) return wrapSectionItem(arr[j], SECTIONS[s]);
    }
    return null;
  }

  function renderModal(it) {
    var full = it.full_name;
    var saved = isSaved(full);
    var rankVal = it._rank != null ? it._rank : it.rank;
    var rankLabel = it._rankLabel ? it._rankLabel + ' ' : '';
    var delta = deltaHtml(it);

    var periodLabel = it.stars_period != null
      ? ((it.period_label || '기간') + ' 증가')
      : '기간 증가';
    var periodVal = it.stars_period != null ? '+' + fmtNum(it.stars_period) + '★' : '—';

    var stats = [
      ['순위', escapeHtml(rankLabel + rankVal + '위') + (delta ? ' ' + delta : '')],
      ['누적 스타', '★ ' + fmtNum(it.stars_total)],
      [periodLabel, periodVal],
      ['포크', fmtNum(it.forks || 0)],
      ['라이선스', escapeHtml(it.license_label || '미지정')],
      ['최근 업데이트', escapeHtml(it.pushed_at ? fmtDate(it.pushed_at) : '—')],
      ['열린 이슈', it.open_issues_count != null ? fmtNum(it.open_issues_count) : '—'],
      ['언어', it.language ? escapeHtml(it.language) : '—']
    ];

    var topics = (it.topics || []).slice(0, 8);
    var topicsHtml = topics.length
      ? '<div class="m-topics">' + topics.map(function (t) { return '<span class="topic">#' + escapeHtml(t) + '</span>'; }).join('') + '</div>'
      : '';

    $('modalContent').innerHTML =
      '<div class="m-head">' + avatarHtml(it) +
        '<div class="m-titles">' +
          '<p class="m-owner"><span class="cat-chip">' + escapeHtml(it.category || '기타') + '</span>' + langHtml(it) + '</p>' +
          '<h2 class="m-title" id="modalTitle">' + escapeHtml(it.repo) + '</h2>' +
          '<p class="m-fullname">' + escapeHtml(it.owner) + ' / ' + escapeHtml(it.repo) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="m-desc">' +
        '<p class="m-desc-ko">' + escapeHtml(it.desc_ko || '설명 준비 중입니다.') + '</p>' +
        (it.description ? '<p class="m-desc-en">' + escapeHtml(it.description) + '</p>' : '') +
      '</div>' +
      '<div class="m-stats">' + stats.map(function (s) {
        return '<div class="m-stat"><span class="m-stat-k">' + escapeHtml(s[0]) + '</span><span class="m-stat-v">' + s[1] + '</span></div>';
      }).join('') + '</div>' +
      '<div class="m-badges">' +
        '<div class="m-badge-row"><span class="m-badge-k">이용 요금</span>' + pricingPill(it.pricing) +
          '<span class="m-badge-note">' + escapeHtml(it.pricing_note || '') + '</span></div>' +
        '<div class="m-badge-row"><span class="m-badge-k">인증 · 키</span>' + authPill(it.auth) +
          '<span class="m-badge-note">' + escapeHtml(it.auth_note || '') + '</span></div>' +
      '</div>' +
      topicsHtml +
      '<div class="m-clone"><p class="m-clone-k">클론 명령어</p>' +
        '<div class="clone-box"><code id="cloneCmd">git clone https://github.com/' + escapeHtml(full) + '.git</code>' +
        '<button class="copy-btn" id="copyBtn" type="button">복사</button></div></div>' +
      '<div class="m-actions">' +
        '<button class="btn btn--save" id="modalSave" type="button" aria-pressed="' + (saved ? 'true' : 'false') + '">' +
          (saved ? '★ 저장됨' : '☆ 저장') + '</button>' +
        '<a class="btn btn--primary" href="' + escapeHtml(it.url || ('https://github.com/' + full)) + '" target="_blank" rel="noopener noreferrer">GitHub에서 보기 ↗</a>' +
      '</div>';
  }

  function openModal(full) {
    if (!state.data) return;
    var it = findViewItem(full);
    if (!it) return;
    state.modalFull = full;
    renderModal(it);
    var dlg = $('repoModal');
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  function closeModal() {
    var dlg = $('repoModal');
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
  }

  function execCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function copyClone(btn) {
    var cmd = 'git clone https://github.com/' + state.modalFull + '.git';
    function done(ok) {
      if (!ok) return;
      btn.textContent = '복사됨';
      btn.classList.add('is-done');
      setTimeout(function () {
        btn.textContent = '복사';
        btn.classList.remove('is-done');
      }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cmd).then(function () { done(true); }).catch(function () { done(execCopy(cmd)); });
    } else {
      done(execCopy(cmd));
    }
  }

  /* ---------------- actions ---------------- */
  function resetFilters() {
    state.lang = '__all__';
    state.pricing = '__all__';
    state.auth = '__all__';
    state.category = '__all__';
    state.query = '';
    $('searchInput').value = '';
    renderAll();
  }

  function toggleSave(full) {
    if (!full) return;
    var i = state.saved.indexOf(full);
    if (i === -1) state.saved.push(full); else state.saved.splice(i, 1);
    persistSaved();
    renderNavCounts();
    renderList();
    if (state.modalFull === full) {
      var btn = $('modalSave');
      if (btn) {
        var s = isSaved(full);
        btn.setAttribute('aria-pressed', s ? 'true' : 'false');
        btn.textContent = s ? '★ 저장됨' : '☆ 저장';
      }
    }
  }

  function selectTab(tab) {
    if (NAV_KEYS.indexOf(tab) === -1) return;
    state.tab = tab;
    state.query = '';
    $('searchInput').value = '';
    syncNavUI();
    renderAll();
  }

  function selectPeriod(p) {
    if (!SECTION_META[p]) return;
    state.period = p;
    if (state.tab !== 'trending') {
      state.tab = 'trending';
      state.query = '';
      $('searchInput').value = '';
    }
    syncNavUI();
    renderAll();
  }

  function renderAll() {
    if (!state.data) return;
    syncToolbarUI();
    renderHero();
    renderFilterOptions();
    updateSortDisabled();
    renderChart();
    renderList();
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    $('themeToggle').addEventListener('click', function () {
      setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });

    $('mainNav').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.navtab') : null;
      if (!btn) return;
      selectTab(btn.getAttribute('data-tab'));
    });

    $('periodTabs').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.period') : null;
      if (!btn || btn.disabled) return;
      selectPeriod(btn.getAttribute('data-period'));
    });

    $('searchInput').addEventListener('input', function (e) {
      state.query = e.target.value.trim();
      syncToolbarUI();
      renderChart();
      renderList();
    });
    $('searchInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (state.tab !== 'search') {
          state.tab = 'search';
          syncNavUI();
          renderAll();
        }
      } else if (e.key === 'Escape' && e.target.value) {
        e.target.value = '';
        state.query = '';
        renderAll();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      var tag = t && t.tagName ? t.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
      var modal = $('repoModal');
      if (modal && modal.open) return;
      e.preventDefault();
      $('searchInput').focus();
    });

    document.addEventListener('click', function (e) {
      var sb = e.target.closest ? e.target.closest('.save-btn') : null;
      if (sb) {
        e.preventDefault();
        toggleSave(sb.getAttribute('data-save'));
      }
    });

    function rowOpen(e) {
      var row = e.target.closest ? e.target.closest('[data-full]') : null;
      if (!row || (e.target.closest && e.target.closest('.save-btn'))) return;
      openModal(row.getAttribute('data-full'));
    }
    $('repoTbody').addEventListener('click', rowOpen);
    $('cardList').addEventListener('click', rowOpen);

    function rowKey(e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = e.target.closest ? e.target.closest('[data-full]') : null;
      if (!row || (e.target.closest && e.target.closest('.save-btn'))) return;
      e.preventDefault();
      openModal(row.getAttribute('data-full'));
    }
    $('repoTbody').addEventListener('keydown', rowKey);
    $('cardList').addEventListener('keydown', rowKey);

    $('filterLang').addEventListener('change', function (e) { state.lang = e.target.value || '__all__'; renderAll(); });
    $('filterPricing').addEventListener('change', function (e) { state.pricing = e.target.value || '__all__'; renderAll(); });
    $('filterAuth').addEventListener('change', function (e) { state.auth = e.target.value || '__all__'; renderAll(); });
    $('filterCategory').addEventListener('change', function (e) { state.category = e.target.value || '__all__'; renderAll(); });
    $('sortSelect').addEventListener('change', function (e) { state.sort = e.target.value || 'rank'; renderChart(); renderList(); updateSortDisabled(); });
    $('resetFilters').addEventListener('click', resetFilters);

    var thBtns = document.querySelectorAll('.th-btn');
    for (var i = 0; i < thBtns.length; i++) {
      thBtns[i].addEventListener('click', function (e) {
        var v = e.currentTarget.getAttribute('data-sort');
        if (e.currentTarget.disabled) return;
        state.sort = v;
        renderChart();
        renderList();
        updateSortDisabled();
      });
    }

    $('chartToggle').addEventListener('click', function () {
      state.chartOpen = !state.chartOpen;
      renderChart();
    });

    $('emptyState').addEventListener('click', function (e) {
      if (e.target && e.target.id === 'clearFilterBtn') resetFilters();
      if (e.target && e.target.id === 'gotoSearchBtn') {
        state.tab = 'search';
        syncNavUI();
        renderAll();
      }
    });

    $('retryBtn').addEventListener('click', loadData);

    $('modalClose').addEventListener('click', closeModal);
    var dlg = $('repoModal');
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) closeModal();
    });
    dlg.addEventListener('close', function () {
      state.modalFull = null;
    });
    $('modalContent').addEventListener('click', function (e) {
      var cp = e.target.closest ? e.target.closest('#copyBtn') : null;
      if (cp) { copyClone(cp); return; }
      var sv = e.target.closest ? e.target.closest('#modalSave') : null;
      if (sv) { toggleSave(state.modalFull); return; }
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (state.data && state.chartOpen) renderChart(); }, 120);
    });
  }

  /* ---------------- load ---------------- */
  function loadData() {
    $('loadError').hidden = true;
    $('updatedAt').textContent = '데이터 불러오는 중…';
    return fetch(DATA_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        state.data = json;
        buildPool();
        $('updatedAt').textContent = '최종 갱신 ' + (json.updated_at_kst || '-');
        $('updatedAt').title = json.updated_at_iso || '';
        renderNavCounts();
        syncNavUI();
        renderAll();
      })
      .catch(function (err) {
        console.error('[gitrank] load failed', err);
        $('updatedAt').textContent = '갱신 시각 확인 불가';
        $('loadError').hidden = false;
      });
  }

  function init() {
    setTheme(currentTheme());
    bindEvents();
    syncNavUI();
    renderNavCounts();
    loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
