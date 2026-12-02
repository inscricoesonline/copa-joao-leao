// Página pública de confrontos: categorias com 2+ atletas confirmados, no estilo "Fulano VS Sicrano".
// Usa só a lista pública (nome, academia, categoria): data de nascimento não é divulgada (termo de inscrição).
if (top !== self) { document.documentElement.style.display = 'none'; top.location = self.location; }
import { supa, $, $$, esc } from './supa.js';
import { parseChave, rotuloCategoria } from '../../supabase/functions/_shared/categorias.js';
import { TEMPO_LUTA_MIN } from '../../supabase/functions/_shared/tabelas.js';
import { ordemCategoria } from '../../supabase/functions/_shared/agenda.js';
import { numeroDeLutas } from '../../supabase/functions/_shared/controle.js';

let insc = [], filtro = 'todos';

function aviso(html) { $('#sem').innerHTML = html; $('#sem').classList.remove('oculto'); $('#app').classList.add('oculto'); }

async function iniciar() {
  $('#app').classList.remove('oculto');
  await carregar();
  setInterval(carregar, 120000); // atualiza a cada 2 minutos
}

async function carregar() {
  const { data, error } = await supa.from('v_publico_inscritos').select('inscricao_id, nome, academia, categoria').limit(5000);
  if (error) return aviso('Não consegui carregar as lutas agora. Recarregue a página em instantes.');
  insc = data;
  $('#atual').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  desenhar();
}

const canto = (i, lado) => `<div class="canto ${lado}"><span class="tag">${lado === 'esq' ? 'Canto vermelho' : 'Canto dourado'}</span>
  <span class="nome">${esc(i.nome)}</span><span class="info">${esc(i.academia)}</span></div>`;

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
    const corpo = lista.length === 2
      ? `<div class="ringue">${canto(lista[0], 'esq')}<span class="vs">VS</span>${canto(lista[1], 'dir')}</div>`
      : `<div class="tres"><div class="linha">${lista.map(i => `<span class="nome">${esc(i.nome)}</span>`).join('<span class="vs">VS</span>')}</div>
         <div class="obs">Chave de ${lista.length} atletas · ${numeroDeLutas(lista.length)} lutas · o sorteio define quem enfrenta quem primeiro.<br>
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
