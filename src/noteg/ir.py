"""中間表現 (IR) 定義.

設計方針:
- Run は原文テキストのみ保持する。穴埋めはレンダ時に keywords+blank_rate から生成する。
- Block は Literal 判別タグ (kind) を持つ union。
- 座標・サイズは mm を基本単位にする (CSS も PPTX も変換しやすいため)。
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Union

from pydantic import BaseModel, Field


IR_VERSION = "1"


class RunStyle(BaseModel):
    bold: bool = False
    italic: bool = False
    underline: bool = False
    strike: bool = False
    superscript: bool = False
    subscript: bool = False
    color: str | None = None
    font_size_pt: float | None = None
    font_family: str | None = None
    is_blank: bool = False
    is_answer: bool = False
    answer: str | None = None


class TextRun(BaseModel):
    text: str
    style: RunStyle = Field(default_factory=RunStyle)


class TextBlock(BaseModel):
    kind: Literal["text"] = "text"
    runs: list[TextRun] = Field(default_factory=list)
    level: int = 0
    align: Literal["left", "center", "right", "justify"] = "left"
    is_title: bool = False
    # 分類: heading=見出し / body=通常 / sub=補足。parse で決定、CSS クラスに反映
    cls: Literal["heading", "body", "sub"] = "body"
    # 分類判定に使った情報
    avg_font_size: float | None = None
    top_pct: float | None = None


class ImageBlock(BaseModel):
    kind: Literal["image"] = "image"
    src: str
    width_mm: float | None = None
    height_mm: float | None = None
    alt: str = ""


class TableCell(BaseModel):
    runs: list[TextRun] = Field(default_factory=list)
    col_span: int = 1
    row_span: int = 1


class TableBlock(BaseModel):
    kind: Literal["table"] = "table"
    rows: list[list[TableCell]] = Field(default_factory=list)
    has_header: bool = False


Block = Union[TextBlock, ImageBlock, TableBlock]


class Column(BaseModel):
    """スライド内の左右カラム."""

    side: Literal["left", "right", "full"] = "full"
    blocks: list[Block] = Field(default_factory=list)


class Slide(BaseModel):
    index: int
    title: str = ""
    columns: list[Column] = Field(default_factory=list)
    source_slide_num: int | None = None
    source_file: str | None = None
    hidden: bool = False


PresetName = Literal["b5-2col", "a4-2col", "b5-1col", "a4-landscape"]


class Meta(BaseModel):
    title: str = ""
    preset: PresetName = "b5-2col"
    answer_style: Literal["blank", "underline", "red", "small"] = "red"
    blank_rate: float = 0.6
    memo_lines: int = 5
    left_slides: list[int] | None = None  # 1-based スライド番号の手動配置
    right_slides: list[int] | None = None
    source_pptx: str | None = None
    created_at: datetime = Field(default_factory=datetime.now)


class Document(BaseModel):
    version: str = IR_VERSION
    meta: Meta = Field(default_factory=Meta)
    slides: list[Slide] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
