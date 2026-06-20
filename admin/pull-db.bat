@echo off
echo ==========================================
echo Pulling SQLite DB from connected Android phone...
echo ==========================================
echo.
adb exec-out "run-as com.techdine.flowsaas cat databases/hafizsons_pos_dbSQLite.db" > hafizsons_pos_dbSQLite.db
if %errorlevel% neq 0 (
    echo [ERROR] Failed to pull database. Make sure phone is connected and unlocked.
) else (
    echo [SUCCESS] Database pulled successfully!
    echo Saved to: admin\hafizsons_pos_dbSQLite.db
)
pause
