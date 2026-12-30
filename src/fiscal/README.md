# Ciriani Fiscal — V0.1 (base de validação)
 
Status: protótipo isolado; emissão real desabilitada. Nenhuma alteração em App.jsx, banco, credenciais ou portal fiscal.
 
## Testar localmente
`node src/fiscal/modelo.test.mjs`
 
## Contrato da preparação
`prepararRascunho({registro,pacientes,titulares,confirmacao})` recebe apenas projeções fiscais mínimas, sem prontuário, anotações clínicas ou contatos de emergência. Usa o CPF exato normalizado; nome divergente ou CPF duplicado bloqueia. O titular é obtido pelo titularId do pagamento e precisa ter vínculo com o paciente. O endereço vem do próprio cadastro do tomador, nunca do paciente por substituição. Nome, CPF válido, CEP (formato), logradouro, número, bairro, cidade e UF são obrigatórios. Complemento é opcional. Validação de CEP/código IBGE e consistência do endereço dependem da futura integração. A versão aceita somente CPF, não CNPJ do tomador. Não usa busca por nome para decidir automaticamente.
 
A confirmação humana exige tomador/contratante, modalidade, competência e sessões vinculadas. Não assume a quantidade pelo valor nem pela agenda. Para avulsa, exige data de sessão. Modelo de descrição de múltiplas sessões não lista datas. O código aceita quantidade inteira de 1 a 99 nesta fase. Valor brasileiro positivo em texto, convertido a centavos. O status nfEmitida precisa ser false explicitamente. Rascunho validado não significa documento emitível. O módulo não reserva registros nem emite documento; não existe proteção transacional contra concorrência nesta fase.
 
## Modelo de referência
Parâmetros extraídos de nota presencial de novembro/2026 e respectivo XML; nenhum documento original, CPF, endereço ou certificado real deve ir para o repositório. Códigos preservados como referência histórica; modelo não autoriza emissão futura sem checagem de leiaute, parametrização municipal e vigência, especialmente para 2027. A modalidade online e destinatário diferente do tomador estão bloqueados até validação de seus respectivos modelos. Nenhuma alteração tributária automática pela IA. Não copiar identificadores DPS/NFS-e, número, assinatura ou alíquotas calculadas pela SEFIN da nota anterior.
 
## Próximos marcos e critérios de liberação
1. Revisar autenticação, regras Firestore e permissões fiscais antes de conectar dados reais; repositório atualmente público, evitar qualquer dado real em commits, logs ou fixtures.
2. Identificar certificado no Windows sem exportar chave privada; implementar agente local com autenticação forte, autorização explícita, comunicação segura e mínimo acesso. Não transmitir a chave ao servidor ou ao ChatGPT.
3. Confirmar API SEFIN e parâmetros municipais vigentes em https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao ; validar leiaute e XSD aplicáveis. Testar somente produção restrita com dados permitidos pelo ambiente.
4. Validar DPS, assinatura, autenticação, retorno de autorização e recuperação após timeout. Numeração própria conforme documentação oficial.
5. Criar aba fiscal com projeção mínima de pacientes, titulares e pagamentos, vínculo explícito com sessões, confirmação de competência e tomador. Suportar agrupamento de pagamentos depois de especificar regras de negócio. Não ler evoluções clínicas. Usar identificadores estáveis e mapear municípios. Validar atendimento online e destinatário diferente com contabilidade.
6. Criar armazenamento protegido de PDF/XML, autorização individual e lote, trilha de auditoria, reserva transacional dos pagamentos, chave idempotente e reconciliação antes de qualquer reenvio. Só marcar nfEmitida após autorização oficial confirmada. Bloquear notas antigas marcadas como emitidas até reconciliação.
7. Testar segurança, homologar com contabilidade e obter autorização expressa antes de publicar ou habilitar produção. Integração ChatGPT posterior, sem acesso a prontuário nem credenciais.
 
A V0.1 não foi conectada à interface, ao Firebase ou à API. Não houve emissão fiscal.