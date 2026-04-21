"""PPTX → IR (Document) 変換.

方針:
- Run は原文テキストのみ保持する。穴埋めはレンダ時に適用する。
- PPTX 内の「正方形/長方形 + 答えラベル」構造は、検出した答え語を
  Document.keywords に積む形で IR に保存する (レイアウト情報は捨てる)。
- カラム判定はスライド中央を境にした単純な左右分割。
"""

from __future__ import annotations

import os
from pathlib import Path

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

from .ir import (
    Column,
    Document,
    ImageBlock,
    Meta,
    Slide,
    TableBlock,
    TableCell,
    TextBlock,
    TextRun,
    RunStyle,
)

EMU_PER_PT = 914400 / 72
EMU_PER_MM = 914400 / 25.4


def _is_rectangle_shape(shape) -> bool:
    try:
        name = shape.name or ""
    except AttributeError:
        name = ""
    if "\u6b63\u65b9\u5f62" in name or "\u9577\u65b9\u5f62" in name:
        return True
    if shape.shape_type == MSO_SHAPE_TYPE.AUTO_SHAPE:
        try:
            if "RECTANGLE" in str(shape.auto_shape_type):
                return True
        except (AttributeError, ValueError):
            pass
    return False


def _classify_shapes(slide):
    rects, texts, images, tables = [], [], [], []
    for shape in slide.shapes:
        if shape.has_table:
            tables.append(shape)
        elif _is_rectangle_shape(shape):
            rects.append(shape)
        elif shape.has_text_frame and shape.text.strip():
            texts.append(shape)
        elif shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
            images.append(shape)
        elif shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            try:
                for sub in shape.shapes:
                    if getattr(sub, "has_table", False):
                        tables.append(sub)
                    elif sub.shape_type == MSO_SHAPE_TYPE.PICTURE:
                        images.append(sub)
            except (AttributeError, TypeError):
                pass
    return rects, texts, images, tables


def _find_answer_labels(rects, texts):
    """rect の内側にある小さい text を「答えラベル」として拾う."""
    answer_labels: dict[int, object] = {}
    label_ids: set[int] = set()
    for rect in rects:
        r_left, r_top = rect.left, rect.top
        r_right, r_bottom = r_left + rect.width, r_top + rect.height
        candidates = []
        for t in texts:
            cx = t.left + t.width / 2
            cy = t.top + t.height / 2
            if not (r_left <= cx <= r_right and r_top <= cy <= r_bottom):
                continue
            width_ratio = t.width / rect.width if rect.width > 0 else 999
            if width_ratio <= 2.0:
                candidates.append((t, abs(1 - width_ratio)))
        if candidates:
            candidates.sort(key=lambda x: x[1])
            best = candidates[0][0]
            answer_labels[id(rect)] = best
            label_ids.add(id(best))
    return answer_labels, label_ids


def _run_style(run) -> RunStyle:
    font = run.font
    try:
        color = None
        if font.color and font.color.rgb:
            color = f"#{str(font.color.rgb)}"
    except (AttributeError, ValueError, TypeError):
        color = None
    size = None
    if font.size is not None:
        size = font.size / EMU_PER_PT
    return RunStyle(
        bold=bool(font.bold),
        italic=bool(font.italic),
        underline=bool(font.underline),
        color=color,
        font_size_pt=size,
        font_family=font.name,
    )


def _paragraph_to_runs(paragraph) -> list[TextRun]:
    runs: list[TextRun] = []
    for r in paragraph.runs:
        if r.text == "":
            continue
        runs.append(TextRun(text=r.text, style=_run_style(r)))
    return runs


def _shape_to_text_blocks(shape, top_pct: float | None = None) -> list[TextBlock]:
    blocks: list[TextBlock] = []
    if not shape.has_text_frame:
        return blocks
    for para in shape.text_frame.paragraphs:
        runs = _paragraph_to_runs(para)
        if not runs:
            continue
        align = "left"
        try:
            a = para.alignment
            if a is not None:
                align = {1: "center", 2: "right", 3: "justify"}.get(int(a), "left")
        except (AttributeError, ValueError, TypeError):
            pass
        sizes = [r.style.font_size_pt for r in runs if r.style.font_size_pt]
        avg = round(sum(sizes) / len(sizes), 1) if sizes else None
        blocks.append(
            TextBlock(
                runs=runs,
                level=max(0, para.level or 0),
                align=align,
                avg_font_size=avg,
                top_pct=top_pct,
            )
        )
    return blocks


def _table_to_block(shape) -> TableBlock | None:
    try:
        tbl = shape.table
    except AttributeError:
        return None
    rows: list[list[TableCell]] = []
    for row in tbl.rows:
        cell_row: list[TableCell] = []
        for cell in row.cells:
            runs: list[TextRun] = []
            for para in cell.text_frame.paragraphs:
                runs.extend(_paragraph_to_runs(para))
            if not runs and cell.text.strip():
                runs = [TextRun(text=cell.text.strip())]
            cell_row.append(TableCell(runs=runs))
        rows.append(cell_row)
    return TableBlock(rows=rows)


def _image_to_block(shape, out_dir: Path, prefix: str) -> ImageBlock | None:
    try:
        blob = shape.image.blob
        ct = shape.image.content_type
    except (AttributeError, ValueError):
        return None
    ext = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/gif": ".gif",
        "image/svg+xml": ".svg",
        "image/x-wmf": ".wmf",
        "image/x-emf": ".emf",
    }.get(ct, ".bin")
    out_dir.mkdir(parents=True, exist_ok=True)
    idx = len(list(out_dir.glob(f"{prefix}_*{ext}")))
    fname = f"{prefix}_{idx:03d}{ext}"
    fpath = out_dir / fname
    fpath.write_bytes(blob)
    width_mm = round(shape.width / EMU_PER_MM, 1) if shape.width else None
    height_mm = round(shape.height / EMU_PER_MM, 1) if shape.height else None
    return ImageBlock(src=str(fpath), width_mm=width_mm, height_mm=height_mm)


def _column_of(shape, slide_width: int) -> str:
    cx = shape.left + shape.width / 2
    return "left" if cx < slide_width / 2 else "right"


def _classify_block(blk: TextBlock, slide_max_fs: float | None) -> str:
    fs = blk.avg_font_size
    tp = blk.top_pct
    text_len = sum(len(r.text) for r in blk.runs)
    if (fs and slide_max_fs and fs >= slide_max_fs
            and tp is not None and tp < 15 and text_len <= 20):
        return "heading"
    if fs and slide_max_fs and slide_max_fs > 0:
        if fs / slide_max_fs < 0.75:
            return "sub"
    return "body"


def parse_slide(slide, slide_num: int, slide_width: int, slide_height: int, image_dir: Path, image_prefix: str) -> tuple[Slide, list[str]]:
    rects, texts, images, tables = _classify_shapes(slide)
    answer_labels, label_ids = _find_answer_labels(rects, texts)

    # □指定された答え語を回収 (keywords へ)
    detected_keywords: list[str] = []
    for rect_id, ans_shape in answer_labels.items():
        txt = ans_shape.text.strip()
        if txt:
            detected_keywords.append(txt)

    # 本文 (ラベルではない text shape) を IR ブロックへ
    main_texts = [t for t in texts if id(t) not in label_ids]

    placed: list[tuple[str, int, int, object]] = []  # (kind_tag, top, left, payload)

    title = ""
    for t in main_texts:
        top_pct = round(t.top / slide_height * 100, 1) if slide_height else None
        blocks = _shape_to_text_blocks(t, top_pct=top_pct)
        if not blocks:
            continue
        col = _column_of(t, slide_width)
        # タイトル推定: placeholder title or 最上段のテキスト
        is_title = False
        try:
            if t.is_placeholder and t.placeholder_format is not None:
                if t.placeholder_format.idx == 0:
                    is_title = True
        except (AttributeError, ValueError):
            pass
        if is_title and not title:
            title = "".join(r.text for b in blocks for r in b.runs).strip()
            for b in blocks:
                b.is_title = True
        for b in blocks:
            placed.append(("text", t.top, t.left, (col, b)))

    for img_shape in images:
        blk = _image_to_block(img_shape, image_dir, image_prefix)
        if blk is None:
            continue
        col = _column_of(img_shape, slide_width)
        placed.append(("image", img_shape.top, img_shape.left, (col, blk)))

    for tbl_shape in tables:
        blk = _table_to_block(tbl_shape)
        if blk is None:
            continue
        col = _column_of(tbl_shape, slide_width)
        placed.append(("table", tbl_shape.top, tbl_shape.left, (col, blk)))

    # 座標で並べ替えて左右カラムに振り分け
    placed.sort(key=lambda x: (x[1], x[2]))
    left_col = Column(side="left", blocks=[])
    right_col = Column(side="right", blocks=[])
    for _, _, _, (col, blk) in placed:
        (left_col if col == "left" else right_col).blocks.append(blk)

    columns: list[Column] = []
    if left_col.blocks:
        columns.append(left_col)
    if right_col.blocks:
        columns.append(right_col)
    if not columns:
        columns = [Column(side="full", blocks=[])]

    # テキスト分類: スライド内の最大 avg_font_size を閾値にする
    all_text_blocks = [b for c in columns for b in c.blocks if isinstance(b, TextBlock)]
    fs_values = [b.avg_font_size for b in all_text_blocks if b.avg_font_size]
    slide_max_fs = max(fs_values) if fs_values else None
    for b in all_text_blocks:
        b.cls = _classify_block(b, slide_max_fs)

    slide_ir = Slide(
        index=slide_num - 1,
        title=title,
        columns=columns,
        source_slide_num=slide_num,
    )
    return slide_ir, detected_keywords


def parse_pptx(pptx_path: str | os.PathLike, image_dir: str | os.PathLike | None = None) -> Document:
    """PPTX を Document (IR) に変換する."""
    pptx_path = Path(pptx_path)
    if image_dir is None:
        image_dir = pptx_path.parent / "assets" / pptx_path.stem
    image_dir = Path(image_dir)
    image_prefix = pptx_path.stem

    prs = Presentation(str(pptx_path))
    slide_width = prs.slide_width
    slide_height = prs.slide_height

    slides: list[Slide] = []
    keywords: list[str] = []
    for i, slide in enumerate(prs.slides, start=1):
        slide_ir, kws = parse_slide(slide, i, slide_width, slide_height, image_dir, image_prefix)
        slide_ir.source_file = pptx_path.name
        slides.append(slide_ir)
        for k in kws:
            if k not in keywords:
                keywords.append(k)

    meta = Meta(
        title=pptx_path.stem,
        source_pptx=str(pptx_path),
    )
    return Document(meta=meta, slides=slides, keywords=keywords)
