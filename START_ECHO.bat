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
rem Keep the no-key preview local and independent of cloud credentials in .env.
set "DATABASE_URL=sqlite:///./echo.db"
set "LLM_PROVIDER=demo"
set "EMBEDDING_PROVIDER=none"
set "SESSION_COOKIE_SECURE=false"
set "DEMO_AUTH=true"
set "SEED_DEMO_DATA=true"
set "REQUIRE_GOOGLE_AUTH=false"

rem Use 5173 when available, then try nearby ports instead of failing on a collision.
set "ECHO_PORT="
for %%P in (5173 5174 5175 5176 5177 5178 5179 5180) do (
  if not defined ECHO_PORT (
    .venv\Scripts\python.exe -c "import socket;s=socket.socket();s.bind(('127.0.0.1',%%P));s.close()" >nul 2>nul
    if not errorlevel 1 set "ECHO_PORT=%%P"
  )
)
if not defined ECHO_PORT goto port_unavailable

echo Starting Project Echo at http://localhost:%ECHO_PORT%
echo Keep this window open. Press Ctrl+C here to stop the app.
ping -n 3 127.0.0.1 >nul
start "" "http://localhost:%ECHO_PORT%"
"%~dp0.venv\Scripts\python.exe" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port %ECHO_PORT%

echo.
echo Project Echo has stopped.
pause
exit /b

:port_unavailable
echo Ports 5173 through 5180 are in use. Close another local app and run START_ECHO.bat again.
pause
exit /b 1
