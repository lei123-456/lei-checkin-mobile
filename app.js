/* 雷の签到 · 手机端（云端签到记录） */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var STORE = 'lei_mobile_v1';
  var state = { latest: null, history: [], topics: {}, filter: 'all', fetchedAt: 0, loading: false };

  function saveCache() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        latest: state.latest, history: state.history, topics: state.topics, fetchedAt: state.fetchedAt
      }));
    } catch (e) { /* ignore */ }
  }
  function loadCache() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return false;
      var d = JSON.parse(raw);
      if (d && d.latest) {
        state.latest = d.latest; state.history = d.history || []; state.topics = d.topics || {};
        state.fetchedAt = d.fetchedAt || 0;
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  var toastTimer = 0;
  function toast(msg, ms) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 3500);
  }

  function fetchJson(url) {
    return fetch(url + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function loadData(manual) {
    if (state.loading) return Promise.resolve();
    state.loading = true;
    var btn = $('#btn-refresh');
    if (btn) btn.classList.add('spinning');
    if (!state.latest) renderAll();
    var p1 = fetchJson('data/latest.json');
    var p2 = fetchJson('data/history.json').catch(function () { return null; });
    var p3 = fetchJson('data/topics.json').catch(function () { return null; });
    return Promise.all([p1, p2, p3]).then(function (arr) {
      var latest = arr[0], history = arr[1], topics = arr[2];
      if (latest && latest.stations) {
        state.latest = latest;
        state.fetchedAt = Date.now();
        if (Array.isArray(history) && history.length) state.history = history;
        else if (!state.history.length) state.history = [latest];
        if (topics) {
          if (Array.isArray(topics.list)) {
            var m = {};
            topics.list.forEach(function (t) { if (t && t.id) m[String(t.id)] = t; });
            state.topics = m;
          } else if (typeof topics === 'object') {
            state.topics = topics.topics || topics;
          }
        }
        saveCache();
        if (manual) toast('已刷新：' + (latest.at || '最新云端记录'), 2600);
      } else {
        throw new Error('empty');
      }
    }).catch(function (e) {
      if (!state.latest) {
        loadCache();
        if (state.latest) toast('网络异常，显示上次缓存记录', 3200);
      } else if (manual) {
        toast('刷新失败：' + (e && e.message ? e.message : '网络异常') + '，显示上次缓存', 3600);
      }
    }).then(function () {
      state.loading = false;
      if (btn) btn.classList.remove('spinning');
      renderAll();
    });
  }

  /* ---------- 渲染 ---------- */
  function stationMap(rec) {
    var m = {};
    ((rec && rec.stations) || []).forEach(function (s) { if (s && s.station) m[s.station] = s; });
    return m;
  }
  function weiboRows(rec, st) {
    var dets = (st && Array.isArray(st.details)) ? st.details : [];
    var rows = dets.map(function (d, i) {
      var id = String(d.topic == null ? '' : d.topic);
      var t = state.topics[id] || {};
      return {
        idx: i + 1,
        id: id,
        name: t.name || d.name || ('超话 ' + (id ? id.slice(-6) : i + 1)),
        level: t.level != null ? t.level : null,
        ok: !!d.ok,
        msg: d.msg || (d.ok ? '今日已签' : '失败')
      };
    });
    return rows;
  }

  function renderHero() {
    var el = $('#hero');
    if (!el) return;
    var rec = state.latest;
    if (!rec) {
      el.innerHTML = '<div class="hero-top"><span class="hero-badge"><i></i>等待加载</span></div>'
        + '<h2>今日签到结果</h2><p class="hero-sub">正在读取云端签到记录…</p>'
        + '<div class="hero-stats"><div class="hero-stat"><b>--</b><span>WorkBuddy</span></div><div class="hero-stat"><b>--</b><span>微博超话</span></div><div class="hero-stat"><b>--</b><span>B站</span></div><div class="hero-stat"><b>--</b><span>豆包</span></div></div>';
      return;
    }
    var m = stationMap(rec);
    var wb = m.workbuddy || {};
    var wbAccs = Array.isArray(wb.accounts) ? wb.accounts : [];
    var wbOk = wbAccs.filter(function (a) { return a && a.ok; }).length;
    var wei = m.weibo || {};
    var weiRows = weiboRows(rec, wei);
    var weiSigned = wei.signed != null ? wei.signed : weiRows.filter(function (r) { return r.ok; }).length;
    var weiTotal = wei.total != null ? wei.total : weiRows.length;
    var bili = m.bilibili || {};
    var biliOk = bili.ok === true;
    var db = m.doubao || {};
    var dbOk = db.ok === true;
    var okAll = rec.ok !== false;
    var badge = okAll
      ? '<span class="hero-badge"><i></i>云端运行正常</span>'
      : '<span class="hero-badge warn"><i></i>含失败 / 提醒</span>';
    el.innerHTML = ''
      + '<div class="hero-top">' + badge + '<span class="hero-at">' + esc(rec.at || '--') + '</span></div>'
      + '<h2>今日签到结果</h2>'
      + '<p class="hero-sub">' + (rec.source === 'github-actions' ? 'GitHub Actions 云端定时签到' : esc(rec.source || '云端签到')) + ' · 电脑关机也会执行</p>'
      + '<div class="hero-stats">'
      +   '<div class="hero-stat"><b>' + (wbAccs.length ? wbOk + '/' + wbAccs.length : (wb.ok ? '✓' : '--')) + '</b><span>WorkBuddy</span></div>'
      +   '<div class="hero-stat"><b>' + (weiTotal ? weiSigned + '/' + weiTotal : '--') + '</b><span>微博超话</span></div>'
      +   '<div class="hero-stat"><b>' + (biliOk ? '✓' : '✗') + '</b><span>B站任务</span></div>'
      +   '<div class="hero-stat"><b>' + (dbOk ? '状态' : '✗') + '</b><span>豆包</span></div>'
      + '</div>'
      + '<div class="hero-foot"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.2"/><path d="M10 6.2V10l2.4 1.6"/></svg>'
      +   '最近更新 ' + esc(relTime(state.fetchedAt)) + ' · 每天 09:17 / 15:17 / 21:17 自动云端签到</div>';
  }
  function relTime(ms) {
    if (!ms) return '--';
    var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return s + ' 秒前';
    if (s < 3600) return Math.round(s / 60) + ' 分钟前';
    var d = new Date(ms);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function pad(n) { return String(n).padStart(2, '0'); }

  function renderAlerts(rec) {
    var el = $('#alerts');
    if (!el) return;
    var alerts = (rec && Array.isArray(rec.alerts)) ? rec.alerts : [];
    if (!alerts.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="alert"><h4>⚠ 需要注意（' + alerts.length + '）</h4>'
      + alerts.map(function (a) { return '<p>' + esc(a) + '</p>'; }).join('') + '</div>';
  }

  function renderStations() {
    var el = $('#stations');
    if (!el) return;
    var rec = state.latest;
    if (!rec) { el.innerHTML = ''; return; }
    var m = stationMap(rec);
    var html = [];
    html.push(renderWorkbuddy(m.workbuddy));
    html.push(renderDoubao(m.doubao));
    html.push(renderWeibo(rec, m.weibo));
    html.push(renderBili(m.bilibili));
    el.innerHTML = html.join('');
  }

  function renderWorkbuddy(st) {
    st = st || {};
    var accs = Array.isArray(st.accounts) ? st.accounts : [];
    var ok = st.ok !== false && (accs.length ? accs.every(function (a) { return a && a.ok; }) : st.ok === true);
    var body = '';
    if (accs.length) {
      body = accs.map(function (a) {
        var tags = '';
        if (a.streak_days != null) tags += '<span class="acc-tag acc">连签 ' + esc(a.streak_days) + ' 天</span>';
        if (a.total_credits != null) tags += '<span class="acc-tag acc">累计 ' + esc(a.total_credits) + ' 积分</span>';
        if (a.result) tags += '<span class="acc-tag">' + esc(a.result === 'ALREADY' ? '今日已签过' : a.result) + '</span>';
        if (a.need_refresh) tags += '<span class="acc-tag bad">登录态需刷新</span>';
        return '<div class="acc">'
          + '<div class="acc-top"><div class="acc-ava">' + esc(String(a.name || 'W').slice(0, 1)) + '</div>'
          + '<div><div class="acc-name">' + esc(a.name || 'WorkBuddy 账号') + '</div>'
          + '<div class="acc-sub">' + esc(a.email || ('云端账号' + (a.ok ? ' · 成功' : ' · 失败'))) + '</div></div>'
          + '<span class="acc-flag state ' + (a.ok ? 'ok' : 'err') + '">' + (a.ok ? '已签' : '失败') + '</span></div>'
          + '<div class="acc-report">' + esc(a.report || '无详细回报') + '</div>'
          + (tags ? '<div class="acc-tags">' + tags + '</div>' : '')
          + '</div>';
      }).join('');
    } else {
      body = '<div class="acc-report">' + esc(st.report || '无 WorkBuddy 云端回报') + '</div>';
    }
    return '<section class="site wb sec" data-site="workbuddy" id="site-workbuddy">'
      + '<div class="site-head"><div class="site-ico">W</div>'
      + '<div class="site-title"><h3>WorkBuddy</h3><p>Buddy 加油站签到 · 成长计划 · 派猫猫旅行</p></div>'
      + '<span class="state ' + (ok ? 'ok' : 'err') + '">' + (ok ? '全部成功' : '含失败') + '</span></div>'
      + body + '</section>';
  }

  function renderDoubao(st) {
    st = st || {};
    var ok = st.ok !== false;
    return '<section class="site db sec" data-site="doubao" id="site-doubao">'
      + '<div class="site-head"><div class="site-ico">豆</div>'
      + '<div class="site-title"><h3>豆包</h3><p>云端仅回报状态（豆包需在电脑版客户端手动签到）</p></div>'
      + '<span class="state ' + (ok ? 'info' : 'err') + '">' + (ok ? '仅状态' : '失败') + '</span></div>'
      + '<div class="acc-report">' + esc(st.report || '豆包：云端无法代签，请在豆包电脑版客户端手动签到') + '</div>'
      + '</section>';
  }

  function renderWeibo(rec, st) {
    st = st || {};
    var rows = weiboRows(rec, st);
    var signed = st.signed != null ? st.signed : rows.filter(function (r) { return r.ok; }).length;
    var total = st.total != null ? st.total : rows.length;
    var ok = st.ok !== false;
    var kv = ''
      + '<div class="kv-item ok"><span>今日已签</span><b>' + esc(signed) + ' / ' + esc(total) + '</b></div>'
      + '<div class="kv-item acc"><span>结果</span><b>' + esc(st.result || (ok ? 'OK' : 'FAILED')) + '</b></div>';
    var table = '';
    if (rows.length) {
      table = '<div class="wb-table"><div class="wb-tr head"><span class="idx">#</span><span class="nm">超话名字</span><span>当前等级</span><span>今日状态</span></div>'
        + rows.map(function (r) {
          var lv = r.level != null ? '<span class="lv">Lv.' + esc(r.level) + '</span>' : '<span class="lv none">等级未同步</span>';
          var stTxt = r.ok ? '<span class="st ok">今日已签</span>' : '<span class="st bad">' + esc(r.msg || '未签') + '</span>';
          return '<div class="wb-tr"><span class="idx">' + r.idx + '</span><span class="nm">' + esc(r.name) + '</span>' + lv + stTxt + '</div>';
        }).join('') + '</div>';
    } else {
      table = '<div class="acc-report">' + esc(st.report || '本次云端记录未包含超话明细') + '</div>';
    }
    return '<section class="site weibo sec" data-site="weibo" id="site-weibo">'
      + '<div class="site-head"><div class="site-ico">微</div>'
      + '<div class="site-title"><h3>微博超话</h3><p>' + esc(st.report || '微博超话签到') + '</p></div>'
      + '<span class="state ' + (ok ? 'ok' : (total && signed === total ? 'warn' : 'err')) + '">' + (ok ? '全部成功' : '含失败') + '</span></div>'
      + '<div class="kv">' + kv + '</div>' + table + '</section>';
  }

  function renderBili(st) {
    st = st || {};
    var acc = (Array.isArray(st.accounts) && st.accounts[0]) || {};
    var after = acc.reward_after || {};
    var ok = st.ok !== false && acc.ok !== false;
    var tasks = '';
    if (acc.reward_after || acc.reward_before) {
      var items = [
        { n: '登录', v: !!after.login },
        { n: '观看', v: !!after.watch },
        { n: '分享', v: !!after.share },
        { n: '投币', v: !!after.coins }
      ];
      tasks = '<div class="bili-tasks">' + items.map(function (x) {
        return '<div class="btask ' + (x.v ? 'done' : '') + '"><i>' + (x.v ? '✓' : '○') + '</i><b>' + x.n + '</b></div>';
      }).join('') + '</div>';
    }
    var who = acc.nickname ? '<div class="kv"><div class="kv-item acc"><span>B站账号</span><b>' + esc(acc.nickname) + '</b></div>'
      + (acc.result ? '<div class="kv-item ok"><span>结果</span><b>' + esc(acc.result) + '</b></div>' : '') + '</div>' : '';
    var report = acc.report || st.report || '无 B站云端回报';
    var note = '<div class="report-line"><b>云端任务：</b>' + esc(report) + '</div>';
    return '<section class="site bili sec" data-site="bilibili" id="site-bilibili">'
      + '<div class="site-head"><div class="site-ico">B</div>'
      + '<div class="site-title"><h3>哔哩哔哩</h3><p>每日任务：签到 · 观看 · 分享 · 投币</p></div>'
      + '<span class="state ' + (ok ? 'ok' : 'err') + '">' + (ok ? '今日已签' : '失败') + '</span></div>'
      + who + tasks + note + '</section>';
  }

  function histSummary(rec) {
    var m = stationMap(rec);
    var parts = [];
    if (m.workbuddy) parts.push('WB ' + (m.workbuddy.ok ? '✓' : '✗'));
    if (m.weibo) parts.push('微博 ' + (m.weibo.signed != null ? m.weibo.signed : '?') + '/' + (m.weibo.total != null ? m.weibo.total : '?'));
    if (m.bilibili) parts.push('B站 ' + (m.bilibili.ok ? '✓' : '✗'));
    if (m.doubao) parts.push('豆包 ' + (m.doubao.ok ? '状态' : '✗'));
    return parts.join(' · ');
  }
  function histDots(rec) {
    var m = stationMap(rec);
    return ['workbuddy', 'weibo', 'bilibili', 'doubao'].map(function (k) {
      var s = m[k];
      if (!s) return '<i class="idle"></i>';
      return '<i class="' + (s.ok ? 'ok' : 'bad') + '"></i>';
    }).join('');
  }
  function renderHistory() {
    var listEl = $('#history-list');
    var sub = $('#history-sub');
    if (!listEl) return;
    var hist = state.history && state.history.length ? state.history : (state.latest ? [state.latest] : []);
    var limit = state.filter === 'history' ? 60 : 10;
    if (sub) sub.textContent = hist.length ? '共 ' + hist.length + ' 次 · 最新在前' : '';
    if (!hist.length) {
      listEl.innerHTML = '<div class="empty">暂无历史云端记录</div>';
      return;
    }
    listEl.innerHTML = hist.slice(0, limit).map(function (rec, i) {
      var m = stationMap(rec);
      var at = String(rec.at || '');
      var when = at.length >= 16 ? at.slice(5, 16) : at;
      var rows = [];
      Object.keys(m).forEach(function (k) {
        var s = m[k] || {};
        var label = ({ workbuddy: 'WorkBuddy', weibo: '微博', bilibili: 'B站', doubao: '豆包' })[k] || k;
        var accs = Array.isArray(s.accounts) ? s.accounts : [];
        if (!(k === 'bilibili' && accs.length)) {
          rows.push('<div class="h-row"><span class="h-tag ' + (s.ok ? 'ok' : 'bad') + '">' + label + '</span><span>' + esc(s.report || '无回报') + '</span></div>');
        }
        accs.forEach(function (a) {
          rows.push('<div class="h-row"><span class="h-tag ' + (a.ok ? 'ok' : 'bad') + '">' + esc(a.name || label) + '</span><span>' + esc(a.report || '') + '</span></div>');
        });
      });
      return '<details class="hist"' + (i === 0 ? ' open' : '') + '>'
        + '<summary><span class="hist-date">' + esc(when) + '</span><span class="hist-dots">' + histDots(rec) + '</span>'
        + '<span class="hist-sum">' + esc(histSummary(rec)) + '</span>'
        + '<svg class="hist-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>'
        + '<div class="hist-body">' + rows.join('') + '</div></details>';
    }).join('');
  }

  function renderFooter() {
    var f = $('#foot-at');
    if (f) f.textContent = state.latest ? '云端记录 ' + (state.latest.at || '') : '等待数据';
  }

  function applyFilter() {
    var f = state.filter;
    var chips = $('#chips');
    if (chips) chips.setAttribute('data-filter', f);
    $$('.chip').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-filter') === f); });
    $$('.site').forEach(function (sec) {
      var site = sec.getAttribute('data-site');
      var show = f === 'all' || f === site;
      sec.classList.toggle('hidden', !show);
    });
    var hist = $('#history');
    if (hist) hist.classList.toggle('hidden', !(f === 'all' || f === 'history'));
    var alerts = $('#alerts');
    if (alerts) alerts.classList.toggle('hidden', f !== 'all');
    renderHistory();
  }

  function renderAll() {
    renderHero();
    renderAlerts(state.latest);
    renderStations();
    renderFooter();
    applyFilter();
  }

  function bind() {
    var btn = $('#btn-refresh');
    if (btn) btn.addEventListener('click', function () { loadData(true); });
    $$('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        state.filter = c.getAttribute('data-filter') || 'all';
        applyFilter();
      });
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - state.fetchedAt > 60 * 1000) loadData(false);
    });
    setInterval(function () { if (!document.hidden) loadData(false); }, 5 * 60 * 1000);
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
        var tip = $('#install-tip'); if (tip) tip.classList.add('hidden');
      }
    } catch (e) { /* ignore */ }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ });
    }
  }

  // 启动：先显示缓存，再拉最新
  loadCache();
  if (state.latest) renderAll();
  bind();
  loadData(false);
})();
