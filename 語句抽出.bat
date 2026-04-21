@echo off
rem =====================================================
rem noteg extract: PPTX / document.json から重要語句を抽出
rem 生成先: examples\out\<name>.keywords.json
rem =====================================================
chcp 65001 > nul
cd /d "%~dp0"

set OUT=examples\out
if not exist "%OUT%" mkdir "%OUT%"

if "%~1"=="" (
  for %%f in (*.pptx) do (
    echo === %%~nxf ===
    python -m noteg.cli extract "%%f" -o "%OUT%\%%~nf.keywords.json"
  )
) else (
  :loop
  if "%~1"=="" goto :end
  python -m noteg.cli extract "%~1" -o "%OUT%\%~n1.keywords.json"
  shift
  goto :loop
  :end
)

echo.
echo 完了しました。keywords.json を確認してください。
pause > nul
