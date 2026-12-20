@echo off
setlocal
echo ============================================================================
echo   SimVerse High-Mode v4 (Gate 6) — World-Scale UV0 + 4K HDR GI + Probes
echo ============================================================================
echo.

set "BLENDER_EXE="
for %%P in (
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 4.4\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 4.3\blender.exe"
  "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe"
) do (
  if exist %%P (
    set "BLENDER_EXE=%%~P"
    goto :found
  )
)

where blender >nul 2>&1
if %errorlevel%==0 (
  set "BLENDER_EXE=blender"
  goto :found
)

echo [ERROR] Could not find blender.exe automatically.
echo Run manually:
echo   "C:\Path\To\blender.exe" --background --python "%~dp0bake_simverse_high_v4.py"
pause
exit /b 1

:found
echo Found Blender: "%BLENDER_EXE%"
echo Baking 4K 32-bit HDR Indirect GI (512 samples) + 2K Contact AO + 24 SH Probes + 6 Zone Probes...
echo.
"%BLENDER_EXE%" --background --python "%~dp0bake_simverse_high_v4.py"
if %errorlevel% neq 0 (
  echo.
  echo [ERROR] Bake failed! Copy the error text above and send it to me.
  pause
  exit /b 1
)

echo.
echo ============================================================================
echo   DONE! Gate 6 v4 GI assets installed into public\high\
echo   Open http://localhost:5173/?debug=bake and switch to High mode!
echo ============================================================================
pause
