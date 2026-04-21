@echo off
rem =====================================================
rem noteg: PPTX → HTML プリント生成
rem - 引数なし: カレントの *.pptx をまとめて処理
rem - 引数あり: そのファイルだけ処理（ドラッグ&ドロップ対応）
rem 生成先: examples\out\
rem =====================================================
chcp 65001 > nul
cd /d "%~dp0"

set OUT=examples\out
if not exist "%OUT%" mkdir "%OUT%"

if "%~1"=="" (
  for %%f in (*.pptx) do (
    echo === %%~nxf ===
    python -m noteg.cli parse "%%f" -o "%OUT%\%%~nf.json" --image-dir "%OUT%\images\%%~nf"
    python -m noteg.cli build "%OUT%\%%~nf.json" -o "%OUT%\%%~nf.html" --answer-key
  )
) else (
  :loop
  if "%~1"=="" goto :end
  echo === %~nx1 ===
  python -m noteg.cli parse "%~1" -o "%OUT%\%~n1.json" --image-dir "%OUT%\images\%~n1"
  python -m noteg.cli build "%OUT%\%~n1.json" -o "%OUT%\%~n1.html" --answer-key
  shift
  goto :loop
  :end
)

echo.
echo 完了しました。何かキーを押すと閉じます...
pause > nul
