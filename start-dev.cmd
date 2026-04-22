@echo off
cd /d C:\AI\CODING\ANTIGRAVITY-2
set "PATH=C:\Program Files\nodejs;%SystemRoot%\System32;%SystemRoot%"
call "C:\Program Files\nodejs\npm.cmd" run build || exit /b 1
"C:\Program Files\nodejs\node.exe" "C:\AI\CODING\ANTIGRAVITY-2\serve-dist.cjs"
