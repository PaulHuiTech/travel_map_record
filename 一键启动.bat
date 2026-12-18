@echo off
cd /d "%~dp0"
title 行迹 · 旅行足迹地图

echo.
echo  行迹 · 中国旅行足迹地图
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装：https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo.
    echo [错误] 依赖安装失败。
    pause
    exit /b 1
  )
)

netstat -ano | findstr /C:":5173 " | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo 服务已在运行，正在打开浏览器...
  start "" "http://localhost:5173/"
  timeout /t 2 >nul
  exit /b 0
)

echo 正在启动 http://localhost:5173/
echo 关闭本窗口即可停止页面和账号服务。
echo.
node "%~dp0scripts\dev-all.mjs" --port 5173 --strictPort --open
if errorlevel 1 (
  echo.
  echo [错误] 启动失败。若端口 5173 或 5174 被占用，请关闭占用程序后重试。
  pause
)
