@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 portfolio_server.py --build
  goto finished
)
where python >nul 2>nul
if not errorlevel 1 (
  python portfolio_server.py --build
  goto finished
)
echo Python 3.9 or newer is needed only to rebuild the image list.
echo You can view the already included designs by opening portfolio.html directly.
echo To add more images, install Python from https://www.python.org/downloads/.
echo Enable "Add Python to PATH", then run this updater again.
:finished
pause
