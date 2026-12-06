@echo off
setlocal
cd /d "%~dp0"

if not exist "backend\requirements.txt" if exist "project-echo\backend\requirements.txt" cd /d "%~dp0project-echo"
if not exist "backend\requirements.txt" goto source_files_missing

if exist ".venv\Scripts\python.exe" goto check_python_packages
goto setup_python

:setup_python
echo First launch: setting up Project Echo. This can take a few minutes.
set "ECHO_PYTHON="
set "ECHO_PYTHON_ARGS="

rem Prefer the per-user Python installation used on this Windows machine.
if exist "%USERPROFILE%\AppData\Local\Python\bin\python.exe" set "ECHO_PYTHON=%USERPROFILE%\AppData\Local\Python\bin\python.exe"
if not defined ECHO_PYTHON if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "ECHO_PYTHON=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if not defined ECHO_PYTHON if exist "%ProgramFiles%\Python312\python.exe" set "ECHO_PYTHON=%ProgramFiles%\Python312\python.exe"

rem Search PATH but ignore the Microsoft Store execution aliases.
if not defined ECHO_PYTHON (
  for /f "delims=" %%P in ('where.exe python 2^>nul') do (
    echo %%P | findstr.exe /I /C:"\WindowsApps\" >nul
    if errorlevel 1 if not defined ECHO_PYTHON set "ECHO_PYTHON=%%P"
  )
)

rem The Python launcher may be available even when python.exe is not on PATH.
if not defined ECHO_PYTHON (
  for /f "delims=" %%P in ('where.exe py 2^>nul') do (
    echo %%P | findstr.exe /I /C:"\WindowsApps\" >nul
    if errorlevel 1 if not defined ECHO_PYTHON set "ECHO_PYTHON=%%P"
  )
  if defined ECHO_PYTHON set "ECHO_PYTHON_ARGS=-3.12"
)

if not defined ECHO_PYTHON goto python_missing
"%ECHO_PYTHON%" %ECHO_PYTHON_ARGS% -m venv .venv
if errorlevel 1 goto python_setup_failed
goto check_python_packages

:python_missing
echo Python 3.12 was not found. Install Python 3.12 from https://www.python.org/downloads/windows/ and enable the Python launcher, then run this file again.
pause
exit /b 1

:source_files_missing
echo Project Echo source files are missing next to this launcher.
echo Extract the complete project-echo-host.zip first, then run START_ECHO.bat from the extracted project-echo folder.
pause
exit /b 1

:python_setup_failed
echo Could not create the local Python environment. Check the Python installation and try again.
pause
exit /b 1

:check_python_packages
.venv\Scripts\python.exe -c "import authlib, fastapi, itsdangerous, uvicorn, sqlalchemy, pymupdf, pydantic, pydantic_settings, pgvector, psycopg, multipart, httpx" >nul 2>nul
if errorlevel 1 goto install_python_packages
goto build_frontend

:install_python_packages
echo Installing the Python packages required by Project Echo...
.venv\Scripts\python.exe -m pip install --disable-pip-version-check --no-warn-script-location -r backend\requirements.txt
if errorlevel 1 goto python_packages_failed
goto build_frontend

:python_packages_failed
echo Python package setup failed. Check your internet connection, then run START_ECHO.bat again.
pause
exit /b 1

:build_frontend
if exist "frontend\dist\index.html" goto start_echo
where npm.cmd >nul 2>nul
if errorlevel 1 goto node_missing
if exist "frontend\node_modules\.bin\vite.cmd" goto run_frontend_build
echo Installing frontend dependencies...
pushd frontend
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto frontend_install_failed
popd

:run_frontend_build
echo Building the Project Echo interface...
pushd frontend
call npm.cmd run build
if errorlevel 1 goto frontend_build_failed
popd
goto start_echo

:frontend_install_failed
popd
echo Frontend dependency installation failed. Check your internet connection and run START_ECHO.bat again.
pause
exit /b 1

:frontend_build_failed
popd
echo The interface build failed. See the error above.
pause
exit /b 1

:node_missing
echo Node.js and npm are required to build the app. Install the current LTS version from https://nodejs.org/ and run this file again.
pause
exit /b 1

:start_echo
rem Same as START_ECHO.bat, but Google sign-in is ON. Settings come from .env in this folder.
if not exist ".env" goto env_missing
findstr /R /C:"^GOOGLE_CLIENT_ID=[A-Za-z0-9]" .env | findstr /V /C:"GOOGLE_CLIENT_ID=PASTE" >nul
if errorlevel 1 goto env_incomplete
set "REQUIRE_GOOGLE_AUTH=true"
set "SESSION_COOKIE_SECURE=false"
set "ECHO_PORT=5173"
.venv\Scripts\python.exe -c "import socket;s=socket.socket();s.bind(('127.0.0.1',5173));s.close()" >nul 2>nul
if errorlevel 1 goto port_unavailable

echo Starting Project Echo WITH Google sign-in at http://localhost:5173
echo Keep this window open. Press Ctrl+C here to stop the app.
ping -n 3 127.0.0.1 >nul
start "" "http://localhost:5173"
"%~dp0.venv\Scripts\python.exe" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 5173

echo.
echo Project Echo has stopped.
pause
exit /b

:env_missing
echo No .env file found. Copy .env.local-google.example to .env and fill in your Google values.
pause
exit /b 1

:env_incomplete
echo .env exists but GOOGLE_CLIENT_ID is empty or still a placeholder. Fill it in and run again.
pause
exit /b 1

:port_unavailable
echo Port 5173 is busy. Google redirect URI is registered for 5173, so close the other app (or the old Echo window) and try again.
pause
exit /b 1
