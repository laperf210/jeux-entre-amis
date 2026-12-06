# =========================================================================
#  Serveur du quiz - Quiz Party
#  - sert l'ecran animateur (http://localhost:8770/) et la page joueur
#    (http://<adresse du PC>:8770/j) sur le reseau local, sans Internet ;
#  - relaie les donnees : l'animateur envoie l'etat de la partie, les
#    telephones envoient leurs actions (rejoindre, repondre, buzzer).
#  Aucun droit administrateur n'est necessaire. Fermer la fenetre l'arrete.
# =========================================================================
param([int]$Port = 8770, [switch]$SansNavigateur)

$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$latin1 = [Text.Encoding]::GetEncoding(28591)
$utf8 = New-Object Text.UTF8Encoding($false)
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'application/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
  '.json' = 'application/json; charset=utf-8'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png';
  '.svg' = 'image/svg+xml'; '.webp' = 'image/webp'; '.ico' = 'image/x-icon'; '.webmanifest' = 'application/manifest+json'; '.txt' = 'text/plain; charset=utf-8' }

# --- etat partage (en memoire) ---
$etat = 'null'          # etat public de la partie envoye par l'animateur (JSON, transmis tel quel)
$version = 0            # augmente a chaque changement de l'etat
$dernierHote = $null    # derniere synchronisation de l'animateur
$commandes = New-Object System.Collections.ArrayList  # actions des telephones en attente pour l'animateur
$vus = @{}              # identifiant du telephone -> dernier passage

function Get-Ips {
  [Net.Dns]::GetHostAddresses([Net.Dns]::GetHostName()) |
    Where-Object { $_.AddressFamily -eq 'InterNetwork' -and -not $_.ToString().StartsWith('127.') -and -not $_.ToString().StartsWith('169.254.') } |
    ForEach-Object { $_.ToString() }
}
function Age($d) { if ($null -eq $d) { -1 } else { [int]((Get-Date) - $d).TotalSeconds } }
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }

function Send($ns, [int]$code, [string]$ctype, [byte[]]$body, [string]$extra = '') {
  $raison = @{ 200 = 'OK'; 204 = 'No Content'; 302 = 'Found'; 400 = 'Bad Request'; 403 = 'Forbidden'; 404 = 'Not Found'; 500 = 'Internal Server Error' }[$code]
  if ($null -eq $body) { $body = [byte[]]@() }
  $hdr = "HTTP/1.1 $code $raison`r`nContent-Type: $ctype`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nCache-Control: no-store`r`n" +
    "Access-Control-Allow-Origin: *`r`nAccess-Control-Allow-Headers: Content-Type`r`nAccess-Control-Allow-Methods: GET, POST, OPTIONS`r`n$extra`r`n"
  $hb = $latin1.GetBytes($hdr)
  $ns.Write($hb, 0, $hb.Length)
  if ($body.Length) { $ns.Write($body, 0, $body.Length) }
}
function SendJson($ns, [string]$json) { Send $ns 200 'application/json; charset=utf-8' $utf8.GetBytes($json) }

# --- demarrage ---
$listener = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Any, $Port)
try { $listener.Start() } catch {
  $dejaLa = $false
  try { $null = Invoke-RestMethod -Uri "http://localhost:$Port/api/info" -TimeoutSec 3; $dejaLa = $true } catch {}
  if ($dejaLa) {
    Write-Host ''
    Write-Host '  Le serveur du quiz est DEJA lance dans une autre fenetre : on l''utilise.' -ForegroundColor Green
    if (-not $SansNavigateur) { Start-Process "http://localhost:$Port/" }
    exit 0
  }
  Write-Host "Impossible d'ouvrir le port $Port : un autre programme l'utilise deja." -ForegroundColor Red
  Write-Host $_.Exception.Message
  exit 1
}
$Host.UI.RawUI.WindowTitle = "Quiz Party - serveur (port $Port)"
Write-Host ''
Write-Host '  QUIZ PARTY - serveur du quiz' -ForegroundColor Green
Write-Host '  ----------------------------'
Write-Host "  Ecran animateur (ce PC) : http://localhost:$Port/" -ForegroundColor Cyan
$ips = @(Get-Ips)
if ($ips.Count) {
  foreach ($ip in $ips) { Write-Host "  Joueurs (telephones)   : http://$ip`:$Port/j" -ForegroundColor Yellow }
} else {
  Write-Host '  (aucun reseau detecte : connectez le PC au Wi-Fi ou au partage de connexion d''un telephone)' -ForegroundColor DarkYellow
}
Write-Host ''
Write-Host '  Laissez cette fenetre ouverte pendant la partie. Pour arreter : fermez-la.'
Write-Host ''
if (-not $SansNavigateur) { Start-Process "http://localhost:$Port/" }

# --- boucle principale (une requete a la fois, toutes tres courtes) ---
while ($true) {
  if (-not $listener.Pending()) { Start-Sleep -Milliseconds 10; continue }
  $client = $listener.AcceptTcpClient()
  try {
    $client.ReceiveTimeout = 3000; $client.SendTimeout = 5000
    $ns = $client.GetStream()
    $ms = New-Object IO.MemoryStream
    $buf = New-Object byte[] 65536
    $fin = -1
    while ($fin -lt 0) {
      $n = $ns.Read($buf, 0, $buf.Length)
      if ($n -le 0) { break }
      $ms.Write($buf, 0, $n)
      $fin = $latin1.GetString($ms.ToArray()).IndexOf("`r`n`r`n")
      if ($ms.Length -gt 1MB) { break }
    }
    if ($fin -lt 0) { continue }
    $tete = $latin1.GetString($ms.ToArray(), 0, $fin)
    $lignes = $tete -split "`r`n"
    $req = $lignes[0] -split ' '
    $methode = $req[0]; $cible = $req[1]
    $len = 0
    foreach ($l in $lignes) { if ($l -match '^Content-Length:\s*(\d+)') { $len = [int]$Matches[1] } }
    while ($ms.Length -lt $fin + 4 + $len) {
      $n = $ns.Read($buf, 0, $buf.Length)
      if ($n -le 0) { break }
      $ms.Write($buf, 0, $n)
    }
    $corps = if ($len) { $utf8.GetString($ms.ToArray(), $fin + 4, [Math]::Min($len, $ms.Length - $fin - 4)) } else { '' }
    $chemin = [Uri]::UnescapeDataString(($cible -split '\?')[0])
    $requete = if ($cible.Contains('?')) { ($cible -split '\?', 2)[1] } else { '' }

    if ($methode -eq 'OPTIONS') { Send $ns 204 'text/plain' $null; continue }

    switch -Regex ($chemin) {
      '^/api/sync$' {
        # l'animateur envoie l'etat (seulement s'il a change) et recupere les actions des telephones
        $dernierHote = Get-Date
        if ($methode -eq 'POST' -and $corps.Length -and $corps -cne $etat) { $etat = $corps; $version++ }
        $cmds = ($commandes -join ',')
        $commandes.Clear()
        $liste = New-Object System.Collections.ArrayList
        foreach ($k in @($vus.Keys)) {
          $a = Age $vus[$k]
          if ($a -gt 600) { $vus.Remove($k) } else { [void]$liste.Add("`"$k`":$a") }
        }
        SendJson $ns "{`"cmds`":[$cmds],`"v`":$version,`"now`":$(NowMs),`"vus`":{$($liste -join ',')}}"
        break
      }
      '^/api/state$' {
        # un telephone lit l'etat (seulement s'il a change depuis sa version)
        if ($requete -match '(^|&)p=([A-Za-z0-9_-]{1,24})(&|$)') {
          $p = $Matches[2]
          if (-not $vus.ContainsKey($p)) { Write-Host "  $(Get-Date -Format HH:mm:ss)  telephone connecte ($p)" -ForegroundColor Green }
          $vus[$p] = Get-Date
        }
        $vu = -2
        if ($requete -match '(^|&)v=(-?\d+)') { $vu = [int]$Matches[2] }
        if ($vu -eq $version) { SendJson $ns "{`"v`":$version,`"hote`":$(Age $dernierHote),`"now`":$(NowMs),`"same`":true}" }
        else { SendJson $ns "{`"v`":$version,`"hote`":$(Age $dernierHote),`"now`":$(NowMs),`"state`":$etat}" }
        break
      }
      '^/api/cmd$' {
        $c = $corps.Trim()
        if ($methode -ne 'POST' -or -not $c.StartsWith('{') -or $c.Length -gt 10000) { Send $ns 400 'text/plain' $null; break }
        [void]$commandes.Add($c)
        if ($commandes.Count -gt 500) { $commandes.RemoveAt(0) }
        SendJson $ns '{"ok":true}'
        break
      }
      '^/api/info$' {
        $liste = (@(Get-Ips) | ForEach-Object { "`"$_`"" }) -join ','
        SendJson $ns "{`"ips`":[$liste],`"port`":$Port}"
        break
      }
      '^/j/?$' { Send $ns 302 'text/plain' $null "Location: /joueur.html`r`n"; break }
      '^/$' { Send $ns 302 'text/plain' $null "Location: /accueil.html`r`n"; break }
      default {
        # fichiers de l'application (uniquement dans le dossier du serveur)
        $f = [IO.Path]::GetFullPath((Join-Path $root $chemin.TrimStart('/')))
        if (-not $f.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { Send $ns 403 'text/plain' $null; break }
        if (Test-Path -LiteralPath $f -PathType Leaf) {
          $ext = [IO.Path]::GetExtension($f).ToLower()
          $ct = if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' }
          Send $ns 200 $ct ([IO.File]::ReadAllBytes($f))
        } else { Send $ns 404 'text/plain; charset=utf-8' $utf8.GetBytes('Introuvable') }
      }
    }
  } catch {
    try { Send $ns 500 'text/plain' $null } catch {}
  } finally {
    $client.Close()
  }
}
