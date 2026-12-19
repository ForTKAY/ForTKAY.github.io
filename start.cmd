@echo off
pushd "%~dp0"
node sync-docs.cjs || (pause & exit /b 1)
start "" "%~dp0index.html"
node sync-docs.cjs --watch
popd
