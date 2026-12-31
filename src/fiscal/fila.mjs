/* Revisão fiscal somente leitura. Não autoriza ou emite notas. */
export function revisarFila(registros,pacientes,titulares,profissional="todos"){
 const str=v=>typeof v==="string"?v.trim():"";
 const digits=v=>str(v).replace(/\D/g,"");
 const nome=v=>str(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").toLowerCase();
 const cpf=v=>{
  const n=digits(v);if(!/^\d{11}$/.test(n)||/^(\d)\1+$/.test(n))return "";
  for(let i=9;i<=10;i++){let s=0;for(let j=0;j<i;j++)s+=Number(n[j])*(i+1-j);if(Number(n[i])!==((s*10)%11)%10)return ""}return n;
 };
 const cents=v=>{
  if(typeof v!=="string"||! /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{2})?$/.test(v.trim()))return null;
  const [a,b="00"]=v.trim().replace(/\./g,"").split(",");const n=Number(a)*100+Number(b);return Number.isSafeInteger(n)&&n>0?n:null;
 };
 const dataOk=v=>{const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str(v));if(!m)return false;const d=new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));return d.getUTCFullYear()===+m[3]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[1]};
 const counts=new Map();for(const r of registros)counts.set(r.id,(counts.get(r.id)||0)+1);
 return registros.map(r=>{
  const problemas=[];const n=cpf(r.cpf);
  const matches=pacientes.filter(p=>r.pacienteId?p.id===r.pacienteId:n&&cpf(p.cpf)===n);
  const p=matches.length===1?matches[0]:null;
  if(!p||!n||cpf(p.cpf)!==n||!nome(r.nome)||nome(p.nome)!==nome(r.nome))problemas.push("Vínculo com paciente não confirmado");
  if(!str(r.id)||counts.get(r.id)!==1)problemas.push("Identificador ausente ou duplicado");
  const valor=cents(r.valor);if(valor===null)problemas.push("Valor inválido");
  if(!dataOk(r.data))problemas.push("Data de pagamento inválida");
  const qtd=/^[1-8]$/.test(String(r.quantidadeSessoes))?Number(r.quantidadeSessoes):null;
  if(!qtd)problemas.push("Quantidade paga não informada");
  if(p&&!["diego","rhania"].includes(p.profissional))problemas.push("Profissional não confirmado");
  let t=null;
  if(r.titularId===null)t=p;
  else if(typeof r.titularId==="string"&&r.titularId&&p){
   const ts=titulares.filter(x=>x.id===r.titularId&&x.pacienteId===p.id);if(ts.length===1)t=ts[0];
  }
  if(!t||!cpf(t.cpf)||!nome(t.nome))problemas.push("Tomador não confirmado");
  if(t&&(!/^\d{8}$/.test(digits(t.cep))||!["logradouro","numero","bairro","cidade","estado"].every(k=>str(t[k]))||! /^[A-Z]{2}$/.test(str(t.estado))))problemas.push("Endereço fiscal incompleto");
  const status=r.nfEmitida===true?"marcada":r.nfEmitida!==false?"historico":problemas.length?"revisar":"dados";
  return {id:str(r.id),nome:str(r.nome)||"Sem nome",data:str(r.data),valor,qtd,profissional:p?.profissional??"",tomador:t?str(t.nome):"",status,problemas};
 }).filter(x=>profissional==="todos"||x.profissional===profissional);
}
