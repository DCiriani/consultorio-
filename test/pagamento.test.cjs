const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const source = fs.readFileSync(require.resolve("../api/pagamento"), "utf8");
const pedido = { pacienteId:"fixture", pacienteNome:"Paciente Teste", valor:"500,00", quantidadeSessoes:4, observacao:"NOTA_INTERNA" };

function ambiente(modo) {
  const docs = new Map(), chamadas = [];
  let fila = Promise.resolve();
  const db = {
    collection(nome) {
      return {
        doc(id) {
          const key = nome + "/" + id;
          return { id, key, get:async()=>({exists:docs.has(key), data:()=>docs.get(key)}),
            set:async data=>docs.set(key,data), update:async data=>docs.set(key,{...docs.get(key),...data}) };
        },
        get:async()=>({docs:[]}), add:async data=>docs.set(nome+"/fixture",data)
      };
    },
    runTransaction(fn) {
      fila = fila.then(()=>fn({
        get:ref=>ref.get(), create(ref,data){assert.ok(!docs.has(ref.key)); docs.set(ref.key,data);},
        update:(ref,data)=>ref.update(data)
      }));
      return fila;
    }
  };
  const firestore = Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>1}});
  const admin = { apps:[{}], firestore, auth:()=>({verifyIdToken:async token=>{
    if(token==="invalido") throw Error();
    return {uid:token};
  }}) };
  const contexto = {module:{},require:id=>id==="firebase-admin"?admin:require(id),console,AbortSignal,
    process:{env:{VERCEL_ENV:modo,PAGAMENTOS_OPERADORES_UIDS:"operador"}},
    fetch:async(url,op)=>{
      chamadas.push([url,JSON.parse(op.body)]);
      return {ok:true,json:async()=>url.endsWith("/links")?{url:"https://example.invalid/teste"}:estado.confirmacao};
    }};
  vm.runInNewContext(source,contexto);
  const estado = {docs,chamadas,confirmacao:{success:true,paid:true,amount:50000,paid_amount:51000,capture_method:"credit_card"},
    async chamar(rota,body={},token="operador",query={}) {
      const res = {code:200,setHeader(){},status(n){this.code=n;return this;},json(v){this.body=v;},send(v){this.body=v;},end(){},writeHead(n,h){this.code=n;this.headers=h;}};
      await contexto.module.exports({method:rota==="ir"?"GET":"POST",query:{rota,...query},headers:{authorization:token?"Bearer "+token:""},body},res);
      return res;
    }};
  return estado;
}

test("Autenticação, autorização e isolamento de preview", async()=>{
  const a=ambiente("preview");
  for(const body of [pedido,{pacienteId:"fixture",pacienteNome:"Teste",valor:500}]) {
    for(const [token,code] of [["",401],["invalido",401],["outro",403]]) assert.equal((await a.chamar("solicitar",body,token)).code,code);
  }
  for(const quantidadeSessoes of [0,9,1.5]) assert.equal((await a.chamar("solicitar",{...pedido,quantidadeSessoes})).code,400);
  const sim=(await a.chamar("solicitar",pedido)).body;
  assert.equal(sim.simulacao,true);assert.equal(sim.valorCentavos,50000);assert.equal(sim.quantidadeSessoes,4);
  assert.ok(!JSON.stringify(sim).includes(pedido.observacao));
  for(const rota of ["ir","webhook"]) assert.equal((await a.chamar(rota)).code,403);
  assert.equal(a.docs.size,0);assert.equal(a.chamadas.length,0);
});

test("Checkout para todas as quantidades, sem observação",async()=>{
  const a=ambiente("production");
  for(let n=1;n<=8;n++) {
    assert.equal((await a.chamar("solicitar",{...pedido,quantidadeSessoes:n})).code,200);
    const [,body]=a.chamadas.at(-1);
    assert.deepEqual(body.items,[{quantity:1,price:50000,description:"Pagamento referente a "+n+(n===1?" sessão":" sessões")}]);
    assert.ok(!JSON.stringify(body).includes(pedido.observacao));
  }
});

test("Confirmações concorrentes, valor original, reenvio e links antigos",async()=>{
  for(const legado of [false,true]) {
    const a=ambiente("production");
    a.docs.set("solicitacoesPagamento/teste",{pacienteNome:"Teste",pacienteId:"fixture",status:"aguardando",valorCentavos:50000,checkoutUrl:"https://example.invalid/antigo",...(legado?{}:pedido)});
    assert.equal((await a.chamar("ir",{},"",{id:"teste"})).headers.Location,"https://example.invalid/antigo");
    const body={order_nsu:"teste",transaction_nsu:"transacao",invoice_slug:"fatura"};
    const ok=a.confirmacao;
    for(const alteracao of [{paid:false},{success:false},{amount:200000}]) {
      a.confirmacao={...ok,...alteracao};
      assert.equal((await a.chamar("webhook",body)).code,400);
      assert.equal(a.docs.size,1);
    }
    a.confirmacao=ok;
    const respostas=await Promise.all(Array.from({length:12},()=>a.chamar("webhook",body)));
    assert.ok(respostas.every(r=>r.code===200));
    assert.equal((await a.chamar("webhook",body)).code,200);
    assert.deepEqual(a.chamadas.at(-1),["https://api.checkout.infinitepay.io/payment_check",{handle:"espacociriani",order_nsu:"teste",transaction_nsu:"transacao",slug:"fatura"}]);
    assert.deepEqual([...a.docs.keys()].sort(),["notificacoes/fixture","pagamentos/infinitepay_teste","solicitacoesPagamento/teste"]);
    const registro=a.docs.get("pagamentos/infinitepay_teste");
    assert.equal(registro.valor,"500,00");assert.equal(registro.quantidadeSessoes,legado?null:4);
    assert.equal(registro.observacao,legado?"":pedido.observacao);
    assert.ok(!JSON.stringify(a.docs.get("notificacoes/fixture")).includes(pedido.observacao));
  }
});
