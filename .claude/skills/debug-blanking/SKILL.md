---
name: debug-blanking
description: 穴埋めが想定通りに出ない (穴にならない / 余計に穴になる / 位置がずれる) 時の診断チェックリスト
---

# debug-blanking

穴埋め結果が期待と違う時はこの順で切り分ける。

## 1. IR (document.json) を確認

```bash
noteg parse <input>.pptx -o /tmp/doc.json
```

- `slides[].columns[].blocks[].runs[].text` に**原文がそのまま**入っているか
- `keywords` 配列に期待語が入っているか (parse が PPTX 内の「正方形/長方形 + 答えラベル」から自動検出したもの)

原文が欠けていれば `parse.py` の分類 (`_classify_shapes`)、keyword が欠けていれば「正方形/長方形」判定 (`_is_rectangle_shape`) を疑う。

## 2. keywords の混入経路を確認

`doc.keywords` と `--keywords` の keywords.json は `cli.py` の `all_keywords` でマージされる。**両方確認**する:

```bash
noteg extract <input>.pptx -o /tmp/kw.json
cat /tmp/kw.json
```

`--strong-only` を付けると強調シグナルのある語だけになる。意図せず弱い語が入っているなら `--strong-only` で切る。

## 3. seed と blank_rate の確認

- `--blank-rate 1.0` で**全キーワードが必ず穴になるか**を先に確認する
- 1.0 でも穴にならないなら、そもそも keyword マッチングの問題 (`blanking._split_runs_by_keywords`)
- 1.0 で穴になるが 0.5 で意図と違うなら、単にランダム分布の問題。`--seed` を変えて再現性を確保する

## 4. 文字種ごとの穴記号

`blanking.char_to_blank`:
- 漢字 → `□`
- ひらがな/カタカナ/数字/英字 → `＿`
- 記号 → そのまま

「数字が□になるはず」という誤認がよくある。仕様上 `＿` が正しい。変えたい場合はここ 1 箇所を修正する。

## 5. HTML 側で確認

解答キーを出して原文と並べる:

```bash
noteg build /tmp/doc.json --answer-key -o /tmp/out.html
```

`_解答.html` を開き、赤字位置と穴位置がずれていないか目視。ずれていれば `apply_blanking` 内の Run 分割ロジックが怪しい (同じテキストなのに style が違う Run が隣接しているケースなど)。

## 6. 最小再現を作る

切り分けがつかない場合は、該当スライドだけの小さな pptx を作って `parse → build` を回す。`doc.json` を直接編集してテストしてもよい (IR は pydantic なので妥当性検証が効く)。
