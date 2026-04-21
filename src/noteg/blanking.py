"""穴埋め処理.

IR の Run (原文) に対して keywords + blank_rate を適用し、
「穴埋め済みの Run 列」を返す。IR 自体は書き換えない。
"""

from __future__ import annotations

import random
from dataclasses import dataclass

from .ir import Document, TextBlock, TextRun, RunStyle


def is_cjk_ideograph(ch: str) -> bool:
    cp = ord(ch)
    return (
        0x4E00 <= cp <= 0x9FFF
        or 0x3400 <= cp <= 0x4DBF
        or 0xF900 <= cp <= 0xFAFF
        or 0x20000 <= cp <= 0x2A6DF
    )


def char_to_blank(ch: str) -> str:
    if is_cjk_ideograph(ch):
        return "\u25a1"  # □
    if "\u3040" <= ch <= "\u309F" or "\u30A0" <= ch <= "\u30FF":
        return "\uff3f"  # ＿
    if ch.isdigit() or "\uFF10" <= ch <= "\uFF19":
        return "\uff3f"
    if ch.isascii() and ch.isalpha():
        return "\uff3f"
    return ch


def blank_word(word: str) -> str:
    return "".join(char_to_blank(c) for c in word)


@dataclass
class BlankingConfig:
    keywords: list[str]
    blank_rate: float = 1.0
    seed: int = 0
    answer_style: str = "red"  # "red" | "underline" | "small"
    answer_mode: bool = False  # True で解答キー (原文を .answer で表示)


def _split_runs_by_keywords(run: TextRun, picked: set[str]) -> list[tuple[TextRun, bool]]:
    """単一 Run を keyword 一致位置で分割し、(run, is_match) の列を返す."""
    text = run.text
    if not text or not picked:
        return [(run, False)]
    kws_sorted = sorted(picked, key=len, reverse=True)
    segments: list[tuple[str, bool]] = []
    i = 0
    while i < len(text):
        matched = None
        for kw in kws_sorted:
            if kw and text.startswith(kw, i):
                matched = kw
                break
        if matched:
            segments.append((matched, True))
            i += len(matched)
        else:
            next_idx = len(text)
            for kw in kws_sorted:
                if not kw:
                    continue
                idx = text.find(kw, i + 1)
                if idx != -1 and idx < next_idx:
                    next_idx = idx
            segments.append((text[i:next_idx], False))
            i = next_idx
    out: list[tuple[TextRun, bool]] = []
    for seg_text, is_match in segments:
        if not seg_text:
            continue
        out.append((TextRun(text=seg_text, style=run.style), is_match))
    return out


def apply_blanking_to_run(
    run: TextRun,
    picked: set[str],
    *,
    blank_rate: float,
    answer_style: str,
    answer_mode: bool,
    rng: random.Random,
) -> list[TextRun]:
    out: list[TextRun] = []
    for seg_run, is_match in _split_runs_by_keywords(run, picked):
        if not is_match:
            out.append(seg_run)
            continue
        original = seg_run.text
        if answer_mode:
            new_style = seg_run.style.model_copy(update={"is_answer": True, "answer": original})
            out.append(TextRun(text=original, style=new_style))
            continue
        # 生徒用: blank_rate の確率で穴埋め、(1 - rate) で原文復元
        if rng.random() < blank_rate:
            if answer_style == "underline":
                new_style = seg_run.style.model_copy(update={"underline": True, "is_blank": True, "answer": original})
                out.append(TextRun(text=original, style=new_style))
            else:
                new_style = seg_run.style.model_copy(update={"is_blank": True, "answer": original})
                out.append(TextRun(text=blank_word(original), style=new_style))
        else:
            out.append(seg_run)
    return out


def apply_blanking(doc: Document, config: BlankingConfig | None = None) -> Document:
    """Document を複製し、keywords に基づいて Run を穴埋めする."""
    if config is None:
        config = BlankingConfig(
            keywords=list(doc.keywords),
            blank_rate=doc.meta.blank_rate,
            answer_style=doc.meta.answer_style,
        )
    picked = set(k for k in config.keywords if k)
    rng = random.Random(config.seed)

    new_doc = doc.model_copy(deep=True)
    for slide in new_doc.slides:
        for col in slide.columns:
            for blk in col.blocks:
                if isinstance(blk, TextBlock):
                    new_runs: list[TextRun] = []
                    for r in blk.runs:
                        new_runs.extend(apply_blanking_to_run(
                            r, picked,
                            blank_rate=config.blank_rate,
                            answer_style=config.answer_style,
                            answer_mode=config.answer_mode,
                            rng=rng,
                        ))
                    blk.runs = new_runs
    return new_doc
