@echo off
cd /d "%~dp0"
node server.mjs --port 0 --open
