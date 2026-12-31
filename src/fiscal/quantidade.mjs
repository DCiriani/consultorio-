export function quantidadeAusente(r){return r.quantidadeSessoes===null||r.quantidadeSessoes===undefined||r.quantidadeSessoes===""}

export function permitePreencher(r){return !!r&&typeof r.id==="string"&&r.id.length>0&&!r.id.includes("/")&&(r.nfEmitida===false||r.nfEmitida===undefined||r.nfEmitida===null)&&quantidadeAusente(r)}

export function prepararQuantidade(original,atual,qtd){
 if(!permitePreencher(original)||!permitePreencher({...atual,id:original.id}))throw Error("PAGAMENTO_NAO_EDITAVEL");
 if(!Number.isInteger(qtd)||qtd<1||qtd>8)throw Error("QUANTIDADE_INVALIDA");
 const campos=["nome","cpf","pacienteId","titularId","data","valor","pagamento","nfEmitida","quantidadeSessoes"];
 if(campos.some(k=>!Object.is(original[k],atual[k])))throw Error("PAGAMENTO_ALTERADO");
 return {quantidadeSessoes:qtd};
}
