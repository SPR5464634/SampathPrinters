@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 portfolio_server.py
  goto finished
)
where python >nul 2>nul
if not errorlevel 1 (
  python portfolio_server.py
  goto finished
)
echo Python 3.9 or newer is needed to run the local folder scanner.
echo Install Python from https://www.python.org/downloads/ and enable "Add Python to PATH".
echo Then run this file again. See SLIDESHOW_GUIDE.txt for PHP hosting instructions.
:finished
pause
