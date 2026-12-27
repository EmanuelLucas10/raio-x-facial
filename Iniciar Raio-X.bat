@echo off
chcp 65001 >nul
title Raio-X Facial
cd /d "%~dp0"
node servidor.mjs --abrir
pause
