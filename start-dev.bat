@echo off
echo.
echo ========================================
echo    Smart Attendance System Launcher
echo ========================================
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

REM Get the directory where this batch file is located
set "BASE_DIR=%~dp0"

REM Start Backend Server
echo Starting Backend Server...
start "Backend Server" cmd /k "cd /d "%BASE_DIR%server" && npm install && npm run dev"

REM Wait a moment for backend to initialize
timeout /t 5 /nobreak >nul

REM Start Frontend Client
echo Starting Frontend Client...
start "Frontend Client" cmd /k "cd /d "%BASE_DIR%client" && npm install && npm start"

echo.
echo ========================================
echo   Both servers are starting...
echo ========================================
echo.
echo Backend API: http://localhost:5000
echo Frontend App: http://localhost:3000
echo Health Check: http://localhost:5000/health
echo.
echo Default Login Credentials:
echo   Admin: admin@attendance.com / admin123
echo   Teacher: teacher@attendance.com / teacher123
echo   Student: student@attendance.com / student123
echo.
echo Close the command windows to stop the servers.
echo ========================================

pause
