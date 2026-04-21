---
name: regen-sample
description: examples/out/ のサンプル (density.pptx 系) を再生成して動作確認する
---

# regen-sample

コードを触った後、サンプル出力が壊れていないかの素早い確認用。

## 手順

1. リポジトリ直下に `density.pptx` (または任意のテスト用 pptx) があることを確認。無ければ既存 `examples/out/density.json` を使って build だけ回す。

2. 全難易度 + 解答キーを出す:

```bash
python -m noteg.cli parse density.pptx -o examples/out/density.json --image-dir examples/out/images/density
python -m noteg.cli build examples/out/density.json \
  -o examples/out/density.html \
  --all-difficulties --answer-key
```

3. 生成物を確認:

```
examples/out/
├── density_基礎.html / density_基礎_解答.html
├── density_標準.html / density_標準_解答.html
└── density_応用.html / density_応用_解答.html
```

`density_応用_解答.html` を目視して、赤字 (解答語) が原文どおりか見る。

## 回帰チェックのポイント

- **全難易度ファイルが揃っているか** (`--all-difficulties` は 3 回回すだけなので、1 個欠けたら build 側のエラー)
- **解答 HTML の穴と、非解答 HTML の穴位置が一致するか** (同じ seed を使っているので一致するはず。ずれたら `BlankingConfig.seed` の伝播が壊れた疑い)
- **画像がインラインで埋め込まれているか** (既定は inline。`--external-images` を明示しない限り `_files/` は作られないはず)

## PDF も回したい場合

```bash
pip install -e ".[pdf]"
python -m playwright install chromium
python -m noteg.cli build examples/out/density.json --pdf -o examples/out/density.html
```
