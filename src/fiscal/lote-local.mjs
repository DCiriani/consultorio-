import {descricaoRascunho,pendenciasRascunho} from "./revisao-simples.mjs";
import {datasPrevistas,datasConferidas} from "./datas-sessoes.mjs";
export function montarLote(itens,dados,confirmadas,hoje,excluirTeste=false){
 if(!Array.isArray(itens)||!itens.length||new Set(itens.map(x=>x.id)).size!==itens.length)throw Error("Seleção inválida");
 const notas=[];
 for(const x of itens){
  if(confirmadas[x.id]!==true)throw Error("Há revisões não confirmadas");
  const d=dados[x.id]||{};
  if(pendenciasRascunho(x,d,hoje).length||datasConferidas(x,d,hoje).length)throw Error("Há dados pendentes");
  if(!Number.isSafeInteger(x.valor)||x.valor<=0)throw Error("Valor inválido");
  if(excluirTeste&&x.valor===100&&x.id.startsWith("infinitepay_"))continue;
  const campos=["nome","cpf","cep","logradouro","numero","complemento","bairro","cidade","estado"];
  const tomador=Object.fromEntries(campos.map(k=>[k,x.tomador?.[k]||""]));
  if(!campos.filter(k=>k!=="complemento").every(k=>typeof tomador[k]==="string"&&tomador[k].trim()))throw Error("Tomador incompleto");
  notas.push({id:x.id,valorCentavos:x.valor,quantidade:x.qtd,competencia:d.competencia,pagamento:x.data,descricao:descricaoRascunho(x,d,hoje),tomador,datasPrevistas:datasPrevistas(x)});
 }
 if(!notas.length)throw Error("Nenhuma nota selecionada");
 return {formato:"ciriani-lote-1",criadoEm:new Date().toISOString(),tipo:"rascunho-nao-autorizado",totalCentavos:notas.reduce((a,x)=>a+x.valorCentavos,0),notas};
}
