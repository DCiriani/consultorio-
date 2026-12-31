export function normalizarEndereco(f){
 const s=k=>String(f[k]??"").trim();
 const cep=s("cep").replace(/[^0-9]/g,"");
 const estado=s("estado").toUpperCase();
 if(!/^\d{8}$/.test(cep)||!["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"].includes(estado))throw Error("Informe um CEP brasileiro de oito dígitos e uma UF válida.");
 const dados={cep:cep.slice(0,5)+"-"+cep.slice(5),logradouro:s("logradouro"),numero:s("numero"),complemento:s("complemento"),bairro:s("bairro"),cidade:s("cidade"),estado};
 for(const k of ["logradouro","numero","bairro","cidade"])if(!dados[k])throw Error("Preencha rua, número, bairro e cidade.");
 return dados;
}

export function pacienteDoPagamento(r,pacientes){
 if(!r||r.titularId!==null)return null;
 const cpf=v=>String(v??"").replace(/\D/g,"");
 const nome=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLowerCase();
 const c=cpf(r.cpf);if(!/^\d{11}$/.test(c)||!nome(r.nome))return null;
 const found=pacientes.filter(p=>r.pacienteId?p.id===r.pacienteId:cpf(p.cpf)===c);
 return found.length===1&&cpf(found[0].cpf)===c&&nome(found[0].nome)===nome(r.nome)?found[0]:null;
}

export function compararEndereco(a,b){
 return ["cep","logradouro","numero","complemento","bairro","cidade","estado"].every(k=>String(a[k]??"")===String(b[k]??""))&&String(a.cpf??"")===String(b.cpf??"")&&String(a.nome??"")===String(b.nome??"");
}

export function titularDoPagamento(r,pacientes,titulares,pacienteDoPagamento){
 if(!r||typeof r.titularId!=="string"||!r.titularId)return null;
 const p=pacienteDoPagamento({...r,titularId:null},pacientes);
 if(!p)return null;
 const ts=titulares.filter(t=>t.id===r.titularId&&t.pacienteId===p.id);
 return ts.length===1?{titular:ts[0],paciente:p}:null;
}
