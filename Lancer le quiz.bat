@echo off
title Quiz Party - serveur du quiz
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serveur-quiz.ps1"
pause
