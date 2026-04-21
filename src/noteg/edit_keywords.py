"""keywords.json 選別用 HTML エディタを生成する."""

from __future__ import annotations

import json
from pathlib import Path


HTML_TEMPLATE = r"""<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<title>重要語句エディタ</title>
<style>
  body { font-family: 'Segoe UI', 'メイリオ', sans-serif; margin: 0; padding: 0; background: #f5f5f5; }
  .toolbar { position: sticky; top: 0; background: #fff; border-bottom: 2px solid #888;
             padding: 12px 20px; z-index: 10; display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
  .toolbar input[type=text] { padding: 6px 10px; font-size: 14px; border: 1px solid #aaa; border-radius: 4px; width: 200px; }
  .toolbar button { padding: 6px 14px; font-size: 14px; cursor: pointer; border: 1px solid #888; background: #fafafa; border-radius: 4px; }
  .toolbar button.primary { background: #2b6cb0; color: #fff; border-color: #1a4e8a; font-weight: bold; }
  .toolbar button:hover { background: #e8e8e8; }
  .toolbar button.primary:hover { background: #3b7cc0; }
  .toolbar .stats { font-weight: bold; color: #444; margin-left: auto; }
  .source-filters { padding: 8px 20px; background: #eee; border-bottom: 1px solid #ccc; display: flex; gap: 8px; flex-wrap: wrap; }
  .source-filters label { font-size: 13px; background: #fff; padding: 4px 8px; border-radius: 3px; border: 1px solid #bbb; cursor: pointer; }
  .source-filters label input { margin-right: 4px; }
  table { width: 100%; border-collapse: collapse; background: #fff; }
  th { position: sticky; top: 112px; background: #ddd; padding: 8px; text-align: left; border-bottom: 2px solid #888; }
  td { padding: 6px 8px; border-bottom: 1px solid #eee; }
  tr.off td { color: #aaa; background: #f9f9f9; }
  tr:hover { background: #fffbe0; }
  .term { font-weight: bold; font-size: 15px; }
  .source { color: #666; font-size: 12px; }
  .count { color: #888; font-size: 12px; text-align: right; }
  .hidden { display: none !important; }
</style>
</head>
<body>
<div class="toolbar">
  <input type="text" id="search" placeholder="語句を検索…" oninput="applyFilter()">
  <button onclick="selectAll(true)">全選択</button>
  <button onclick="selectAll(false)">全解除</button>
  <button onclick="invertSelection()">選択反転</button>
  <button onclick="selectVisible(true)">表示中を選択</button>
  <button onclick="selectVisible(false)">表示中を解除</button>
  <button onclick="selectStrong()">強調のみ選択</button>
  <button class="primary" onclick="downloadJSON()">💾 選別後JSONをダウンロード</button>
  <span class="stats" id="stats"></span>
</div>
<div class="source-filters" id="sourceFilters"></div>
<table>
<thead>
<tr>
  <th style="width:40px;">使</th>
  <th style="width:30%;">語句</th>
  <th>由来</th>
  <th style="width:80px;">出現</th>
  <th style="width:60px;">強調</th>
</tr>
</thead>
<tbody id="rows"></tbody>
</table>
<script>
const DATA = __JSON_DATA__;
let rows = [];

function init() {
  const kws = DATA.keywords || [];
  kws.forEach((k, i) => { k._on = k._on !== false; k._idx = i; });

  const sources = new Set();
  kws.forEach(k => {
    const src = k.sources || k.source || '';
    String(src).split(',').forEach(s => { if (s.trim()) sources.add(s.trim()); });
  });
  const filterDiv = document.getElementById('sourceFilters');
  [...sources].sort().forEach(s => {
    const lbl = document.createElement('label');
    lbl.innerHTML = `<input type="checkbox" checked data-source="${escapeHtml(s)}" onchange="applyFilter()"> ${escapeHtml(s)}`;
    filterDiv.appendChild(lbl);
  });

  const tbody = document.getElementById('rows');
  kws.forEach(k => {
    const tr = document.createElement('tr');
    tr.dataset.idx = k._idx;
    const word = k.word || k.term || '';
    const src = k.sources || k.source || '';
    const cnt = k.count != null ? k.count : '';
    const strong = k.strong ? '★' : '';
    tr.innerHTML = `
      <td><input type="checkbox" ${k._on ? 'checked' : ''} onchange="toggleRow(this, ${k._idx})"></td>
      <td class="term">${escapeHtml(word)}</td>
      <td class="source">${escapeHtml(String(src))}</td>
      <td class="count">${escapeHtml(String(cnt))}</td>
      <td>${strong}</td>
    `;
    if (!k._on) tr.classList.add('off');
    tbody.appendChild(tr);
    rows.push({ tr, kw: k });
  });
  updateStats();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function toggleRow(cb, idx) {
  const kw = DATA.keywords[idx];
  kw._on = cb.checked;
  cb.closest('tr').classList.toggle('off', !cb.checked);
  updateStats();
}

function selectAll(on) {
  DATA.keywords.forEach(k => { k._on = on; });
  rows.forEach(r => {
    r.tr.querySelector('input[type=checkbox]').checked = on;
    r.tr.classList.toggle('off', !on);
  });
  updateStats();
}

function invertSelection() {
  DATA.keywords.forEach(k => { k._on = !k._on; });
  rows.forEach(r => {
    const cb = r.tr.querySelector('input[type=checkbox]');
    cb.checked = r.kw._on;
    r.tr.classList.toggle('off', !r.kw._on);
  });
  updateStats();
}

function selectVisible(on) {
  rows.forEach(r => {
    if (!r.tr.classList.contains('hidden')) {
      r.kw._on = on;
      r.tr.querySelector('input[type=checkbox]').checked = on;
      r.tr.classList.toggle('off', !on);
    }
  });
  updateStats();
}

function selectStrong() {
  DATA.keywords.forEach(k => { k._on = !!k.strong; });
  rows.forEach(r => {
    const cb = r.tr.querySelector('input[type=checkbox]');
    cb.checked = r.kw._on;
    r.tr.classList.toggle('off', !r.kw._on);
  });
  updateStats();
}

function applyFilter() {
  const q = document.getElementById('search').value.trim().toLowerCase();
  const activeSources = new Set();
  document.querySelectorAll('#sourceFilters input:checked').forEach(cb => activeSources.add(cb.dataset.source));
  rows.forEach(r => {
    const word = r.kw.word || r.kw.term || '';
    const termMatch = !q || String(word).toLowerCase().includes(q);
    const src = r.kw.sources || r.kw.source || '';
    const srcParts = String(src).split(',').map(s => s.trim()).filter(Boolean);
    const srcMatch = srcParts.some(s => activeSources.has(s)) || srcParts.length === 0;
    r.tr.classList.toggle('hidden', !(termMatch && srcMatch));
  });
  updateStats();
}

function updateStats() {
  const total = DATA.keywords.length;
  const on = DATA.keywords.filter(k => k._on).length;
  const visible = rows.filter(r => !r.tr.classList.contains('hidden')).length;
  document.getElementById('stats').textContent =
    `${on} / ${total} 選択中（表示: ${visible}）`;
}

function downloadJSON() {
  const kept = DATA.keywords.filter(k => k._on).map(k => {
    const { _on, _idx, ...rest } = k;
    return rest;
  });
  const out = { source: DATA.source, keywords: kept };
  const text = JSON.stringify(out, null, 2);
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'keywords.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

init();
</script>
</body>
</html>
"""


def write_editor(input_json: Path, output_html: Path) -> Path:
    data = json.loads(input_json.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or "keywords" not in data:
        raise ValueError('入力JSONに "keywords" キーがありません')
    json_text = json.dumps(data, ensure_ascii=False)
    html = HTML_TEMPLATE.replace("__JSON_DATA__", json_text)
    output_html.parent.mkdir(parents=True, exist_ok=True)
    output_html.write_text(html, encoding="utf-8")
    return output_html
