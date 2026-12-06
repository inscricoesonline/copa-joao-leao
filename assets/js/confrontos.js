// Página pública de confrontos: categorias com 2+ atletas confirmados, no estilo "Fulano VS Sicrano".
// Usa só a lista pública (nome, academia, categoria): data de nascimento não é divulgada (termo de inscrição).
if (top !== self) { document.documentElement.style.display = 'none'; top.location = self.location; }
import { supa, $, $$, esc, aoVivo } from './supa.js?v=3';
import { METODOS } from '../../supabase/functions/_shared/resultados.js';
import { parseChave, rotuloCategoria } from '../../supabase/functions/_shared/categorias.js';
import { TEMPO_LUTA_MIN } from '../../supabase/functions/_shared/tabelas.js';
import { ordemCategoria } from '../../supabase/functions/_shared/agenda.js?v=2';
import { numeroDeLutas } from '../../supabase/functions/_shared/controle.js';
import { gerarChave } from '../../supabase/functions/_shared/chaveamento.js';
import { hashTexto } from './chave-render.js?v=2';

let insc = [], espera = {}, lutasPub = {}, filtro = 'todos';

function aviso(html) { $('#sem').innerHTML = html; $('#sem').classList.remove('oculto'); $('#app').classList.add('oculto'); }

async function iniciar() {
  $('#app').classList.remove('oculto');
  await carregar();
  aoVivo(carregar); // no dia: atualiza na hora de cada resultado (vencedor marcado e próximas lutas montadas)
}

async function carregar() {
  const [r1, r2, r3] = await Promise.all([
    supa.from('v_publico_inscritos').select('inscricao_id, nome, academia, categoria').limit(5000),
    supa.from('v_publico_trio').select('categoria, inscricao_id'),
    supa.from('v_publico_lutas').select('categoria, ref, rodada, posicao, papel, a1, a2, vencedor, metodo, prox_venc_ref, prox_venc_slot, prox_perd_ref, prox_perd_slot').limit(5000),
  ]);
  if (r1.error) return aviso('Não consegui carregar as lutas agora. Recarregue a página em instantes.');
  insc = r1.data;
  espera = Object.fromEntries((r2.data ?? []).map(t => [t.categoria, t.inscricao_id]));
  lutasPub = {}; for (const l of r3.data ?? []) (lutasPub[l.categoria] ??= []).push(l);
  $('#atual').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  desenhar();
}

// estado de um atleta numa luta já decidida: 'venc' (🏆) ou 'perd' (apagado)
const est = (l, id) => !l?.vencedor || l.metodo === 'bye' || !id ? '' : l.vencedor === id ? ' venc' : ' perd';
const canto = (i, lado, e = '') => `<div class="canto ${lado}${e}"><span class="tag">${lado === 'esq' ? 'Canto vermelho' : 'Canto dourado'}</span>
  <span class="nome">${esc(i.nome)}</span><span class="info">${esc(i.academia)}</span></div>`;
const resultado = (l, por) => l?.vencedor && l.metodo !== 'bye' && por[l.vencedor]
  ? `<div class="res">🏆 ${esc(por[l.vencedor].nome)} venceu${l.metodo ? ' · ' + esc(METODOS[l.metodo] ?? l.metodo) : ''}</div>` : '';
// nome da etapa (igual ao cronograma)
function etapa(l, todas) {
  if (l.papel === 'final') return todas.length === 1 ? 'Luta única' : 'Final';
  if (l.papel === 'semi') return `Semifinal ${l.posicao}`;
  if (l.papel === 'repescagem') return 'Luta 2';
  if (l.ref === 'L1') return 'Luta 1';
  return `Luta ${l.posicao ?? ''}`.trim();
}
// chave de 4+ com a chave oficial publicada: cada luta numa linha, com o vencedor marcado e as próximas montadas
function eliminatoriaHtml(ls, por) {
  const todas = ls.filter(l => l.metodo !== 'bye').sort((a, b) => a.rodada - b.rodada || a.posicao - b.posicao);
  const origem = (l, slot) => { for (const f of ls) { if (f.prox_venc_ref === l.ref && f.prox_venc_slot === slot) return `Vencedor da ${etapa(f, todas).toLowerCase()}`; if (f.prox_perd_ref === l.ref && f.prox_perd_slot === slot) return `Perdedor da ${etapa(f, todas).toLowerCase()}`; } return 'A definir'; };
  const lado = (l, slot) => { const id = slot === 1 ? l.a1 : l.a2; return id && por[id] ? `<span class="lado${est(l, id)}"><b>${esc(por[id].nome)}</b><small>${esc(por[id].academia)}</small></span>` : `<span class="lado"><i>${origem(l, slot)}</i></span>`; };
  return `<div class="seq" style="padding-top:16px">${todas.map(l => `<div class="passo"><span class="et">${etapa(l, todas)}</span>${lado(l, 1)}<span class="vsp">VS</span>${lado(l, 2)}</div>${resultado(l, por)}`).join('')}</div>`;
}

// Chave de 3 (regra do professor): Luta 1 A×B; Luta 2 perdedor da luta 1 × quem esperou; Final.
function trioHtml(k, lista) {
  const pub = lutasPub[k]?.some(l => l.ref === 'L1') ? lutasPub[k] : null;
  const lutas = pub ?? gerarChave([...lista].sort((a, b) => a.inscricao_id.localeCompare(b.inscricao_id))
    .map(i => ({ inscricaoId: i.inscricao_id, nome: i.nome, academia: i.academia })), hashTexto(k), { espera: espera[k] }).lutas;
  const g = r => lutas.find(l => l.ref === r), por = Object.fromEntries(lista.map(i => [i.inscricao_id, i]));
  const vaga = (l, id, txt) => id && por[id] ? `<span class="lado${est(l, id)}"><b>${esc(por[id].nome)}</b><small>${esc(por[id].academia)}</small></span>` : `<span class="lado"><i>${txt}</i></span>`;
  const l1 = g('L1'), l2 = g('L2'), l3 = g('L3');
  return `<div class="etapa">Luta 1</div>
    <div class="ringue">${canto(por[l1.a1], 'esq', est(l1, l1.a1))}<span class="vs">VS</span>${canto(por[l1.a2], 'dir', est(l1, l1.a2))}</div>
    ${resultado(l1, por)}
    <div class="seq">
      <div class="passo"><span class="et">Luta 2</span>${vaga(l2, l2.a1, 'Perdedor da luta 1')}<span class="vsp">VS</span>${vaga(l2, l2.a2, 'A definir')}</div>${resultado(l2, por)}
      <div class="passo"><span class="et">Final</span>${vaga(l3, l3.a1, 'Vencedor da luta 1')}<span class="vsp">VS</span>${vaga(l3, l3.a2, 'Vencedor da luta 2')}</div>${resultado(l3, por)}
      <div class="obs">Quem perde a luta 2 fica com o bronze. A final vale ouro e prata.</div>
    </div>`;
}

function desenhar() {
  const m = {};
  for (const i of insc) (m[i.categoria] ??= []).push(i);
  const chaves = Object.keys(m).filter(k => m[k].length >= 2).sort((a, b) => ordemCategoria(a) - ordemCategoria(b));
  const vis = chaves.filter(k => filtro === 'todos' || parseChave(k).modalidade === filtro);
  let atletas = 0, lutas = 0;
  for (const k of vis) { atletas += m[k].length; lutas += numeroDeLutas(m[k].length); }
  $('#placar').innerHTML = `<div><b>${vis.length}</b>confrontos / chaves</div><div><b>${atletas}</b>atletas com luta</div><div><b>${lutas}</b>lutas no total</div>`;
  const blocos = { gi: [], nogi: [] };
  for (const k of vis) {
    const c = parseChave(k), lista = [...m[k]].sort((a, b) => (a.nome ?? '').localeCompare(b.nome ?? ''));
    const rot = rotuloCategoria(k).replace(/^(Gi|No-Gi) · /, '');
    const cab = `<div class="cat"><span>${esc(rot)}</span><span>${TEMPO_LUTA_MIN(c.divisaoId, c.faixa)} min por luta</span></div>`;
    const pub = (lutasPub[k] ?? []).filter(l => l.metodo !== 'bye');
    const por = Object.fromEntries(lista.map(i => [i.inscricao_id, i]));
    const unica = pub.length === 1 && por[pub[0].a1] && por[pub[0].a2] ? pub[0] : null;
    const corpo = unica
      ? `<div class="ringue">${canto(por[unica.a1], 'esq', est(unica, unica.a1))}<span class="vs">VS</span>${canto(por[unica.a2], 'dir', est(unica, unica.a2))}</div>${resultado(unica, por)}`
      : lista.length === 2
      ? `<div class="ringue">${canto(lista[0], 'esq')}<span class="vs">VS</span>${canto(lista[1], 'dir')}</div>`
      : lista.length === 3 ? trioHtml(k, lista)
      : pub.length > 1 && !pub.some(l => l.ref === 'L1') ? eliminatoriaHtml(lutasPub[k], por)
      : `<div class="tres"><div class="linha">${lista.map(i => `<span class="nome">${esc(i.nome)}</span>`).join('<span class="vs">VS</span>')}</div>
         <div class="obs">Chave de ${lista.length} atletas · ${numeroDeLutas(lista.length)} lutas · a chave oficial define quem enfrenta quem primeiro.<br>
         ${lista.map(i => `${esc(i.nome)}: ${esc(i.academia)}`).join(' · ')}</div></div>`;
    blocos[c.modalidade].push(`<article class="luta">${cab}${corpo}</article>`);
  }
  $('#lista').innerHTML = vis.length ? [['gi', 'Gi'], ['nogi', 'No-Gi']].filter(([k]) => blocos[k].length)
    .map(([k, nome]) => `<h2 class="mod">${nome} <span class="verm">·</span> ${blocos[k].length}</h2><div class="lutas">${blocos[k].join('')}</div>`).join('')
    : '<p class="muted">Nenhum confronto ainda.</p>';
}

$('#filtro').onclick = e => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  filtro = b.dataset.f;
  $$('#filtro button').forEach(x => x.setAttribute('aria-pressed', x === b));
  desenhar();
};

iniciar();
