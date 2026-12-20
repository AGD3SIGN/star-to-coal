@echo off
rem Double-click this file on Windows to start the game.
title Star to Coal
cd /d "%~dp0"

if not exist "server.js" (
  echo The game files are not here. If you opened this from inside a ZIP file,
  echo right-click the ZIP, choose "Extract All", then try again from the new folder.
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org
  echo then double-click this file again.
  echo.
  pause
  exit /b 1
)

rem Open the TV screen a moment after the game starts.
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:3000/tv"
node server.js
echo.
echo The game has stopped.
pause
