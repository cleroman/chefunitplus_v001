# ============================================================
#  pousser-github.ps1
#  Envoie C:\Users\asdf\Downloads\chefuniteplus_v001 vers
#  https://github.com/cleroman/chefunitplus_V001.git
# ============================================================

$ProjectPath = "C:\Users\asdf\Downloads\chefuniteplus_v001"
$RemoteUrl   = "https://github.com/cleroman/chefunitplus_V001.git"
$Branch      = "main"
$CommitMsg   = "Premier commit"

try {
    Write-Host "`n=== 1. Dossier projet ===" -ForegroundColor Cyan
    if (-not (Test-Path $ProjectPath)) {
        Write-Host "ERREUR : le dossier '$ProjectPath' n'existe pas." -ForegroundColor Red
        Get-ChildItem "C:\Users\asdf\Downloads" -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
        throw "Dossier introuvable."
    }
    Write-Host "OK : $ProjectPath" -ForegroundColor Green

    Write-Host "`n=== 2. Nettoyage du depot parasite dans C:\Users\asdf ===" -ForegroundColor Cyan
    $badGit = Join-Path "C:\Users\asdf" ".git"
    if (Test-Path $badGit) {
        Remove-Item -Recurse -Force $badGit
        Write-Host "Supprime : $badGit" -ForegroundColor Green
    } else {
        Write-Host "Aucun depot parasite dans C:\Users\asdf." -ForegroundColor Green
    }

    Write-Host "`n=== 3. Positionnement dans le projet ===" -ForegroundColor Cyan
    Set-Location $ProjectPath
    Write-Host "Dossier actif : $(Get-Location)" -ForegroundColor Green

    Write-Host "`n=== 4. Verification reseau et DNS vers github.com ===" -ForegroundColor Cyan
    $dnsOk = $false
    try {
        $dns = Resolve-DnsName -Name "github.com" -ErrorAction Stop
        if ($dns) {
            $dnsOk = $true
            Write-Host "Resolution DNS github.com : OK" -ForegroundColor Green
        }
    } catch {
        Write-Host "Echec resolution DNS github.com : $($_.Exception.Message)" -ForegroundColor Red
    }

    $tcpOk = $false
    if ($dnsOk) {
        $tcp = Test-NetConnection -ComputerName "github.com" -Port 443 -WarningAction SilentlyContinue
        $tcpOk = [bool]$tcp.TcpTestSucceeded
        if ($tcpOk) {
            Write-Host "Connexion TCP github.com:443 : OK" -ForegroundColor Green
        } else {
            Write-Host "Port 443 vers github.com : BLOQUE" -ForegroundColor Red
        }
    }

    if (-not $dnsOk -or -not $tcpOk) {
        Write-Host "`nBLOQUAGE RESEAU DETECTE : GitHub n'est pas joignable depuis cette connexion." -ForegroundColor Yellow
        Write-Host "- Coupez un eventuel VPN ou pare-feu, ou testez un partage de connexion mobile." -ForegroundColor Yellow
        Write-Host "- Configuration IP actuelle :" -ForegroundColor Cyan
        Get-NetIPConfiguration | Select-Object InterfaceAlias, IPv4Address, IPv4DefaultGateway, DNSServer | Format-Table -AutoSize
        throw "Acces reseau vers github.com indisponible."
    }

    Write-Host "`n=== 5. Initialisation Git et commit ===" -ForegroundColor Cyan
    if (-not (Test-Path (Join-Path $ProjectPath ".git"))) {
        git init | Out-Host
    } else {
        Write-Host "Depot Git local deja initialise." -ForegroundColor Green
    }

    git add . | Out-Host

    $pendingChanges = git status --porcelain
    if ($pendingChanges) {
        git commit -m $CommitMsg | Out-Host
    } else {
        $hasHead = $true
        try { git rev-parse --verify HEAD 2>$null | Out-Null } catch { $hasHead = $false }
        if (-not $hasHead) {
            throw "Aucun fichier a commiter dans le dossier."
        }
        Write-Host "Commit local deja present et a jour." -ForegroundColor Green
    }

    Write-Host "`n=== 6. Branche '$Branch' et remote 'origin' ===" -ForegroundColor Cyan
    git branch -M $Branch | Out-Host

    $existingRemotes = git remote 2>$null
    if ($existingRemotes -contains "origin") {
        git remote set-url origin $RemoteUrl | Out-Host
    } else {
        git remote add origin $RemoteUrl | Out-Host
    }
    git remote -v | Out-Host

    Write-Host "`n=== 7. Push vers GitHub ===" -ForegroundColor Cyan
    Write-Host "Si demande : Username = cleroman / Password = votre Personal Access Token GitHub." -ForegroundColor Yellow
    git push -u origin $Branch | Out-Host

    if ($LASTEXITCODE -ne 0) {
        throw "La commande 'git push' a echoue (code $LASTEXITCODE)."
    }

    Write-Host "`n=== REUSSI : PROJET ENVOYE SUR GITHUB ===" -ForegroundColor Green
    Write-Host "URL : https://github.com/cleroman/chefunitplus_V001" -ForegroundColor Cyan
}
catch {
    Write-Host "`nARRET : $($_.Exception.Message)" -ForegroundColor Red
}
finally {
    Write-Host ""
    Read-Host "Appuyez sur Entree pour terminer" | Out-Null
}
