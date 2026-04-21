"""pptx 監視 & 自動再生成."""

from __future__ import annotations

import sys
import time
import traceback
from pathlib import Path
from typing import Callable, Iterable


def watch_loop(
    inputs: Iterable[Path],
    process_fn: Callable[[Path], None],
    exclude_keywords: list[str] | None = None,
    patterns: tuple[str, ...] = (".pptx",),
    debounce: float = 0.8,
) -> None:
    try:
        from watchdog.observers import Observer
        from watchdog.events import FileSystemEventHandler
    except ImportError as e:
        raise RuntimeError(
            "watch モードには watchdog が必要です: pip install watchdog"
        ) from e

    watched_dirs: set[Path] = set()
    for inp in inputs:
        inp = Path(inp).resolve()
        if inp.is_dir():
            watched_dirs.add(inp)
        elif inp.is_file():
            watched_dirs.add(inp.parent)
    if not watched_dirs:
        print("監視対象のディレクトリがありません。")
        return

    class Handler(FileSystemEventHandler):
        def __init__(self):
            self._last_trigger: dict[str, float] = {}

        def _should(self, path: str) -> bool:
            low = path.lower()
            if not any(low.endswith(p) for p in patterns):
                return False
            name = Path(path).name
            if name.startswith("~$"):
                return False
            if exclude_keywords and any(kw in name for kw in exclude_keywords):
                return False
            now = time.time()
            if now - self._last_trigger.get(path, 0) < debounce:
                return False
            self._last_trigger[path] = now
            return True

        def _handle(self, path: str) -> None:
            print(f"\n[watch] 変更検知: {Path(path).name}")
            try:
                process_fn(Path(path))
            except Exception as e:
                sys.stderr.write(f"[watch] エラー: {e}\n")
                traceback.print_exc()

        def on_modified(self, event):
            if not event.is_directory and self._should(event.src_path):
                self._handle(event.src_path)

        def on_created(self, event):
            if not event.is_directory and self._should(event.src_path):
                self._handle(event.src_path)

    observer = Observer()
    handler = Handler()
    for d in watched_dirs:
        observer.schedule(handler, str(d), recursive=True)
        print(f"[watch] 監視開始: {d}")
    observer.start()
    print("[watch] Ctrl+C で終了")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
        print("\n[watch] 停止")
    observer.join()
