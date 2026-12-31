import {useState} from "react";
import {revisarFila} from "./fiscal/fila.mjs";
const money=n=>n===null?"Não informado":(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const labels={dados:"Dados básicos conferidos",revisar:"Corrigir cadastro",historico:"Conferir histórico",marcada:"Marcada como emitida"};
const card={background:"#fff",border:"1px solid #deeade",borderRadius:12,padding:16};
export function AbaFiscal({registros,pacientes,titulares,profissional}){
 const [filtro,setFiltro]=useState("pendentes");
 const [busca,setBusca]=useState("");
 const [sel,setSel]=useState([]);
 const fila=revisarFila(registros,pacientes,titulares,profissional);
 const q=busca.trim().toLowerCase();
 const vis=fila.filter(x=>(filtro==="todos"||filtro==="pendentes"&&x.status!=="marcada"||x.status===filtro)&&(!q||x.nome.toLowerCase().includes(q)));
 const escolhidas=vis.filter(x=>x.status==="dados"&&sel.includes(x.id));
 const tot=escolhidas.reduce((a,x)=>a+x.valor,0);
 const escolher=x=>setSel(s=>s.includes(x)?s.filter(y=>y!==x):[...s,x]);
 return <section style={{fontFamily:"sans-serif",color:"#1a3a2a",display:"grid",gap:14}}>
 <header><h2 style={{margin:"0 0 6px"}}>Ciriani Fiscal</h2><div style={{fontSize:13}}>Revisão de pagamentos. Emissão bloqueada nesta versão.</div></header>
 <div style={{display:"flex",flexWrap:"wrap",gap:10}}>
 {Object.entries(labels).map(([k,l])=><div key={k} style={{...card,flex:"1 1 140px"}}><div style={{fontSize:12}}>{l}</div><strong style={{fontSize:24}}>{fila.filter(x=>x.status===k).length}</strong></div>)}
 </div>
 <div style={card}><strong>Antes de emitir</strong><p style={{fontSize:13,marginBottom:0}}>A quantidade paga não comprova sessões realizadas. Competência, modalidade, regras contábeis e histórico fiscal precisam ser conferidos. A marcação manual não comprova autorização da SEFIN.</p></div>
 <div style={card}><div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:14}}>
 <input aria-label="Buscar paciente" placeholder="Buscar paciente" value={busca} onChange={e=>{setBusca(e.target.value);setSel([])}} style={{padding:9,border:"1px solid #c8ddd0",borderRadius:8,flex:"1 1 160px"}}/>
 <select aria-label="Filtrar situação" value={filtro} onChange={e=>{setFiltro(e.target.value);setSel([])}} style={{padding:9,border:"1px solid #c8ddd0",borderRadius:8}}><option value="pendentes">Pendentes e histórico</option><option value="todos">Todos</option>{Object.entries(labels).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
 </div>
 <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["Revisar","Paciente / tomador","Pagamento","Sessões pagas","Situação"].map(h=><th key={h} style={{textAlign:"left",padding:9,borderBottom:"1px solid #deeade"}}>{h}</th>)}</tr></thead><tbody>
 {vis.map((x,i)=><tr key={x.id+":"+i}><td style={{padding:9}}><input type="checkbox" aria-label={"Selecionar "+x.nome} checked={x.status==="dados"&&sel.includes(x.id)} disabled={x.status!=="dados"} onChange={()=>escolher(x.id)}/></td><td style={{padding:9}}><strong>{x.nome}</strong><div style={{fontSize:12}}>Tomador: {x.tomador||"Não confirmado"}</div></td><td style={{padding:9,whiteSpace:"nowrap"}}>{x.data}<br/>{money(x.valor)}</td><td style={{padding:9}}>{x.qtd??"—"}</td><td style={{padding:9}}><strong>{labels[x.status]}</strong>{x.problemas.map((p,j)=><div key={j} style={{fontSize:12}}>{p}</div>)}</td></tr>)}
 </tbody></table></div>{!vis.length&&<p>Nenhum pagamento neste filtro.</p>}
 <div style={{marginTop:16,paddingTop:12,borderTop:"1px solid #deeade",display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:10}}><span>Selecionados para revisão: {escolhidas.length} · <strong>{money(tot)}</strong></span><button disabled style={{padding:"10px 14px",border:0,borderRadius:8,background:"#dce6df",color:"#4a6a5a"}}>Emitir notas (bloqueado)</button></div>
 </div></section>
}
