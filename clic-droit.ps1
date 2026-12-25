# Ajoute ou retire « Passer à l'iPhone » du clic droit de Windows, pour les fichiers et les dossiers.
#   .\clic-droit.ps1                     ajoute l'entrée
#   .\clic-droit.ps1 -Retirer            la retire
#   .\clic-droit.ps1 -MenuComplet oui    Windows 11 montre tout le menu dès le clic droit (non : menu court d'origine)
# Tout est rangé dans HKCU : rien ne touche les autres comptes ni ne demande les droits d'administrateur.
param([switch]$Retirer, [ValidateSet('oui', 'non')][string]$MenuComplet)
$ErrorActionPreference = 'Stop'
$verbe = 'HKCU:\Software\Classes\AllFilesystemObjects\shell\SabiPassPass'
$court = 'HKCU:\Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}'

if ($MenuComplet -eq 'oui') {
    New-Item "$court\InprocServer32" -Force | Out-Null
    Set-Item "$court\InprocServer32" ''
    'Menu complet : oui, au prochain démarrage de l''Explorateur.'
} elseif ($MenuComplet -eq 'non') {
    if (Test-Path $court) { Remove-Item $court -Recurse }
    'Menu complet : non, au prochain démarrage de l''Explorateur.'
} elseif ($Retirer) {
    if (Test-Path $verbe) { Remove-Item $verbe -Recurse }
    'Entrée retirée.'
} else {
    $python = (New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Desktop'))\Sabi Pass Pass.lnk").TargetPath
    New-Item "$verbe\command" -Force | Out-Null
    Set-Item $verbe "Passer à l'iPhone"
    Set-ItemProperty $verbe Icon "$PSScriptRoot\sabi-pass-pass.ico"
    Set-ItemProperty $verbe Position 'Top'
    Set-Item "$verbe\command" "`"$python`" `"$PSScriptRoot\lanceur.pyw`" --clic `"%1`""
    'Entrée ajoutée.'
}
