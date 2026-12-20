// 거북이 눈운동 — 기록과 순위 (이 기기의 브라우저에 저장)
(() => {
  const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
  const today = () => { const d = new Date(); return (d.getMonth() + 1) + '/' + d.getDate() };
  const load = k => { try { const a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : [] } catch (e) { return [] } };
  const store = (k, a) => { try { localStorage.setItem(k, JSON.stringify(a)); return true } catch (e) { return false } };
  // longer time first, then higher score
  const cmp = (a, b) => (b.t - a.t) || (b.s - a.s);
  const place = (k, t, s) => load(k).filter(r => cmp(r, { t, s }) <= 0).length + 1; // ties: the earlier record stays ahead
  function add(k, rec) {
    const a = load(k);
    rec.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    a.push(rec); a.sort(cmp);
    const keep = a.slice(0, 100), ok = store(k, keep);
    return { list: keep, pos: keep.indexOf(rec) + 1, ok, id: rec.id };
  }
  function row(r, n, me) {
    const li = document.createElement('li'); if (me) li.className = 'me';
    const c = (cls, txt) => { const s = document.createElement('span'); s.className = cls; s.textContent = txt; li.appendChild(s) };
    c('rk', n + '위'); c('nm', r.n); c('tm', fmt(r.t)); c('sc', r.s + '점');
    c('dt', (r.d || '') + (r.m ? ' · ' + r.m / 60 + '분' : ''));
    return li;
  }
  function render(ol, list, me, max = 10) {
    ol.textContent = '';
    if (!list.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = '아직 기록이 없어요. 첫 기록을 남겨 보세요!'; ol.appendChild(li); return }
    list.slice(0, max).forEach((r, i) => ol.appendChild(row(r, i + 1, r.id === me)));
    const i = list.findIndex(r => r.id === me);
    if (i >= max) { const gap = document.createElement('li'); gap.className = 'gap'; gap.textContent = '⋯'; ol.appendChild(gap); ol.appendChild(row(list[i], i + 1, true)) }
  }
  const name = {
    get() { try { return localStorage.getItem('turtleName') || '' } catch (e) { return '' } },
    set(v) { try { localStorage.setItem('turtleName', v) } catch (e) {} },
  };
  window.Rank = { fmt, today, load, add, place, render, name, clear: k => store(k, []) };
})();
