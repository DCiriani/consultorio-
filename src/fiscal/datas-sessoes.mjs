import {dataIsoBR} from "./periodo.mjs";
export function datasPrevistas(item){
 const inicio=dataIsoBR(item.data),q=item.qtd;
 if(!inicio||!Number.isInteger(q)||q<1||q>8)return [];
 const d=new Date(inicio+"T00:00:00Z"),out=[];
 for(let i=0;i<q;i++){const atual=new Date(d.getTime()+i*7*86400000);const iso=atual.toISOString().slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return [];out.push(iso)}
 return out;
}

export function rascunhosDatasPagamento(itens){const out={};for(const item of itens){const datas=datasPrevistas(item);if(item.qtd===1&&datas.length===1)out[item.id]={dataSessao:datas[0]}}return out}

export function datasConferidas(item,d,hoje){const datas=datasPrevistas(item);if(!datas.length)return ["Data do pagamento ou quantidade inválida. Corrija o registro original."];if(datas[0]>hoje)return ["Data inicial posterior a hoje. Confira o pagamento."];if(item.qtd===1&&d.dataSessao!==datas[0])return ["A data avulsa deve corresponder à data do pagamento."];return []}
