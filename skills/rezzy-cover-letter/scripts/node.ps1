# Run only after the user accepts the private Node installation.
$ErrorActionPreference = 'Stop'
if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') { throw 'Requires x64 Windows' }
$bin = Join-Path $HOME '.rezzy/bin'
$dir = Join-Path $bin ([Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Force -Path $dir | Out-Null
try {
  $zip = Join-Path $dir 'node.zip'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip' -OutFile $zip
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc') { throw 'Node checksum mismatch' }
  Expand-Archive $zip -DestinationPath $dir
  $node = Join-Path $dir 'node-v24.24.0-win-x64/bin/node.exe'
  if (!(Test-Path $node)) { $node = Join-Path $dir 'node-v24.24.0-win-x64/node.exe' }
  & $node --version
  if ($LASTEXITCODE -ne 0) { throw 'Node could not start' }
  Move-Item $node (Join-Path $bin 'node.exe') -Force
} finally {
  Remove-Item -LiteralPath $dir -Recurse -Force
}
