@echo off
rem update-tcore-on-vps.cmd - double-click on the home PC to put the newest T-CORE code (this folder) on the VPS.
rem No AI needed. Steps: tests -> build the bundle (keys are never in it) -> copy to the VPS -> check the checksum -> run the installer.
rem The installer restarts T-CORE on the new code only if it was running, and keeps BB-CORE / I-CORE untouched.
rem Needs: Git for Windows (Git Bash), Node, and an SSH login to the VPS from this PC (you will be asked for the VPS password / sudo password).
rem Do it NOT within 10 minutes of a 4h candle close (00, 04, 08, 12, 16, 20 UTC = 08, 12, 16, 20, 00, 04 Manila).
setlocal
set VPS=admin@193.181.221.91
set BASH="C:\Program Files\Git\bin\bash.exe"
cd /d "%~dp0"

for /f %%m in ('powershell -NoProfile -Command "$u=[DateTime]::UtcNow; $n=$u.Date.AddHours([math]::Floor($u.Hour/4)*4+4); [int]($n-$u).TotalMinutes"') do set MINS=%%m
for /f %%m in ('powershell -NoProfile -Command "$u=[DateTime]::UtcNow; [int]($u.Hour %% 4)*60+$u.Minute"') do set SINCE=%%m
echo Next 4h candle close in %MINS% minutes.
if %MINS% LSS 10 ( echo Too close to a candle close. Try again in about 20 minutes. & goto end )
if %SINCE% LSS 10 ( echo A candle just closed and the bot may be working. Try again in about 15 minutes. & goto end )

echo.
echo === 1/4 tests ===
call npm test || ( echo TESTS FAILED: nothing was sent to the VPS. & goto end )

echo.
echo === 2/4 build the bundle ===
%BASH% -lc "bash build-tcore-live.sh" || ( echo BUILD FAILED: nothing was sent to the VPS. & goto end )

echo.
echo === 3/4 copy to the VPS ===
scp dist/tcore-live.tar.gz dist/tcore-live.tar.gz.sha256 %VPS%:/tmp/ || ( echo COPY FAILED: the VPS was not changed. & goto end )

echo.
echo === 4/4 install on the VPS ===
ssh -t %VPS% "cd /tmp && sha256sum -c tcore-live.tar.gz.sha256 && rm -rf /tmp/tcore && mkdir /tmp/tcore && tar -xzf tcore-live.tar.gz -C /tmp/tcore && sudo bash /tmp/tcore/deploy-tcore/install-tcore-live.sh"
echo.
echo Check the lines above: "was running: restarted on the new code" and "other bots' start times unchanged: YES".
echo If anything says FATAL, nothing after it was changed. See bb-core/deploy/ops/WHEN-SOMETHING-BREAKS.md.

:end
echo.
pause
