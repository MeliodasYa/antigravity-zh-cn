@echo off
title 安装反重力外置汉化（永久生效 · 随开随退）
cd /d "%~dp0"

echo ==============================================================
echo   反重力 (Antigravity) 外置中文汉化 - 永久安装向导
echo ==============================================================
echo.
echo   安装特点：
echo   1. 接管桌面与开始菜单的 Antigravity 快捷方式（保留原图标）
echo   2. 平时完全不占用后台，仅在打开反重力时自动随行汉化
echo   3. 关闭反重力后自动退出汉化服务，电脑后台零残留
echo   4. 不修改反重力任何安装文件，官方自动更新后依然永久生效
echo   5. 随时可运行「一键卸载还原.bat」无损恢复原状
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0src\install-shortcuts.ps1" -Action Install

if errorlevel 1 (
    echo.
    echo [错误] 安装过程出现异常，请截图上方错误信息反馈。
) else (
    echo.
    echo 提示：如果反重力现在已经开着，请关闭后重新从桌面/开始菜单打开一次，即可看到中文界面！
)
echo.
pause
