@echo off
chcp 65001 >nul
title 获奖档案 · 本地预览（关闭此窗口即停止）
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
