@echo off
chcp 65001 >nul
title FRAMEFLOW AI 动画进度面板
cd /d "%~dp0"
echo.
echo  FRAMEFLOW 内网面板正在启动...
echo  内网地址：http://172.18.3.124:3000
echo  管理页面：http://172.18.3.124:3000/manage
echo.
echo  请保持此窗口开启。按 Ctrl+C 可停止服务。
echo.
call npm.cmd run lan
pause
