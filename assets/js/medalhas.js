// Página de quem entrega as medalhas: pódios prontos (categoria encerrada) na ordem em que terminaram,
// com ouro/prata/bronze e botão "Entregue" (salvo neste aparelho). Mostra também os campeões diretos
// (sozinhos na categoria) e os próximos pódios (final na fila). Atualiza na hora de cada resultado (aoVivo).
import { supa, $, esc, aoVivo } from './supa.js?v=3';
import { rotuloCategoria } from '../../supabase/functions/_shared/categorias.js';
import { ordemCategoria } from '../../supabase/functions/_shared/agenda.js?v=2';
import { podio } from '../../supabase/functions/_shared/resultados.js';
import { formatoDe } from './chave-render.js?v=2';

const CHAVE_LS = 'copa-medalhas-entregues';
let entregues = {};
try { entregues = JSON.parse(localStorage.getItem(CHAVE_LS) || '{}'); } catch {}
const salvar = () => { try { localStorage.setItem(CHAVE_LS, JSON.stringify(entregues)); } catch {} };
let dados = null, vistos = null;
// Pedido do Luciano (06/12, 11h33 de Manaus): todos os pódios encerrados até este momento JÁ foram entregues.
// Daqui em diante só conta o "Entregue" que a pessoa marcar. (false = desfeito à mão)
const ENTREGUE_ATE = Date.parse('2026-12-06T15:33:11Z');
const foiEntregue = (k, fim) => entregues[k] === false ? false : !!entregues[k] || (!!fim && Date.parse(fim) <= ENTREGUE_ATE);

async function carregar() {
  const [r1, r2] = await Promise.all([
    supa.from('v_publico_lutas').select('*').limit(5000),
    supa.from('v_publico_inscritos').select('inscricao_id, nome, academia, categoria').limit(5000),
  ]);
  if (r1.error || r2.error) return;
  dados = { lutas: r1.data, insc: r2.data };
  $('#atual').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  desenhar();
}

function desenhar() {
  const { lutas, insc } = dados;
  const P = Object.fromEntries(insc.map(i => [i.inscricao_id, i]));
  const porCat = {}; for (const l of lutas) (porCat[l.categoria] ??= []).push(l);
  const inscPorCat = {}; for (const i of insc) (inscPorCat[i.categoria] ??= []).push(i);
  const titulo = k => rotuloCategoria(k);
  const pessoa = (ic, rot, id) => P[id] ? `<div class="med"><span class="ic">${ic}</span><span class="n"><small>${rot}</small>${esc(P[id].nome)}<small>${esc(P[id].academia)}</small></span></div>` : '';

  const prontos = [], proximos = [];
  for (const [k, ls] of Object.entries(porCat)) {
    const pod = podio({ formato: formatoDe(ls), lutas: ls });
    const reais = ls.filter(l => l.metodo !== 'bye');
    if (pod) prontos.push({ k, pod, fim: reais.map(l => l.resultado_em ?? '').sort().at(-1) ?? '', tatame: reais[0]?.tatame });
    else {
      const ultima = reais.find(l => l.papel === 'final' || l.ref === 'L3');
      if (ultima && !ultima.vencedor) {
        const faltam = reais.filter(l => !l.vencedor).length;
        const pos = lutas.filter(l => l.tatame === ultima.tatame && !l.vencedor && l.metodo !== 'bye' && l.ordem_tatame < ultima.ordem_tatame).length;
        if (pos <= 3) proximos.push({ k, faltam, pos, tatame: ultima.tatame, ls: reais });
      }
    }
  }
  prontos.sort((a, b) => a.fim.localeCompare(b.fim));
  const diretos = Object.entries(inscPorCat).filter(([k, is]) => is.length === 1 && !porCat[k]).sort((a, b) => ordemCategoria(a[0]) - ordemCategoria(b[0]));

  const card = ({ k, pod, tatame }, feito) => {
    const novo = vistos && !vistos.has(k) && !feito;
    return `<div class="card${feito ? ' feito' : ''}${novo ? ' novo' : ''}">
      <div class="cat">${esc(titulo(k))}</div><div class="meta">Tatame ${tatame ?? '-'} · categoria encerrada</div>
      ${pessoa('🥇', k.split('|')[2] === 'F' ? 'Campeã · ouro' : 'Campeão · ouro', pod.ouro)}${pessoa('🥈', 'Prata', pod.prata)}${pod.bronzes.map(b => pessoa('🥉', 'Bronze', b)).join('')}
      <button class="ok" data-k="${esc(k)}">${feito ? 'Desfazer (voltar para "entregar")' : '✔ Medalhas entregues'}</button></div>`;
  };
  const aEntregar = prontos.filter(p => !foiEntregue(p.k, p.fim)), feitos = prontos.filter(p => foiEntregue(p.k, p.fim));
  $('#agora').innerHTML = aEntregar.length ? aEntregar.map(p => card(p, false)).join('') : '<p class="muted">Nenhum pódio esperando agora.</p>';
  $('#nAgora').textContent = aEntregar.length ? `${aEntregar.length} pódio(s)` : '';
  $('#feitos').innerHTML = feitos.map(p => card(p, true)).join('') || '<p class="muted">Nenhum ainda.</p>';
  $('#nFeitos').textContent = `${feitos.length}`;

  $('#proximos').innerHTML = proximos.length ? proximos.sort((a, b) => a.pos - b.pos).map(p => {
    const ids = [...new Set(p.ls.flatMap(l => [l.a1, l.a2]).filter(Boolean))];
    return `<div class="card prox"><div class="cat">${esc(titulo(p.k))}</div>
      <div class="meta">Tatame ${p.tatame} · ${p.pos === 0 ? 'a final é a luta de agora' : `final daqui a ${p.pos} luta(s)`} · faltam ${p.faltam} luta(s) na categoria</div>
      <div class="meta">Separar: 🥇 1 ouro · 🥈 1 prata${p.ls.some(l => l.papel === 'semi' || l.ref === 'L2') ? ` · 🥉 ${p.ls.filter(l => l.papel === 'semi').length || 1} bronze` : ''}</div>
      ${ids.map(id => `<div class="med"><span class="ic">·</span><span class="n">${esc(P[id]?.nome ?? '')}<small>${esc(P[id]?.academia ?? '')}</small></span></div>`).join('')}</div>`;
  }).join('') : '<p class="muted">Nenhuma final nas próximas lutas.</p>';

  $('#diretos').innerHTML = diretos.length ? diretos.map(([k, [i]]) => {
    const feito = entregues['direto:' + k];
    return `<div class="card${feito ? ' feito' : ''}"><div class="cat">${esc(titulo(k))}</div><div class="meta">sem luta · ouro direto</div>
      ${pessoa('🥇', i.categoria.split('|')[2] === 'F' ? 'Campeã direta · ouro' : 'Campeão direto · ouro', i.inscricao_id)}
      <button class="ok" data-k="${esc('direto:' + k)}">${feito ? 'Desfazer' : '✔ Medalha entregue'}</button></div>`;
  }).join('') : '<p class="muted">Nenhum.</p>';

  // resumo de medalhas (para controlar o estoque)
  const tot = { o: 0, p: 0, b: 0 }, ent = { o: 0, p: 0, b: 0 };
  for (const p of prontos) { const e = foiEntregue(p.k, p.fim); tot.o++; if (p.pod.prata) tot.p++; tot.b += p.pod.bronzes.length; if (e) { ent.o++; if (p.pod.prata) ent.p++; ent.b += p.pod.bronzes.length; } }
  for (const [k] of diretos) { tot.o++; if (entregues['direto:' + k]) ent.o++; }
  $('#resumo').innerHTML = `<div><b>${ent.o}/${tot.o}</b>🥇 ouros entregues</div><div><b>${ent.p}/${tot.p}</b>🥈 pratas</div><div><b>${ent.b}/${tot.b}</b>🥉 bronzes</div>`;
  vistos = new Set(prontos.map(p => p.k));
}

document.addEventListener('click', e => {
  const b = e.target.closest('button.ok'); if (!b) return;
  const k = b.dataset.k;
  const p = k.startsWith('direto:') ? null : dados && Object.values(dados.lutas).filter(l => l.categoria === k).map(l => l.resultado_em ?? '').sort().at(-1);
  if (foiEntregue(k, p)) entregues[k] = p && Date.parse(p) <= ENTREGUE_ATE ? false : undefined; else entregues[k] = new Date().toISOString();
  if (entregues[k] === undefined) delete entregues[k];
  salvar(); desenhar();
});

async function telaAcesa() { try { await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) telaAcesa(); });
telaAcesa();
carregar();
aoVivo(carregar, 20000);
