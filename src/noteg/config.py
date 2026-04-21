"""noteg_config.toml の読み込み。CLI 既定値の上書きに使う。"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

try:
    import tomllib  # Python 3.11+
except ImportError:  # pragma: no cover
    tomllib = None  # type: ignore


DEFAULT_CONFIG_FILENAMES = ["noteg_config.toml", ".noteg_config.toml"]


def load_config(base_dir: Path | None = None, cli_path: Path | None = None) -> dict[str, Any]:
    if tomllib is None:
        if cli_path is not None:
            sys.stderr.write("警告: tomllib が使えないため --config は無視されます\n")
        return {}
    candidates: list[Path] = []
    if cli_path is not None:
        candidates.append(Path(cli_path))
    else:
        base = base_dir or Path.cwd()
        for name in DEFAULT_CONFIG_FILENAMES:
            candidates.append(base / name)
    for p in candidates:
        if p.is_file():
            try:
                with p.open("rb") as f:
                    return tomllib.load(f)
            except Exception as e:
                sys.stderr.write(f"警告: 設定ファイル {p} の読み込みに失敗: {e}\n")
                return {}
    return {}
