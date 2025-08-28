# Smart Attendance System - Development Startup Script
Write-Host "🚀 Starting Smart Attendance System..." -ForegroundColor Green

# Function to check if a port is in use
function Test-Port {
    param([int]$Port)
    try {
        $connection = New-Object System.Net.Sockets.TcpClient
        $connection.Connect("localhost", $Port)
        $connection.Close()
        return $true
    } catch {
        return $false
    }
}

# Check if MongoDB is running
Write-Host "📋 Checking Prerequisites..." -ForegroundColor Yellow

# Check if Node.js is installed
try {
    $nodeVersion = node --version
    Write-Host "✅ Node.js version: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Node.js is not installed or not in PATH" -ForegroundColor Red
    exit 1
}

# Check if MongoDB is running (optional, only if not using Docker)
if (Test-Port -Port 27017) {
    Write-Host "✅ MongoDB is running on port 27017" -ForegroundColor Green
} else {
    Write-Host "⚠️  MongoDB is not running on port 27017. Starting with Docker..." -ForegroundColor Yellow
    
    # Start MongoDB with Docker
    try {
        docker run -d --name attendance-mongodb -p 27017:27017 mongo:latest
        Start-Sleep 5
        Write-Host "✅ MongoDB started with Docker" -ForegroundColor Green
    } catch {
        Write-Host "❌ Could not start MongoDB. Please install MongoDB or Docker" -ForegroundColor Red
        exit 1
    }
}

# Set the base directory
$baseDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# Start Backend Server
Write-Host "🖥️  Starting Backend Server..." -ForegroundColor Cyan
$serverDir = Join-Path $baseDir "server"

if (Test-Path $serverDir) {
    # Start backend in a new PowerShell window
    $backendScript = @"
        Set-Location '$serverDir'
        Write-Host '🔧 Installing backend dependencies...' -ForegroundColor Yellow
        npm install
        Write-Host '🚀 Starting backend server...' -ForegroundColor Green
        npm run dev
        Read-Host 'Press Enter to close this window'
"@
    
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendScript
    
    # Wait for backend to start
    Write-Host "⏳ Waiting for backend to start..." -ForegroundColor Yellow
    do {
        Start-Sleep 2
        Write-Host "." -NoNewline -ForegroundColor Yellow
    } while (!(Test-Port -Port 5000))
    
    Write-Host ""
    Write-Host "✅ Backend server is running on http://localhost:5000" -ForegroundColor Green
} else {
    Write-Host "❌ Server directory not found: $serverDir" -ForegroundColor Red
    exit 1
}

# Start Frontend Client
Write-Host "🌐 Starting Frontend Client..." -ForegroundColor Cyan
$clientDir = Join-Path $baseDir "client"

if (Test-Path $clientDir) {
    # Start frontend in a new PowerShell window
    $frontendScript = @"
        Set-Location '$clientDir'
        Write-Host '🔧 Installing frontend dependencies...' -ForegroundColor Yellow
        npm install
        Write-Host '🚀 Starting frontend development server...' -ForegroundColor Green
        npm start
        Read-Host 'Press Enter to close this window'
"@
    
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendScript
    
    # Wait for frontend to start
    Write-Host "⏳ Waiting for frontend to start..." -ForegroundColor Yellow
    Start-Sleep 10
    
    Write-Host "✅ Frontend client should be running on http://localhost:3000" -ForegroundColor Green
} else {
    Write-Host "❌ Client directory not found: $clientDir" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "🎉 Smart Attendance System is now running!" -ForegroundColor Green
Write-Host "📊 Backend API: http://localhost:5000" -ForegroundColor Cyan
Write-Host "🌐 Frontend App: http://localhost:3000" -ForegroundColor Cyan
Write-Host "🏥 Health Check: http://localhost:5000/health" -ForegroundColor Cyan
Write-Host ""
Write-Host "📝 Default Login Credentials:" -ForegroundColor Yellow
Write-Host "   Admin: admin@attendance.com / admin123" -ForegroundColor White
Write-Host "   Teacher: teacher@attendance.com / teacher123" -ForegroundColor White  
Write-Host "   Student: student@attendance.com / student123" -ForegroundColor White
Write-Host ""
Write-Host "⚠️  Both servers are running in separate windows." -ForegroundColor Yellow
Write-Host "   Close those windows to stop the servers." -ForegroundColor Yellow

Read-Host "Press Enter to exit this script"
