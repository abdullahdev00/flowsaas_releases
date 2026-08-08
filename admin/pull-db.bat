@echo off
echo ==========================================
echo Pulling SQLite DB from connected Android phone...
echo ==========================================
echo.
adb exec-out "run-as com.techdine.flowsaas cat databases/flowsaas_pos_dbSQLite.db" > flowsaas_pos_dbSQLite.db
if %errorlevel% neq 0 (
    echo [ERROR] Failed to pull database. Make sure phone is connected and unlocked.
) else (
    echo [SUCCESS] Database pulled successfully!
    echo Saved to: admin\flowsaas_pos_dbSQLite.db
)
pause
