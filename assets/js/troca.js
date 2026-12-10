// Troca de categoria pelo atleta sem luta (página pública). Toda regra é conferida de novo no servidor
// (função troca-categoria, regras em supabase/functions/_shared/troca.js).
import { FUNCOES, SUPABASE_ANON_KEY } from './config.js';
import { $, esc } from './supa.js?v=3';

const URL_FN = `${FUNCOES}/troca-categoria`;
const MOD = { gi: 'Gi (com kimono)', nogi: 'No-Gi (sem kimono)' };
const ST = { aplicada: ['confirmada', 'Troca feita'], pendente: ['previa', 'Aguardando a comissão'], aprovada: ['confirmada', 'Aprovada pela comissão'], negada: ['cancelada', 'Negada pela comissão'], cancelada: ['', 'Cancelado'] };
let acesso = null, dados = null;

const quando = iso => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function chamar(corpo) {
  const r = await fetch(URL_FN, {
    method: corpo ? 'POST' : 'GET',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro ?? 'Não foi possível agora. Tente de novo.');
  return j;
}

function mostrarPrazo(aberto, prazo) {
  $('#prazo').innerHTML = aberto
    ? `Trocas abertas até <b>${esc(quando(prazo))}</b>`
    : 'As trocas de categoria estão <b>fechadas</b> no momento.';
}

function desenhar() {
  mostrarPrazo(dados.aberto, dados.prazo);
  $('#lista').innerHTML = dados.inscricoes.map(i => {
    const pend = i.pedidos.find(p => p.status === 'pendente');
    const auto = i.opcoes.filter(o => o.modo === 'automatica'), apr = i.opcoes.filter(o => o.modo === 'aprovacao');
    const op = o => `<div class="op ${o.modo === 'automatica' ? 'auto' : ''}">
        <div><div class="rot">${esc(o.rotulo)}</div><div class="n">${o.atletas} atleta(s) nesta categoria</div>
          <ul>${o.alertas.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
          ${o.motivos.length ? `<div class="mot">Precisa da comissão porque ${esc(o.motivos.join('; '))}.</div>` : ''}</div>
        <button type="button" class="mini ${o.modo === 'automatica' ? 'verde' : 'ouro'}" data-ins="${esc(i.id)}" data-para="${esc(o.categoria)}">${o.modo === 'automatica' ? 'Trocar para esta' : 'Pedir esta'}</button></div>`;
    let corpo;
    if (i.naCategoria > 1) corpo = `<p class="tem">✅ Você já tem adversário: ${i.naCategoria} atletas na sua categoria. Não precisa trocar.</p>`;
    else if (!dados.aberto) corpo = '<p class="muted">As trocas estão fechadas.</p>';
    else if (!i.opcoes.length) corpo = '<p class="muted">Você está sozinho na categoria, mas não há outra categoria com adversário dentro das regras para você. A organização vai avaliar o seu caso.</p>';
    else corpo = `<p>Você está <b>sozinho</b> nesta categoria. Escolha uma opção:</p>
      ${auto.length ? `<div class="grupo auto">✅ Troca na hora</div><div class="ops">${auto.map(op).join('')}</div>` : ''}
      ${apr.length ? `<div class="grupo apr">⏳ Precisa de aprovação da comissão</div><div class="ops">${apr.map(op).join('')}</div>` : ''}`;
    const hist = i.pedidos.map(p => `<div class="ped"><span class="selo ${ST[p.status][0]}">${ST[p.status][1]}</span>${esc(p.para)} <small class="muted">· ${esc(quando(p.em))}</small>${p.obs ? `<br><small>Comissão: ${esc(p.obs)}</small>` : ''}${p.status === 'pendente' && dados.aberto ? `<button type="button" class="mini" data-cancelar="${esc(i.id)}">Cancelar pedido</button>` : ''}</div>`).join('');
    return `<section class="insc"><h2>${esc(i.nome)}</h2>
      <div class="atual"><b>${esc(MOD[i.modalidade] ?? i.modalidade)}${i.tipo === 'absoluto' ? ' · Absoluto' : ''}</b><br>Categoria atual: ${esc(i.rotulo)}</div>
      ${pend ? '<p class="muted">Você tem um pedido aguardando a comissão. Se escolher outra opção, ele é substituído.</p>' : ''}
      ${corpo}${hist}</section>`;
  }).join('');
}

$('#cpf').addEventListener('input', e => {
  const d = e.target.value.replace(/\D/g, '').slice(0, 11);
  e.target.value = d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
});

$('#entrar').addEventListener('submit', async ev => {
  ev.preventDefault(); $('#erro').textContent = '';
  const b = ev.submitter; b.disabled = true;
  acesso = { cpf: $('#cpf').value.replace(/\D/g, ''), nascimento: $('#nasc').value };
  try { dados = await chamar({ acao: 'consultar', ...acesso }); desenhar(); $('#lista').scrollIntoView({ behavior: 'smooth' }); }
  catch (e) { $('#erro').textContent = e.message; $('#lista').innerHTML = ''; }
  finally { b.disabled = false; }
});

function confirmar(i, o) {
  const f = $('#dlgForm');
  f.innerHTML = `<h3>${o.modo === 'automatica' ? 'Confirmar a troca' : 'Enviar pedido para a comissão'}</h3>
    <p><b>${esc(i.nome)}</b><br>De: ${esc(i.rotulo)}<br>Para: <b>${esc(o.rotulo)}</b></p>
    <p><b>⚠️ Atenção:</b></p><ul>${o.alertas.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
    <p class="muted">${o.modo === 'automatica' ? 'A troca vale na hora. Enquanto o prazo estiver aberto, você pode trocar de novo se ficar sozinho outra vez.' : 'A comissão vai analisar. Volte a esta página para ver a resposta.'}</p>
    <div class="barra" style="display:flex;gap:8px;margin-top:12px"><button class="btn pequeno ${o.modo === 'automatica' ? '' : 'ouro'}" value="ok"><span>${o.modo === 'automatica' ? 'Sim, trocar' : 'Sim, pedir'}</span></button><button class="btn pequeno fantasma" value="cancel"><span>Voltar</span></button></div>`;
  return new Promise(ok => { $('#dlg').onclose = () => ok($('#dlg').returnValue === 'ok'); $('#dlg').returnValue = ''; $('#dlg').showModal(); });
}

$('#lista').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !acesso) return;
  const i = dados.inscricoes.find(x => x.id === (b.dataset.ins ?? b.dataset.cancelar));
  try {
    if (b.dataset.cancelar) {
      if (!confirm('Cancelar o pedido que está aguardando a comissão?')) return;
      dados = await chamar({ acao: 'cancelar', ...acesso, inscricao: i.id });
    } else {
      const o = i.opcoes.find(x => x.categoria === b.dataset.para);
      if (!(await confirmar(i, o))) return;
      b.disabled = true;
      dados = await chamar({ acao: 'pedir', ...acesso, inscricao: i.id, para: o.categoria });
      alert(o.modo === 'automatica' ? '✅ Troca feita! Sua nova categoria já está valendo.' : '⏳ Pedido enviado! A comissão vai responder por aqui.');
    }
    desenhar();
  } catch (er) { alert(er.message); b.disabled = false; }
});

chamar().then(j => mostrarPrazo(j.aberto, j.prazo)).catch(() => { $('#prazo').textContent = 'Não foi possível ver o prazo agora.'; });
