// Página pública "Campeões diretos": atletas sozinhos na categoria (ouro sem lutar).
// Usa só a lista pública (nome, academia, categoria): data de nascimento não é divulgada (termo de inscrição).
if (top !== self) { document.documentElement.style.display = 'none'; top.location = self.location; }
import { supa, $, $$, esc } from './supa.js?v=2';
import { parseChave, rotuloCategoria } from '../../supabase/functions/_shared/categorias.js';
import { ordemCategoria } from '../../supabase/functions/_shared/agenda.js?v=2';

let insc = [], filtro = 'todos';

function aviso(html) { $('#sem').innerHTML = html; $('#sem').classList.remove('oculto'); $('#app').classList.add('oculto'); }

async function carregar() {
  const { data, error } = await supa.from('v_publico_inscritos').select('inscricao_id, nome, academia, categoria').limit(5000);
  if (error) return aviso('Não consegui carregar a lista agora. Recarregue a página em instantes.');
  insc = data;
  $('#app').classList.remove('oculto');
  $('#atual').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  desenhar();
}

function desenhar() {
  const m = {};
  for (const i of insc) (m[i.categoria] ??= []).push(i);
  const sozinhos = Object.keys(m).filter(k => m[k].length === 1)
    .filter(k => filtro === 'todos' || parseChave(k).modalidade === filtro)
    .sort((a, b) => ordemCategoria(a) - ordemCategoria(b) || a.localeCompare(b));
  const blocos = { gi: [], nogi: [] };
  for (const k of sozinhos) {
    const c = parseChave(k), a = m[k][0];
    const titulo = c.sexo === 'F' ? 'Campeã direto' : 'Campeão direto';
    const rot = rotuloCategoria(k).replace(/^(Gi|No-Gi) · /, '');
    blocos[c.modalidade].push(`<article class="camp"><div class="cat">${esc(rot)}</div>
      <div class="corpo"><span class="med" aria-hidden="true">🥇</span><div><div class="tag">${titulo}</div>
      <div class="nome">${esc(a.nome)}</div><div class="info">${esc(a.academia)}</div></div></div></article>`);
  }
  $('#placar').innerHTML = `<div><b>${sozinhos.length}</b>campeões diretos</div>`;
  $('#lista').innerHTML = sozinhos.length ? [['gi', 'Gi'], ['nogi', 'No-Gi']].filter(([k]) => blocos[k].length)
    .map(([k, nome]) => `<h2 class="mod">${nome} <span style="color:var(--dourado)">·</span> ${blocos[k].length}</h2><div class="lista">${blocos[k].join('')}</div>`).join('')
    : '<p class="muted">Nenhum campeão direto: todos os atletas têm luta.</p>';
}

$('#filtro').onclick = e => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  filtro = b.dataset.f;
  $$('#filtro button').forEach(x => x.setAttribute('aria-pressed', x === b));
  desenhar();
};

carregar();
setInterval(carregar, 120000); // atualiza a cada 2 minutos
