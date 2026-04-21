# noteg

PPTX から穴埋めプリントを生成するツール (IR 中心の再設計版)。

## コンセプト

```
pptx ─► parse ─► document.json (IR) ─┬─► html
                                     ├─► pdf
                                     └─► pptx (穴埋め版)
```

- 解析は 1 回。中間表現 (IR) を介することで同じ JSON から HTML / PDF / PPTX を出力できる。
- 穴埋めは「IR に原文を保持し、レンダ時に keywords + blank_rate を適用して差し替える」方式。同じ IR から難易度別を何度でも出せる。
- 生成 HTML はブラウザ上で編集 (行追加/削除・罫線 ON/OFF・並べ替え・印刷範囲指定) → Ctrl+S で保存、も可能。

## インストール

```bash
pip install -e .
# PDF 出力が要る場合
pip install -e ".[pdf]"
python -m playwright install chromium
# 自動再生成 (watch)
pip install -e ".[watch]"
```

## クイックスタート (Windows)

リポジトリルートにある `.bat` をダブルクリック、または pptx ファイルを .bat にドロップ:

| バッチ | 動作 |
|---|---|
| `生成.bat` | `*.pptx` を parse → build → `examples/out/` に HTML と解答 HTML |
| `監視.bat` | 変更検知で自動再生成 (ブラウザで開く) |
| `語句抽出.bat` | `*.pptx` → `keywords.json` |
| `語句編集.bat` | keywords.json を絞り込む HTML エディタを開く |

## コマンドラインから

```bash
# 1. PPTX → IR
noteg parse input.pptx -o doc.json

# 2. 語句候補の抽出
noteg extract input.pptx -o keywords.json

# 3. 絞り込み UI (オプション)
noteg edit-keywords keywords.json --open

# 4. IR → HTML
noteg build doc.json --keywords keywords.json --blank-rate 0.6 -o out.html

# 5. PDF / PPTX
noteg build doc.json --format pdf -o out.pdf
noteg build doc.json --format pptx -o out.pptx

# 6. 監視モード
noteg watch input.pptx -o examples/out --answer-key
```

## `noteg build` の主なオプション

| フラグ | 用途 |
|---|---|
| `--blank-rate 0.6` | 0.0=穴なし / 1.0=全穴。途中値は原文と穴をランダム混在 |
| `--preset b5-2col` | `b5-2col` / `a4-2col` / `b5-1col` / `a4-landscape` |
| `--answer-style red` | `red` / `underline` / `small` |
| `--answer-key` | 解答キー (原文を赤字) も同時出力 |
| `--all-difficulties` | 基礎(0.3) / 標準(0.6) / 応用(1.0) を連続出力 |
| `--pdf` | HTML と一緒に PDF も出す |
| `--external-images` | 画像を `<出力>_files/` に分離 (既定はインライン = 単一 HTML) |
| `--left "1-3" --right "4,5"` | スライド手動配置 |
| `--memo-lines 5` | 右下メモ欄の行数 |
| `--seed 42` | 乱数シード。同じ seed なら毎回同じ箇所が穴になる |
| `--config path.toml` | 既定値を `noteg_config.toml` から読み込み |

## 設定ファイル (noteg_config.toml)

`noteg_config.toml` または `.noteg_config.toml` がカレントにあれば自動で読む。CLI フラグで上書き可能。

```toml
preset = "b5-2col"
answer_style = "red"
blank_rate = 1.0
memo_lines = 5
answer_key = false
pdf = false
# blank_seed = 42
# left = "1,2,3"
# right = "4,5,6"
```

雛形は `noteg_config.example.toml`。

## プロジェクト構成

```
src/noteg/
├── ir.py              # pydantic で定義した IR (Document/Slide/Block/Run)
├── parse.py           # pptx → IR (テキスト分類: heading/sub/body)
├── blanking.py        # keywords + blank_rate → 穴埋め適用
├── extract.py         # pptx → keywords.json
├── config.py          # noteg_config.toml の読み込み
├── watch.py           # pptx 監視 (watchdog)
├── edit_keywords.py   # keywords 絞り込み UI 生成
├── cli.py             # typer CLI (parse/build/extract/watch/edit-keywords)
├── build/
│   ├── html.py        # IR → HTML (Jinja2)
│   ├── pdf.py         # HTML → PDF (playwright)
│   └── pptx.py        # IR → PPTX
└── templates/
    ├── page.html.j2   # HTML 雛形 + ツールバー
    ├── style.css      # B5/A4 レイアウト + ツールバー UI
    └── script.js      # ブラウザ上の編集機能
```

## 穴埋めの挙動

- `blank-rate=1.0`: 候補語は全部 □ になる
- `blank-rate=0.5`: 候補語 1 箇所ごとに 50% の確率で □、残り 50% は原文のまま
- `--seed` を固定すれば再現可能。毎回違うテストを作りたいなら `--seed 0` などを変える
- 解答キーは `--answer-key` で `_解答.html` として別出力される (IR 側は同じ)

## ブラウザ上での編集

生成 HTML を開くと右上にツールバーが出る:

- **編集/プレビュー/印刷** モード切替
- 文字装飾 (B/I/U/取消線/上付/下付)、□・＿ 挿入、フォント・サイズ変更
- 罫線一括 ON/OFF、行毎の編集 (罫線削除・行追加・描画エリア・印刷開始/終了マーカー)
- スライドの並べ替え (ドラッグ or 🔀 並べ替えパネル)、個別に非表示化
- ページ境界ガイド、横並び表示、穴埋め通し番号
- Ctrl+S で編集結果をそのまま HTML として保存 (ダウンロード)
