// Tela do apresentador (celular): luta de agora, próxima e a seguinte dos 2 tatames ao mesmo tempo,
// para anunciar e chamar os atletas sem ir de mesa em mesa. Atualiza na hora de cada resultado (aoVivo).
// Só dados públicos (nome, academia, categoria). Mantém a tela acesa enquanto aberta.
import { supa, $, esc, aoVivo } from './supa.js?v=3';
import { rotuloCategoria } from '../../supabase/functions/_shared/categorias.js';

let lutas = [], pessoas = {};

function etapa(l) {
  if (l.papel === 'final') return lutas.filter(x => x.categoria === l.categoria && x.metodo !== 'bye').length === 1 ? 'Luta única' : 'Final';
  if (l.papel === 'semi') return `Semifinal ${l.posicao}`;
  if (l.papel === 'repescagem') return 'Luta 2';
  if (l.ref === 'L1') return 'Luta 1';
  return `Luta ${l.posicao ?? ''}`.trim();
}
function origem(l, slot) {
  for (const f of lutas) {
    if (f.categoria !== l.categoria) continue;
    if (f.prox_venc_ref === l.ref && f.prox_venc_slot === slot) return `Vencedor da ${etapa(f).toLowerCase()}`;
    if (f.prox_perd_ref === l.ref && f.prox_perd_slot === slot) return `Perdedor da ${etapa(f).toLowerCase()}`;
  }
  return 'A definir';
}

async function carregar() {
  const [r1, r2] = await Promise.all([
    supa.from('v_publico_lutas').select('*').limit(5000),
    supa.from('v_publico_inscritos').select('inscricao_id, nome, academia').limit(5000),
  ]);
  if (r1.error || r2.error) { $('#aviso').textContent = 'Sem conexão agora. Tentando de novo…'; $('#aviso').hidden = false; return; }
  $('#aviso').hidden = true;
  lutas = r1.data.filter(l => l.metodo !== 'bye');
  pessoas = Object.fromEntries(r2.data.map(i => [i.inscricao_id, i]));
  $('#atual').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  desenhar();
}

function desenhar() {
  const atleta = (l, slot) => {
    const id = slot === 1 ? l.a1 : l.a2, p = pessoas[id];
    return `<div class="at${slot === 2 ? ' d' : ''}"><span class="n">${p ? esc(p.nome) + `<span class="a">${esc(p.academia)}</span>` : `<i>${esc(origem(l, slot))}</i>`}</span></div>`;
  };
  const bloco = (l, cls, rot) => l ? `<div class="luta ${cls}"><div class="rot">${rot}</div>
    <div class="cat"><b>${esc(etapa(l))}</b> · ${esc(rotuloCategoria(l.categoria))}</div>${atleta(l, 1)}${atleta(l, 2)}</div>` : '';
  $('#tats').innerHTML = [1, 2].map(t => {
    const doTat = lutas.filter(l => l.tatame === t);
    const fila = doTat.filter(l => !l.vencedor).sort((a, b) => a.ordem_tatame - b.ordem_tatame);
    const feitas = doTat.length - fila.length;
    return `<section class="tat"><h2>Tatame ${t} <small>${feitas} de ${doTat.length} lutas feitas</small></h2>
      ${fila.length ? bloco(fila[0], 'agora', 'Agora no tatame') + bloco(fila[1], 'prox', 'Próxima · chamar para aquecer') + bloco(fila[2], 'depois', 'Em seguida')
        : '<div class="vazio">Todas as lutas deste tatame terminaram.</div>'}</section>`;
  }).join('');
}

// mantém a tela do celular acesa (quando o navegador permite)
async function telaAcesa() { try { await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) telaAcesa(); });
telaAcesa();

carregar();
aoVivo(carregar, 20000); // na hora de cada resultado e, por garantia, a cada 20 s
