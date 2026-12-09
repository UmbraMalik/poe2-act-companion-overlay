@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1

if exist "..\.venv\Scripts\python.exe" (
    "..\.venv\Scripts\python.exe" -X utf8 "app.py" %*
) else (
    py -3 -X utf8 "app.py" %*
)

set "GUIDE_EXIT=%ERRORLEVEL%"
if not "%GUIDE_EXIT%"=="0" pause
exit /b %GUIDE_EXIT%
