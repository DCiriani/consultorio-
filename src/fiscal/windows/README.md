# V0.2 — diagnóstico do certificado no Windows

O teste é local, voluntário e exclusivamente de leitura em produção restrita.
Não requer acesso ao Firebase, senha, arquivo PFX ou chave privada exportada.
Não usar execução como administrador, nem desativar validação TLS ou política de segurança.
O arquivo não foi executado em Windows nesta etapa: revisão estática apenas.

## Executar
1. Abra Windows PowerShell 5.1 no mesmo usuário que usa o Chrome para emitir NFS-e.
2. Revise `diagnostico.ps1`. Execute a partir da pasta deste repositório: `& .\src\fiscal\windows\diagnostico.ps1`
3. Se a política de execução bloquear, não a altere globalmente; solicite revisão e execução local autorizada.
4. Selecione o certificado da empresa e digite o CNPJ localmente. Confirme apenas a consulta.
5. Compartilhe somente o bloco RESULTADO, não nomes, identificadores, certificados ou senhas.

O diagnóstico lista certificados vigentes com chave privada do repositório pessoal do usuário. Se não localizar, pode ser outro repositório, token ou provedor. O filtro conservador verifica se o Subject contém o CNPJ digitado; isso não substitui validação formal ICP-Brasil. Não determina A1/A3 nem comprova acesso à chave para assinatura.

A consulta é HEAD /dps/{id}, documentada oficialmente, com identificador sintético da própria empresa. A URL base deriva do endereço oficial Swagger de produção restrita v1.01. O Swagger não pôde ser aberto nesta sessão; a rota efetiva ainda deve ser confirmada localmente. Um HTTP 404 pode indicar inexistência ou rota incorreta. Nenhum retorno isolado prova autorização de emissão. O teste não executa POST, não reserva DPS, não consulta produção e não segue redirecionamentos. Não altera a política TLS.

Fontes:
- https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao
- https://www.gov.br/nfse/pt-br/biblioteca/perguntas-frequentes (26.4)
- https://www.gov.br/nfse/pt-br/noticias/releases-1-2-e-3-em-producao

Próximo marco após resultado: confirmar rota, leiaute, autorização do CNPJ e parâmetros municipais, desenvolver assinatura local e validar DPS exclusivamente em homologação. Sem liberação de emissão real.
