export function dataIsoBR(v){
 if(typeof v!=="string")return "";
 const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v.trim());
 if(!m)return "";
 const y=Number(m[3]),mo=Number(m[2]),d=Number(m[1]);
 if(y<1000||mo<1||mo>12||d<1||d>31)return "";
 const date=new Date(Date.UTC(y,mo-1,d));
 return date.getUTCFullYear()===y&&date.getUTCMonth()===mo-1&&date.getUTCDate()===d?`${m[3]}-${m[2]}-${m[1]}`:"";
}

export function isoValida(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&dataIsoBR(v.split("-").reverse().join("/"))===v}

export function erroPeriodo(p){
 if(p.modo==="intervalo"){
  if((p.inicio&&!isoValida(p.inicio))||(p.fim&&!isoValida(p.fim)))return "Informe datas válidas.";
  if(!p.inicio||!p.fim)return "Informe a data inicial e a final.";
  if(p.inicio>p.fim)return "A data inicial não pode ser posterior à final.";
 }
 if(p.modo==="mensal"&&(!/^\d{4}$/.test(p.ano)||!(/^(0[1-9]|1[0-2])$/.test(p.mes)||p.mes==="todos")))return "Selecione o mês e o ano.";
 if(!["todos","mensal","intervalo"].includes(p.modo))return "Período inválido.";
 return "";
}

export function anosDisponiveis(fila){return [...new Set(fila.map(x=>dataIsoBR(x.data).slice(0,4)).filter(Boolean))].sort((a,b)=>b.localeCompare(a))}

export function filtrarPeriodo(fila,p){
 if(erroPeriodo(p))return [];
 return fila.map((x,i)=>({x,i,iso:dataIsoBR(x.data)})).filter(({iso})=>{
  if(p.modo==="todos")return true;
  if(!iso)return false;
  if(p.modo==="mensal")return iso.slice(0,4)===p.ano&&(p.mes==="todos"||iso.slice(5,7)===p.mes);
  return iso>=p.inicio&&iso<=p.fim;
 }).sort((a,b)=>b.iso.localeCompare(a.iso)||a.i-b.i).map(({x})=>x);
}
