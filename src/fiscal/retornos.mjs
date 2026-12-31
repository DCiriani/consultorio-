import {fingerprint} from "./backup.mjs";
import {revisarFila} from "./fila.mjs";
import {montarRevisao} from "./revisao.mjs";
export function validarManifesto(b){
 const antigo=b?.formato==="ciriani-retornos-014",parcial=b?.formato==="ciriani-retornos-017-parcial",terceiro=b?.formato==="ciriani-retornos-018";
 if(!b||(!antigo&&!parcial&&!terceiro)||b.ambiente!==1||b.competencia!=="2026-12-31"||!Array.isArray(b.notas)||!Number.isSafeInteger(b.totalCentavos)||(antigo?(b.totalCentavos!==688000||b.notas.length!==16):parcial?(b.totalCentavos<=0||b.totalCentavos>=436000||b.notas.length!==4):(b.totalCentavos!==110000||b.notas.length!==3)))throw Error("MANIFESTO_INVALIDO");
 const ids=new Set(),ns=new Set(),chaves=new Set(),dps=new Set();let total=0;
 for(const n of b.notas){
  if(!n||typeof n.id!=="string"||!/^[A-Za-z0-9_-]{1,150}$/.test(n.id)||ids.has(n.id)||!Number.isInteger(n.numero)||n.numero<(antigo?18:parcial?34:38)||n.numero>(antigo?33:parcial?37:40)||(parcial&&!n.id.startsWith("manual_"))||ns.has(n.numero)||typeof n.chave!=="string"||!/^[0-9A-Z]{50}$/.test(n.chave)||chaves.has(n.chave)||typeof n.idDps!=="string"||!/^DPS\d{42}$/.test(n.idDps)||dps.has(n.idDps)||n.ambiente!==1||n.status!=="AUTORIZADA"||n.competencia!==b.competencia||!Number.isSafeInteger(n.valorCentavos)||n.valorCentavos<=0||(n.valorCentavos===100&&n.id.startsWith("infinitepay_"))||typeof n.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(n.fingerprint)||typeof n.sha256Xml!=="string"||!/^[a-f0-9]{64}$/.test(n.sha256Xml))throw Error("RETORNO_INVALIDO");
  if(terceiro&&n.valorCentavos!==({38:40000,39:50000,40:20000})[n.numero])throw Error("VALOR_DIVERGENTE");
  ids.add(n.id);ns.add(n.numero);chaves.add(n.chave);dps.add(n.idDps);total+=n.valorCentavos;
 }
 if(total!==b.totalCentavos)throw Error("TOTAL_DIVERGENTE");
 return [...b.notas].sort((a,b)=>a.numero-b.numero);
}

export async function conferirItens(notas,itens,registros,hash=fingerprint){
 if(itens.length!==notas.length||new Set(itens.map(x=>x.id)).size!==notas.length)throw Error("REGISTROS_DIVERGENTES");
 const mapa=new Map(itens.map(x=>[x.id,x])),resultado=[];
 for(const n of notas){
  const x=mapa.get(n.id),rs=registros.filter(r=>r.id===n.id);
  if(!x||rs.length!==1||![true,false].includes(rs[0].nfEmitida)||x.valor!==n.valorCentavos||await hash(x)!==n.fingerprint)throw Error("REGISTROS_DIVERGENTES");
  resultado.push({nota:n,item:x,pagamento:rs[0],jaMarcada:rs[0].nfEmitida===true});
 }
 return resultado;
}

export async function conferirRetornos(b,registros,pacientes,titulares){
 const notas=validarManifesto(b),ids=new Set(notas.map(n=>n.id));
 const selecionados=registros.filter(r=>ids.has(r.id));
 if(selecionados.length!==ids.size||selecionados.some(r=>![true,false].includes(r.nfEmitida)))throw Error("REGISTROS_DIVERGENTES");
 const paraRevisao=selecionados.map(r=>({...r,nfEmitida:false}));
 const fila=revisarFila(paraRevisao,pacientes,titulares,"todos");
 const itens=montarRevisao(fila,[...ids],paraRevisao,pacientes,titulares);
 return conferirItens(notas,itens,selecionados);
}
