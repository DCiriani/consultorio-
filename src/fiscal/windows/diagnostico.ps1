# Ciriani Fiscal V0.2 - diagnostico local, somente leitura.
# Windows PowerShell 5.1. Nao emite notas, nao exporta chaves, nao grava dados.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($env:OS -ne 'Windows_NT') { throw 'Execute este arquivo no Windows.' }
if ($PSVersionTable.PSEdition -ne 'Desktop') { throw 'Use Windows PowerShell 5.1 (powershell.exe).' }
$base = 'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional'
Write-Host 'CIRIANI FISCAL V0.2 - SOMENTE HOMOLOGACAO / CONSULTA HEAD'
$now = Get-Date
$certs = @(Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.HasPrivateKey -and $_.NotBefore -le $now -and $_.NotAfter -gt $now })
if ($certs.Count -eq 0) {
    Write-Host 'Nenhum certificado vigente com chave privada encontrado no repositorio pessoal do usuario.'
    Write-Host 'Isso nao prova ausencia de certificado: pode estar em token, outro repositorio ou provedor.'
    return
}
for ($i=0; $i -lt $certs.Count; $i++) {
    Write-Host ('[{0}] {1} | validade: {2}' -f ($i+1), $certs[$i].GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false), $certs[$i].NotAfter.ToString('dd/MM/yyyy'))
}
Write-Host 'Os nomes acima ficam somente nesta tela. Nao envie prints com dados de outros certificados.'
$choice = Read-Host 'Digite o numero do certificado da empresa (Enter para sair)'
if ($choice -notmatch '^\d{1,4}$' -or [int]$choice -lt 1 -or [int]$choice -gt $certs.Count) { Write-Host 'Cancelado.'; return }
$cert = $certs[[int]$choice-1]
$cnpj = (Read-Host 'Digite o CNPJ do proprio consultorio (apenas numeros ou formatado)') -replace '\D',''
if ($cnpj -notmatch '^\d{14}$' -or $cnpj -match '^(\d)\1+$') { Write-Host 'CNPJ invalido (formato).'; return }
# Checagem conservadora: o nome do certificado deve conter o CNPJ informado.
# Se nao contiver, interrompe em vez de tentar outro certificado automaticamente.
$subjectDigits = $cert.Subject -replace '\D',''
if (-not $subjectDigits.Contains($cnpj)) { Write-Host 'CNPJ nao identificado no Subject. Diagnostico interrompido; revisar certificado localmente.'; return }
Write-Host 'Certificado localizado e vigente. O tipo A1/A3 ainda nao esta confirmado.'
if ((Read-Host 'Autoriza apenas duas consultas HEAD ao ambiente de testes? Digite SIM') -cne 'SIM') { Write-Host 'Cancelado.'; return }
# Identificador sintetico para consulta, nao reservado nem transmitido como DPS.
# Municipio 3170107 (Uberaba), tipo 2 (CNPJ), serie 99999, numero 15 digitos.
# Mesmo se existir, HEAD nao retorna documento nem altera dados.
$id = '3170107' + '2' + $cnpj + '99999' + '999999999999999'
$uri = $base + '/dps/' + $id
function Invoke-HeadDiagnostic {
    param([System.Security.Cryptography.X509Certificates.X509Certificate2]$ClientCert)
    $params = @{Uri=$uri;Method='Head';UseBasicParsing=$true;MaximumRedirection=0;TimeoutSec=25;ErrorAction='Stop'}
    if ($null -ne $ClientCert) { $params.Certificate=$ClientCert }
    try {
        $response = Invoke-WebRequest @params
        return ('HTTP ' + [int]$response.StatusCode)
    } catch {
        $e=$_.Exception
        if ($null -ne $e.Response) { return ('HTTP ' + [int]$e.Response.StatusCode) }
        if ($e -is [System.Net.WebException]) { return ('SEM HTTP: ' + $e.Status.ToString()) }
        return ('SEM HTTP: ' + $e.GetType().Name)
    }
}
# Nao altera validacao TLS nem segue redirecionamentos. Nenhuma resposta bruta e registrada.
$without = Invoke-HeadDiagnostic
$with = Invoke-HeadDiagnostic -ClientCert $cert
Write-Host ''
Write-Host '=== RESULTADO PARA COMPARTILHAR (SEM DADOS DO CERTIFICADO) ==='
Write-Host 'Ambiente: producao restrita; metodo HEAD; operacao somente leitura.'
Write-Host ('Sem certificado explicito: ' + $without)
Write-Host ('Com certificado selecionado: ' + $with)
Write-Host 'Nenhuma nota foi emitida.'
Write-Host 'HTTP 404 isolado nao comprova autenticacao ou rota; 401/403 exige diagnostico.'
Write-Host 'Uma diferenca entre respostas e indicio, nao prova de permissao para emitir.'
Write-Host '=== FIM ==='
