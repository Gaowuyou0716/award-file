@echo off
setlocal enabledelayedexpansion
for %%F in ("%~dp0*.exe") do (
  set "N=%%~nxF"
  if /I not "!N:~0,2!"=="un" start "" "%%~fF" --no-sandbox --disable-gpu-sandbox
)
endlocal