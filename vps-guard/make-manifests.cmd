@echo off
setlocal
if "%~1"=="" (
  echo usage: make-manifests.cmd ^<folder with BB-Core, I-Core, T-Core^>
  exit /b 1
)
set "ROOT=%~1"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "HERE=%~dp0"
for %%D in (BB-Core I-Core T-Core) do (
  if not exist "%ROOT%\%%D\" (
    echo ERROR: folder not found: %ROOT%\%%D
    exit /b 1
  )
)
if not exist "%HERE%manifests" mkdir "%HERE%manifests"
call :mk BB-Core lucidio || exit /b 1
call :mk I-Core icore || exit /b 1
call :mk T-Core tcore || exit /b 1
echo git commit of %ROOT%:
git -C "%ROOT%" rev-parse --short HEAD 2>nul || echo n/a (not a git repo)
exit /b 0
:mk
echo == %1 -^> manifests\%2.json
node "%HERE%drift-check.js" make "%ROOT%\%1" "%HERE%manifests\%2.json"
if errorlevel 1 (
  echo ERROR: failed for %1
  exit /b 1
)
exit /b 0
