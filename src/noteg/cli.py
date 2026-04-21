"""noteg CLI: parse / build / extract / watch / edit-keywords."""

from __future__ import annotations

import json
import sys
import webbrowser
from pathlib import Path
from typing import Optional

import typer

from .ir import Document
from .parse import parse_pptx
from .extract import extract_from_document, extract_from_pptx
from .blanking import BlankingConfig, apply_blanking
from .build.html import write_html
from .config import load_config


app = typer.Typer(
    help="PPTX から穴埋めプリントを生成するツール (IR 中心)",
    no_args_is_help=True,
    add_completion=False,
)


def _ensure_utf8_stdio():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass


@app.command("parse")
def cmd_parse(
    pptx: Path = typer.Argument(..., exists=True, file_okay=True, dir_okay=False, help="入力 PPTX"),
    output: Path = typer.Option(None, "-o", "--output", help="出力 JSON パス (省略時 <name>.json)"),
    image_dir: Optional[Path] = typer.Option(None, "--image-dir", help="画像出力ディレクトリ"),
):
    """PPTX を IR (document.json) に変換する."""
    _ensure_utf8_stdio()
    doc = parse_pptx(pptx, image_dir=image_dir)
    out = output or pptx.with_suffix(".json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(doc.model_dump_json(indent=2), encoding="utf-8")
    typer.echo(f"[parse] {pptx.name}: {len(doc.slides)} スライド, 検出キーワード {len(doc.keywords)} → {out}")


@app.command("extract")
def cmd_extract(
    source: Path = typer.Argument(..., exists=True, help="PPTX または document.json"),
    output: Path = typer.Option(None, "-o", "--output", help="出力 keywords.json"),
    strong_only: bool = typer.Option(False, "--strong-only", help="強調シグナルのあるものだけ"),
):
    """PPTX / IR から keywords.json を作る."""
    _ensure_utf8_stdio()
    if source.suffix.lower() == ".pptx":
        cands = extract_from_pptx(source)
    else:
        doc = Document.model_validate_json(source.read_text(encoding="utf-8"))
        cands = extract_from_document(doc)

    if strong_only:
        cands = [c for c in cands if c.is_strong]

    out = output or source.with_name(source.stem + ".keywords.json")
    payload = {
        "source": str(source),
        "keywords": [
            {"word": c.word, "sources": c.sources, "count": c.count, "strong": c.is_strong}
            for c in cands
        ],
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    typer.echo(f"[extract] {len(cands)} 語 → {out}")


@app.command("build")
def cmd_build(
    doc_json: Path = typer.Argument(..., exists=True, help="document.json"),
    output: Path = typer.Option(None, "-o", "--output", help="出力パス"),
    fmt: str = typer.Option("html", "--format", "-f", help="html | pdf | pptx"),
    keywords: Optional[Path] = typer.Option(None, "--keywords", help="keywords.json (単語リスト or extract 形式)"),
    blank_rate: Optional[float] = typer.Option(None, "--blank-rate", min=0.0, max=1.0, help="1.0=全穴埋め, 0.5=半分を原文復元"),
    preset: Optional[str] = typer.Option(None, "--preset", help="b5-2col | a4-2col | b5-1col | a4-landscape"),
    answer_style: Optional[str] = typer.Option(None, "--answer-style", help="red | underline | small"),
    memo_lines: Optional[int] = typer.Option(None, "--memo-lines"),
    seed: Optional[int] = typer.Option(None, "--seed"),
    answer_key: Optional[bool] = typer.Option(None, "--answer-key", help="解答キー (原文を赤字) も同時出力"),
    all_difficulties: bool = typer.Option(False, "--all-difficulties", help="基礎(0.3)/標準(0.6)/応用(1.0) を連続出力"),
    pdf: Optional[bool] = typer.Option(None, "--pdf", help="HTML と同時に PDF も出力"),
    external_images: Optional[bool] = typer.Option(None, "--external-images/--inline-images", help="画像を外部ファイル化する (既定: インライン)"),
    left: Optional[str] = typer.Option(None, "--left", help="左列に置くスライド番号 (例: 1-3,5)"),
    right: Optional[str] = typer.Option(None, "--right", help="右列に置くスライド番号"),
    config: Optional[Path] = typer.Option(None, "--config", help="noteg_config.toml のパス"),
):
    """IR を HTML / PDF / PPTX にビルドする."""
    _ensure_utf8_stdio()
    cfg = load_config(doc_json.parent, config)

    doc = Document.model_validate_json(doc_json.read_text(encoding="utf-8"))

    # CLI > config > 既定値
    def pick(cli_val, cfg_key, default):
        if cli_val is not None:
            return cli_val
        return cfg.get(cfg_key, default)

    blank_rate = pick(blank_rate, "blank_rate", 1.0)
    preset = pick(preset, "preset", "b5-2col")
    answer_style = pick(answer_style, "answer_style", "red")
    memo_lines = pick(memo_lines, "memo_lines", 5)
    seed = pick(seed, "blank_seed", 0)
    answer_key = pick(answer_key, "answer_key", False)
    pdf_flag = pick(pdf, "pdf", False)
    external_images = pick(external_images, "external_images", False)
    left = left or cfg.get("left")
    right = right or cfg.get("right")

    # キーワードをマージ
    all_keywords = list(doc.keywords)
    if keywords is not None:
        data = json.loads(keywords.read_text(encoding="utf-8"))
        if isinstance(data, list):
            words = [str(w) for w in data]
        elif isinstance(data, dict) and "keywords" in data:
            words = [k["word"] if isinstance(k, dict) else str(k) for k in data["keywords"]]
        else:
            words = []
        for w in words:
            if w not in all_keywords:
                all_keywords.append(w)

    doc.meta.answer_style = answer_style
    doc.meta.preset = preset
    doc.meta.memo_lines = memo_lines
    doc.meta.left_slides = _parse_slide_list(left)
    doc.meta.right_slides = _parse_slide_list(right)

    if all_difficulties:
        variants = [("_基礎", 0.3), ("_標準", 0.6), ("_応用", 1.0)]
    else:
        variants = [("", blank_rate)]

    out_base = output or doc_json.with_suffix(".html")
    fmt = fmt.lower()

    for suffix, rate in variants:
        doc.meta.blank_rate = rate
        config_b = BlankingConfig(
            keywords=all_keywords,
            blank_rate=rate,
            answer_style=answer_style,
            answer_mode=False,
            seed=seed,
        )
        rendered = apply_blanking(doc, config_b)
        out = _with_suffix(out_base, suffix, fmt)
        _emit(rendered, out, fmt, inline_images=not external_images)
        if pdf_flag and fmt == "html":
            _emit(rendered, out.with_suffix(".pdf"), "pdf", inline_images=not external_images)

        if answer_key:
            ans_config = BlankingConfig(
                keywords=all_keywords,
                blank_rate=rate,
                answer_style=answer_style,
                answer_mode=True,
                seed=seed,
            )
            ans_doc = apply_blanking(doc, ans_config)
            ans_out = _with_suffix(out_base, suffix + "_解答", fmt)
            _emit(ans_doc, ans_out, fmt, inline_images=not external_images)
            if pdf_flag and fmt == "html":
                _emit(ans_doc, ans_out.with_suffix(".pdf"), "pdf", inline_images=not external_images)


@app.command("watch")
def cmd_watch(
    target: Path = typer.Argument(..., exists=True, help="監視する PPTX ファイルまたはディレクトリ"),
    output_dir: Path = typer.Option(Path("."), "-o", "--output-dir", help="出力先ディレクトリ"),
    preset: str = typer.Option("b5-2col", "--preset"),
    blank_rate: float = typer.Option(1.0, "--blank-rate"),
    answer_style: str = typer.Option("red", "--answer-style"),
    answer_key: bool = typer.Option(False, "--answer-key"),
    pdf: bool = typer.Option(False, "--pdf"),
    open_browser: bool = typer.Option(True, "--open/--no-open", help="変更検知後にブラウザで開く"),
):
    """PPTX を監視して変更時に自動で parse + build する."""
    _ensure_utf8_stdio()
    from .watch import watch_loop

    output_dir.mkdir(parents=True, exist_ok=True)

    def process(pptx_path: Path) -> None:
        doc = parse_pptx(pptx_path, image_dir=output_dir / "images" / pptx_path.stem)
        json_out = output_dir / (pptx_path.stem + ".json")
        json_out.write_text(doc.model_dump_json(indent=2), encoding="utf-8")

        doc.meta.preset = preset
        doc.meta.answer_style = answer_style
        doc.meta.blank_rate = blank_rate

        cfg = BlankingConfig(
            keywords=list(doc.keywords),
            blank_rate=blank_rate,
            answer_style=answer_style,
            answer_mode=False,
        )
        rendered = apply_blanking(doc, cfg)
        html_out = output_dir / (pptx_path.stem + ".html")
        write_html(rendered, html_out)
        typer.echo(f"[watch] → {html_out}")

        if pdf:
            _emit(rendered, html_out.with_suffix(".pdf"), "pdf")

        if answer_key:
            ans_cfg = BlankingConfig(
                keywords=list(doc.keywords),
                blank_rate=blank_rate,
                answer_style=answer_style,
                answer_mode=True,
            )
            ans = apply_blanking(doc, ans_cfg)
            ans_out = output_dir / (pptx_path.stem + "_解答.html")
            write_html(ans, ans_out)
            typer.echo(f"[watch] → {ans_out}")

        if open_browser:
            try:
                webbrowser.open("file:///" + str(html_out.resolve()).replace("\\", "/"))
            except Exception as e:
                sys.stderr.write(f"[watch] ブラウザ起動に失敗: {e}\n")

    watch_loop([target], process)


@app.command("edit-keywords")
def cmd_edit_keywords(
    input_json: Path = typer.Argument(..., exists=True, help="keywords.json"),
    output: Optional[Path] = typer.Option(None, "-o", "--output", help="出力 HTML (省略時 <name>_edit.html)"),
    open_browser: bool = typer.Option(False, "--open", help="生成後ブラウザで開く"),
):
    """keywords.json の絞り込み用 HTML エディタを生成する."""
    _ensure_utf8_stdio()
    from .edit_keywords import write_editor

    out = output or input_json.with_name(input_json.stem + "_edit.html")
    write_editor(input_json, out)
    typer.echo(f"[edit-keywords] → {out}")
    if open_browser:
        webbrowser.open("file:///" + str(out.resolve()).replace("\\", "/"))


def _with_suffix(base: Path, suffix: str, fmt: str) -> Path:
    ext = {"html": ".html", "pdf": ".pdf", "pptx": ".pptx"}.get(fmt, ".html")
    return base.with_name(base.stem + suffix).with_suffix(ext)


def _emit(doc: "Document", out: Path, fmt: str, *, inline_images: bool = True):
    if fmt == "html":
        write_html(doc, out, inline_images=inline_images)
        typer.echo(f"[build html] → {out}")
    elif fmt == "pdf":
        try:
            from .build.pdf import write_pdf
        except ImportError:
            typer.echo("PDF 出力には playwright が必要: pip install -e '.[pdf]'", err=True)
            raise typer.Exit(1)
        write_pdf(doc, out, inline_images=inline_images)
        typer.echo(f"[build pdf] → {out}")
    elif fmt == "pptx":
        try:
            from .build.pptx import write_pptx
        except ImportError:
            typer.echo("PPTX 出力モジュールが見つかりません", err=True)
            raise typer.Exit(1)
        write_pptx(doc, out)
        typer.echo(f"[build pptx] → {out}")
    else:
        typer.echo(f"未知のフォーマット: {fmt}", err=True)
        raise typer.Exit(2)


def _parse_slide_list(s) -> Optional[list[int]]:
    if s is None:
        return None
    if isinstance(s, list):
        return [int(x) for x in s]
    s = str(s)
    if not s:
        return None
    result: list[int] = []
    for part in s.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            result.extend(range(int(a), int(b) + 1))
        else:
            result.append(int(part))
    return result


if __name__ == "__main__":
    app()
