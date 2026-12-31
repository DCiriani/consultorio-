import {useState} from "react";
import {validarRevisao,descricaoRevisao} from "./fiscal/revisao.mjs";
const money=n=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const field={display:"block",padding:"9px",border:"1px solid #c8ddd0",borderRadius:7,width:"100%",boxSizing:"border-box",marginTop:4};
const btn={background:"#2a7a4a",color:"#fff",border:0,borderRadius:7,padding:"10px 14px",cursor:"pointer"};
export function RevisaoFiscal({itens,hoje,onVoltar}){
 const [idx,setIdx]=useState(0);
 const [dados,setDados]=useState({});
 const [confirmadas,setConfirmadas]=useState({});
 const atual=itens[idx];
 const d=dados[atual.id]||{};
 const erros=validarRevisao(atual,d,hoje);
 const descricao=descricaoRevisao(atual,d);
 function alterar(p){setDados(s=>({...s,[atual.id]:{...s[atual.id],...p}}));setConfirmadas(s=>({...s,[atual.id]:false}))}
 const completas=itens.filter(x=>confirmadas[x.id]&&validarRevisao(x,dados[x.id]||{},hoje).length===0).length;
 const t=atual.tomador;
 return <section style={{background:"#fff",border:"1px solid #deeade",padding:16,borderRadius:12,display:"grid",gap:14,fontFamily:"sans-serif",color:"#1a3a2a"}}>
 <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><h2 style={{margin:"0 0 6px"}}>Revisar notas</h2><div>{completas} de {itens.length} revisadas · {money(itens.reduce((a,x)=>a+x.valor,0))}</div></div><button style={{...btn,background:"#537568"}} onClick={()=>{if(window.confirm("Voltar à lista? A revisão temporária será descartada."))onVoltar()}}>Voltar à lista</button></div>
 <p style={{fontSize:13,margin:0}}>Revisão temporária, sem transmissão, sem gravação e sem autorização fiscal. Um pagamento por rascunho. Regras contábeis e duplicidade ainda precisam de validação definitiva.</p>
 <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{itens.map((x,i)=><button type="button" key={x.id} onClick={()=>setIdx(i)} aria-label={"Revisar pagamento "+(i+1)} aria-current={idx===i?"step":undefined} style={{...btn,background:idx===i?"#1a3a2a":confirmadas[x.id]?"#2a7a4a":"#e5f2e9",color:idx===i||confirmadas[x.id]?"#fff":"#1a3a2a"}}>{i+1}{confirmadas[x.id]?" ✓":""}</button>)}</div>
 <div style={{padding:12,background:"#f4f8f4",borderRadius:8}}><strong>{atual.nome}</strong><div>Pagamento: {atual.data} · {money(atual.valor)} · {atual.qtd} sessões pagas</div><div>Profissional: {atual.profissional==="diego"?"Diego":"Rhania"}</div></div>
 <div><strong>Tomador da nota</strong><p style={{margin:"6px 0",fontSize:13}}>{t.nome} · CPF: {t.cpf}<br/>{t.logradouro}, {t.numero}{t.complemento?", "+t.complemento:""} · {t.bairro}<br/>{t.cidade}/{t.estado} · CEP {t.cep}</p><label style={{fontSize:13}}><input type="checkbox" checked={!!d.tomadorConferido} onChange={e=>alterar({tomadorConferido:e.target.checked})}/> Conferi o tomador e o endereço.</label></div>
 <div style={{display:"flex",flexWrap:"wrap",gap:12}}>
 <label style={{flex:"1 1 150px",fontSize:13}}>Competência fiscal<input type="date" max={hoje} value={d.competencia||""} style={field} onChange={e=>alterar({competencia:e.target.value})}/></label>
 <label style={{flex:"1 1 150px",fontSize:13}}>Sessões realizadas<select value={d.realizadas||""} style={field} onChange={e=>alterar({realizadas:e.target.value})}><option value="">Informe</option>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
 <label style={{flex:"1 1 150px",fontSize:13}}>Modalidade<select value={d.modalidade||""} style={field} onChange={e=>alterar({modalidade:e.target.value})}><option value="">Informe</option><option value="presencial">Presencial</option><option value="online">Online</option></select></label>
 {atual.qtd===1&&<label style={{flex:"1 1 150px",fontSize:13}}>Data da sessão<input type="date" max={hoje} value={d.dataSessao||""} style={field} onChange={e=>alterar({dataSessao:e.target.value})}/></label>}
 </div>
 <div><strong>Descrição prevista</strong><p style={{margin:"6px 0",fontSize:13}}>{descricao||"Preencha as sessões realizadas e a data, quando necessário."}</p></div>
 <label style={{fontSize:13}}><input type="checkbox" checked={!!d.historicoConferido} onChange={e=>alterar({historicoConferido:e.target.checked})}/> Conferi o histórico e não encontrei nota emitida para este pagamento.</label>
 {erros.length>0&&<div role="status" style={{fontSize:13,color:"#864719"}}>{erros.map((e,i)=><div key={i}>{e}</div>)}</div>}
 <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><button style={btn} disabled={idx===0} onClick={()=>setIdx(i=>i-1)}>Anterior</button><button style={{...btn,opacity:erros.length?0.5:1}} disabled={!!erros.length} onClick={()=>{setConfirmadas(s=>({...s,[atual.id]:true}));if(idx<itens.length-1)setIdx(i=>i+1)}}>{confirmadas[atual.id]?"Revisada":"Confirmar revisão"}</button><button style={btn} disabled={idx===itens.length-1} onClick={()=>setIdx(i=>i+1)}>Próxima</button></div>
 {completas===itens.length&&<div style={{background:"#e5f2e9",padding:12,borderRadius:8}}>Todas as revisões foram concluídas nesta tela. Nenhuma nota emitida. As informações ainda não estão salvas.</div>}
 <button disabled style={{...btn,background:"#dce6df",color:"#4a6a5a",cursor:"not-allowed"}}>Emitir notas (bloqueado)</button>
 </section>
}
