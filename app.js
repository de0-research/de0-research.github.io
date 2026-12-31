/* De0 Research · GitRank v3 — 제로 빌드 프론트엔드
   라이트/다크 · 아바타 · 메달 · 순위 변동 · 상세 모달 · 비교함(최대 3) · 디제로 한줄평 · TOP 3 카드
   · 일별 스타 추이 스파크라인 · 공유 링크/저장함 JSON · 키보드 이동 · 스켈레톤 */
(function () {
  'use strict';

  var DATA_URL = 'data/trending.json';
  var SAVED_KEY = 'de0-gitrank-saved-v1';
  var THEME_KEY = 'de0-gitrank-theme';
  var SECTIONS = ['daily', 'weekly', 'monthly', 'overall', 'ai_skills'];
  var PRICING_LIST = ['무료', '부분 유료', '미확인'];
  var AUTH_LIST = ['불필요', '선택', '로그인 필요', 'API 키 필요', '미확인'];
  var NAV_KEYS = ['trending', 'search', 'ai', 'star', 'saved'];
  var MAX_COMPARE = 3;
  var CONFIG = window.DE0_GITRANK_CONFIG || {};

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
    poolByFull: null,
    compare: [],
    sharedSaved: null,
    kbIndex: -1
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
  function isCompared(full) { return state.compare.indexOf(full) !== -1; }

  /* ---------------- toast ---------------- */
  var toastTimer = null;
  function showToast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------------- site url / sharing ---------------- */
  function siteBase() {
    var u = CONFIG.siteUrl || (window.location.origin + window.location.pathname);
    u = String(u).replace(/[?#].*$/, '');
    if (u.charAt(u.length - 1) !== '/') u += '/';
    return u;
  }

  function qsFrom(params) {
    var sp = new URLSearchParams();
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v != null && v !== '' && v !== '__all__') sp.set(k, v);
    });
    var s = sp.toString();
    return s ? s + '' : '';
  }

  function shareUrl(params) {
    var qs = qsFrom(params || {});
    return siteBase() + (qs ? '?' + qs : '');
  }

  function viewParams() {
    var p = {};
    if (state.tab === 'trending') {
      if (state.period !== 'daily') p.period = state.period;
    } else {
      p.tab = state.tab;
    }
    if (state.query) p.q = state.query;
    if (state.lang !== '__all__') p.lang = state.lang;
    if (state.pricing !== '__all__') p.pricing = state.pricing;
    if (state.auth !== '__all__') p.auth = state.auth;
    if (state.category !== '__all__') p.category = state.category;
    if (state.sort !== 'rank') p.sort = state.sort;
    return p;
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

  function copyText(text, okMsg, btn) {
    function done(ok) {
      if (ok) {
        showToast(okMsg || '복사했습니다');
        if (btn) {
          btn.classList.add('is-copied');
          setTimeout(function () { btn.classList.remove('is-copied'); }, 1400);
        }
      } else {
        showToast('복사에 실패했습니다 — 주소창에서 직접 복사해 주세요');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }).catch(function () { done(execCopy(text)); });
    } else {
      done(execCopy(text));
    }
  }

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

  function viewSavedList() {
    return state.sharedSaved ? state.sharedSaved : state.saved;
  }

  function savedView() {
    var out = [];
    var list = viewSavedList();
    for (var i = 0; i < list.length; i++) {
      var it = state.poolByFull && state.poolByFull[list[i]];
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
      var hay = [it.full_name, it.desc_ko || '', it.why_hot || '', it.caveat || '', it.description || '', it.language || '',
        it.category || '', it.pricing || '', it.auth || '', it.difficulty || '', (it.topics || []).join(' ')].join(' ').toLowerCase();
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

  function difficultyPill(d) {
    var v = (d === '쉬움' || d === '보통' || d === '어려움') ? d : '보통';
    var cls = v === '쉬움' ? 'diff--easy' : (v === '보통' ? 'diff--mid' : 'diff--hard');
    return '<span class="diff-pill ' + cls + '" title="설치 난이도: ' + v + '">' + v + '</span>';
  }

  function langHtml(it) {
    if (!it.language) return '<span class="lang-badge is-none">언어 없음</span>';
    return '<span class="lang-badge"><span class="dot" style="background:' + escapeHtml(it.language_color || '#4F6B63') + '"></span>' + escapeHtml(it.language) + '</span>';
  }

  function saveBtnHtml(full, saved) {
    return '<button class="save-btn" type="button" data-save="' + escapeHtml(full) + '" aria-pressed="' + (saved ? 'true' : 'false') +
      '" aria-label="' + (saved ? '저장 해제' : '저장') + '" title="' + (saved ? '저장 해제' : '저장') + '">' + BOOKMARK_SVG + '</button>';
  }

  function compareBtnHtml(full, extraClass) {
    var on = isCompared(full);
    return '<button class="cmp-btn' + (extraClass ? ' ' + extraClass : '') + '" type="button" data-compare="' + escapeHtml(full) +
      '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? '비교에서 빼기' : '비교에 추가') +
      '" title="' + (on ? '비교에서 빼기' : '비교함에 추가 (최대 3개)') + '">' + (on ? '✓ 비교' : '+비교') + '</button>';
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

  /* ---------------- v3: 스파크라인 (일별 스타 추이) ---------------- */
  function sparkPoints(full) {
    var sh = (state.data && state.data.star_history) || {};
    var dates = Object.keys(sh).sort();
    var pts = [];
    for (var i = 0; i < dates.length; i++) {
      var d = dates[i];
      var mp = sh[d];
      if (mp && typeof mp[full] === 'number' && isFinite(mp[full])) pts.push({ date: d, v: mp[full] });
    }
    return pts;
  }

  function sparklineHtml(full, opts) {
    opts = opts || {};
    var w = opts.w || 240;
    var h = opts.h || 58;
    var pts = sparkPoints(full);
    if (!pts.length) {
      return '<span class="spark-note">스타 추이 데이터 수집 전 — 다음 갱신부터 기록됩니다.</span>';
    }
    var vals = pts.map(function (p) { return p.v; });
    var min = Math.min.apply(null, vals);
    var max = Math.max.apply(null, vals);
    var padX = 9;
    var padY = 9;
    function xOf(i) { return pts.length === 1 ? w / 2 : padX + (w - padX * 2) * (i / (pts.length - 1)); }
    function yOf(v) { return max === min ? h / 2 : padY + (h - padY * 2) * (1 - (v - min) / (max - min)); }

    var hasCurve = pts.length >= 3;
    var svg = '<svg class="spark-svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' +
      escapeHtml(full + ' 일별 누적 스타 추이 ' + pts.length + '일치') + '">';
    if (hasCurve) {
      var poly = pts.map(function (p, i) { return xOf(i).toFixed(1) + ',' + yOf(p.v).toFixed(1); }).join(' ');
      var area = xOf(0).toFixed(1) + ',' + (h - 1) + ' ' + poly + ' ' + xOf(pts.length - 1).toFixed(1) + ',' + (h - 1);
      svg += '<polygon class="spark-area" points="' + area + '"></polygon>';
      svg += '<polyline class="spark-line" points="' + poly + '"></polyline>';
    } else if (pts.length === 2) {
      // 실측 2점 — 가짜 곡선 없이 얇은 점선으로 잇기만 한다
      svg += '<line class="spark-line" x1="' + xOf(0).toFixed(1) + '" y1="' + yOf(pts[0].v).toFixed(1) +
        '" x2="' + xOf(1).toFixed(1) + '" y2="' + yOf(pts[1].v).toFixed(1) + '" stroke-dasharray="3 4"></line>';
    }
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var prev = i > 0 ? pts[i - 1].v : null;
      var diff = prev == null ? '' : (' / ' + shortDate(pts[i - 1].date) + ' 대비 ' + (p.v - prev >= 0 ? '+' : '') + fmtNum(p.v - prev) + '★');
      var tip = shortDate(p.date) + ' · ★' + fmtNum(p.v) + diff;
      svg += '<circle class="spark-dot" cx="' + xOf(i).toFixed(1) + '" cy="' + yOf(p.v).toFixed(1) + '" r="4"><title>' + escapeHtml(tip) + '</title></circle>';
    }
    svg += '</svg>';

    var first = pts[0], last = pts[pts.length - 1];
    var delta = last.v - first.v;
    var badge = pts.length >= 3
      ? (pts.length + '일치 스타 추이')
      : '수집 중(기준점)';
    var note = pts.length >= 2
      ? ('실측 ' + pts.length + '일치 ' + shortDate(first.date) + ' → ' + shortDate(last.date) + ' · ' + (delta >= 0 ? '+' : '−') + fmtNum(Math.abs(delta)) + '★')
      : ('실측 1일치 ' + shortDate(first.date) + ' 기준점');
    return '<div class="spark-wrap">' + svg +
      '<div class="spark-meta"><span class="spark-badge">' + escapeHtml(badge) + '</span>' +
      '<span class="spark-note">' + escapeHtml(note) + '</span></div></div>';
  }

  /* ---------------- list ---------------- */
  function listHeading() {
    if (state.tab === 'trending') return SECTION_META[state.period].label;
    if (state.tab === 'ai') return 'AI · Skills 트렌딩';
    if (state.tab === 'star') return '누적 스타 랭킹';
    if (state.tab === 'saved') return state.sharedSaved ? '공유받은 저장함' : '저장함';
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
      '<td class="col-auth"><div class="auth-cell">' + authPill(it.auth) + difficultyPill(it.difficulty) + '</div></td>' +
      '<td class="col-stars"><span class="star-total"><span class="star-ico">★</span>' + fmtNum(it.stars_total) + '</span></td>' +
      '<td class="col-period">' + periodHtml(it) + '</td>' +
      '<td class="col-save"><div class="row-actions">' + compareBtnHtml(full) + saveBtnHtml(full, isSaved(full)) + '</div></td>' +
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
        '<div class="rc-pills">' + pricingPill(it.pricing) + authPill(it.auth) + difficultyPill(it.difficulty) +
          '<span class="lic-name">' + escapeHtml(it.license_label || '미지정') + '</span></div>' +
        '<div class="rc-stats">' + compareBtnHtml(full, 'cmp-btn--card') + '<span class="star-total"><span class="star-ico">★</span>' + fmtNum(it.stars_total) + '</span>' + periodHtml(it) + '</div>' +
      '</div>' +
      '</article>';
  }

  /* ---------------- v3: TOP 3 하이라이트 카드 ---------------- */
  function top3CardHtml(it, i) {
    var full = it.full_name;
    var rank = i + 1;
    return '<article class="top3-card" data-full="' + escapeHtml(full) + '" data-top3="1" tabindex="0" aria-label="' + rank + '위 ' + escapeHtml(full) + '">' +
      '<div class="top3-top">' +
        '<span class="top3-medal top3-medal--' + rank + '" aria-label="' + rank + '위">' + rank + '</span>' +
        avatarHtml(it) +
        '<div class="top3-names"><span class="top3-repo">' + escapeHtml(it.repo) + '</span><span class="top3-owner">' + escapeHtml(it.owner) + '</span></div>' +
      '</div>' +
      '<p class="top3-desc">' + escapeHtml(it.desc_ko || '설명 준비 중입니다.') + '</p>' +
      '<div class="top3-badges">' + authPill(it.auth) + difficultyPill(it.difficulty) + pricingPill(it.pricing) + '</div>' +
      '<div class="top3-foot">' +
        '<div class="top3-stats"><span class="star-total"><span class="star-ico">★</span>' + fmtNum(it.stars_total) + '</span>' + periodHtml(it) + deltaHtml(it) + '</div>' +
        '<div class="top3-actions">' + compareBtnHtml(full) +
          '<button class="top3-detail" type="button" data-full="' + escapeHtml(full) + '">상세 →</button></div>' +
      '</div>' +
      '</article>';
  }

  function renderTop3() {
    var sec = $('top3Section');
    if (!sec) return;
    if (state.tab !== 'trending' && state.tab !== 'ai') { sec.hidden = true; return; }
    var items = getFiltered().slice(0, 3);
    if (!items.length) { sec.hidden = true; return; }
    sec.hidden = false;
    var m = viewMeta();
    $('top3Title').textContent = m.label + ' TOP 3';
    var filtered = state.query !== '' || state.lang !== '__all__' || state.pricing !== '__all__' || state.auth !== '__all__' || state.category !== '__all__';
    $('top3Sub').textContent = (filtered ? '현재 조건 기준 · ' : '') + '눌러서 상세 보기 · +비교로 나란히 비교';
    $('top3Grid').innerHTML = items.map(top3CardHtml).join('');
  }

  function emptyHtml() {
    if (state.tab === 'saved' && viewSavedList().length === 0) {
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

  function renderSavedNotice() {
    var el = $('sharedNotice');
    if (!el) return;
    var tools = $('savedTools');
    if (tools) tools.hidden = state.tab !== 'saved';
    if (!state.sharedSaved || state.tab !== 'saved') { el.hidden = true; return; }
    el.hidden = false;
    var n = savedView().length;
    $('sharedNoticeText').textContent = '공유 링크로 불러온 저장함 ' + n + '개 — 내 저장함에는 아직 넣지 않았습니다.';
  }

  function renderList() {
    var items = getFiltered();
    var base = getBaseList();
    var tbody = $('repoTbody');
    var cards = $('cardList');
    var empty = $('emptyState');
    state.kbIndex = -1;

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
    var compared = isCompared(full);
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

    var reviewHtml =
      '<div class="m-review">' +
        '<div class="m-review-item"><span class="m-review-k">왜 떴나</span><p class="m-review-p">' + escapeHtml(it.why_hot || '—') + '</p></div>' +
        '<div class="m-review-item m-review-item--warn"><span class="m-review-k">주의할 점</span><p class="m-review-p">' + escapeHtml(it.caveat || '—') + '</p></div>' +
        '<div class="m-review-item"><div class="m-review-row"><span class="m-review-k">설치 난이도</span>' + difficultyPill(it.difficulty) + '</div></div>' +
        '<div class="m-review-item"><span class="m-review-k">대체 / 유사</span><p class="m-review-p">' + escapeHtml(it.alt || '—') + '</p></div>' +
      '</div>';

    var trendHtml =
      '<div class="m-trend">' +
        '<div class="m-trend-head"><p class="m-trend-k">일별 스타 추이</p></div>' +
        sparklineHtml(full, { w: 300, h: 64 }) +
      '</div>';

    $('modalContent').innerHTML =
      '<div class="m-head">' + avatarHtml(it) +
        '<div class="m-titles">' +
          '<p class="m-owner"><span class="cat-chip">' + escapeHtml(it.category || '기타') + '</span>' + langHtml(it) + difficultyPill(it.difficulty) + '</p>' +
          '<h2 class="m-title" id="modalTitle">' + escapeHtml(it.repo) + '</h2>' +
          '<p class="m-fullname">' + escapeHtml(it.owner) + ' / ' + escapeHtml(it.repo) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="m-desc">' +
        '<p class="m-desc-ko">' + escapeHtml(it.desc_ko || '설명 준비 중입니다.') + '</p>' +
        (it.description ? '<p class="m-desc-en">' + escapeHtml(it.description) + '</p>' : '') +
      '</div>' +
      reviewHtml +
      trendHtml +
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
        '<button class="btn" id="modalCompare" type="button" aria-pressed="' + (compared ? 'true' : 'false') + '">' +
          (compared ? '✓ 비교 중' : '+ 비교함에 추가') + '</button>' +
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

  /* ---------------- v3: 비교함 ---------------- */
  function updateCompareButtons() {
    var btns = document.querySelectorAll('[data-compare]');
    for (var i = 0; i < btns.length; i++) {
      var f = btns[i].getAttribute('data-compare');
      var on = isCompared(f);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      btns[i].textContent = on ? '✓ 비교' : '+비교';
      btns[i].setAttribute('aria-label', on ? '비교에서 빼기' : '비교에 추가');
      btns[i].title = on ? '비교에서 빼기' : '비교함에 추가 (최대 3개)';
    }
  }

  function updateCompareBar() {
    var bar = $('compareBar');
    if (!bar) return;
    var n = state.compare.length;
    document.body.classList.toggle('has-compare', n > 0);
    if (!n) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    var chips = state.compare.map(function (full) {
      var it = state.poolByFull && state.poolByFull[full];
      var label = it ? it.repo : full;
      return '<span class="cmp-chip" title="' + escapeHtml(full) + '"><span class="cmp-chip-name">' + escapeHtml(label) + '</span>' +
        '<button class="cmp-chip-x" type="button" data-remove-compare="' + escapeHtml(full) + '" aria-label="' + escapeHtml(label) + ' 비교에서 빼기">×</button></span>';
    }).join('');
    if (n < MAX_COMPARE) chips += '<span class="cmp-empty-hint">최대 ' + MAX_COMPARE + '개 — ' + (MAX_COMPARE - n) + '개 더 고를 수 있어요</span>';
    $('compareChips').innerHTML = chips;
    var openBtn = $('compareOpenBtn');
    openBtn.disabled = n < 2;
    openBtn.textContent = n < 2 ? '2개 이상 고르기' : ('비교하기 (' + n + ')');
  }

  function toggleCompare(full) {
    if (!full) return;
    var i = state.compare.indexOf(full);
    if (i === -1) {
      if (state.compare.length >= MAX_COMPARE) {
        showToast('최대 ' + MAX_COMPARE + '개까지 비교할 수 있습니다');
        return;
      }
      state.compare.push(full);
      showToast('비교함에 추가 — 아래 비교 바에서 나란히 볼 수 있어요');
    } else {
      state.compare.splice(i, 1);
    }
    updateCompareButtons();
    updateCompareBar();
    if (state.modalFull === full) {
      var mc = $('modalCompare');
      if (mc) {
        var on = isCompared(full);
        mc.setAttribute('aria-pressed', on ? 'true' : 'false');
        mc.textContent = on ? '✓ 비교 중' : '+ 비교함에 추가';
      }
    }
    var cmpModal = $('compareModal');
    if (cmpModal && cmpModal.open) {
      if (state.compare.length < 2) { closeCompare(); return; }
      renderCompare();
    }
  }

  function syncCompareUrl() {
    try {
      var p = viewParams();
      if (state.compare.length) p.compare = state.compare.join(',');
      var qs = qsFrom(p);
      var url = window.location.pathname + (qs ? '?' + qs : '');
      window.history.replaceState(null, '', url);
    } catch (e) { /* ignore */ }
  }

  function clearCompare() {
    state.compare = [];
    updateCompareButtons();
    updateCompareBar();
    syncCompareUrl();
    var cmpModal = $('compareModal');
    if (cmpModal && cmpModal.open) closeCompare();
  }

  function cmpCellInner(label, it) {
    switch (label) {
      case 'category': return '<span class="cat-chip">' + escapeHtml(it.category || '기타') + '</span>';
      case 'lang': return langHtml(it);
      case 'license': return '<span class="cmp-val">' + escapeHtml(it.license_label || '미지정') + '</span>';
      case 'pricing': return pricingPill(it.pricing) + (it.pricing_note ? '<span class="cmp-note">' + escapeHtml(it.pricing_note) + '</span>' : '');
      case 'auth': return authPill(it.auth) + (it.auth_note ? '<span class="cmp-note">' + escapeHtml(it.auth_note) + '</span>' : '');
      case 'difficulty': return difficultyPill(it.difficulty);
      case 'stars': return '<span class="cmp-stars">★ ' + fmtNum(it.stars_total) + '</span>';
      case 'period': return it.stars_period != null
        ? '<span class="cmp-period">+' + fmtNum(it.stars_period) + '★</span><span class="cmp-note">' + escapeHtml(it.period_label || '기간') + ' 증가</span>'
        : '<span class="cmp-note">—</span>';
      case 'forks': return '<span class="cmp-val">' + fmtNum(it.forks || 0) + '</span>';
      case 'issues': return '<span class="cmp-val">' + (it.open_issues_count != null ? fmtNum(it.open_issues_count) : '—') + '</span>';
      case 'updated': return '<span class="cmp-val">' + escapeHtml(it.pushed_at ? fmtDate(it.pushed_at) : '—') + '</span>';
      case 'trend': return sparklineHtml(it.full_name, { w: 150, h: 42 });
      case 'desc': return '<p class="cmp-text"><strong>' + escapeHtml(it.desc_ko || '—') + '</strong></p>';
      case 'why': return '<p class="cmp-text"><span class="cmp-review-k">왜 떴나</span>' + escapeHtml(it.why_hot || '—') + '</p>';
      case 'caveat': return '<p class="cmp-text"><span class="cmp-review-k cmp-review-k--warn">주의할 점</span>' + escapeHtml(it.caveat || '—') + '</p>';
      case 'alt': return '<p class="cmp-text">' + escapeHtml(it.alt || '—') + '</p>';
      default: return '';
    }
  }

  function renderCompare() {
    var items = state.compare.map(function (f) { return findViewItem(f); }).filter(Boolean);
    if (items.length < 2) return;
    var rows = [
      ['카테고리', 'category'],
      ['언어', 'lang'],
      ['라이선스', 'license'],
      ['이용 요금', 'pricing'],
      ['인증 · 키', 'auth'],
      ['설치 난이도', 'difficulty'],
      ['누적 스타', 'stars'],
      ['기간 증가', 'period'],
      ['포크', 'forks'],
      ['열린 이슈', 'issues'],
      ['최근 업데이트', 'updated'],
      ['스타 추이', 'trend'],
      ['디제로 한줄평', 'desc'],
      ['왜 떴나', 'why'],
      ['주의할 점', 'caveat'],
      ['대체 / 유사', 'alt']
    ];
    var colW = Math.max(190, Math.floor((980 - 112) / items.length));
    var minW = 112 + colW * items.length;

    var head = '<tr><th class="cmp-k" scope="col">항목</th>' + items.map(function (it) {
      return '<th scope="col"><div class="cmp-head">' + avatarHtml(it) +
        '<div><div class="cmp-repo">' + escapeHtml(it.repo) + '</div><div class="cmp-owner">' + escapeHtml(it.owner) + '</div></div>' +
        '<div class="cmp-head-btns"><button class="cmp-mini-btn" type="button" data-cmp-detail="' + escapeHtml(it.full_name) + '">상세</button>' +
        '<button class="cmp-mini-btn" type="button" data-cmp-remove="' + escapeHtml(it.full_name) + '">빼기</button></div>' +
        '</div></th>';
    }).join('') + '</tr>';

    var body = rows.map(function (r) {
      return '<tr><th class="cmp-k" scope="row">' + escapeHtml(r[0]) + '</th>' +
        items.map(function (it) { return '<td>' + cmpCellInner(r[1], it) + '</td>'; }).join('') + '</tr>';
    }).join('');

    $('compareTitle').textContent = '프로젝트 비교 (' + items.length + ')';
    $('compareContent').innerHTML = '<div class="cmp-scroll"><table class="cmp-table" style="min-width:' + minW + 'px">' +
      '<colgroup><col style="width:112px">' + items.map(function () { return '<col style="width:' + colW + 'px">'; }).join('') + '</colgroup>' +
      '<thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
  }

  function openCompare() {
    if (state.compare.length < 2) {
      showToast('비교할 프로젝트를 2개 이상 골라 주세요');
      return;
    }
    renderCompare();
    var dlg = $('compareModal');
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
    syncCompareUrl();
  }

  function closeCompare() {
    var dlg = $('compareModal');
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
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
    renderTop3();
    renderChart();
    renderList();
    renderSavedNotice();
    updateCompareBar();
  }

  /* ---------------- v3: URL 상태 복원 ---------------- */
  function applyUrlState() {
    var sp;
    try { sp = new URLSearchParams(window.location.search); } catch (e) { return; }
    if (!sp || !sp.toString()) return;
    var tab = sp.get('tab');
    var period = sp.get('period');
    if (tab && NAV_KEYS.indexOf(tab) !== -1) state.tab = tab;
    if (period && SECTION_META[period] && period !== 'search' && period !== 'saved') {
      state.period = period;
      if (!tab) state.tab = 'trending';
    }
    var q = sp.get('q');
    if (q) { state.query = q; $('searchInput').value = q; }
    if (sp.get('lang')) state.lang = sp.get('lang');
    if (sp.get('pricing')) state.pricing = sp.get('pricing');
    if (sp.get('auth')) state.auth = sp.get('auth');
    if (sp.get('category')) state.category = sp.get('category');
    var sort = sp.get('sort');
    if (sort && ['rank', 'total', 'period'].indexOf(sort) !== -1) state.sort = sort;

    var cmp = sp.get('compare');
    if (cmp) {
      var list = cmp.split(',').map(function (s) { return s.trim(); }).filter(function (f) {
        return state.poolByFull && state.poolByFull[f];
      });
      state.compare = [];
      for (var i = 0; i < list.length && state.compare.length < MAX_COMPARE; i++) {
        if (state.compare.indexOf(list[i]) === -1) state.compare.push(list[i]);
      }
    }
    var sv = sp.get('saved');
    if (sv) {
      var arr = sv.split(',').map(function (s) { return s.trim(); }).filter(function (f) {
        return state.poolByFull && state.poolByFull[f];
      });
      if (arr.length) {
        state.sharedSaved = arr;
        if (!tab) state.tab = 'saved';
      }
    }
    syncNavUI();
    syncToolbarUI();
  }

  /* ---------------- v3: 저장함 공유/내보내기/불러오기 ---------------- */
  function exportSaved() {
    var payload = {
      app: 'de0-gitrank',
      exported_at: new Date().toISOString(),
      saved: state.saved
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    a.href = url;
    a.download = 'de0-gitrank-saved-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    showToast('저장함 ' + state.saved.length + '개를 JSON으로 내보냈습니다');
  }

  function importSavedFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var j = JSON.parse(String(reader.result || ''));
        var arr = Array.isArray(j) ? j : (j && Array.isArray(j.saved) ? j.saved : []);
        var added = 0;
        for (var i = 0; i < arr.length; i++) {
          var f = arr[i];
          if (typeof f !== 'string') continue;
          if (state.saved.indexOf(f) === -1) { state.saved.push(f); added++; }
        }
        persistSaved();
        renderNavCounts();
        renderAll();
        showToast('저장함에 ' + added + '개 추가했습니다 (전체 ' + state.saved.length + '개)');
      } catch (e) {
        showToast('JSON을 읽지 못했습니다 — 저장함 내보내기 파일인지 확인해 주세요');
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- v3: 키보드 행 이동 ---------------- */
  function highlightKb(items) {
    var prev = document.querySelectorAll('.is-kb');
    for (var i = 0; i < prev.length; i++) prev[i].classList.remove('is-kb');
    if (state.kbIndex < 0 || !items[state.kbIndex]) return;
    var full = items[state.kbIndex].full_name;
    var all = document.querySelectorAll('.repo-row[data-full], .repo-card[data-full]');
    var target = null;
    for (var j = 0; j < all.length; j++) {
      if (all[j].getAttribute('data-full') === full) {
        all[j].classList.add('is-kb');
        if (!target && all[j].offsetParent !== null) target = all[j];
      }
    }
    if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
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
      renderTop3();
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
      var modals = document.querySelectorAll('dialog.modal[open]');
      if (modals.length) return;
      var t = e.target;
      var tag = t && t.tagName ? t.tagName.toLowerCase() : '';
      var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable);

      if ((e.key === '/' || e.key === 'Slash') && !e.ctrlKey && !e.metaKey && !e.altKey && !typing) {
        e.preventDefault();
        $('searchInput').focus();
        return;
      }
      if (typing) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var items = getFiltered();
      if (!items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.key === 'ArrowDown') state.kbIndex = Math.min(items.length - 1, state.kbIndex + 1);
        else state.kbIndex = Math.max(0, state.kbIndex - 1);
        highlightKb(items);
      } else if (e.key === 'Enter') {
        var active = document.activeElement;
        var isBody = !active || active === document.body || active === document.documentElement;
        if (isBody && state.kbIndex >= 0 && items[state.kbIndex]) {
          e.preventDefault();
          openModal(items[state.kbIndex].full_name);
        }
      } else if (e.key === 'Escape') {
        if (state.kbIndex >= 0) {
          state.kbIndex = -1;
          highlightKb([]);
        }
      }
    });

    document.addEventListener('click', function (e) {
      var sb = e.target.closest ? e.target.closest('.save-btn') : null;
      if (sb) {
        e.preventDefault();
        toggleSave(sb.getAttribute('data-save'));
        return;
      }
      var cb = e.target.closest ? e.target.closest('.cmp-btn') : null;
      if (cb) {
        e.preventDefault();
        toggleCompare(cb.getAttribute('data-compare'));
        return;
      }
      var rc = e.target.closest ? e.target.closest('[data-remove-compare]') : null;
      if (rc) {
        toggleCompare(rc.getAttribute('data-remove-compare'));
      }
    });

    function rowOpen(e) {
      if (e.target.closest && e.target.closest('.save-btn, .cmp-btn')) return;
      var row = e.target.closest ? e.target.closest('[data-full]') : null;
      if (!row) return;
      openModal(row.getAttribute('data-full'));
    }
    $('repoTbody').addEventListener('click', rowOpen);
    $('cardList').addEventListener('click', rowOpen);
    $('top3Grid').addEventListener('click', rowOpen);

    function rowKey(e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest && e.target.closest('.save-btn, .cmp-btn, .top3-detail')) return;
      var row = e.target.closest ? e.target.closest('[data-full]') : null;
      if (!row) return;
      e.preventDefault();
      openModal(row.getAttribute('data-full'));
    }
    $('repoTbody').addEventListener('keydown', rowKey);
    $('cardList').addEventListener('keydown', rowKey);
    $('top3Grid').addEventListener('keydown', rowKey);

    $('filterLang').addEventListener('change', function (e) { state.lang = e.target.value || '__all__'; renderAll(); });
    $('filterPricing').addEventListener('change', function (e) { state.pricing = e.target.value || '__all__'; renderAll(); });
    $('filterAuth').addEventListener('change', function (e) { state.auth = e.target.value || '__all__'; renderAll(); });
    $('filterCategory').addEventListener('change', function (e) { state.category = e.target.value || '__all__'; renderAll(); });
    $('sortSelect').addEventListener('change', function (e) { state.sort = e.target.value || 'rank'; renderTop3(); renderChart(); renderList(); updateSortDisabled(); });
    $('resetFilters').addEventListener('click', resetFilters);

    var thBtns = document.querySelectorAll('.th-btn');
    for (var i = 0; i < thBtns.length; i++) {
      thBtns[i].addEventListener('click', function (e) {
        var v = e.currentTarget.getAttribute('data-sort');
        if (e.currentTarget.disabled) return;
        state.sort = v;
        renderTop3();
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

    /* v3: 공유·저장함 도구 */
    $('shareViewBtn').addEventListener('click', function () {
      copyText(shareUrl(viewParams()), '현재 화면 링크를 복사했습니다', $('shareViewBtn'));
    });
    $('savedShareBtn').addEventListener('click', function () {
      var list = viewSavedList();
      if (!list.length) { showToast('공유할 저장 항목이 없습니다'); return; }
      copyText(shareUrl({ saved: list.join(',') }), '저장함 공유 링크를 복사했습니다');
    });
    $('savedExportBtn').addEventListener('click', exportSaved);
    $('savedImportInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      importSavedFile(f);
      e.target.value = '';
    });
    $('sharedAddBtn').addEventListener('click', function () {
      if (!state.sharedSaved) return;
      var added = 0;
      state.sharedSaved.forEach(function (f) {
        if (state.saved.indexOf(f) === -1) { state.saved.push(f); added++; }
      });
      persistSaved();
      state.sharedSaved = null;
      renderNavCounts();
      renderAll();
      showToast('내 저장함에 ' + added + '개 추가했습니다 (전체 ' + state.saved.length + '개)');
    });
    $('sharedDismissBtn').addEventListener('click', function () {
      state.sharedSaved = null;
      renderAll();
    });

    /* v3: 비교 바 */
    $('compareClearBtn').addEventListener('click', clearCompare);
    $('compareOpenBtn').addEventListener('click', openCompare);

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
      var mc = e.target.closest ? e.target.closest('#modalCompare') : null;
      if (mc) { toggleCompare(state.modalFull); return; }
    });

    /* v3: 비교 모달 */
    $('compareClose').addEventListener('click', closeCompare);
    $('compareDoneBtn').addEventListener('click', closeCompare);
    var cd = $('compareModal');
    cd.addEventListener('click', function (e) {
      if (e.target === cd) closeCompare();
    });
    cd.addEventListener('close', function () {
      syncCompareUrl();
    });
    $('compareContent').addEventListener('click', function (e) {
      var rm = e.target.closest ? e.target.closest('[data-cmp-remove]') : null;
      if (rm) { toggleCompare(rm.getAttribute('data-cmp-remove')); return; }
      var dt = e.target.closest ? e.target.closest('[data-cmp-detail]') : null;
      if (dt) { openModal(dt.getAttribute('data-cmp-detail')); return; }
    });
    $('compareLinkBtn').addEventListener('click', function () {
      copyText(shareUrl({ compare: state.compare.join(',') }), '비교 링크를 복사했습니다', $('compareLinkBtn'));
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (state.data && state.chartOpen) renderChart(); }, 120);
    });
  }

  /* ---------------- load ---------------- */
  function setLoading(on) {
    var sk = $('skeleton');
    if (sk) sk.hidden = !on;
    if (on) {
      $('tableCard').hidden = true;
      $('cardList').hidden = true;
    } else {
      $('tableCard').hidden = false;
      $('cardList').hidden = false;
    }
  }

  function loadData() {
    $('loadError').hidden = true;
    $('updatedAt').textContent = '데이터 불러오는 중…';
    setLoading(true);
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
        applyUrlState();
        setLoading(false);
        renderAll();
        if (state.compare.length >= 2) {
          openCompare();
        } else {
          updateCompareButtons();
        }
      })
      .catch(function (err) {
        console.error('[gitrank] load failed', err);
        setLoading(false);
        $('tableCard').hidden = true;
        $('cardList').hidden = true;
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
