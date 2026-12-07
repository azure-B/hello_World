Set-Location $PSScriptRoot
Write-Host "Pushing slim tree (no audio/) to https://github.com/azure-B/hello_World ..."
git push -u azure azure-deploy:main --force
if ($LASTEXITCODE -eq 0) {
  Write-Host "DONE"
} else {
  Write-Host "FAILED exit=$LASTEXITCODE"
}
pause
