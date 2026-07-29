@echo off
chcp 65001 >nul
title 动画项目进度面板
cd /d "%~dp0"
echo.
echo  动画项目内网面板正在启动...
echo  内网地址：http://172.18.3.124:3000
echo  管理页面：http://172.18.3.124:3000/manage
echo.
echo  本机日程提醒服务已同时启动。
echo  请保持此窗口开启，按 Ctrl+C 可停止面板服务。
echo.
start "日程提醒服务" /min cmd /c "npm.cmd run reminders"
call npm.cmd run lan
pause
