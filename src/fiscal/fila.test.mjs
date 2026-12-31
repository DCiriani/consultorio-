import test from 'node:test';
import assert from 'node:assert/strict';
import {revisarFila} from './fila.mjs';
const p={id:'p',nome:'Pessoa teste',cpf:'52998224725',profissional:'diego',cep:'38000000',logradouro:'Rua fictícia',numero:'1',bairro:'Teste',cidade:'Uberaba',estado:'MG'};
const r={id:'r',nome:p.nome,cpf:p.cpf,pacienteId:p.id,titularId:null,data:'30/12/2026',valor:'240,50',quantidadeSessoes:1,nfEmitida:false};
const casos=[
 ['dados básicos',()=>assert.equal(revisarFila([r],[p],[])[0].status,'dados')],
 ['centavos',()=>assert.equal(revisarFila([r],[p],[])[0].valor,24050)],
 ['emitida manual',()=>assert.equal(revisarFila([{...r,nfEmitida:true}],[p],[])[0].status,'marcada')],
 ['legado',()=>assert.equal(revisarFila([{...r,nfEmitida:undefined}],[p],[])[0].status,'historico')],
 ['duplicidade',()=>assert.ok(revisarFila([r,r],[p],[]).every(x=>x.status==='revisar'))],
 ['CPF divergente',()=>assert.equal(revisarFila([{...r,cpf:'11111111111'}],[p],[])[0].status,'revisar')],
 ['titular externo sem endereço',()=>assert.equal(revisarFila([{...r,titularId:'t'}],[p],[{id:'t',pacienteId:'p',nome:'Outro',cpf:'12345678909'}])[0].status,'revisar')],
 ['titular ausente não presume próprio',()=>assert.equal(revisarFila([{...r,titularId:undefined}],[p],[])[0].status,'revisar')],
 ['valor inválido',()=>assert.equal(revisarFila([{...r,valor:'1,2'}],[p],[])[0].valor,null)],
 ['filtro profissional',()=>assert.equal(revisarFila([r],[p],[],'rhania').length,0)],
 ['data inexistente',()=>assert.equal(revisarFila([{...r,data:'31/02/2026'}],[p],[])[0].status,'revisar')],
 ['paciente ambíguo sem ID',()=>assert.equal(revisarFila([{...r,pacienteId:undefined}],[p,{...p,id:'p2'}],[])[0].status,'revisar')]
];
for(const [nome,fn] of casos)test(nome,fn);
