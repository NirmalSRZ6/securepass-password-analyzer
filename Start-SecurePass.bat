@echo off
setlocal EnableExtensions DisableDelayedExpansion
title SecurePass - Local Dashboard
pushd "%~dp0" || goto :folder_error
set "PYTHONHOME="
set "PYTHONPATH="
set "VENV_PYTHON=.venv\Scripts\python.exe"
echo Starting SecurePass...
if not exist "bootstrap.py" goto :files_error
if not exist "requirements.txt" goto :files_error
if exist "%VENV_PYTHON%" goto :activate

echo Creating the project virtual environment...
py -3.12 -V >nul 2>&1
if not errorlevel 1 (
    py -3.12 -m venv .venv
    goto :activate
)
py -3 -V >nul 2>&1
if not errorlevel 1 (
    py -3 -m venv .venv
    goto :activate
)
python -V >nul 2>&1
if errorlevel 1 goto :python_error
python -m venv .venv

:activate
if not exist ".venv\Scripts\activate.bat" goto :environment_error
call ".venv\Scripts\activate.bat"
if errorlevel 1 goto :environment_error
"%VENV_PYTHON%" -E -s -c "import sys; sys.exit(sys.version_info < (3, 12) or sys.prefix == sys.base_prefix)"
if errorlevel 1 goto :environment_error
"%VENV_PYTHON%" -E -s -u bootstrap.py
if errorlevel 1 goto :failed
popd
exit /b 0

:python_error
echo Please install Python 3.12 or newer from python.org, then try again.
goto :failed

:files_error
echo Required project files are missing. Keep this launcher in the SecurePass folder.
goto :failed

:environment_error
echo Could not use the local Python environment. Install Python 3.12 or newer.
echo If the project was moved, rename .venv to .venv-old and restart this file.
goto :failed

:folder_error
echo Could not open the SecurePass folder. Check your folder permissions.
pause
exit /b 1

:failed
echo SecurePass did not start. See the message above for help.
popd
pause
exit /b 1
