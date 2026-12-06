param(
    [ValidateSet("Install", "Uninstall", "Status")]
    [string]$Action = "Install",
    [string[]]$ShortcutDirs = @()
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$backupPath = Join-Path $rootDir "backup-shortcuts.json"
$launcherVbs = Join-Path $scriptDir "auto-launch.vbs"
$wscriptExe = Join-Path $env:SystemRoot "System32\wscript.exe"
$agyExe = Join-Path $env:LOCALAPPDATA "Programs\antigravity\Antigravity.exe"

if (-not $ShortcutDirs -or $ShortcutDirs.Count -eq 0) {
    $ShortcutDirs = @(
        [Environment]::GetFolderPath("Desktop"),
        [Environment]::GetFolderPath("StartMenu"),
        (Join-Path $env:APPDATA "Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar")
    )
}

$ws = New-Object -ComObject WScript.Shell

function Find-AntigravityShortcuts {
    $found = @()
    foreach ($dir in $ShortcutDirs) {
        if ($dir -and (Test-Path $dir)) {
            $items = Get-ChildItem -Path $dir -Recurse -Filter "*antigravity*.lnk" -ErrorAction SilentlyContinue
            foreach ($item in $items) {
                if ($item.Name -like "*汉化*") { continue }
                $found += $item.FullName
            }
        }
    }
    return ($found | Select-Object -Unique)
}

function Test-ShortcutPatched($sc) {
    return ($sc.TargetPath -like "*wscript.exe" -and $sc.Arguments -like "*auto-launch.vbs*")
}

if ($Action -eq "Status") {
    $shortcuts = Find-AntigravityShortcuts
    $patched = 0
    $total = 0
    foreach ($lnk in $shortcuts) {
        $total++
        $sc = $ws.CreateShortcut($lnk)
        if (Test-ShortcutPatched $sc) { $patched++ }
    }
    [PSCustomObject]@{
        installed = ($patched -gt 0)
        patchedCount = $patched
        totalCount = $total
        hasBackup = (Test-Path $backupPath)
    } | ConvertTo-Json -Compress
    exit 0
}

if ($Action -eq "Install") {
    if (-not (Test-Path $launcherVbs)) {
        throw "未找到静默启动脚本: $launcherVbs"
    }

    $shortcuts = Find-AntigravityShortcuts
    if ($shortcuts.Count -eq 0) {
        # No existing Antigravity shortcut found; create one on first directory (Desktop)
        $desktopDir = $ShortcutDirs[0]
        $newLnk = Join-Path $desktopDir "Antigravity.lnk"
        $shortcuts = @($newLnk)
    }

    $backups = @()
    if (Test-Path $backupPath) {
        try {
            $existing = Get-Content $backupPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($existing) { $backups = @($existing) }
        } catch {
            $backups = @()
        }
    }

    $updated = 0
    foreach ($lnk in $shortcuts) {
        $existed = Test-Path $lnk
        $sc = $ws.CreateShortcut($lnk)

        if ($existed -and -not (Test-ShortcutPatched $sc)) {
            $alreadyBacked = $backups | Where-Object { $_.path -eq $lnk }
            if (-not $alreadyBacked) {
                $backups += [PSCustomObject]@{
                    path = $lnk
                    existed = $true
                    targetPath = $sc.TargetPath
                    arguments = $sc.Arguments
                    workingDirectory = $sc.WorkingDirectory
                    iconLocation = $sc.IconLocation
                    description = $sc.Description
                }
            }
        } elseif (-not $existed) {
            $backups += [PSCustomObject]@{
                path = $lnk
                existed = $false
                targetPath = $agyExe
                arguments = ""
                workingDirectory = (Split-Path -Parent $agyExe)
                iconLocation = "$agyExe,0"
                description = "Antigravity"
            }
        }

        $sc.TargetPath = $wscriptExe
        $sc.Arguments = "//B //NoLogo `"$launcherVbs`""
        $sc.WorkingDirectory = $rootDir
        if (Test-Path $agyExe) {
            $sc.IconLocation = "$agyExe,0"
        }
        $sc.Description = "Antigravity（已启用外置中文汉化，随软件关闭自动退出）"
        $sc.Save()
        $updated++
        Write-Host "[已接管] $lnk"
    }

    $backups | ConvertTo-Json -Depth 4 | Set-Content -Path $backupPath -Encoding UTF8
    Write-Host ""
    Write-Host "安装完成！共接管 $updated 个 Antigravity 快捷方式（原始配置已备份至 backup-shortcuts.json）。"
    Write-Host "以后直接双击桌面或开始菜单中的 Antigravity 图标即可自动汉化，关闭反重力后汉化服务会自动退出！"
    exit 0
}

if ($Action -eq "Uninstall") {
    if (-not (Test-Path $backupPath)) {
        # Fallback: restore any patched shortcuts directly to Antigravity.exe
        $shortcuts = Find-AntigravityShortcuts
        $restored = 0
        foreach ($lnk in $shortcuts) {
            $sc = $ws.CreateShortcut($lnk)
            if (Test-ShortcutPatched $sc) {
                $sc.TargetPath = $agyExe
                $sc.Arguments = ""
                $sc.WorkingDirectory = (Split-Path -Parent $agyExe)
                if (Test-Path $agyExe) { $sc.IconLocation = "$agyExe,0" }
                $sc.Description = ""
                $sc.Save()
                $restored++
                Write-Host "[已还原] $lnk"
            }
        }
        Write-Host "还原完成，共恢复 $restored 个快捷方式。"
        exit 0
    }

    $backups = @(Get-Content $backupPath -Raw -Encoding UTF8 | ConvertFrom-Json)
    $restored = 0
    foreach ($b in $backups) {
        if (-not $b.path) { continue }
        if ($b.existed -eq $false) {
            if (Test-Path $b.path) {
                Remove-Item -Path $b.path -Force
                Write-Host "[已移除新建快捷方式] $($b.path)"
                $restored++
            }
        } else {
            $sc = $ws.CreateShortcut($b.path)
            $sc.TargetPath = $b.targetPath
            $sc.Arguments = if ($b.arguments) { $b.arguments } else { "" }
            $sc.WorkingDirectory = if ($b.workingDirectory) { $b.workingDirectory } else { "" }
            if ($b.iconLocation) { $sc.IconLocation = $b.iconLocation }
            $sc.Description = if ($b.description) { $b.description } else { "" }
            $sc.Save()
            Write-Host "[已无损还原] $($b.path)"
            $restored++
        }
    }

    Remove-Item -Path $backupPath -Force -ErrorAction SilentlyContinue
    Write-Host ""
    Write-Host "卸载还原完成！共恢复 $restored 个快捷方式，已完全恢复为安装前状态。"
    exit 0
}
