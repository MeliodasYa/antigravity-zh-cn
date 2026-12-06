@echo off
title 反重力 (Antigravity) 外置汉化服务 - 控制台版
cd /d "%~dp0"

echo ========================================================
echo   反重力 (Antigravity) 外置汉化插件 - 控制台启动器
echo   非侵入式运行，不修改反重力任何本体文件
echo ========================================================
echo.

set "NODE_EXE="
where node >nul 2>nul
if %errorlevel% equ 0 (
    set "NODE_EXE=node"
) else if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
) else if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
) else if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
    set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
) else if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" (
    set "NODE_EXE=%NVM_SYMLINK%\node.exe"
) else (
    echo [错误] 未检测到 Node.js，请先安装 Node.js 后重试。
    pause
    exit /b 1
)

"%NODE_EXE%" "%~dp0src\daemon.mjs" --launch
pause
