/* De0 Research · GitRank — 제로 빌드 프론트엔드 */
(function () {
  'use strict';

  var DATA_URL = 'data/trending.json';
  var SAVED_KEY = 'de0-gitrank-saved-v1';

  var TABS = {
    daily: {
      label: '일간 트렌딩', metricLabel: '오늘 증가 스타', hasPeriod: true, periodWord: '오늘',
      source: 'GitHub Trending · daily (github.com/trending?since=daily)'
    },
    weekly: {
      label: '주간 트렌딩', metricLabel: '이번 주 증가 스타', hasPeriod: true, periodWord: '이번 주',
      source: 'GitHub Trending · weekly (github.com/trending?since=weekly)'
    },
    monthly: {
      label: '월간 트렌딩', metricLabel: '이번 달 증가 스타', hasPeriod: true, periodWord: '이번 달',
      source: 'GitHub Trending · monthly (github.com/trending?since=monthly)'
    },
    overall: {
      label: '누적 스타 TOP', metricLabel: '누적 스타', hasPeriod: false, periodWord: '',
      source: 'GitHub REST API · Search repositories (stars:>50000)'
    },
    ai_skills: {
      label: 'AI · Skills', metricLabel: '누적 스타', hasPeriod: false, periodWord: '',
      source: 'GitHub REST API · Search repositories (topic:ai-agent · topic:claude-code · topic:llm-skills · "agent skills")'
    },
    saved: {
      label: '저장함', metricLabel: '누적 스타', hasPeriod: false, periodWord: '',
      source: '이 브라우저에 저장한 목록 (localStorage)'
    }
  };

  var TAB_ORDER = ['daily', 'weekly', 'monthly', 'overall', 'ai_skills', 'saved'];

  var state = {
    data: null,
    tab: 'daily',
    query: '',
    lang: '__all__',
    sort: 'rank',
    saved: loadSaved()
  };

  function $(id) { return document.getElementById(id); }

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

  function isSaved(fullName) { return state.saved.indexOf(fullName) !== -1; }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    if (n == null || isNaN(n)) return '0';
    return Number(n).toLocaleString('ko-KR');
  }

  /* 독자 친화 반올림: 572,549 → 57.3만, 12,345 → 1.2만, 1,251 → 1,251 */
  function fmtCompact(n) {
    n = Number(n) || 0;
    if (n >= 100000000) return trimZero((n / 100000000).toFixed(1)) + '억';
    if (n >= 10000) return trimZero((n / 10000).toFixed(1)) + '만';
    return fmtNum(n);
  }

  function trimZero(s) { return s.replace(/\.0$/, ''); }

  function indexAll() {
    var map = {};
    var order = ['daily', 'weekly', 'monthly', 'overall', 'ai_skills'];
    for (var i = 0; i < order.length; i++) {
      var list = (state.data && state.data[order[i]]) || [];
      for (var j = 0; j < list.length; j++) {
        var it = list[j];
        if (!map[it.full_name]) {
          map[it.full_name] = Object.assign({ _fromTab: order[i] }, it);
        } else if (map[it.full_name].stars_period == null && it.stars_period != null) {
          // 기간 증가 스타가 있는 원본을 우선
          map[it.full_name] = Object.assign({}, map[it.full_name], {
            stars_period: it.stars_period, period_label: it.period_label
          });
        }
      }
    }
    return map;
  }

  function getBaseList(tab) {
    if (!state.data) return [];
    if (tab === 'saved') {
      var map = indexAll();
      var out = [];
      for (var i = 0; i < state.saved.length; i++) {
        var it = map[state.saved[i]];
        if (it) out.push(Object.assign({}, it, { rank: out.length + 1 }));
      }
      return out;
    }
    return (state.data[tab] || []).slice();
  }

  function getFiltered() {
    var base = getBaseList(state.tab);
    var q = state.query.toLowerCase();
    var items = base.filter(function (it) {
      if (state.lang !== '__all__' && (it.language || '') !== state.lang) return false;
      if (!q) return true;
      var hay = [it.full_name, it.description || '', it.language || ''].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var indexed = items.map(function (it, idx) { return { it: it, idx: idx }; });
    var tabCfg = TABS[state.tab];

    if (state.sort === 'total') {
      indexed.sort(function (a, b) {
        return (b.it.stars_total - a.it.stars_total) || (a.idx - b.idx);
      });
    } else if (state.sort === 'period' && tabCfg.hasPeriod) {
      indexed.sort(function (a, b) {
        var av = a.it.stars_period, bv = b.it.stars_period;
        if (av == null && bv == null) return a.idx - b.idx;
        if (av == null) return 1;
        if (bv == null) return -1;
        return (bv - av) || (a.idx - b.idx);
      });
    }
    return indexed.map(function (x) { return x.it; });
  }

  /* ---------------- KPIs ---------------- */
  function renderKpis() {
    var d = state.data;
    var daily = d.daily || [];
    var overall = d.overall || [];
    var ai = d.ai_skills || [];

    var todaySum = daily.reduce(function (s, it) { return s + (it.stars_period || 0); }, 0);
    var overallTop = overall[0];
    var aiTop = ai[0];

    var cards = [];
    cards.push(
      '<article class="kpi">' +
      '<p class="kpi-label">일간 트렌딩</p>' +
      '<p class="kpi-value">' + fmtNum(daily.length) + '<span class="unit">개</span></p>' +
      '<p class="kpi-sub">오늘 GitHub Trending</p>' +
      '</article>'
    );
    cards.push(
      '<article class="kpi kpi--accent">' +
      '<p class="kpi-label">오늘 합계 ★</p>' +
      '<p class="kpi-value" title="' + fmtNum(todaySum) + '★">' + fmtCompact(todaySum) + '<span class="unit">★</span></p>' +
      '<p class="kpi-sub">일간 TOP ' + fmtNum(daily.length) + '개가 받은 새 별</p>' +
      '</article>'
    );
    cards.push(
      '<article class="kpi">' +
      '<p class="kpi-label">누적 1위 ★</p>' +
      '<p class="kpi-value" title="' + (overallTop ? fmtNum(overallTop.stars_total) + '★' : '') + '">' +
      (overallTop ? fmtCompact(overallTop.stars_total) + '<span class="unit">★</span>' : '-') + '</p>' +
      '<p class="kpi-sub">' + (overallTop ? escapeHtml(overallTop.full_name) : '데이터 없음') + '</p>' +
      '</article>'
    );
    cards.push(
      '<article class="kpi">' +
      '<p class="kpi-label">AI · Skills TOP</p>' +
      '<p class="kpi-value" title="' + (aiTop ? fmtNum(aiTop.stars_total) + '★' : '') + '">' +
      (aiTop ? fmtCompact(aiTop.stars_total) + '<span class="unit">★</span>' : '-') + '</p>' +
      '<p class="kpi-sub">' + (aiTop ? escapeHtml(aiTop.full_name) : '데이터 없음') + '</p>' +
      '</article>'
    );
    $('kpiGrid').innerHTML = cards.join('');
  }

  /* ---------------- Tabs ---------------- */
  function tabCount(key) {
    if (key === 'saved') return state.saved.length;
    return ((state.data && state.data[key]) || []).length;
  }

  function renderTabCounts() {
    var els = document.querySelectorAll('.tab-count');
    for (var i = 0; i < els.length; i++) {
      var k = els[i].getAttribute('data-count');
      els[i].textContent = fmtNum(tabCount(k));
    }
  }

  function selectTab(tab) {
    if (!TABS[tab]) return;
    state.tab = tab;
    state.lang = '__all__';
    state.query = '';
    $('searchInput').value = '';
    if (tab !== 'daily' && tab !== 'weekly' && tab !== 'monthly' && state.sort === 'period') {
      state.sort = 'rank';
      $('sortSelect').value = 'rank';
    }
    var tabs = document.querySelectorAll('#tabs .tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-tab') === tab ? 'true' : 'false');
    }
    updateSortOptions();
    renderLangChips();
    renderAll();
  }

  function updateSortOptions() {
    var sel = $('sortSelect');
    var periodOpt = sel.querySelector('option[value="period"]');
    var allowed = !!TABS[state.tab].hasPeriod;
    if (state.tab === 'saved') {
      // 저장함에도 기간 증가 스타가 있는 항목이 있으면 허용
      var hasAnyPeriod = getBaseList('saved').some(function (it) { return it.stars_period != null; });
      allowed = hasAnyPeriod;
    }
    if (periodOpt) periodOpt.disabled = !allowed;
    if (!allowed && state.sort === 'period') {
      state.sort = 'rank';
      sel.value = 'rank';
    }
  }

  /* ---------------- Language chips ---------------- */
  function renderLangChips() {
    var base = getBaseList(state.tab);
    var counts = {};
    var colors = {};
    for (var i = 0; i < base.length; i++) {
      var lang = base[i].language || '';
      if (!lang) continue;
      counts[lang] = (counts[lang] || 0) + 1;
      if (!colors[lang]) colors[lang] = base[i].language_color || '#4F6B63';
    }
    var langs = Object.keys(counts).sort(function (a, b) {
      return (counts[b] - counts[a]) || a.localeCompare(b);
    });
    if (state.lang !== '__all__' && !counts[state.lang]) state.lang = '__all__';

    var html = [];
    html.push('<button type="button" class="chip" data-lang="__all__" aria-pressed="' +
      (state.lang === '__all__') + '">전체 <span class="chip-n">' + base.length + '</span></button>');
    for (var j = 0; j < langs.length; j++) {
      var l = langs[j];
      html.push('<button type="button" class="chip" data-lang="' + escapeHtml(l) + '" aria-pressed="' +
        (state.lang === l) + '"><span class="dot" style="background:' + escapeHtml(colors[l]) + '"></span>' +
        escapeHtml(l) + ' <span class="chip-n">' + counts[l] + '</span></button>');
    }
    $('langChips').innerHTML = html.join('');
  }

  /* ---------------- Chart ---------------- */
  function chartMetric() {
    var cfg = TABS[state.tab];
    if (state.sort === 'total') return 'total';
    if (state.sort === 'period' && cfg.hasPeriod) return 'period';
    return cfg.hasPeriod ? 'period' : 'total';
  }

  function valueOf(it, metric) {
    if (metric === 'period') return it.stars_period || 0;
    return it.stars_total || 0;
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
    var wrap = $('chartWrap');
    var titleEl = $('chartTitle');
    var subEl = $('chartSub');
    var sourceEl = $('chartSource');
    var filtered = getFiltered();
    var metric = chartMetric();

    // 차트는 지표 기준 내림차순 TOP 10
    var chartItems = filtered.slice().sort(function (a, b) {
      return valueOf(b, metric) - valueOf(a, metric);
    }).slice(0, 10);

    var cfg = TABS[state.tab];
    sourceEl.textContent = '출처: ' + cfg.source;

    if (!chartItems.length) {
      titleEl.textContent = '표시할 데이터가 없습니다';
      subEl.textContent = state.tab === 'saved'
        ? '카드의 ★ 저장을 누르면 여기에 모입니다.'
        : '검색어나 언어 필터를 바꿔 보세요.';
      wrap.innerHTML = '<p class="empty-state" style="border-style:dashed">차트를 그릴 항목이 없습니다.</p>';
      wrap.setAttribute('aria-label', '차트 데이터 없음');
      return;
    }

    var top = chartItems[0];
    var topVal = valueOf(top, metric);
    var metricName = metric === 'period' ? cfg.metricLabel : '누적 스타';
    var leadWord = metric === 'period' ? (cfg.periodWord || '기간') : '누적';
    var isFiltered = state.query !== '' || state.lang !== '__all__';

    // 결론형 제목(chart-taste): 막대는 지표가 큰 순서이므로 '1위' 대신 '최다'로 표현
    titleEl.innerHTML = (isFiltered ? '조건에 맞는 결과 중 ' : '') +
      '<span class="hl">' + escapeHtml(top.full_name) + '</span>' +
      (metric === 'period'
        ? ' — ' + escapeHtml(leadWord) + ' 새 별 최다 +' + fmtCompact(topVal) + '★'
        : ' — ' + escapeHtml(cfg.label) + ' 누적 스타 최다 ' + fmtCompact(topVal) + '★');
    subEl.textContent = '지표: ' + metricName + ' · 단위 ★ · 막대는 지표가 큰 순서 상위 ' + chartItems.length +
      '개 (표시 ' + fmtNum(filtered.length) + '개 / 전체 ' + fmtNum(getBaseList(state.tab).length) + '개)';

    var width = Math.max(280, Math.floor(wrap.clientWidth || 320));
    var narrow = width < 520;
    var rowH = narrow ? 30 : 34;
    var barH = narrow ? 11 : 13;
    var fontSize = narrow ? 11.5 : 13;
    var valueFont = narrow ? 11 : 12.5;
    var labelW = Math.floor(Math.min(width * 0.46, narrow ? 160 : 260));
    var valueW = narrow ? 50 : 68;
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
      escapeHtml(cfg.label + ' TOP ' + chartItems.length + ' 가로 막대 차트') + '">');
    parts.push('<title>' + escapeHtml(cfg.label + ' TOP ' + chartItems.length + ' · ' + metricName) + '</title>');

    for (var i = 0; i < chartItems.length; i++) {
      var it = chartItems[i];
      var val = valueOf(it, metric);
      var cy = padTop + i * rowH + rowH / 2;
      var label = (i + 1) + '. ' + it.full_name;
      var labelText = label;
      if (ctx.measureText(label).width > labelW - 2) {
        // 좁은 화면: 소유자까지 들어가지 않으면 리포지토리 이름만 먼저 시도
        var shortLabel = (i + 1) + '. ' + it.repo;
        labelText = ctx.measureText(shortLabel).width <= labelW - 2
          ? shortLabel
          : truncateToWidth(ctx, label, labelW - 2);
      }
      var barW = Math.max(2, Math.round((val / maxVal) * barMaxW));
      var isLead = i === 0;
      var barColor = isLead ? '#D2F07A' : '#46615A';
      var nameColor = isLead ? '#EAF2EE' : '#C9D9D4';
      var valColor = isLead ? '#D2F07A' : '#B7C7C2';

      parts.push('<g>');
      parts.push('<text x="0" y="' + cy.toFixed(1) + '" dominant-baseline="central" fill="' + nameColor +
        '" font-size="' + fontSize + '" font-weight="' + (isLead ? 700 : 600) + '" font-family="Pretendard Variable, Pretendard, system-ui, sans-serif">' +
        escapeHtml(labelText) + '</text>');
      parts.push('<rect x="' + chartX + '" y="' + (cy - barH / 2).toFixed(1) + '" width="' + barW +
        '" height="' + barH + '" rx="' + (barH / 2) + '" fill="' + barColor + '"></rect>');
      parts.push('<text x="' + (chartX + barW + 7) + '" y="' + cy.toFixed(1) +
        '" dominant-baseline="central" fill="' + valColor + '" font-size="' + valueFont +
        '" font-weight="700" font-family="Pretendard Variable, Pretendard, system-ui, sans-serif">' +
        escapeHtml(fmtCompact(val)) + '</text>');
      parts.push('</g>');
    }
    parts.push('</svg>');
    wrap.innerHTML = parts.join('');
    wrap.setAttribute('aria-label', cfg.label + ' TOP ' + chartItems.length + ' 가로 막대 차트. 1위 ' + top.full_name + ' ' + fmtNum(topVal));
  }

  /* ---------------- List ---------------- */
  function renderList() {
    var listEl = $('repoList');
    var emptyEl = $('emptyState');
    var metaEl = $('listMeta');
    var items = getFiltered();
    var cfg = TABS[state.tab];
    var totalBase = getBaseList(state.tab).length;

    $('listHeading').textContent = cfg.label + ' 순위';
    metaEl.textContent = '표시 ' + fmtNum(items.length) + '개 / 전체 ' + fmtNum(totalBase) + '개';

    if (!items.length) {
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      if (state.tab === 'saved' && totalBase === 0) {
        emptyEl.innerHTML = '<p style="margin:0 0 10px">아직 저장한 리포지토리가 없습니다.</p>' +
          '<p style="margin:0">카드의 <strong>★ 저장</strong> 버튼을 누르면 이 브라우저에 모아 볼 수 있습니다.</p>';
      } else if (state.tab === 'saved') {
        emptyEl.innerHTML = '<p style="margin:0">검색어나 언어 필터에 맞는 저장 항목이 없습니다.</p>';
      } else {
        emptyEl.innerHTML = '<p style="margin:0 0 10px">검색어나 언어 필터에 맞는 리포지토리가 없습니다.</p>' +
          '<button type="button" id="clearFilterBtn">필터 초기화</button>';
      }
      return;
    }
    emptyEl.hidden = true;

    var periodWordDefault = cfg.periodWord;
    var html = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var saved = isSaved(it.full_name);
      var lang = it.language;
      var langBadge = lang
        ? '<span class="lang-badge"><span class="dot" style="background:' + escapeHtml(it.language_color || '#4F6B63') +
          '"></span>' + escapeHtml(lang) + '</span>'
        : '<span class="lang-badge is-none">언어 없음</span>';

      var periodStat = '';
      if (it.stars_period != null) {
        var pWord = periodWordDefault || it.period_label || '';
        periodStat = '<span class="stat stat--period">+' + fmtNum(it.stars_period) + '★' +
          (pWord ? ' <span style="font-weight:500;opacity:.85">' + escapeHtml(pWord) + '</span>' : '') + '</span>';
      }
      var forksStat = it.forks
        ? '<span class="stat">포크 ' + fmtNum(it.forks) + '</span>'
        : '';
      var desc = (it.description || '').trim();
      var descHtml = desc
        ? '<p class="repo-desc">' + escapeHtml(desc) + '</p>'
        : '<p class="repo-desc is-empty">설명이 없는 리포지토리입니다.</p>';

      html.push(
        '<li class="repo-card' + (i < 3 ? ' is-top' : '') + '">' +
        '<span class="repo-rank" aria-label="순위 ' + (i + 1) + '">' + (i + 1) + '</span>' +
        '<div class="repo-body">' +
        '<div class="repo-head">' +
        '<a class="repo-name" href="' + escapeHtml(it.url || ('https://github.com/' + it.full_name)) +
        '" target="_blank" rel="noopener noreferrer"><span class="owner">' + escapeHtml(it.owner) +
        '</span><span class="slash">/</span>' + escapeHtml(it.repo) + '</a>' +
        langBadge +
        '<button type="button" class="save-btn" data-save="' + escapeHtml(it.full_name) + '" aria-pressed="' +
        saved + '">' + (saved ? '★ 저장됨' : '★ 저장') + '</button>' +
        '</div>' +
        '<div class="repo-meta">' +
        '<span class="stat">누적 <strong>' + fmtNum(it.stars_total) + '</strong>★</span>' +
        periodStat + forksStat +
        '</div>' +
        descHtml +
        '</div>' +
        '</li>'
      );
    }
    listEl.innerHTML = html.join('');
  }

  function renderAll() {
    renderTabCounts();
    renderChart();
    renderList();
  }

  /* ---------------- Events ---------------- */
  function bindEvents() {
    $('tabs').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.tab') : null;
      if (!btn) return;
      selectTab(btn.getAttribute('data-tab'));
    });

    $('searchInput').addEventListener('input', function (e) {
      state.query = e.target.value.trim();
      renderChart();
      renderList();
    });

    $('sortSelect').addEventListener('change', function (e) {
      state.sort = e.target.value;
      renderChart();
      renderList();
    });

    $('langChips').addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      state.lang = chip.getAttribute('data-lang') || '__all__';
      renderLangChips();
      renderChart();
      renderList();
    });

    $('repoList').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.save-btn') : null;
      if (!btn) return;
      var name = btn.getAttribute('data-save');
      var idx = state.saved.indexOf(name);
      if (idx === -1) state.saved.push(name); else state.saved.splice(idx, 1);
      persistSaved();
      renderTabCounts();
      if (state.tab === 'saved') {
        updateSortOptions();
        renderLangChips();
        renderChart();
      }
      renderList();
    });

    $('emptyState').addEventListener('click', function (e) {
      if (e.target && e.target.id === 'clearFilterBtn') {
        state.query = '';
        state.lang = '__all__';
        $('searchInput').value = '';
        renderLangChips();
        renderChart();
        renderList();
      }
    });

    $('retryBtn').addEventListener('click', loadData);

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (state.data) renderChart(); }, 120);
    });
  }

  /* ---------------- Load ---------------- */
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
        $('updatedAt').textContent = '최종 갱신 ' + (json.updated_at_kst || '-');
        $('updatedAt').title = json.updated_at_iso || '';
        renderKpis();
        updateSortOptions();
        renderLangChips();
        renderAll();
      })
      .catch(function (err) {
        console.error('[gitrank] load failed', err);
        $('updatedAt').textContent = '갱신 시각 확인 불가';
        $('loadError').hidden = false;
      });
  }

  function init() {
    bindEvents();
    loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
