// --- グローバル罫線トグル ---
function toggleLines() {
  var body = document.body;
  var btn = document.getElementById('toggleLinesBtn');
  body.classList.toggle('hide-lines');
  btn.classList.toggle('active', body.classList.contains('hide-lines'));
}

// --- 編集モードトグル ---
function toggleEditMode() {
  var body = document.body;
  var btn = document.getElementById('editModeBtn');
  var panel = document.getElementById('lineActionPanel');
  body.classList.toggle('edit-mode');
  var on = body.classList.contains('edit-mode');
  btn.classList.toggle('active', on);
  if (!on) panel.style.display = 'none';
}

// --- 浮動パネル ---
var currentTarget = null;
var hideTimeout = null;

function showPanel(target) {
  if (!document.body.classList.contains('edit-mode')) return;
  clearTimeout(hideTimeout);
  currentTarget = target;
  var panel = document.getElementById('lineActionPanel');
  var rect = target.getBoundingClientRect();
  panel.style.display = 'flex';
  panel.style.top = (rect.top + window.scrollY + rect.height / 2 - 14) + 'px';
  panel.style.left = (rect.right + window.scrollX + 6) + 'px';
  var toggleBtn = document.getElementById('actToggle');
  toggleBtn.textContent = target.classList.contains('no-border') ? '線出す' : '線消す';
}

function hidePanel() {
  var panel = document.getElementById('lineActionPanel');
  panel.style.display = 'none';
  currentTarget = null;
}

function scheduleHide() {
  hideTimeout = setTimeout(hidePanel, 300);
}

document.getElementById('actToggle').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  if (currentTarget.classList.contains('no-border')) {
    currentTarget.classList.remove('no-border');
    this.textContent = '線消す';
  } else {
    currentTarget.classList.add('no-border');
    this.textContent = '線出す';
  }
});

document.getElementById('actAdd').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  var newLine = document.createElement('div');
  newLine.className = 'line-empty';
  currentTarget.parentNode.insertBefore(newLine, currentTarget.nextSibling);
});

document.getElementById('actDraw').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  var drawDiv = document.createElement('div');
  drawDiv.className = 'draw-area';
  drawDiv.setAttribute('contenteditable', 'true');
  currentTarget.parentNode.insertBefore(drawDiv, currentTarget.nextSibling);
});

document.getElementById('actDel').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  if (confirm('この行を削除しますか？')) {
    currentTarget.remove();
    hidePanel();
  }
});

// --- 余白（slide-gap）追加 ---
function createGap() {
  var gap = document.createElement('div');
  gap.className = 'slide-gap';
  gap.setAttribute('contenteditable', 'false');
  gap.innerHTML = '<div class="gap-toolbar">'
    + '<button type="button" onclick="gapAddDraw(this)">📐 描画追加</button>'
    + '<button type="button" onclick="gapRemoveDraw(this)">× 描画削除</button>'
    + '</div>';
  return gap;
}

// --- 余白ゾーン（アクションパネルから） ---
document.getElementById('actSpacer').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  var gap = createGap();
  gap.style.height = '20mm';
  currentTarget.parentNode.insertBefore(gap, currentTarget.nextSibling);
});

// --- 余白ゾーン（ツールバーから） ---
function addSpacer() {
  var col = document.querySelector('.col-left');
  if (currentTarget) {
    col = currentTarget.closest('.col') || col;
  }
  if (!col) return;
  var memoArea = col.querySelector('.memo-area');
  var gap = createGap();
  gap.style.height = '20mm';
  if (memoArea) {
    col.insertBefore(gap, memoArea);
  } else {
    col.appendChild(gap);
  }
}

// --- ページ境界ガイド ---
function togglePageGuides() {
  var btn = document.getElementById('pageGuideBtn');
  var existing = document.querySelectorAll('.page-guide');
  if (existing.length > 0) {
    for (var i = 0; i < existing.length; i++) existing[i].remove();
    btn.classList.remove('active');
    return;
  }

  var ruler = document.createElement('div');
  ruler.style.cssText = 'width:100mm;position:absolute;visibility:hidden;';
  document.body.appendChild(ruler);
  var pxPerMm = ruler.offsetWidth / 100;
  ruler.remove();

  var pages = document.querySelectorAll('.page');
  if (pages.length === 0) return;

  var printPageContentH = 247 * pxPerMm;
  for (var pi = 0; pi < pages.length; pi++) {
    var pg = pages[pi];
    var totalHeight = pg.scrollHeight;
    var y = printPageContentH;
    var num = 2;
    while (y < totalHeight) {
      var guide = document.createElement('div');
      guide.className = 'page-guide';
      guide.innerHTML = '<span>\u2500\u2500 ' + num + '\u30da\u30fc\u30b8\u76ee \u2500\u2500</span>';
      guide.style.top = y + 'px';
      pg.appendChild(guide);
      y += printPageContentH;
      num++;
    }
  }
  btn.classList.add('active');
}

// --- 書式変更 ---
var _savedSelection = null;

document.querySelectorAll('.toolbar select').forEach(function(sel) {
  sel.addEventListener('mousedown', function() {
    var s = window.getSelection();
    if (s.rangeCount > 0) _savedSelection = s.getRangeAt(0).cloneRange();
  });
});

function getSavedRange() {
  var sel = window.getSelection();
  var range = (sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed) ? sel.getRangeAt(0) : _savedSelection;
  if (!range || range.collapsed) return null;
  var container = range.startContainer;
  var inPage = container.closest ? container.closest('.page') : container.parentElement && container.parentElement.closest('.page');
  if (!inPage) return null;
  return range;
}

function wrapRange(range, styleFn) {
  try {
    var span = document.createElement('span');
    styleFn(span);
    range.surroundContents(span);
  } catch (e) {
    var fragment = range.extractContents();
    var span = document.createElement('span');
    styleFn(span);
    span.appendChild(fragment);
    range.insertNode(span);
  }
  window.getSelection().removeAllRanges();
}

function applyFont(fontFamily) {
  if (!fontFamily) return;
  var range = getSavedRange();
  document.getElementById('fontSelect').value = '';
  if (!range) return;
  wrapRange(range, function(s) { s.style.fontFamily = fontFamily; });
}

function applyFontSize(size) {
  if (!size) return;
  var range = getSavedRange();
  document.getElementById('fontSizeSelect').value = '';
  if (!range) return;
  wrapRange(range, function(s) { s.style.fontSize = size; });
}

function toggleFormat(cmd) {
  document.execCommand(cmd, false, null);
}

// --- □/＿ 挿入 ---
function insertBlank(type) {
  var sel = window.getSelection();
  if (!sel.rangeCount) return;
  var range = sel.getRangeAt(0);
  var container = range.startContainer;
  var inPage = container.closest ? container.closest('.page') : container.parentElement && container.parentElement.closest('.page');
  if (!inPage) return;
  var char = (type === 'square') ? '\u25a1' : '\uff3f';
  var span = document.createElement('span');
  span.className = 'blank';
  span.textContent = char;
  range.deleteContents();
  range.insertNode(span);
  range.setStartAfter(span);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

// --- スライド単位の改ページトグル ---
function toggleSlidePageStart(btn) {
  var block = btn.closest('.slide-block');
  if (!block) return;
  block.classList.toggle('slide-page-start');
  if (block.classList.contains('slide-page-start')) {
    btn.textContent = '📄 ページ開始中';
    btn.classList.add('active-pbreak');
  } else {
    btn.textContent = '📄 新ページ';
    btn.classList.remove('active-pbreak');
  }
  updatePageBreakLabels();
}

function updatePageBreakLabels() {
  var cols = document.querySelectorAll('.col');
  for (var c = 0; c < cols.length; c++) {
    var blocks = cols[c].querySelectorAll('.slide-block.slide-page-start');
    var pageNum = 2;
    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      var oldLabel = block.querySelector('.page-break-label');
      if (oldLabel) oldLabel.remove();
      var label = document.createElement('div');
      label.className = 'page-break-label';
      label.textContent = '── ここから ' + pageNum + 'ページ目 ──';
      block.insertBefore(label, block.firstChild);
      pageNum++;
    }
  }
  var orphans = document.querySelectorAll('.slide-block:not(.slide-page-start) .page-break-label');
  for (var j = 0; j < orphans.length; j++) orphans[j].remove();
}

// --- スライドUIトグル（隠すと見えなくなる） ---
function toggleSlideUI() {
  var body = document.body;
  var btn = document.getElementById('toggleSlideUIBtn');
  body.classList.toggle('hide-slide-ui');
  btn.classList.toggle('active', body.classList.contains('hide-slide-ui'));
}

// --- 横並び表示トグル ---
function toggleSideBySide() {
  var body = document.body;
  var btn = document.getElementById('sideBySideBtn');
  if (body.classList.contains('side-by-side')) {
    body.classList.remove('side-by-side');
    btn.classList.remove('active');
  } else {
    body.classList.add('side-by-side');
    btn.classList.add('active');
  }
}

// --- 印刷範囲マーカー ---
function setPrintMarker(target, kind) {
  if (!target) return;
  var col = target.closest('.col');
  if (!col) return;
  var cls = (kind === 'start') ? 'print-range-start' : 'print-range-end';
  var existing = col.querySelectorAll('.' + cls);
  for (var i = 0; i < existing.length; i++) {
    existing[i].remove();
  }
  var marker = document.createElement('div');
  marker.className = cls;
  marker.setAttribute('contenteditable', 'false');
  marker.addEventListener('click', function(e) {
    e.stopPropagation();
    marker.remove();
  });
  target.parentNode.insertBefore(marker, target.nextSibling);
}

function clearPrintRange() {
  var markers = document.querySelectorAll('.print-range-start, .print-range-end');
  for (var i = 0; i < markers.length; i++) {
    markers[i].remove();
  }
  var hidden = document.querySelectorAll('.print-hide');
  for (var j = 0; j < hidden.length; j++) {
    hidden[j].classList.remove('print-hide');
  }
}

function applyPrintRangeInCol(col) {
  var start = col.querySelector('.print-range-start');
  var end = col.querySelector('.print-range-end');
  if (!start && !end) return;

  var candidates = col.querySelectorAll('*');
  for (var i = 0; i < candidates.length; i++) {
    var el = candidates[i];
    var parent = el.parentNode;
    if (!parent) continue;
    var isCandidate = parent === col
      || (parent.classList && (
           parent.classList.contains('slide-block')
        || parent.classList.contains('memo-area')
        || parent.classList.contains('memo-lines')
      ));
    if (!isCandidate) continue;
    if (el === start || el === end) continue;
    if (el.contains(start) || el.contains(end)) continue;

    var hide = false;
    if (start) {
      var p1 = el.compareDocumentPosition(start);
      if (p1 & Node.DOCUMENT_POSITION_FOLLOWING) hide = true;
    }
    if (end) {
      var p2 = el.compareDocumentPosition(end);
      if (p2 & Node.DOCUMENT_POSITION_PRECEDING) hide = true;
    }
    if (hide) el.classList.add('print-hide');
  }
}

function applyPrintRange() {
  var cols = document.querySelectorAll('.col');
  for (var i = 0; i < cols.length; i++) {
    applyPrintRangeInCol(cols[i]);
  }
}

function unapplyPrintRange() {
  var hidden = document.querySelectorAll('.print-hide');
  for (var i = 0; i < hidden.length; i++) {
    hidden[i].classList.remove('print-hide');
  }
}

window.addEventListener('beforeprint', function() {
  document.body.classList.remove('side-by-side');
  applyPrintRange();
});
window.addEventListener('afterprint', function() {
  unapplyPrintRange();
});

// --- ページ自動再配分（実際の描画高さベース） ---
function redistributePages() {
  var ruler = document.createElement('div');
  ruler.style.cssText = 'width:100mm;position:absolute;visibility:hidden;';
  document.body.appendChild(ruler);
  var pxPerMm = ruler.offsetWidth / 100;
  ruler.remove();
  var maxPageH = 247 * pxPerMm;

  var pages = document.querySelectorAll('.page');
  if (pages.length === 0) return;

  var h1 = pages[0].querySelector('h1');
  var titleH = h1 ? h1.offsetHeight + 10 : 0;
  var availH = maxPageH - titleH;

  var allBlocks = [];
  var memoArea = null;
  for (var pi = 0; pi < pages.length; pi++) {
    var cols = pages[pi].querySelectorAll('.col');
    for (var ci = 0; ci < cols.length; ci++) {
      var children = Array.prototype.slice.call(cols[ci].children);
      for (var i = 0; i < children.length; i++) {
        if (children[i].classList.contains('memo-area')) {
          memoArea = children[i];
          continue;
        }
        if (children[i].classList.contains('slide-block')) {
          allBlocks.push(children[i]);
        }
      }
    }
  }

  allBlocks.sort(function(a, b) {
    var na = parseInt(a.getAttribute('data-slide-num')) || 0;
    var nb = parseInt(b.getAttribute('data-slide-num')) || 0;
    return na - nb;
  });

  var colWidth = pages[0].querySelector('.col') ? pages[0].querySelector('.col').offsetWidth : 300;
  var measureCol = document.createElement('div');
  measureCol.style.cssText = 'position:absolute;visibility:hidden;width:' + colWidth + 'px;padding:6px 8px;';
  document.body.appendChild(measureCol);

  var heights = [];
  for (var i = 0; i < allBlocks.length; i++) {
    measureCol.appendChild(allBlocks[i]);
    heights.push(allBlocks[i].offsetHeight);
  }
  for (var i = allBlocks.length - 1; i >= 0; i--) {
    measureCol.removeChild(allBlocks[i]);
  }
  measureCol.remove();

  var pageData = [];
  var curPage = {left: [], right: [], leftH: 0, rightH: 0};
  pageData.push(curPage);

  for (var i = 0; i < allBlocks.length; i++) {
    var h = heights[i];
    if (curPage.leftH + h <= availH) {
      curPage.left.push(allBlocks[i]);
      curPage.leftH += h;
    } else if (curPage.rightH + h <= availH) {
      curPage.right.push(allBlocks[i]);
      curPage.rightH += h;
    } else {
      curPage = {left: [allBlocks[i]], right: [], leftH: h, rightH: 0};
      pageData.push(curPage);
    }
  }

  var wrapper = pages[0].parentNode;
  for (var pi = pages.length - 1; pi >= 0; pi--) {
    pages[pi].remove();
  }

  var numPages = pageData.length;
  for (var p = 0; p < numPages; p++) {
    var page = document.createElement('div');
    page.className = 'page';
    page.setAttribute('contenteditable', 'true');

    if (h1) {
      var newH1 = h1.cloneNode(true);
      if (numPages > 1) {
        newH1.textContent = h1.textContent.replace(/\s*\(\d+\/\d+\)\s*$/, '') + ' (' + (p + 1) + '/' + numPages + ')';
      }
      page.appendChild(newH1);
    }

    var twoCol = document.createElement('div');
    twoCol.className = 'two-col';

    var newLeft = document.createElement('div');
    newLeft.className = 'col col-left';
    for (var i = 0; i < pageData[p].left.length; i++) {
      if (i > 0) newLeft.appendChild(createGap());
      newLeft.appendChild(pageData[p].left[i]);
    }

    var newRight = document.createElement('div');
    newRight.className = 'col col-right';
    for (var i = 0; i < pageData[p].right.length; i++) {
      if (i > 0) newRight.appendChild(createGap());
      newRight.appendChild(pageData[p].right[i]);
    }

    if (p === numPages - 1 && memoArea) {
      newRight.appendChild(memoArea);
    }

    twoCol.appendChild(newLeft);
    twoCol.appendChild(newRight);
    page.appendChild(twoCol);
    wrapper.appendChild(page);
  }

  var finalPages = wrapper.querySelectorAll('.page');
  for (var fp = finalPages.length - 1; fp >= 0; fp--) {
    var hasContent = finalPages[fp].querySelector('.slide-block');
    if (!hasContent && fp > 0) {
      var memo = finalPages[fp].querySelector('.memo-area');
      if (memo && fp > 0) {
        var prevRight = finalPages[fp - 1].querySelector('.col-right');
        if (prevRight) prevRight.appendChild(memo);
      }
      finalPages[fp].remove();
    }
  }

  var updatedPages = wrapper.querySelectorAll('.page');
  var totalP = updatedPages.length;
  for (var up = 0; up < totalP; up++) {
    var pageH1 = updatedPages[up].querySelector('h1');
    if (pageH1 && h1) {
      var baseTitle = h1.textContent.replace(/\s*\(\d+\/\d+\)\s*$/, '');
      if (totalP > 1) {
        pageH1.textContent = baseTitle + ' (' + (up + 1) + '/' + totalP + ')';
      } else {
        pageH1.textContent = baseTitle;
      }
    }
  }
  updatePageCountIndicator(totalP);
  renumberBlanks();
}

// --- ページ枚数インジケーター更新 ---
function updatePageCountIndicator(totalPages) {
  var ind = document.getElementById('pageCountIndicator');
  if (!ind) return;
  if (typeof totalPages !== 'number') {
    totalPages = document.querySelectorAll('.page').length;
  }
  var preset = '';
  var wrapper = document.querySelector('.pages-wrapper');
  if (wrapper) preset = wrapper.getAttribute('data-preset') || '';
  // プリセット名を分かりやすく表示
  var label = {
    'b5-2col': 'B5/2列',
    'b5-1col': 'B5/1列',
    'a4-2col': 'A4/2列',
    'a4-landscape': 'A4横',
  }[preset] || preset || '';
  ind.textContent = '📄 ' + totalPages + 'ページ' + (label ? ' (' + label + ')' : '');
  // 枚数に応じて色を変える（3枚以上は注意喚起）
  if (totalPages >= 4) {
    ind.style.background = '#fee';
    ind.style.borderColor = '#c55';
    ind.style.color = '#b33';
  } else if (totalPages >= 3) {
    ind.style.background = '#ffe';
    ind.style.borderColor = '#cc0';
    ind.style.color = '#a60';
  } else {
    ind.style.background = '#eef';
    ind.style.borderColor = '#99b';
    ind.style.color = '';
  }
}

// ページ読み込み後に自動再配分
window.addEventListener('load', function() {
  setTimeout(redistributePages, 100);
});

document.getElementById('actPrintStart').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  setPrintMarker(currentTarget, 'start');
});
document.getElementById('actPrintEnd').addEventListener('click', function(e) {
  e.preventDefault(); e.stopPropagation();
  if (!currentTarget) return;
  setPrintMarker(currentTarget, 'end');
});

// --- スライド削除 ---
function deleteSlide(btn) {
  var block = btn.closest('.slide-block');
  if (!block) return;
  var num = block.getAttribute('data-slide-num') || '?';
  if (confirm('スライド ' + num + ' の内容を削除しますか？')) {
    block.remove();
  }
}

// --- スライドを同じ列内で上下に手動移動 ---
function moveSlideVertical(btn, direction) {
  var block = btn.closest('.slide-block');
  if (!block) return;
  var parent = block.parentNode;
  if (direction === 'up') {
    var prev = block.previousElementSibling;
    while (prev && !prev.classList.contains('slide-block')) {
      prev = prev.previousElementSibling;
    }
    if (prev) parent.insertBefore(block, prev);
  } else {
    var next = block.nextElementSibling;
    while (next && !next.classList.contains('slide-block')) {
      next = next.nextElementSibling;
    }
    if (next) parent.insertBefore(block, next.nextElementSibling);
  }
}

// --- スライドを左右の列間で移動 ---
function moveSlide(btn, direction) {
  var block = btn.closest('.slide-block');
  if (!block) return;
  var col = document.querySelector(direction === 'left' ? '.col-left' : '.col-right');
  if (!col) return;

  var num = parseInt(block.getAttribute('data-slide-num'), 10);
  var siblings = col.querySelectorAll('.slide-block');
  var insertBefore = null;
  for (var i = 0; i < siblings.length; i++) {
    if (siblings[i] === block) continue;
    var sn = parseInt(siblings[i].getAttribute('data-slide-num'), 10);
    if (!isNaN(sn) && !isNaN(num) && sn > num) {
      insertBefore = siblings[i];
      break;
    }
  }

  if (insertBefore) {
    col.insertBefore(block, insertBefore);
  } else {
    var memo = col.querySelector('.memo-area');
    if (memo) {
      col.insertBefore(block, memo);
    } else {
      col.appendChild(block);
    }
  }
}

// --- 並べ替えパネル ---
function toggleReorderPanel() {
  var panel = document.getElementById('reorderPanel');
  var btn = document.getElementById('reorderBtn');
  if (panel.classList.contains('visible')) {
    panel.classList.remove('visible');
    btn.classList.remove('active');
    return;
  }
  panel.classList.add('visible');
  btn.classList.add('active');
  buildReorderCards();
}

function buildReorderCards() {
  var container = document.getElementById('reorderCards');
  container.innerHTML = '';
  var pages = document.querySelectorAll('.page');
  for (var pi = 0; pi < pages.length; pi++) {
    var leftCol = pages[pi].querySelector('.col-left');
    var rightCol = pages[pi].querySelector('.col-right');
    var cols = [];
    if (leftCol) cols.push({el: leftCol, label: '左'});
    if (rightCol) cols.push({el: rightCol, label: '右'});
    for (var ci = 0; ci < cols.length; ci++) {
      var group = document.createElement('div');
      group.className = 'reorder-group';
      var lbl = document.createElement('div');
      lbl.className = 'reorder-group-label';
      lbl.textContent = (pi + 1) + 'P ' + cols[ci].label;
      group.appendChild(lbl);
      var cardsDiv = document.createElement('div');
      cardsDiv.className = 'reorder-group-cards';
      var blocks = cols[ci].el.querySelectorAll('.slide-block');
      for (var bi = 0; bi < blocks.length; bi++) {
        var num = blocks[bi].getAttribute('data-slide-num') || (bi + 1);
        var card = document.createElement('div');
        card.className = 'reorder-card';
        card.textContent = num;
        card.setAttribute('draggable', 'true');
        card.setAttribute('data-slide-num', num);
        cardsDiv.appendChild(card);
      }
      group.appendChild(cardsDiv);
      container.appendChild(group);
    }
  }
  initReorderDrag(container);
}

function initReorderDrag(container) {
  var dragged = null;
  container.addEventListener('dragstart', function(e) {
    var card = e.target.closest('.reorder-card');
    if (!card) return;
    dragged = card;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', '');
  });
  container.addEventListener('dragend', function(e) {
    if (dragged) dragged.classList.remove('dragging');
    dragged = null;
    var overs = container.querySelectorAll('.drag-over');
    for (var i = 0; i < overs.length; i++) overs[i].classList.remove('drag-over');
  });
  container.addEventListener('dragover', function(e) {
    if (!dragged) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    var overs = container.querySelectorAll('.drag-over');
    for (var i = 0; i < overs.length; i++) overs[i].classList.remove('drag-over');
    var target = e.target.closest('.reorder-card');
    if (target && target !== dragged) target.classList.add('drag-over');
  });
  container.addEventListener('drop', function(e) {
    if (!dragged) return;
    e.preventDefault();
    var target = e.target.closest('.reorder-card');
    if (target && target !== dragged) {
      var rect = target.getBoundingClientRect();
      var midX = rect.left + rect.width / 2;
      var targetParent = target.closest('.reorder-group-cards');
      if (e.clientX < midX) {
        targetParent.insertBefore(dragged, target);
      } else {
        targetParent.insertBefore(dragged, target.nextSibling);
      }
    } else {
      var groupCards = e.target.closest('.reorder-group-cards');
      if (groupCards && !target) {
        groupCards.appendChild(dragged);
      }
    }
    dragged.classList.remove('dragging');
    dragged = null;
  });
}

function applyReorder() {
  var groups = document.querySelectorAll('#reorderCards .reorder-group');
  var pages = document.querySelectorAll('.page');
  var cols = [];
  for (var pi = 0; pi < pages.length; pi++) {
    var left = pages[pi].querySelector('.col-left');
    var right = pages[pi].querySelector('.col-right');
    if (left) cols.push(left);
    if (right) cols.push(right);
  }

  var allBlocks = {};
  var blocks = document.querySelectorAll('.slide-block');
  for (var i = 0; i < blocks.length; i++) {
    var num = blocks[i].getAttribute('data-slide-num');
    allBlocks[num] = blocks[i];
    blocks[i].remove();
  }
  var gaps = document.querySelectorAll('.slide-gap');
  for (var i = 0; i < gaps.length; i++) gaps[i].remove();

  for (var gi = 0; gi < groups.length && gi < cols.length; gi++) {
    var cards = groups[gi].querySelectorAll('.reorder-card');
    var col = cols[gi];
    for (var ci = 0; ci < cards.length; ci++) {
      var num = cards[ci].getAttribute('data-slide-num');
      var block = allBlocks[num];
      if (!block) continue;
      if (ci > 0) {
        var gap = createGap();
        var memo = col.querySelector('.memo-area');
        if (memo) col.insertBefore(gap, memo);
        else col.appendChild(gap);
      }
      var memo = col.querySelector('.memo-area');
      if (memo) {
        col.insertBefore(block, memo);
      } else {
        col.appendChild(block);
      }
    }
  }
  updatePageBreakLabels();
  toggleReorderPanel();
}

// --- ドラッグ&ドロップでスライド並べ替え ---
var _draggedBlock = null;

// --- スライド間の余白調整（slide-gap ドラッグリサイズ）＋描画エリア ---
(function initGapFeatures() {
  var activeGap = null;
  var startY = 0;
  var startH = 0;

  document.addEventListener('mousedown', function(e) {
    var gap = e.target.closest('.slide-gap');
    if (!gap || gap.classList.contains('has-draw')) return;
    if (e.target.closest('.gap-toolbar')) return;
    e.preventDefault();
    activeGap = gap;
    gap.classList.add('active');
    startY = e.clientY;
    startH = gap.offsetHeight;
  });

  document.addEventListener('mousemove', function(e) {
    if (!activeGap) return;
    e.preventDefault();
    var diff = e.clientY - startY;
    var newH = Math.max(4, startH + diff);
    activeGap.style.height = newH + 'px';
  });

  document.addEventListener('mouseup', function(e) {
    if (!activeGap) return;
    activeGap.classList.remove('active');
    activeGap = null;
  });

  document.addEventListener('mouseenter', function(e) {
    var gap = e.target.closest ? e.target.closest('.slide-gap') : null;
    if (gap) gap.classList.add('show-toolbar');
  }, true);
  document.addEventListener('mouseleave', function(e) {
    var gap = e.target.closest ? e.target.closest('.slide-gap') : null;
    if (gap) gap.classList.remove('show-toolbar');
  }, true);
})();

function gapAddDraw(btn) {
  var gap = btn.closest('.slide-gap');
  if (!gap || gap.querySelector('.draw-area')) return;
  var draw = document.createElement('div');
  draw.className = 'draw-area';
  draw.setAttribute('contenteditable', 'true');
  gap.appendChild(draw);
  gap.classList.add('has-draw');
  gap.style.height = '';
}

function gapRemoveDraw(btn) {
  var gap = btn.closest('.slide-gap');
  if (!gap) return;
  var draw = gap.querySelector('.draw-area');
  if (draw) draw.remove();
  gap.classList.remove('has-draw');
  gap.style.height = '8px';
}

function initDragDrop() {
  document.addEventListener('mousedown', function(e) {
    var handle = e.target.closest('.drag-handle') || e.target.closest('.slide-header');
    if (handle) {
      var block = handle.closest('.slide-block');
      if (block) block.setAttribute('draggable', 'true');
    }
  });
  document.addEventListener('mouseup', function(e) {
    var blocks = document.querySelectorAll('.slide-block[draggable]');
    for (var i = 0; i < blocks.length; i++) blocks[i].removeAttribute('draggable');
  });

  document.addEventListener('dragstart', function(e) {
    var block = e.target.closest('.slide-block');
    if (!block) return;
    var handle = e.target.closest('.drag-handle') || e.target.closest('.slide-header');
    if (!handle && e.target !== block) { e.preventDefault(); return; }
    _draggedBlock = block;
    block.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', '');
  });

  document.addEventListener('dragend', function(e) {
    if (_draggedBlock) {
      _draggedBlock.classList.remove('dragging');
      _draggedBlock = null;
    }
    var overs = document.querySelectorAll('.drag-over, .drag-over-col');
    for (var i = 0; i < overs.length; i++) {
      overs[i].classList.remove('drag-over');
      overs[i].classList.remove('drag-over-col');
    }
  });

  document.addEventListener('dragover', function(e) {
    if (!_draggedBlock) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    var overs = document.querySelectorAll('.drag-over');
    for (var i = 0; i < overs.length; i++) overs[i].classList.remove('drag-over');

    var target = e.target.closest('.slide-block');
    if (target && target !== _draggedBlock) {
      target.classList.add('drag-over');
    }
  });

  document.addEventListener('drop', function(e) {
    if (!_draggedBlock) return;
    e.preventDefault();

    var targetBlock = e.target.closest('.slide-block');
    var targetCol = e.target.closest('.col');

    if (targetBlock && targetBlock !== _draggedBlock) {
      var rect = targetBlock.getBoundingClientRect();
      var midY = rect.top + rect.height / 2;
      if (e.clientY < midY) {
        targetBlock.parentNode.insertBefore(_draggedBlock, targetBlock);
      } else {
        targetBlock.parentNode.insertBefore(_draggedBlock, targetBlock.nextSibling);
      }
    } else if (targetCol && !targetBlock) {
      var memo = targetCol.querySelector('.memo-area');
      if (memo) {
        targetCol.insertBefore(_draggedBlock, memo);
      } else {
        targetCol.appendChild(_draggedBlock);
      }
    }

    _draggedBlock.classList.remove('dragging');
    _draggedBlock = null;
    updatePageBreakLabels();
  });
}

initDragDrop();

// --- 描画エリア追加（ツールバーから） ---
function addDrawArea() {
  var col = document.querySelector('.col-left');
  if (currentTarget) {
    col = currentTarget.closest('.col') || col;
  }
  if (!col) return;
  var memoArea = col.querySelector('.memo-area');
  var drawDiv = document.createElement('div');
  drawDiv.className = 'draw-area';
  drawDiv.setAttribute('contenteditable', 'true');
  if (memoArea) {
    col.insertBefore(drawDiv, memoArea);
  } else {
    col.appendChild(drawDiv);
  }
}

// --- 画像位置移動ボタン ---
(function() {
  // --- Undo履歴 ---
  var undoStack = [];
  var MAX_UNDO = 30;

  function saveUndo(imgEl) {
    // 操作前の状態を保存
    undoStack.push({
      el: imgEl,
      parent: imgEl.parentElement,
      nextSibling: imgEl.nextSibling,
      width: imgEl.style.width,
      height: imgEl.style.height,
      marginLeft: imgEl.style.marginLeft,
      marginRight: imgEl.style.marginRight,
    });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    updateUndoBtn();
  }

  function doUndo() {
    if (undoStack.length === 0) return;
    var state = undoStack.pop();
    var el = state.el;
    // DOM位置を復元
    if (state.nextSibling && state.nextSibling.parentElement === state.parent) {
      state.parent.insertBefore(el, state.nextSibling);
    } else {
      state.parent.appendChild(el);
    }
    // スタイルを復元
    el.style.width = state.width;
    el.style.height = state.height;
    el.style.marginLeft = state.marginLeft;
    el.style.marginRight = state.marginRight;
    updateUndoBtn();
    // パネルを更新
    if (currentImg === el) showImgPanel(el);
  }

  function updateUndoBtn() {
    var btn = imgPanel.querySelector('.img-undo-btn');
    if (btn) {
      btn.disabled = undoStack.length === 0;
      btn.title = undoStack.length > 0
        ? '元に戻す（残り' + undoStack.length + '）'
        : '元に戻す';
    }
  }

  // 画像ホバー時にコントロールパネルを表示
  var imgPanel = document.createElement('div');
  imgPanel.id = 'imgMovePanel';
  imgPanel.className = 'print-hide';
  imgPanel.innerHTML =
    '<div class="img-move-row">' +
    '<button class="img-move-btn" data-dir="up" title="上に移動">▲</button>' +
    '<button class="img-move-btn" data-dir="down" title="下に移動">▼</button>' +
    '<button class="img-undo-btn" title="元に戻す" disabled>↩</button>' +
    '</div>' +
    '<div class="img-move-row">' +
    '<button class="img-move-btn" data-dir="left" title="左カラムへ">◀</button>' +
    '<button class="img-move-btn" data-dir="right" title="右カラムへ">▶</button>' +
    '</div>' +
    '<div class="img-move-sep"></div>' +
    '<div class="img-move-row">' +
    '<button class="img-align-btn" data-align="left" title="左寄せ">⫷</button>' +
    '<button class="img-align-btn" data-align="center" title="中央">⫿</button>' +
    '<button class="img-align-btn" data-align="right" title="右寄せ">⫸</button>' +
    '</div>' +
    '<div class="img-move-row">' +
    '<button class="img-size-btn" data-size="smaller" title="縮小">−</button>' +
    '<span class="img-size-label">幅</span>' +
    '<button class="img-size-btn" data-size="larger" title="拡大">＋</button>' +
    '</div>';
  document.body.appendChild(imgPanel);

  var currentImg = null;
  var hideTimer = null;

  function showImgPanel(el) {
    clearTimeout(hideTimer);
    currentImg = el;
    var rect = el.getBoundingClientRect();
    imgPanel.style.display = 'flex';
    imgPanel.style.top = (rect.top + window.scrollY) + 'px';
    imgPanel.style.left = (rect.right + window.scrollX - imgPanel.offsetWidth - 4) + 'px';
    // サイズラベルを更新
    var label = imgPanel.querySelector('.img-size-label');
    if (label) {
      var w = el.style.width;
      if (w && w.endsWith('%')) {
        label.textContent = w;
      } else {
        var pct = Math.round(el.offsetWidth / el.parentElement.offsetWidth * 100);
        label.textContent = pct + '%';
      }
    }
    // 配置ボタンのアクティブ状態を反映
    var ml = el.style.marginLeft;
    var mr = el.style.marginRight;
    var activeAlign = 'center';
    if (ml === '0px' || ml === '0') activeAlign = 'left';
    else if (mr === '0px' || mr === '0') activeAlign = 'right';
    imgPanel.querySelectorAll('.img-align-btn').forEach(function(b) {
      b.classList.toggle('active', b.getAttribute('data-align') === activeAlign);
    });
  }

  function scheduleHideImg() {
    hideTimer = setTimeout(function() {
      imgPanel.style.display = 'none';
      currentImg = null;
    }, 300);
  }

  // ホバーで表示
  document.addEventListener('mouseover', function(e) {
    var img = e.target.closest('.img-container');
    if (img) showImgPanel(img);
  });
  document.addEventListener('mouseout', function(e) {
    var img = e.target.closest('.img-container');
    if (img && !e.relatedTarget) { scheduleHideImg(); return; }
    if (img && e.relatedTarget && !e.relatedTarget.closest('#imgMovePanel') && !e.relatedTarget.closest('.img-container')) {
      scheduleHideImg();
    }
  });
  imgPanel.addEventListener('mouseenter', function() { clearTimeout(hideTimer); });
  imgPanel.addEventListener('mouseleave', function() { scheduleHideImg(); });

  // ↑↓◀▶ボタン + Undo
  imgPanel.addEventListener('click', function(e) {
    // 元に戻すボタン
    var undoBtn = e.target.closest('.img-undo-btn');
    if (undoBtn) {
      doUndo();
      return;
    }
    var moveBtn = e.target.closest('.img-move-btn');
    if (moveBtn && currentImg) {
      saveUndo(currentImg);
      moveImage(currentImg, moveBtn.getAttribute('data-dir'));
      return;
    }
    // 配置ボタン（左寄せ・中央・右寄せ）
    var alignBtn = e.target.closest('.img-align-btn');
    if (alignBtn && currentImg) {
      saveUndo(currentImg);
      var align = alignBtn.getAttribute('data-align');
      currentImg.style.marginLeft = '';
      currentImg.style.marginRight = '';
      if (align === 'left') {
        currentImg.style.marginRight = 'auto';
        currentImg.style.marginLeft = '0';
      } else if (align === 'right') {
        currentImg.style.marginLeft = 'auto';
        currentImg.style.marginRight = '0';
      } else {
        currentImg.style.marginLeft = 'auto';
        currentImg.style.marginRight = 'auto';
      }
      // ボタンのアクティブ状態
      imgPanel.querySelectorAll('.img-align-btn').forEach(function(b) { b.classList.remove('active'); });
      alignBtn.classList.add('active');
      return;
    }
    // サイズ調整ボタン
    var sizeBtn = e.target.closest('.img-size-btn');
    if (sizeBtn && currentImg) {
      saveUndo(currentImg);
      var action = sizeBtn.getAttribute('data-size');
      var current = currentImg.style.width;
      // 現在の幅を%で取得（なければ100%）
      var pct = 100;
      if (current && current.endsWith('%')) {
        pct = parseInt(current);
      } else if (current && current.endsWith('mm')) {
        // mmからの変換は難しいので、親要素の幅比率で概算
        pct = Math.round(currentImg.offsetWidth / currentImg.parentElement.offsetWidth * 100);
      }
      if (action === 'smaller') {
        pct = Math.max(20, pct - 10);
      } else {
        pct = Math.min(100, pct + 10);
      }
      currentImg.style.width = pct + '%';
      currentImg.style.height = 'auto';
      // ラベル更新
      var label = imgPanel.querySelector('.img-size-label');
      if (label) label.textContent = pct + '%';
      showImgPanel(currentImg);
      return;
    }
  });

  function moveImage(el, dir) {
    if (dir === 'left' || dir === 'right') {
      moveImageLR(el, dir);
      return;
    }

    // slide-block内で移動する（スライド区切りを超えない）
    var slideBlock = el.closest('.slide-block');
    var parent = slideBlock || el.parentElement;
    var siblings = Array.from(parent.children).filter(function(c) {
      return c.classList.contains('line') ||
             c.classList.contains('line-heading') ||
             c.classList.contains('line-sub') ||
             c.classList.contains('line-empty') ||
             c.classList.contains('img-container') ||
             c.classList.contains('pptx-table') ||
             c.classList.contains('draw-area');
    });
    var idx = siblings.indexOf(el);
    if (idx === -1) return;

    if (dir === 'up' && idx > 0) {
      parent.insertBefore(el, siblings[idx - 1]);
      flash(el, 'translateY(-4px)');
    } else if (dir === 'down' && idx < siblings.length - 1) {
      var next = siblings[idx + 1];
      if (next.nextSibling) {
        parent.insertBefore(el, next.nextSibling);
      } else {
        parent.appendChild(el);
      }
      flash(el, 'translateY(4px)');
    }
    showImgPanel(el);
  }

  function moveImageLR(el, dir) {
    // 現在のカラムを特定
    var currentCol = el.closest('.col');
    if (!currentCol) return;
    var twoCol = currentCol.closest('.two-col');
    if (!twoCol) return;
    var cols = Array.from(twoCol.querySelectorAll(':scope > .col'));
    var colIdx = cols.indexOf(currentCol);

    var targetCol = null;
    if (dir === 'left' && colIdx > 0) {
      targetCol = cols[colIdx - 1];
    } else if (dir === 'right' && colIdx < cols.length - 1) {
      targetCol = cols[colIdx + 1];
    }
    if (!targetCol) return;

    // 画像をslide-blockから外してターゲットカラムの末尾に追加
    // ターゲットカラム内の最後のslide-blockを探す
    var targetBlocks = targetCol.querySelectorAll('.slide-block');
    if (targetBlocks.length > 0) {
      // 最後のslide-blockの末尾に追加
      targetBlocks[targetBlocks.length - 1].appendChild(el);
    } else {
      targetCol.appendChild(el);
    }
    flash(el, dir === 'left' ? 'translateX(-8px)' : 'translateX(8px)');
    showImgPanel(el);
  }

  function flash(el, transform) {
    el.style.transition = 'transform 0.15s';
    el.style.transform = transform;
    setTimeout(function() { el.style.transform = ''; el.style.transition = ''; }, 150);
  }
})();

document.addEventListener('mouseover', function(e) {
  var target = e.target.closest('.line, .line-heading, .line-sub, .line-empty');
  if (target && !e.target.closest('#lineActionPanel') && !e.target.closest('.toolbar')) {
    showPanel(target);
  }
});
document.addEventListener('mouseout', function(e) {
  var target = e.target.closest('.line, .line-heading, .line-sub, .line-empty');
  if (!target) return;
  if (!e.relatedTarget || !e.relatedTarget.closest) { scheduleHide(); return; }
  if (!e.relatedTarget.closest('#lineActionPanel') && e.relatedTarget !== target) {
    scheduleHide();
  }
});
document.getElementById('lineActionPanel').addEventListener('mouseenter', function() {
  clearTimeout(hideTimeout);
});
document.getElementById('lineActionPanel').addEventListener('mouseleave', function() {
  scheduleHide();
});

// --- 穴埋め番号付与 ---
// 丸数字 ①-⑳ / ㉑-㉟、それ以降は (36) のようにカッコ付き数字
function _blankNumLabel(n) {
  // ① = U+2460, ⑳ = U+2473 (1..20)
  if (n >= 1 && n <= 20) return String.fromCharCode(0x2460 + n - 1);
  // ㉑ = U+3251, ㉟ = U+325F (21..35)
  if (n >= 21 && n <= 35) return String.fromCharCode(0x3251 + n - 21);
  // ㊱ = U+32B1, ㊿ = U+32BF (36..50)
  if (n >= 36 && n <= 50) return String.fromCharCode(0x32B1 + n - 36);
  return '(' + n + ')';
}

function renumberBlanks() {
  // 既存の番号sup要素を全部削除
  document.querySelectorAll('.blank-num').forEach(function(el) { el.remove(); });
  // 番号が有効でなければ付け直さない
  if (!document.body.classList.contains('show-blank-nums')) return;
  // 非表示スライド内の穴は採番から除外（印刷・保存時に消えるので通し番号がズレる）
  var blanks = document.querySelectorAll(
    '.pages-wrapper .slide-block:not(.slide-hidden) .blank, ' +
    '.pages-wrapper > :not(.slide-block):not(.slide-hidden) .blank'
  );
  blanks.forEach(function(b, i) {
    // 既に .blank-num を含んでいたらスキップ（上の削除で消えているはずだが保険）
    if (b.querySelector('.blank-num')) return;
    var sup = document.createElement('sup');
    sup.className = 'blank-num';
    sup.contentEditable = 'false';
    sup.textContent = _blankNumLabel(i + 1);
    b.appendChild(sup);
  });
}

function toggleBlankNumbers() {
  var btn = document.getElementById('blankNumBtn');
  document.body.classList.toggle('show-blank-nums');
  btn.classList.toggle('active', document.body.classList.contains('show-blank-nums'));
  renumberBlanks();
}

// --- スライド非表示トグル（非破壊的に無効化） ---
function toggleSlideHidden(btn) {
  var slide = btn.closest('.slide-block');
  if (!slide) return;
  var now = slide.classList.toggle('slide-hidden');
  btn.classList.toggle('active', now);
  btn.title = now ? '再表示する' : 'このスライドを非表示（保存・印刷時に除去）';
  if (typeof redistributePages === 'function') {
    redistributePages();
  }
  renumberBlanks();
}

// --- 編集結果をHTMLとして保存 ---
function downloadCurrentHtml() {
  // 1. ドキュメントをクローンして非破壊的に編集
  var cloned = document.documentElement.cloneNode(true);
  // 2. 編集用UIを取り除く（ツールバー・浮動パネル・並べ替えパネル）
  var kill = ['.toolbar', '#lineActionPanel', '.reorder-panel',
              '.slide-ui', '.slide-actions', '.img-ctrl', '.img-handle',
              '.print-marker-btn',
              '.slide-header', '.drag-handle',     // 編集時のみの操作UI
              '.slide-hidden',                      // 非表示指定されたスライドは除去
              '#pageCountIndicator'];
  kill.forEach(function(sel) {
    cloned.querySelectorAll(sel).forEach(function(el) { el.remove(); });
  });
  // 3. 編集モード系クラスを body から除去（保存後の再読み込みで素の状態に）
  var body = cloned.querySelector('body');
  if (body) {
    ['edit-mode', 'side-by-side', 'show-page-guides',
     'slide-ui-on', 'hide-lines', 'show-blank-nums', 'dirty',
     'mode-edit', 'mode-preview', 'mode-print'].forEach(function(c) {
      body.classList.remove(c);
    });
    // 動的に付与された番号supは保存対象外（保存後に自動再採番してほしい）
    cloned.querySelectorAll('.blank-num').forEach(function(el) { el.remove(); });
  }
  // 4. HTML シリアライズ＆ダウンロード
  var html = '<!DOCTYPE html>\n' + cloned.outerHTML;
  var blob = new Blob([html], {type: 'text/html;charset=utf-8'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  var title = (document.title || 'edited').replace(/[\\/:*?"<>|]/g, '_');
  a.href = url;
  a.download = title + '_編集済み.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  markClean();  // 保存成功で dirty 解除
}

// =====================================
// 表示モード切替（編集 / プレビュー / 印刷）
// =====================================
function setViewMode(mode) {
  var body = document.body;
  body.classList.remove('mode-edit', 'mode-preview', 'mode-print');
  body.classList.add('mode-' + mode);
  document.querySelectorAll('.mode-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
  // 印刷モードではページ境界を自動ON、プレビューではOFFに
  var pgBtn = document.getElementById('pageGuideBtn');
  if (mode === 'print') {
    if (!body.classList.contains('show-page-guides')) {
      body.classList.add('show-page-guides');
      if (pgBtn) pgBtn.classList.add('active');
    }
  } else if (mode === 'preview') {
    if (body.classList.contains('show-page-guides')) {
      body.classList.remove('show-page-guides');
      if (pgBtn) pgBtn.classList.remove('active');
    }
  }
  if (typeof redistributePages === 'function') {
    setTimeout(redistributePages, 50);
  }
}

// =====================================
// 未保存インジケータ
// =====================================
var _isDirty = false;
function markDirty() {
  if (_isDirty) return;
  _isDirty = true;
  document.body.classList.add('dirty');
  if (!/^\*\s/.test(document.title)) {
    document.title = '* ' + document.title;
  }
}
function markClean() {
  _isDirty = false;
  document.body.classList.remove('dirty');
  document.title = document.title.replace(/^\*\s+/, '');
}

// 編集・書式変更を dirty 検知
document.addEventListener('input', function(e) {
  if (e.target && e.target.closest && e.target.closest('.pages-wrapper')) {
    markDirty();
  }
});
document.addEventListener('click', function(e) {
  // 編集系ボタン(書式系/挿入系/レイアウト系)を押したら dirty
  if (e.target && e.target.closest) {
    var btn = e.target.closest('button');
    if (!btn) return;
    var group = btn.closest('.toolbar-group');
    if (group && (group.dataset.group === 'text' || group.dataset.group === 'layout')) {
      markDirty();
    }
    // スライドヘッダの操作(削除/非表示/新ページ)も dirty
    if (btn.closest('.slide-header')) markDirty();
  }
});
window.addEventListener('beforeunload', function(e) {
  if (_isDirty) {
    e.preventDefault();
    e.returnValue = '未保存の変更があります。本当に閉じますか？';
    return e.returnValue;
  }
});

// =====================================
// キーボードショートカット
// =====================================
document.addEventListener('keydown', function(e) {
  var ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key === 's' && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    downloadCurrentHtml();
  } else if (ctrl && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
    e.preventDefault();
    toggleBlankNumbers();
  }
});
