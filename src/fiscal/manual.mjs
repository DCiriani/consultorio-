export function prepararManual(p,titulares,form,hoje){
 const cpf=v=>String(v||"").replace(/\D/g,"");
 if(!p?.id||!p.nome?.trim()||cpf(p.cpf).length!==11)throw Error("Confira o cadastro e o CPF do paciente.");
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(form.data||"");
 if(!m||form.data>hoje)throw Error("Informe uma data de pagamento válida, até hoje.");
 const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
 if(d.getUTCFullYear()!==+m[1]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[3])throw Error("Data inválida.");
 if(!["Pix","Cartão de Débito","Cartão de Crédito","Dinheiro","Transferência bancária","Outro"].includes(form.pagamento))throw Error("Selecione a forma de pagamento.");
 const v=/^(\d+)(?:[,.](\d{1,2}))?$/.exec(String(form.valor||"").trim());
 const cents=v?Number(v[1])*100+Number((v[2]||"").padEnd(2,"0")):0;
 if(!Number.isSafeInteger(cents)||cents<=0)throw Error("Informe um valor positivo, com até duas casas decimais.");
 if(!/^[1-8]$/.test(String(form.qtd)))throw Error("Selecione de 1 a 8 sessões.");
 const titularId=form.titularId||null;
 if(titularId&&!titulares.some(t=>t.id===titularId&&t.pacienteId===p.id&&cpf(t.cpf).length===11&&t.nome?.trim()))throw Error("Titular inválido.");
 const obs=String(form.observacao||"").trim();
 if(obs.length>300)throw Error("Observação muito longa.");
 return {data:m[3]+"/"+m[2]+"/"+m[1],nome:p.nome,cpf:p.cpf,pagamento:form.pagamento,valor:Math.trunc(cents/100)+","+String(cents%100).padStart(2,"0"),titularId,nfEmitida:false,quantidadeSessoes:Number(form.qtd),observacao:obs};
}

export function mesmosDados(a,b){return Object.keys(b).every(k=>a[k]===b[k])}
