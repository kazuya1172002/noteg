@echo off
rem =====================================================
rem noteg edit-keywords: keywords.json の絞り込み HTML エディタを開く
rem - 引数なし: examples\out\ 配下の最新 .keywords.json
rem - 引数あり: 指定した JSON
rem =====================================================
chcp 65001 > nul
cd /d "%~dp0"

if "%~1"=="" (
  for /f "delims=" %%f in ('dir /b /o-d "examples\out\*.keywords.json" 2^>nul') do (
    python -m noteg.cli edit-keywords "examples\out\%%f" --open
    goto :done
  )
  echo keywords.json が見つかりません。先に 語句抽出.bat を実行してください。
  pause
  exit /b 1
  :done
) else (
  python -m noteg.cli edit-keywords "%~1" --open
)

pause
