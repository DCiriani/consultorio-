export function camposAssistidos(item,d,descricao){
 const t=item.tomador||{},txt=v=>typeof v==="string"?v.trim():"";
 const val=Number.isSafeInteger(item.valor)&&item.valor>0?String(Math.trunc(item.valor/100))+","+String(item.valor%100).padStart(2,"0"):"";
 const comp=/^\d{4}-\d{2}-\d{2}$/.test(d.competencia||"")?d.competencia.split("-").reverse().join("/"):"";
 return [["CPF do tomador",txt(t.cpf).replace(/\D/g,"")],["Nome",txt(t.nome)],["CEP",txt(t.cep).replace(/\D/g,"")],["Logradouro",txt(t.logradouro)],["Número",txt(t.numero)],["Complemento",txt(t.complemento)],["Bairro",txt(t.bairro)],["Município",txt(t.cidade)],["UF",txt(t.estado)],["Valor do pagamento",val],["Competência informada",comp],["Descrição prevista",txt(descricao)]];
}
