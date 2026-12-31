import {dataIsoBR} from "./periodo.mjs";
export function candidatasAgenda(item,agenda,pacientes,hoje){
 const p=pacientes.filter(x=>x.id===item.pacienteId);
 if(p.length!==1||!p[0].nome||pacientes.filter(x=>x.nome===p[0].nome).length!==1||p[0].profissional!==item.profissional)return [];
 const counts=new Map();for(const e of agenda)counts.set(e.id,(counts.get(e.id)||0)+1);
 return agenda.filter(e=>e.tipo==="sessao"&&e.status==="compareceu"&&e.pacienteNome===p[0].nome&&e.profissional===item.profissional&&typeof e.id==="string"&&e.id.trim()&&counts.get(e.id)===1&&(!e.pacienteId||e.pacienteId===p[0].id)&&["presencial","online"].includes(e.modalidade)&&dataIsoBR(e.data)&&dataIsoBR(e.data)<=hoje)
 .map(e=>({id:e.id,data:dataIsoBR(e.data),modalidade:e.modalidade,horario:typeof e.horario==="string"?e.horario:""}))
 .sort((a,b)=>b.data.localeCompare(a.data)||a.horario.localeCompare(b.horario));
}

export function sugestaoAvulsa(item,candidatas,registros,pacientes){
 if(item.qtd!==1)return [];
 const p=pacientes.find(x=>x.id===item.pacienteId);
 if(!p)return [];
 const cpf=v=>typeof v==="string"?v.replace(/\D/g,""):"";
 const dia=dataIsoBR(item.data);
 const pagamentos=registros.filter(r=>dataIsoBR(r.data)===dia&&(r.pacienteId===p.id||(cpf(p.cpf)&&cpf(r.cpf)===cpf(p.cpf))||r.nome===p.nome));
 const sessoes=candidatas.filter(s=>s.data===dia);
 return pagamentos.length===1&&pagamentos[0].id===item.id&&sessoes.length===1?[sessoes[0].id]:[];
}

export function dadosDasSessoes(candidatas,ids,qtd){
 const ss=candidatas.filter(c=>ids.includes(c.id));
 if(ids.length!==ss.length||new Set(ids).size!==ids.length||!ss.length)return {realizadas:"",modalidade:"",dataSessao:""};
 const modalidades=new Set(ss.map(x=>x.modalidade));
 return {realizadas:String(ss.length),modalidade:modalidades.size===1?ss[0].modalidade:"",dataSessao:qtd===1&&ss.length===1?ss[0].data:""};
}

export function idsUsados(dados,id){return new Set(Object.entries(dados).filter(([k])=>k!==id).flatMap(([,d])=>d.agendaIds||[]))}

export function aplicarCompetencia(itens,dados,competencia,hoje){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(competencia)||dataIsoBR(competencia.split("-").reverse().join("/"))!==competencia||competencia>hoje)throw Error("COMPETENCIA_INVALIDA");
 const next={...dados},alterados=[];
 for(const item of itens){const d=dados[item.id]||{};if(!d.competencia){next[item.id]={...d,competencia};alterados.push(item.id)}}
 return {dados:next,alterados};
}
