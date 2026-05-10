@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if not exist data mkdir data
set LOG=data\smoke-test.log

echo LocalProxy Smoke Test > "%LOG%"
echo Time: %DATE% %TIME% >> "%LOG%"
echo. >> "%LOG%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $base='http://127.0.0.1:15721'; Write-Host 'GET /healthz'; $health = Invoke-RestMethod \"$base/healthz\"; $health | ConvertTo-Json -Depth 5; $expectedBaseUrl = 'base_url = \"http://127.0.0.1:' + $health.serverPort + '/v1\"'.Replace('\', ''); Write-Host 'GET /admin/export/cc-switch'; $cc = Invoke-RestMethod \"$base/admin/export/cc-switch\"; if (-not $cc.authJsonSnippet) { throw 'authJsonSnippet missing' }; if (-not $cc.configTomlSnippet) { throw 'configTomlSnippet missing' }; $auth = $cc.authJsonSnippet | ConvertFrom-Json; if ($auth.OPENAI_API_KEY -ne 'localproxy') { throw 'authJsonSnippet mismatch' }; if ($cc.configTomlSnippet -match 'localproxy-default') { throw 'localproxy-default should not appear' }; if ($cc.configTomlSnippet -match 'modelAliases') { throw 'modelAliases should not appear' }; if ((-not $cc.configTomlSnippet.Contains('[model_providers.localproxy-deepseek]')) -and (-not $cc.configTomlSnippet.Contains('[model_providers.localproxy-mimo]'))) { throw 'model provider section missing' }; if (-not $cc.configTomlSnippet.Contains('wire_api = \"responses\"'.Replace('\', ''))) { throw 'wire_api missing' }; if ($cc.configTomlSnippet -notmatch 'requires_openai_auth = true') { throw 'requires_openai_auth missing' }; if (-not $cc.configTomlSnippet.Contains($expectedBaseUrl)) { throw 'base_url missing' }; $cc | ConvertTo-Json -Depth 8; Write-Host 'POST /v1/responses probe'; $resp = Invoke-RestMethod \"$base/v1/responses\" -Method Post -ContentType 'application/json' -Body '{\"model\":\"deepseek-v4-flash\",\"stream\":false}'; if ($resp.object -ne 'response') { throw 'responses object mismatch' }; if ($resp.model -ne 'deepseek-v4-flash') { throw 'responses model mismatch' }; if ($resp.error) { throw 'responses error should be empty' }; $resp | ConvertTo-Json -Depth 8; Write-Host 'POST /v1/responses live'; $liveBody = @{ model = 'deepseek-v4-flash'; stream = $false; input = @(@{ role = 'developer'; content = 'Always answer briefly.' }, @{ role = 'user'; content = 'hello' }) } | ConvertTo-Json -Depth 8; $live = Invoke-RestMethod \"$base/v1/responses\" -Method Post -ContentType 'application/json' -Body $liveBody; if ($live.object -ne 'response') { throw 'live responses object mismatch' }; if ($live.model -ne 'deepseek-v4-flash') { throw 'live responses model mismatch' }; if (-not $live.output_text) { throw 'live responses output_text missing' }; $live | ConvertTo-Json -Depth 8; Write-Host 'POST /v1/chat/completions probe'; $chat = Invoke-RestMethod \"$base/v1/chat/completions\" -Method Post -ContentType 'application/json' -Body '{\"model\":\"deepseek-v4-flash\",\"messages\":[]}'; if (-not $chat.choices) { throw 'chat choices missing' }; if ($chat.model -ne 'deepseek-v4-flash') { throw 'chat model mismatch' }; if ($chat.error) { throw 'chat error should be empty' }; $chat | ConvertTo-Json -Depth 8; Write-Host 'Smoke test passed.'" >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FAIL: smoke test failed. See %LOG%
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

echo OK: smoke test passed.
echo Log: %LOG%
if /I not "%LOCALPROXY_AUTO%"=="1" pause
