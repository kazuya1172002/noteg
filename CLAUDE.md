# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## プロジェクト概要

`noteg` は PPTX から穴埋めプリント (HTML/PDF/PPTX) を生成する CLI ツール。Python 3.11+、`typer` CLI、`pydantic` IR、`Jinja2` テンプレート、PDF は `playwright` (Chromium)。

## セットアップ / 実行

```bash
pip install -e .                      # 最小構成
pip install -e ".[pdf]"               # PDF 出力用
python -m playwright install chromium # 初回のみ
pip install -e ".[watch]"             # 監視モード
pip install -e ".[dev]"               # pytest
```

CLI は `noteg` (=`noteg.cli:app`) または `python -m noteg.cli`。Windows 向けに `生成.bat` / `監視.bat` / `語句抽出.bat` / `語句編集.bat` がリポジトリ直下にあり、`chcp 65001` + `cd /d "%~dp0"` で UTF-8 とカレント固定している。挙動を変えるときはこの 4 本の `.bat` 側も合わせて更新する。

## テスト

`tests/` は空。追加する場合は `pip install -e ".[dev]"` 後 `pytest`、単体実行は `pytest tests/test_x.py::test_y`。

## 重要な設計 (複数ファイルを跨ぐ big picture)

### IR 中心のパイプライン

```
pptx ─► parse.py ─► Document (IR) ─┬─► build/html.py
                                   ├─► build/pdf.py   (HTML→Chromium 印刷)
                                   └─► build/pptx.py  (※未実装: cli.py は import するが存在しない)
```

- **解析は 1 回だけ**。`Document` を JSON に落とし、同じ IR から HTML/PDF/PPTX を何度でも出す。
- **穴埋めは IR を書き換えない**。`blanking.apply_blanking(doc, BlankingConfig)` が「レンダ用の新しい Document」を返す。IR 側の `TextRun.text` は常に原文。`RunStyle.is_blank` / `is_answer` / `answer` がレンダ時に立つ。
- **同じ IR から難易度違いを量産**できるのはこの設計のため。`--all-difficulties` は `blank_rate` を 0.3/0.6/1.0 で 3 回回すだけ。
- `--seed` を固定すると `random.Random(seed)` で穴位置が再現される。seed を変えれば別パターン。

### `build/pptx.py` は未実装

`cli.py:278` で `from .build.pptx import write_pptx` しているが、`src/noteg/build/` には `html.py` と `pdf.py` しかない。`--format pptx` は実行時 ImportError になる。PPTX 出力を触るときは**まずこのファイルを作る**必要がある。

### キーワード検出の 2 系統

`doc.keywords` には 2 つの由来が混ざる:

1. **`parse.py` が PPTX 解析時に自動検出した語** (「正方形/長方形 + 答えラベル」構造から抽出。検出語はレイアウト情報を捨てて `Document.keywords` に push される)
2. **`extract` コマンドの出力 `keywords.json` を `build --keywords` で渡した語** (CLI 側でマージされる)

`build` は両方を合算して `BlankingConfig.keywords` に渡す。新しいキーワードソースを足すときはこのマージ点 (`cli.py` の `all_keywords` あたり) に合流させる。

### 設定の優先順位

`build` コマンドは **CLI フラグ > `noteg_config.toml` > デフォルト** の順。これは `cli.py` の `pick()` ヘルパーで徹底されている。新フラグを追加するときは (a) `typer.Option(None, ...)` で未指定を区別できるようにし、(b) `pick()` に通す。

### ブロック分類 (heading/body/sub)

`TextBlock.cls` は `parse.py` が `avg_font_size` と `top_pct` (スライド内 Y 位置) から決める。CSS クラスに直結し、HTML の見出しスタイル・印刷時の改ページ判定に使われる。分類ロジックを触るなら `templates/style.css` 側の `.heading`/`.sub` も要確認。

### 穴埋め文字の使い分け (`blanking.char_to_blank`)

- CJK 漢字 → `□` (U+25A1)
- ひらがな/カタカナ/数字/英字 → `＿` (U+FF3F)
- それ以外 → そのまま

「種別で見た目を変える」要件はここ 1 箇所に集約。

### HTML のブラウザ編集機能

生成 HTML はスタンドアロン。`templates/script.js` が編集モード・Ctrl+S 保存・並べ替え等をクライアント側で実装しており、サーバーは不要。**IR 側には保存されない**点に注意 (編集結果は HTML ファイルにだけ残る)。

### 画像の扱い

`--inline-images` (既定) は base64 で HTML に埋め込み、`--external-images` は `<出力>_files/` に分離。`parse` の `--image-dir` が抽出先、`build` の `inline/external` が最終埋め込み方式。両者は独立しているので、inline 出力でも parse 段階の画像ファイルは残る。

## Windows 特有の注意

- `cli.py:_ensure_utf8_stdio` が stdout/stderr を UTF-8 に再設定している。CLI に print を足す時、ここを通った後なら日本語 OK。
- `.bat` は `%~dp0` 基準なのでどこから起動しても動く。新しい bat を足すなら同じ先頭 2 行 (`chcp 65001` + `cd /d "%~dp0"`) を入れる。
