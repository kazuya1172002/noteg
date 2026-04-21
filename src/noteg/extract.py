"""PPTX / IR からキーワード候補を抽出する.

シグナルの強さ:
- strong: PPTX 内で □ (rect+answer label) により穴埋め指定された語
- bold / underline / 赤文字: 強調されている Run のテキスト
- その他: テキスト中の名詞候補 (簡易な抽出)

文末感の強いもの (句読点・文末助詞) は除外する。
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

from .ir import Document, TextBlock
from .parse import parse_pptx


_SENTENCE_TAIL_RE = re.compile(r"[。、．，\?？！!]|です$|ます$|ある$|する$|なる$|いる$")


def _looks_like_sentence(text: str) -> bool:
    if len(text) > 20:
        return True
    if _SENTENCE_TAIL_RE.search(text):
        return True
    return False


@dataclass
class KeywordCandidate:
    word: str
    sources: list[str] = field(default_factory=list)  # 'rect' | 'bold' | 'underline' | 'color'
    count: int = 0

    @property
    def is_strong(self) -> bool:
        return "rect" in self.sources or "bold" in self.sources or "underline" in self.sources or "color" in self.sources


def extract_from_document(doc: Document) -> list[KeywordCandidate]:
    cands: dict[str, KeywordCandidate] = {}

    def bump(word: str, source: str):
        w = word.strip()
        if not w:
            return
        c = cands.setdefault(w, KeywordCandidate(word=w))
        c.count += 1
        if source not in c.sources:
            c.sources.append(source)

    # Document.keywords は rect 由来 (parse.py が積んでいる)
    for kw in doc.keywords:
        bump(kw, "rect")

    # Run 単位で強調語を拾う
    for slide in doc.slides:
        for col in slide.columns:
            for blk in col.blocks:
                if not isinstance(blk, TextBlock):
                    continue
                for run in blk.runs:
                    if not run.text.strip():
                        continue
                    if run.style.bold:
                        if not _looks_like_sentence(run.text):
                            bump(run.text, "bold")
                    if run.style.underline:
                        if not _looks_like_sentence(run.text):
                            bump(run.text, "underline")
                    if run.style.color and run.style.color.upper() in {"#FF0000", "#C00000", "#E60012"}:
                        if not _looks_like_sentence(run.text):
                            bump(run.text, "color")

    # 文末フレーズは strong でなければ除外
    result = []
    for c in cands.values():
        if not c.is_strong and _looks_like_sentence(c.word):
            continue
        result.append(c)
    result.sort(key=lambda c: (-c.count, -len(c.word), c.word))
    return result


def extract_from_pptx(pptx_path: str | Path) -> list[KeywordCandidate]:
    doc = parse_pptx(pptx_path)
    return extract_from_document(doc)
