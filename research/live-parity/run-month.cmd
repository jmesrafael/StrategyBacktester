@echo off
rem Monthly live-against-backtest check in one double-click. Default month = last month.
rem From a terminal: run-month.cmd 2026-12   (more options: see README.md)
cd /d "%~dp0..\.."
node research\live-parity\run-month.mjs %*
echo.
pause
