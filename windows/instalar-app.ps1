# Instala o actualiza PyroHorns en Windows 10/11 con el instalador de la última compilación correcta del escritorio.
# Uso (en PowerShell, sin ser administrador):
#   irm https://raw.githubusercontent.com/JoytaHkN/PyroHorns/main/windows/instalar-app.ps1 | iex
# Necesita GitHub CLI con la sesión iniciada (gh auth login); si falta gh, lo instala con winget.
# Al final instala y enciende Tailscale si falta (para usar el PC desde el teléfono en cualquier red).
& {
  $ErrorActionPreference = 'Stop'
  $Repo = 'JoytaHkN/PyroHorns'

  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Host 'Instalando GitHub CLI…'
    winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  }
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Host 'ERROR: no se encontró GitHub CLI. Cierra y abre PowerShell y vuelve a pegar la línea.'
    return
  }

  gh auth status *> $null
  if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host 'ERROR: No hay sesión de GitHub activa.'
    Write-Host 'Ejecuta primero:  gh auth login'
    Write-Host 'Cuando termine, vuelve a pegar la misma línea.'
    return
  }

  Write-Host 'Buscando la última compilación correcta…'
  $run = gh run list --repo $Repo --workflow Escritorio --status success --limit 1 --json databaseId -q '.[0].databaseId'
  if (-not $run) {
    Write-Host 'ERROR: Todavía no hay ninguna compilación correcta del escritorio. Vuelve a intentarlo en unos minutos.'
    return
  }

  $tmp = Join-Path $env:TEMP ('pyrohorns-' + [guid]::NewGuid())
  try {
    Write-Host "Compilación encontrada: $run. Descargando el instalador…"
    gh run download $run --repo $Repo --pattern 'pyrohorns-windows-*' --dir $tmp
    $setup = Get-ChildItem $tmp -Recurse -Filter '*-instalador.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $setup) {
      Write-Host 'ERROR: Esa compilación todavía no trae el instalador de Windows (llegó con la versión del 30/12/2026). Vuelve a intentarlo cuando termine la siguiente.'
      return
    }
    Write-Host "Instalando: $($setup.Name)…"
    Start-Process $setup.FullName -ArgumentList '/S' -Wait
    Write-Host ''
    Write-Host '✓ PyroHorns instalada o actualizada correctamente.'
    Write-Host '  Ábrela desde el menú Inicio o el acceso directo del escritorio.'

    # Tailscale: la red privada para usar el PC desde el teléfono en cualquier red. Se instala si falta y se enciende.
    Write-Host ''
    $ts = "$env:ProgramFiles\Tailscale\tailscale.exe"
    if (-not (Test-Path $ts)) {
      Write-Host 'Instalando Tailscale…'
      winget install -e --accept-source-agreements --accept-package-agreements --id Tailscale.Tailscale
    }
    if (Test-Path $ts) {
      & $ts status *> $null
      if ($LASTEXITCODE -eq 0) { Write-Host '✓ Tailscale ya está encendido.' }
      else {
        Write-Host 'Encendiendo Tailscale: abre el enlace que aparece para entrar con tu cuenta (la misma del celular).'
        & $ts up
      }
    } else {
      Write-Host '  No se pudo instalar Tailscale: hazlo con el paso 1-C de Mi PC.'
    }
  } finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
