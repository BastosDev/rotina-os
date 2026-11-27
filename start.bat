@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo [Rotina OS] Verificando Python 3...
set "PY_CMD="
where python >nul 2>&1 && (
  for /f "delims=" %%p in ('where python') do (
    echo %%p | findstr /i "WindowsApps" >nul
    if errorlevel 1 (
      set "PY_CMD=%%p"
      goto :found_py
    )
  )
)
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "PY_CMD=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if not defined PY_CMD if exist "C:\Program Files\Python312\python.exe" set "PY_CMD=C:\Program Files\Python312\python.exe"

:found_py
if not defined PY_CMD (
  echo [ERRO] Python 3.12+ nao encontrado. Instale Python 3.12 e tente novamente.
  pause
  exit /b 1
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo [Rotina OS] Criando ambiente virtual Python...
  "%PY_CMD%" -m venv backend\.venv
  backend\.venv\Scripts\python.exe -m pip install --upgrade pip
  backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
)

if not exist "frontend\dist\index.html" (
  echo [Rotina OS] Compilando frontend pela primeira vez...
  set "PATH=C:\Program Files\nodejs;%PATH%"
  pushd frontend
  call npm install
  call npm run build
  popd
)

echo.
echo [Rotina OS] Servidor iniciado em: http://localhost:8000
echo Pressione Ctrl+C para encerrar.
echo.
start "" http://localhost:8000
cd /d "%~dp0\backend"
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
