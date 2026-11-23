@echo off
setlocal
title Lakoh Sport backup

rem Backs up the lakoh_sport database and the uploads folder.
rem Double-click to run. WampServer (MySQL on port 3308) must be started.

set "MYSQL_BIN=C:\wamp64\bin\mysql\mysql8.4.7\bin"
set "BACKUP_DIR=%USERPROFILE%\Documents\LakohSport-Backup"
set "UPLOADS=%~dp0uploads"

rem Date and time that don't depend on Windows regional settings, e.g. 20261123-1744
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmm"') do set "STAMP=%%i"

if not exist "%MYSQL_BIN%\mysqldump.exe" (
  echo [X] mysqldump not found in %MYSQL_BIN%
  echo     If MySQL was updated in WampServer, change MYSQL_BIN at the top of this file.
  goto :fail
)

if not exist "%BACKUP_DIR%\database" mkdir "%BACKUP_DIR%\database"

echo.
echo [1/2] Backing up database lakoh_sport ...
set "SQL_FILE=%BACKUP_DIR%\database\lakoh_sport-%STAMP%.sql"
"%MYSQL_BIN%\mysqldump.exe" -h 127.0.0.1 -P 3308 -u root --single-transaction --routines --triggers --events --default-character-set=utf8mb4 --databases lakoh_sport > "%SQL_FILE%"
if errorlevel 1 (
  del "%SQL_FILE%" 2>nul
  echo [X] Database backup failed. Is WampServer started ^(icon green^)?
  goto :fail
)
findstr /c:"-- Dump completed" "%SQL_FILE%" >nul
if errorlevel 1 (
  echo [X] The database backup is incomplete: %SQL_FILE%
  goto :fail
)
echo     OK: %SQL_FILE%

echo.
echo [2/2] Copying uploads ...
robocopy "%UPLOADS%" "%BACKUP_DIR%\uploads-%STAMP%" /E /NFL /NDL /NJH /NJS /NP >nul
rem robocopy: 0-7 = success, 8+ = error
if errorlevel 8 (
  echo [X] Copying uploads failed.
  goto :fail
)
echo     OK: %BACKUP_DIR%\uploads-%STAMP%

echo.
echo Backup finished. Copy the folder below to Google Drive or an external drive:
echo   %BACKUP_DIR%
echo.
pause
exit /b 0

:fail
echo.
pause
exit /b 1
