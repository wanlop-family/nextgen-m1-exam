@echo off
cd /d "%~dp0"
set "REPO_URL=https://github.com/wanlop-family/nextgen-m1-exam.git"

echo ==============================================================
echo   Uploading NEXTGEN M.1 (5,000 Questions) to GitHub...
echo   Target: %REPO_URL%
echo ==============================================================
echo.

git remote remove origin >nul 2>&1
git remote add origin "%REPO_URL%"
git branch -M main

echo Connecting to GitHub... (If a GitHub Sign-in window pops up, click "Sign in with your browser")
echo.
git push -u origin main

if %ERRORLEVEL% EQU 0 (
  echo.
  echo ==============================================================
  echo   SUCCESS! Uploaded to GitHub!
  echo   Next: Open https://github.com/wanlop-family/nextgen-m1-exam/settings/pages
  echo   Set Source to "GitHub Actions", wait 1 min, then open:
  echo   https://wanlop-family.github.io/nextgen-m1-exam/
  echo ==============================================================
) else (
  echo.
  echo   UPLOAD FAILED. Please check GitHub sign-in or repository permissions.
)
pause
