@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================================
echo 🌐 อัปโหลดแอป NEXTGEN M.1 (5,000 ข้อ) ขึ้น GitHub เพื่อเรียน Online
echo ==============================================================
echo.
echo ขั้นตอนเตรียมลิงก์บนเว็บ GitHub (ใช้เวลา 30 วินาที):
echo   1. ไปที่ https://github.com/new
echo   2. ตั้งชื่อ Repository เช่น nextgen-m1-exam (เลือก Public) แล้วกด Create repository
echo   3. คัดลอกลิงก์ HTTPS เช่น https://github.com/ชื่อคุณ/nextgen-m1-exam.git มาวางด้านล่าง
echo.
set /p REPO_URL="👉 วางลิงก์ GitHub Repository ของคุณที่นี่: "

if "%REPO_URL%"=="" (
  echo ❌ คุณยังไม่ได้วางลิงก์ Repository กรุณาลองใหม่อีกครั้งครับ
  pause
  exit /b 1
)

git remote remove origin >nul 2>&1
git remote add origin "%REPO_URL%"
git branch -M main
echo.
echo 🚀 กำลังอัปโหลดไฟล์คลังข้อสอบ 5,000 ข้อ ขึ้น GitHub... (หากมีหน้าต่างเด้งให้ Sign in GitHub ให้กดอนุญาตได้เลย)
git push -u origin main

if %ERRORLEVEL% EQU 0 (
  echo.
  echo ==============================================================
  echo ✅ อัปโหลดขึ้น GitHub สำเร็จเรียบร้อยแล้ว!
  echo 📌 ขั้นตอนสุดท้ายเพื่อเปิดลิงก์เว็บเรียน Online:
  echo    เข้าไปที่หน้า Repository บน GitHub -^> Settings -^> Pages
  echo    ตรงหัวข้อ Source เปลี่ยนเป็น "GitHub Actions" (หรือ Branch: main)
  echo    รอ 1 นาที ก็ส่งลิงก์ให้น้องๆ เข้าเรียน Online ได้จากทั่วโลกเลยครับ!
  echo ==============================================================
) else (
  echo.
  echo ⚠️ อัปโหลดยังไม่สำเร็จ กรุณาตรวจสอบลิงก์ Repository หรือการล็อกอิน GitHub ครับ
)
pause
