export function dataValida(v,hoje){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v>hoje)return false;const [y,m,d]=v.split("-").map(Number);const a=new Date(Date.UTC(y,m-1,d));return y>=1000&&a.getUTCFullYear()===y&&a.getUTCMonth()===m-1&&a.getUTCDate()===d}

export function descricaoRascunho(item,d,hoje){const q=item.qtd;if(!Number.isInteger(q)||q<1||q>8)return "";const ext=["","uma","duas","três","quatro","cinco","seis","sete","oito"];return "Prestação de serviço referente a "+ext[q]+(q===1?" sessão de psicoterapia.":" sessões de psicoterapia.")+(q===1&&dataValida(d.dataSessao,hoje)?" Sessão realizada: "+d.dataSessao.split("-").reverse().join("/")+".":"")}

export function pendenciasRascunho(item,d,hoje){const erros=[];if(!Number.isInteger(item.qtd)||item.qtd<1||item.qtd>8)erros.push("Quantidade paga inválida.");if(!dataValida(d.competencia,hoje))erros.push("Informe a competência fiscal.");if(item.qtd===1&&!dataValida(d.dataSessao,hoje))erros.push("Informe a data real da sessão avulsa.");return erros}

export function resumoAgenda(item){const cs=item.candidatas||[];const ms=[...new Set(cs.map(x=>x.modalidade).filter(x=>["online","presencial"].includes(x)))];return {temOnline:ms.includes("online"),temPresencial:ms.includes("presencial"),quantidade:cs.length}}

export function rascunhosIniciais(itens){const out={},usados=new Set();for(const x of itens){if(x.qtd!==1||x.sugestao?.length!==1)continue;const s=(x.candidatas||[]).find(c=>c.id===x.sugestao[0]);if(s&&!usados.has(s.id)){out[x.id]={dataSessao:s.data,sugestaoData:s.data};usados.add(s.id)}}return out}
