@echo off
title 卸载还原反重力外置汉化
cd /d "%~dp0"

echo ==============================================================
echo   反重力 (Antigravity) 外置中文汉化 - 一键无损还原
echo ==============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0src\install-shortcuts.ps1" -Action Uninstall

echo.
pause
