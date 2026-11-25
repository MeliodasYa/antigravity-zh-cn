@echo off
title 反重力 (Antigravity) 外置汉化服务 - 控制台版
cd /d "%~dp0"

echo ========================================================
echo   反重力 (Antigravity) 外置汉化插件 - 控制台启动器
echo   非侵入式运行，不修改反重力任何本体文件
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    if exist "D:\Program Files\nodejs\node.exe" (
        set "NODE_EXE=D:\Program Files\nodejs\node.exe"
    ) else (
        echo [错误] 未检测到 Node.js，请先安装 Node.js 后重试。
        pause
        exit /b 1
    )
) else (
    set "NODE_EXE=node"
)

"%NODE_EXE%" "%~dp0src\daemon.mjs" --launch
pause
