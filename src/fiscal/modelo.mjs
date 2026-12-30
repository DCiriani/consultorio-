// Módulo fiscal isolado. Não consulta banco, não transmite DPS, não emite NFS-e.
export const MODELO = Object.freeze({
  "versao": "1.0",
  "referencia": "NFS-e de novembro de 2026; modelo presencial",
  "emissaoReal": false,
  "cLocEmi": "3170107",
  "cLocPrestacao": "3170107",
  "opSimpNac": "3",
  "regApTribSN": "1",
  "regEspTrib": "0",
  "tpEmit": "1",
  "cTribNac": "041601",
  "cNBS": "123019800",
  "tribISSQN": "1",
  "tpRetISSQN": "1",
  "pisCofinsCST": "00",
  "tpRetPisCofins": "0",
  "pTotTribSN": "6.00",
  "finNFSe": "0",
  "indFinal": "0",
  "cIndOp": "030101",
  "indDest": "0",
  "ibsCbsCST": "200",
  "cClassTrib": "200029"
});
function digits(v){return String(v??"").replace(/\D/g,"")}

function normal(v){return String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toUpperCase()}

function cpfValido(v){const x=digits(v);if(x.length!==11||/^(\d)\1+$/.test(x))return false;for(let n=9;n<=10;n++){let soma=0;for(let i=0;i<n;i++)soma+=Number(x[i])*(n+1-i);let d=(soma*10)%11;if(d===10)d=0;if(d!==Number(x[n]))return false}return true}

function dataISO(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v}

function centavos(v){if(typeof v!=="string")return null;const s=v.trim();if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))return null;const [a,b=""]=s.replace(/\./g,"").split(",");const n=Number(a)*100+Number(b.padEnd(2,"0"));return Number.isSafeInteger(n)&&n>0?n:null}

function porExtenso(n){const u=["","uma","duas","três","quatro","cinco","seis","sete","oito","nove","dez","onze","doze","treze","quatorze","quinze","dezesseis","dezessete","dezoito","dezenove"];const d=["","","vinte","trinta","quarenta","cinquenta","sessenta","setenta","oitenta","noventa"];return n<20?u[n]:d[Math.floor(n/10)]+(n%10?" e "+u[n%10]:"")}

function enderecoFiscal(p){const a={cep:digits(p?.cep),logradouro:String(p?.logradouro??"").trim(),numero:String(p?.numero??"").trim(),bairro:String(p?.bairro??"").trim(),cidade:String(p?.cidade??"").trim(),estado:normal(p?.estado),complemento:String(p?.complemento??"").trim()};const ufs="AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");const generico=v=>!v||/^(?:-|—|n\/a|na|não informado|nao informado|desconhecido|null|undefined)$/i.test(v);const faltam=Object.entries(a).filter(([k,v])=>k!=="complemento"&&generico(v)).map(([k])=>k);if(!/^\d{8}$/.test(a.cep)||/^0+$/.test(a.cep))faltam.push("cep");if(!ufs.includes(a.estado))faltam.push("estado");return {endereco:a,faltam:[...new Set(faltam)]}}

function prepararRascunho({registro,pacientes=[],titulares=[],confirmacao={}}={}){const erros=[];const falha=(codigo)=>{if(!erros.includes(codigo))erros.push(codigo)};if(!registro?.id)falha("PAGAMENTO_SEM_ID");if(registro?.nfEmitida!==false)falha("STATUS_NF_NAO_PENDENTE");const valorCentavos=centavos(registro?.valor);if(valorCentavos===null)falha("VALOR_INVALIDO");const cpf=digits(registro?.cpf);const matches=pacientes.filter(p=>digits(p.cpf)===cpf);const paciente=cpfValido(cpf)&&matches.length===1?matches[0]:null;if(!paciente)falha("PACIENTE_CPF_NAO_UNICO_OU_INVALIDO");if(paciente&&normal(registro.nome)!==normal(paciente.nome))falha("NOME_PACIENTE_DIVERGENTE");let tomador=null;
if(registro?.titularId===null){tomador=paciente}else if(typeof registro?.titularId==="string"&&registro.titularId){const ts=titulares.filter(t=>t.id===registro.titularId);const t=ts.length===1?ts[0]:null;if(!t||!paciente||t.pacienteId!==paciente.id)falha("TITULAR_VINCULO_INVALIDO");else{const tc=digits(t.cpf);const ps=pacientes.filter(p=>digits(p.cpf)===tc);if(!cpfValido(tc)||ps.length!==1)falha("TITULAR_CPF_NAO_UNICO_OU_INVALIDO");else if(normal(t.nome)!==normal(ps[0].nome))falha("NOME_TITULAR_DIVERGENTE");else tomador=ps[0]}}else falha("TITULAR_NAO_DEFINIDO");
if(!tomador||!String(tomador.nome??"").trim()||!cpfValido(tomador.cpf))falha("TOMADOR_INVALIDO");const a=enderecoFiscal(tomador);if(a.faltam.length)falha("ENDERECO_INCOMPLETO_OU_INVALIDO");if(confirmacao.tomadorConfirmado!==true)falha("CONFIRMAR_CONTRATANTE");if(tomador&&paciente&&digits(tomador.cpf)!==digits(paciente.cpf))falha("MODELO_DESTINATARIO_DIFERENTE_PENDENTE");if(confirmacao.modalidade!=="presencial")falha("MODALIDADE_NAO_VALIDADA");if(!dataISO(confirmacao.competencia))falha("COMPETENCIA_INVALIDA");if(confirmacao.competenciaConfirmada!==true)falha("CONFIRMAR_COMPETENCIA");const n=confirmacao.quantidade;const quantidadeOk=Number.isInteger(n)&&n>=1&&n<=99;if(!quantidadeOk||confirmacao.sessoesConfirmadas!==true)falha("CONFIRMAR_SESSOES");if(n===1&&!dataISO(confirmacao.dataSessao))falha("DATA_SESSAO_AVULSA_INVALIDA");const descricao=quantidadeOk&&(n!==1||dataISO(confirmacao.dataSessao))?"Prestação de serviço referente a "+porExtenso(n)+(n===1?" sessão de psicoterapia. Sessão realizada: "+confirmacao.dataSessao.split("-").reverse().join("/")+".":" sessões de psicoterapia."):null;
return {status:erros.length?"bloqueado":"rascunho_validado",erros,camposEnderecoPendentes:a.faltam,emissaoReal:false,rascunho:erros.length?null:{pagamentoId:registro.id,modeloVersao:MODELO.versao,competencia:confirmacao.competencia,quantidade:n,descricao,valorCentavos,tomador:{nome:tomador.nome,cpf:digits(tomador.cpf),...a.endereco}}}}
export { prepararRascunho, cpfValido, enderecoFiscal };
