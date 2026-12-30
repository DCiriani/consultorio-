# Ciriani Fiscal V0.3 - prova local de assinatura, sem rede e sem DPS.
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or $PSVersionTable.PSEdition -ne 'Desktop') { throw 'Use Windows PowerShell 5.1.' }
$now = Get-Date
$certs = @(Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.HasPrivateKey -and $_.NotBefore -le $now -and $_.NotAfter -gt $now })
if ($certs.Count -eq 0) { Write-Host 'Nenhum certificado vigente com chave privada no repositorio pessoal.'; return }
for ($i=0; $i -lt $certs.Count; $i++) {
    Write-Host ('[{0}] {1} | validade: {2}' -f ($i+1), $certs[$i].GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false), $certs[$i].NotAfter.ToString('dd/MM/yyyy'))
}
$choice = Read-Host 'Numero do certificado da empresa (Enter cancela)'
if ($choice -notmatch '^\d{1,4}$' -or [int]$choice -lt 1 -or [int]$choice -gt $certs.Count) { Write-Host 'Cancelado.'; return }
$cert = $certs[[int]$choice-1]
$cnpj = (Read-Host 'CNPJ do proprio consultorio') -replace '\D',''
if ($cnpj -notmatch '^\d{14}$' -or $cnpj -match '^(\d)\1+$' -or -not (($cert.Subject -replace '\D','').Contains($cnpj))) { Write-Host 'CNPJ nao corresponde ao Subject ou formato invalido. Cancelado.'; return }
if ((Read-Host 'Autoriza assinar exclusivamente uma mensagem aleatoria de diagnostico local, sem valor fiscal? Digite SIM') -cne 'SIM') { Write-Host 'Cancelado.'; return }
$private = $null
$public = $null
$rng = $null
$result = 'NAO CONCLUIDO'
$tamper = 'NAO CONCLUIDO'
try {
    $private = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
    $public = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPublicKey($cert)
    if ($null -eq $private -or $null -eq $public) { throw 'Certificado RSA indisponivel.' }
    $nonce = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($nonce)
    # Mensagem de dominio exclusivo do teste: nao e XML, DPS, documento ou autorizacao.
    $prefix = [System.Text.Encoding]::UTF8.GetBytes('CIRIANI-FISCAL-TESTE-LOCAL-SEM-VALOR-FISCAL-V03:')
    [byte[]]$message = $prefix + $nonce
    $hash = [System.Security.Cryptography.HashAlgorithmName]::SHA256
    $padding = [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
    $signature = $private.SignData($message,$hash,$padding)
    if ($public.VerifyData($message,$signature,$hash,$padding)) { $result = 'APROVADO' } else { $result = 'REPROVADO' }
    [byte[]]$changed = $message.Clone()
    $changed[$changed.Length-1] = $changed[$changed.Length-1] -bxor 1
    if (-not $public.VerifyData($changed,$signature,$hash,$padding)) { $tamper = 'APROVADO' } else { $tamper = 'REPROVADO' }
} catch {
    # Nao exibir mensagens detalhadas do provedor, identificadores ou material criptografico.
    $result = 'FALHA LOCAL: ' + $_.Exception.GetType().Name
} finally {
    if ($null -ne $rng) { $rng.Dispose() }
    if ($null -ne $private) { $private.Dispose() }
    if ($null -ne $public) { $public.Dispose() }
}
Write-Host '=== RESULTADO COMPARTILHAVEL ==='
Write-Host ('Assinatura RSA/SHA-256 e verificacao: ' + $result)
Write-Host ('Rejeicao da mensagem alterada: ' + $tamper)
Write-Host 'Sem rede, sem DPS, sem exportacao de chave, sem nota fiscal.'
Write-Host 'Este teste nao confirma conformidade XMLDSig nem autorizacao SEFIN.'
Write-Host '=== FIM ==='
