# Assistant de liaison directe : cree un reseau Wi-Fi temporaire depuis ce PC (point d'acces mobile Windows).
# Lit un ordre JSON par ligne sur l'entree standard, repond par une ligne JSON.
# La configuration ne vaut que pour la session : les reglages Windows de la personne ne changent pas.
# (Fichier volontairement sans accents : PowerShell 5.1 lit l'UTF-8 sans BOM comme de l'ANSI.)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
[void][Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
[void][Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]

function Wait-Operation($operation) {
    $tache = $asTask.MakeGenericMethod([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult]).Invoke($null, @($operation))
    if (-not $tache.Wait(35000)) { throw 'Windows ne repond pas' }
    if ("$($tache.Result.Status)" -ne 'Success') { throw "$($tache.Result.Status) $($tache.Result.AdditionalErrorMessage)".Trim() }
}

function Get-Gestionnaire {
    $profil = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
    if (-not $profil) { throw 'NoConnection' }
    [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profil)
}

$gestionnaire = $null
$aNous = $false

while ($null -ne ($ligne = [Console]::In.ReadLine())) {
    $reponse = @{}
    try {
        $ordre = $ligne | ConvertFrom-Json
        if (-not $gestionnaire) { $gestionnaire = Get-Gestionnaire }
        switch ($ordre.action) {
            'demarrer' {
                if ("$($gestionnaire.TetheringOperationalState)" -eq 'On') {
                    # La personne avait deja ouvert son point d'acces : on l'utilise tel quel et on ne le fermera pas.
                    $actuel = $gestionnaire.GetCurrentAccessPointConfiguration()
                    $reponse.ssid = $actuel.Ssid
                    $reponse.cle = $actuel.Passphrase
                }
                else {
                    $c = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringSessionAccessPointConfiguration, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]::new()
                    $c.Ssid = $ordre.ssid
                    $c.Passphrase = $ordre.cle
                    $cinq = [Windows.Networking.NetworkOperators.TetheringWiFiBand]::FiveGigahertz
                    if ($gestionnaire.GetCurrentAccessPointConfiguration().IsBandSupported($cinq)) { $c.Band = $cinq }
                    Wait-Operation $gestionnaire.StartTetheringAsync($c)
                    $aNous = $true
                    $reponse.ssid = $ordre.ssid
                    $reponse.cle = $ordre.cle
                }
            }
            'arreter' {
                if ($aNous) { Wait-Operation $gestionnaire.StopTetheringAsync(); $aNous = $false }
            }
            # Prepare la configuration sans rien allumer, pour les essais.
            'verifier' {
                $c = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringSessionAccessPointConfiguration, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]::new()
                $c.Ssid = $ordre.ssid
                $c.Passphrase = $ordre.cle
                $c.Band = [Windows.Networking.NetworkOperators.TetheringWiFiBand]::FiveGigahertz
                $reponse.verifie = "$($c.Ssid) / $($c.Band) / $($c.AuthenticationKind)"
            }
        }
        $reponse.etat = "$($gestionnaire.TetheringOperationalState)"
        $reponse.clients = @($gestionnaire.GetTetheringClients()).Count
    }
    catch {
        $erreur = $_.Exception
        while ($erreur.InnerException) { $erreur = $erreur.InnerException }
        $reponse.erreur = $erreur.Message
        $gestionnaire = $null
    }
    # ConvertTo-Json garde les accents : on les echappe pour rester en ASCII sur le tuyau.
    $json = $reponse | ConvertTo-Json -Compress
    [Console]::Out.WriteLine([regex]::Replace($json, '[^\x00-\x7f]', { param($m) '\u{0:x4}' -f [int][char]$m.Value }))
    [Console]::Out.Flush()
}

if ($aNous -and $gestionnaire) { try { Wait-Operation $gestionnaire.StopTetheringAsync() } catch {} }
