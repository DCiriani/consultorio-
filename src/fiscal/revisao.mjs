export function selecionaveis(fila){
 const counts=new Map();
 for(const x of fila)counts.set(x.id,(counts.get(x.id)||0)+1);
 return fila.filter(x=>x.status==="dados"&&typeof x.id==="string"&&x.id.trim()&&counts.get(x.id)===1);
}

export function selecionarVisiveis(fila){return selecionaveis(fila).map(x=>x.id)}

export function montarRevisao(fila,ids,registros,pacientes,titulares){
 const elegiveis=selecionaveis(fila);
 const escolhidos=elegiveis.filter(x=>ids.includes(x.id));
 if(!escolhidos.length||new Set(ids).size!==ids.length||escolhidos.length!==ids.length)throw Error("SELECAO_ALTERADA");
 const norm=v=>typeof v==="string"?v.replace(/\D/g,""):"";
 return escolhidos.map(x=>{
  const regs=registros.filter(r=>r.id===x.id);
  if(regs.length!==1||regs[0].nfEmitida!==false)throw Error("PAGAMENTO_ALTERADO");
  const r=regs[0];const ps=pacientes.filter(p=>r.pacienteId?p.id===r.pacienteId:norm(p.cpf)===norm(r.cpf));
  if(ps.length!==1||!norm(r.cpf)||norm(ps[0].cpf)!==norm(r.cpf))throw Error("PACIENTE_ALTERADO");
  const p=ps[0];const ts=r.titularId===null?[p]:titulares.filter(t=>t.id===r.titularId&&t.pacienteId===p.id);
  if(ts.length!==1)throw Error("TOMADOR_ALTERADO");
  const t=ts[0];const campos=["nome","cpf","cep","logradouro","numero","complemento","bairro","cidade","estado"];
  const tomador=Object.fromEntries(campos.map(k=>[k,typeof t[k]==="string"?t[k].trim():""]));
  if(!campos.filter(k=>k!=="complemento").every(k=>tomador[k]))throw Error("TOMADOR_INCOMPLETO");
  return {id:x.id,nome:x.nome,data:x.data,valor:x.valor,qtd:x.qtd,profissional:x.profissional,pacienteId:p.id,tomador};
 });
}

export function validarRevisao(item,d,hoje){
 const erros=[];
 const dataOk=v=>{
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v>hoje)return false;
  const [y,m,day]=v.split("-").map(Number);const dt=new Date(Date.UTC(y,m-1,day));
  return y>=1000&&dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===day;
 };
 if(!dataOk(d.competencia))erros.push("Informe a competência, sem presumir a data do pagamento.");
 if(!/^[1-8]$/.test(String(d.realizadas)))erros.push("Informe quantas sessões foram realizadas.");
 else if(Number(d.realizadas)!==item.qtd)erros.push("Quantidade diferente da paga: precisa de revisão contábil individual. Este fluxo não faz rateio.");
 if(d.modalidade!=="presencial")erros.push(d.modalidade==="online"?"Atendimento online aguarda validação fiscal.":"Informe a modalidade.");
 if(item.qtd===1&&!dataOk(d.dataSessao))erros.push("Informe a data da sessão realizada.");
 if(!d.tomadorConferido)erros.push("Confirme o tomador e o endereço.");
 if(!d.historicoConferido)erros.push("Confirme que não há nota anterior para este pagamento.");
 return erros;
}

export function descricaoRevisao(item,d){
 const qtd=Number(d.realizadas);
 if(qtd!==item.qtd||!Number.isInteger(qtd)||qtd<1||qtd>8)return "";
 const ext=["","uma","duas","três","quatro","cinco","seis","sete","oito"];
 if(qtd===1){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.dataSessao||""))return "";
  return "Prestação de serviço referente a uma sessão de psicoterapia. Sessão realizada: "+d.dataSessao.split("-").reverse().join("/")+".";
 }
 return "Prestação de serviço referente a "+ext[qtd]+" sessões de psicoterapia.";
}
