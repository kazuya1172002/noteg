@echo off
rem =====================================================
rem noteg watch: PPTX を監視して変更時に自動再生成
rem - 引数なし: カレントを監視
rem - 引数あり: そのファイル/フォルダを監視
rem 終了: Ctrl+C
rem =====================================================
chcp 65001 > nul
cd /d "%~dp0"

set OUT=examples\out
if not exist "%OUT%" mkdir "%OUT%"

if "%~1"=="" (
  python -m noteg.cli watch . -o "%OUT%" --answer-key
) else (
  python -m noteg.cli watch "%~1" -o "%OUT%" --answer-key
)

pause
