@echo off
REM Copies the skills from this repo (main copy) to kb\.claude\skills, so sessions opened at the kb level see the same skills.
REM Edit skills here in SB\.claude\skills, then run this. /MIR makes kb an exact copy (it removes skills deleted here).
robocopy "%~dp0skills" "%~dp0..\..\.claude\skills" /MIR /NFL /NDL /NJH /NP
if %ERRORLEVEL% GEQ 8 (echo Copy failed & exit /b 1)
echo Skills copied to kb\.claude\skills
exit /b 0
