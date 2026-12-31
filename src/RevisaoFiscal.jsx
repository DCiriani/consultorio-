import {useState} from "react";
import {validarRevisao,descricaoRevisao} from "./fiscal/revisao.mjs";
import {dadosDasSessoes,idsUsados,aplicarCompetencia} from "./fiscal/sugestoes.mjs";
const money=n=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const br=v=>v?v.split("-").reverse().join("/"):"—";
const field={display:"block",padding:"9px",border:"1px solid #c8ddd0",borderRadius:7,width:"100%",boxSizing:"border-box",marginTop:4};
const btn={background:"#2a7a4a",color:"#fff",border:0,borderRadius:7,padding:"10px 14px",cursor:"pointer"};
export function RevisaoFiscal({itens,hoje,onVoltar}){
 const [idx,setIdx]=useState(0);
 const [dados,setDados]=useState(()=>{const out={},usados=new Set();for(const x of itens){const ids=(x.sugestao||[]).filter(id=>!usados.has(id));if(ids.length){ids.forEach(id=>usados.add(id));out[x.id]={agendaIds:ids,...dadosDasSessoes(x.candidatas,ids,x.qtd)}}}return out});
 const [confirmadas,setConfirmadas]=useState({});
 const [lote,setLote]=useState("");
 const [msgLote,setMsgLote]=useState("");
 const atual=itens[idx],d=dados[atual.id]||{};
 const ids=d.agendaIds||[],usados=idsUsados(dados,atual.id);
 function errosItem(x,info){
  const erros=validarRevisao(x,{...info,tomadorConferido:true,historicoConferido:true},hoje);
  if((info.agendaIds||[]).length){
   const deriv=dadosDasSessoes(x.candidatas,info.agendaIds,x.qtd),outros=idsUsados(dados,x.id);
   if(!deriv.realizadas||["realizadas","modalidade","dataSessao"].some(k=>String(deriv[k]||"")!==String(info[k]||""))||info.agendaIds.some(id=>outros.has(id)))erros.push("Confira novamente as sessões selecionadas na agenda.");
  }
  return erros;
 }
 const erros=errosItem(atual,d),descricao=descricaoRevisao(atual,d);
 function alterar(p){setDados(s=>({...s,[atual.id]:{...s[atual.id],...p}}));setConfirmadas(s=>({...s,[atual.id]:false}))}
 function marcarSessao(id,checked){if(checked&&usados.has(id))return;const next=checked?[...ids,id]:ids.filter(x=>x!==id);alterar({agendaIds:next,...dadosDasSessoes(atual.candidatas,next,atual.qtd),manual:false})}
 function aplicar(){try{const res=aplicarCompetencia(itens,dados,lote,hoje);setDados(res.dados);setConfirmadas(s=>({...s,...Object.fromEntries(res.alterados.map(id=>[id,false]))}));setMsgLote("Competência preenchida em "+res.alterados.length+" nota(s). Datas já informadas foram mantidas.")}catch{setMsgLote("Informe uma competência válida, não futura.")}}
 const completas=itens.filter(x=>confirmadas[x.id]&&errosItem(x,dados[x.id]||{}).length===0).length;
 const t=atual.tomador;
 return <section style={{background:"#fff",border:"1px solid #deeade",padding:16,borderRadius:12,display:"grid",gap:14,fontFamily:"sans-serif",color:"#1a3a2a"}}>
 <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><h2 style={{margin:"0 0 6px"}}>Revisar notas</h2><div>{completas} de {itens.length} revisadas · {money(itens.reduce((a,x)=>a+x.valor,0))}</div></div><button style={{...btn,background:"#537568"}} onClick={()=>{if(window.confirm("Voltar à lista? A revisão temporária será descartada."))onVoltar()}}>Voltar à lista</button></div>
 <div style={{background:"#f4f8f4",padding:12,borderRadius:8}}><strong>Competência em lote (opcional)</strong><div style={{fontSize:12,margin:"5px 0"}}>Use apenas se a mesma competência fiscal for correta para estas notas. A data do pagamento não é usada como regra automática.</div><div style={{display:"flex",gap:8,alignItems:"end",flexWrap:"wrap"}}><label style={{flex:"1 1 180px",fontSize:13}}>Competência<input type="date" max={hoje} style={field} value={lote} onChange={e=>setLote(e.target.value)}/></label><button style={{...btn,opacity:lote?1:.5}} disabled={!lote} onClick={aplicar}>Preencher competências em branco</button></div>{msgLote&&<div role="status" style={{fontSize:12,marginTop:6}}>{msgLote}</div>}</div>
 <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{itens.map((x,i)=><button type="button" key={x.id} onClick={()=>setIdx(i)} aria-label={"Revisar pagamento "+(i+1)} aria-current={idx===i?"step":undefined} style={{...btn,background:idx===i?"#1a3a2a":confirmadas[x.id]?"#2a7a4a":"#e5f2e9",color:idx===i||confirmadas[x.id]?"#fff":"#1a3a2a"}}>{i+1}{confirmadas[x.id]?" ✓":""}</button>)}</div>
 <div style={{padding:12,background:"#f4f8f4",borderRadius:8}}><strong>{atual.nome}</strong><div>Pagamento: {atual.data} · {money(atual.valor)} · {atual.qtd} {atual.qtd===1?"sessão paga":"sessões pagas"}</div><div>Profissional: {atual.profissional==="diego"?"Diego":"Rhania"}</div></div>
 <div><strong>Tomador da nota</strong><p style={{margin:"6px 0",fontSize:13}}>{t.nome} · CPF: {t.cpf}<br/>{t.logradouro}, {t.numero}{t.complemento?", "+t.complemento:""} · {t.bairro}<br/>{t.cidade}/{t.estado} · CEP {t.cep}</p></div>
 <div style={{border:"1px solid #deeade",borderRadius:8,padding:12}}><strong>Sessões da agenda</strong><div style={{fontSize:12,margin:"5px 0"}}>Apenas comparecimentos registrados deste paciente e profissional. Confirme quais pertencem ao pagamento; a agenda não guarda esse vínculo.</div>
 {atual.sugestao?.length>0&&!d.manual&&<div style={{fontSize:12,color:"#236b42",marginBottom:6}}>Sugestão de sessão na data do pagamento. Confira antes de confirmar a nota.</div>}
 {!d.manual&&atual.candidatas.length>0&&<div style={{maxHeight:180,overflowY:"auto",display:"grid",gap:6}}>{atual.candidatas.map(s=><label key={s.id} style={{fontSize:13}}><input type="checkbox" checked={ids.includes(s.id)} disabled={usados.has(s.id)||(!ids.includes(s.id)&&ids.length>=atual.qtd)} onChange={e=>marcarSessao(s.id,e.target.checked)}/> {br(s.data)} {s.horario} · {s.modalidade==="presencial"?"Presencial":"Online"}{usados.has(s.id)?" · selecionada em outro rascunho":""}</label>)}</div>}
 {!atual.candidatas.length&&<div style={{fontSize:13}}>Nenhum comparecimento identificável na agenda. Informe manualmente se tiver os dados.</div>}
 <button type="button" style={{border:0,background:"none",color:"#2a7a4a",padding:"8px 0 0",textDecoration:"underline",cursor:"pointer"}} onClick={()=>alterar({manual:!d.manual,agendaIds:[],realizadas:"",modalidade:"",dataSessao:""})}>{d.manual?"Usar agenda":"Informar manualmente"}</button>
 </div>
 <div style={{display:"flex",flexWrap:"wrap",gap:12}}>
 <label style={{flex:"1 1 150px",fontSize:13}}>Competência fiscal<input type="date" max={hoje} value={d.competencia||""} style={field} onChange={e=>alterar({competencia:e.target.value})}/></label>
 <label style={{flex:"1 1 150px",fontSize:13}}>Sessões realizadas<select disabled={!d.manual} value={d.realizadas||""} style={field} onChange={e=>alterar({realizadas:e.target.value})}><option value="">Informe</option>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
 <label style={{flex:"1 1 150px",fontSize:13}}>Modalidade<select disabled={!d.manual} value={d.modalidade||""} style={field} onChange={e=>alterar({modalidade:e.target.value})}><option value="">Informe</option><option value="presencial">Presencial</option><option value="online">Online</option></select></label>
 {atual.qtd===1&&<label style={{flex:"1 1 150px",fontSize:13}}>Data da sessão<input disabled={!d.manual} type="date" max={hoje} value={d.dataSessao||""} style={field} onChange={e=>alterar({dataSessao:e.target.value})}/></label>}
 </div>
 <div><strong>Descrição prevista</strong><p style={{margin:"6px 0",fontSize:13}}>{descricao||"Selecione ou informe as sessões."}</p></div>
 {erros.length>0&&<div role="status" style={{fontSize:13,color:"#864719"}}>{erros.map((e,i)=><div key={i}>{e}</div>)}</div>}
 <p style={{fontSize:12,margin:0}}>Ao confirmar, você declara que conferiu tomador, endereço, sessões e competência, e que verificou a inexistência de nota anterior para esse pagamento. A verificação automática do histórico fiscal ainda não está disponível.</p>
 <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><button style={btn} disabled={idx===0} onClick={()=>setIdx(i=>i-1)}>Anterior</button><button style={{...btn,opacity:erros.length?.5:1}} disabled={!!erros.length} onClick={()=>{setConfirmadas(s=>({...s,[atual.id]:true}));if(idx<itens.length-1)setIdx(i=>i+1)}}>{confirmadas[atual.id]?"Revisada":"Conferi os dados e o histórico"}</button><button style={btn} disabled={idx===itens.length-1} onClick={()=>setIdx(i=>i+1)}>Próxima</button></div>
 {completas===itens.length&&<div style={{background:"#e5f2e9",padding:12,borderRadius:8}}>Todas as revisões temporárias concluídas. Nenhuma nota emitida nem informação fiscal gravada.</div>}
 <button disabled style={{...btn,background:"#dce6df",color:"#4a6a5a",cursor:"not-allowed"}}>Emitir notas (bloqueado)</button>
 <div style={{fontSize:12}}>Revisão temporária. Não há rateio, emissão online validada ou trava fiscal definitiva nesta etapa.</div>
 </section>
}
