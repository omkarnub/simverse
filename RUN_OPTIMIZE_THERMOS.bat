@echo off
setlocal
cd /d "%~dp0"

set "BLENDER_EXE="
for %%P in (
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 4.3\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe"
) do (
  if exist %%P (
    set "BLENDER_EXE=%%~P"
    goto :found_blender
  )
)

where blender >nul 2>nul
if %ERRORLEVEL%==0 (
  set "BLENDER_EXE=blender"
  goto :found_blender
)

echo [ERROR] Blender executable not found. Edit RUN_OPTIMIZE_THERMOS.bat with your blender.exe path.
pause
exit /b 1

:found_blender
echo [Gate 10] Using Blender: "%BLENDER_EXE%"
"%BLENDER_EXE%" --background --python "%~dp0scripts\optimize_thermos_v2.py"
if %ERRORLEVEL% NEQ 0 (
  echo [Gate 10] Optimization failed. See error above.
  pause
  exit /b %ERRORLEVEL%
)

echo.
echo [Gate 10] Running High-Mode Budget Audit...
node "%~dp0scripts\audit_high_budget.mjs"
echo.
pause
