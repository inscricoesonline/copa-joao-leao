// Tela do apresentador (celular): luta de agora, próxima e a seguinte dos 2 tatames ao mesmo tempo,
// para anunciar e chamar os atletas sem ir de mesa em mesa. Atualiza na hora de cada resultado (aoVivo).
// Só dados públicos (nome, academia, categoria). Mantém a tela acesa enquanto aberta.
import { supa, $, esc, aoVivo } from './supa.js?v=3';
import { rotuloCategoria } from '../../supabase/functions/_shared/categorias.js';
import { podio, METODOS } from '../../supabase/functions/_shared/resultados.js';
import { formatoDe } from './chave-render.js?v=2';

let lutas = [], todas = [], pessoas = {};
const ultimoVisto = {}; // tatame → id do último resultado mostrado (para destacar quando chega um novo)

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
  todas = r1.data;
  lutas = todas.filter(l => l.metodo !== 'bye');
  pessoas = Object.fromEntries(r2.data.map(i => [i.inscricao_id, i]));
  $('#atual').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  desenhar();
}

function desenhar() {
  const atleta = (l, slot) => {
    const id = slot === 1 ? l.a1 : l.a2, p = pessoas[id];
    return `<div class="at${slot === 2 ? ' d' : ''}"><span class="n">${p ? esc(p.nome) + `<span class="a">${esc(p.academia)}</span>` : `<i>${esc(origem(l, slot))}</i>`}</span></div>`;
  };
  // a luta fecha a categoria? (final / luta única / final do trio) → depois dela tem pódio
  const fechaCategoria = l => l.papel === 'final' || l.ref === 'L3';
  const selo = l => fechaCategoria(l)
    ? '<div class="selo med">🏅 Vale o pódio · premiar logo depois desta luta</div>'
    : '<div class="selo nao">Não vale medalha agora · o vencedor avança na chave</div>';
  const bloco = (l, cls, rot) => l ? `<div class="luta ${cls}"><div class="rot">${rot}</div>
    <div class="cat"><b>${esc(etapa(l))}</b> · ${esc(rotuloCategoria(l.categoria))}</div>${atleta(l, 1)}${atleta(l, 2)}${selo(l)}</div>` : '';
  const nomeAc = id => pessoas[id] ? `${esc(pessoas[id].nome)} <small>(${esc(pessoas[id].academia)})</small>` : '';
  const nome = id => pessoas[id] ? esc(pessoas[id].nome) : '';
  // para onde vai cada um depois de uma luta que NÃO fecha a categoria
  const destinos = l => {
    const perd = l.vencedor === l.a1 ? l.a2 : l.a1;
    const prox = ref => lutas.find(x => x.categoria === l.categoria && x.ref === ref);
    const fv = l.prox_venc_ref && prox(l.prox_venc_ref), fp = l.prox_perd_ref && prox(l.prox_perd_ref);
    const contra = (f, slot) => { const id = slot === 1 ? f.a2 : f.a1; return id ? nome(id) : esc(origem(f, slot === 1 ? 2 : 1)).toLowerCase(); };
    const linhas = [];
    if (fv) linhas.push(`➡️ <b>${nome(l.vencedor)}</b> avança para a <b>${esc(etapa(fv))}</b> (contra ${contra(fv, l.prox_venc_slot)})`);
    if (fp) linhas.push(`↪️ <b>${nome(perd)}</b> ainda luta: vai para a <b>${esc(etapa(fp))}</b> (contra ${contra(fp, l.prox_perd_slot)})`);
    else if (l.papel === 'semi' || l.ref === 'L2') linhas.push(`🥉 <b>${nome(perd)}</b> fica com o <b>bronze</b>: recebe a medalha no pódio, quando a categoria terminar`);
    else linhas.push(`<b>${nome(perd)}</b> foi eliminado(a)`);
    return linhas.map(x => `<div>${x}</div>`).join('');
  };
  // quadro "Anunciar": último resultado do tatame (fica até sair o próximo)
  const anunciar = t => {
    const l = lutas.filter(x => x.tatame === t && x.vencedor && x.resultado_em).sort((a, b) => b.resultado_em.localeCompare(a.resultado_em))[0];
    if (!l) return '';
    const novo = ultimoVisto[t] !== undefined && ultimoVisto[t] !== l.id;
    ultimoVisto[t] = l.id;
    const doCat = todas.filter(x => x.categoria === l.categoria);
    const pod = podio({ formato: formatoDe(doCat), lutas: doCat });
    const perd = l.vencedor === l.a1 ? l.a2 : l.a1, v = pessoas[l.vencedor];
    const min = Math.max(0, Math.round((Date.now() - new Date(l.resultado_em)) / 60000));
    return `<div class="anuncio${novo ? ' novo' : ''}${pod ? ' fim' : ''}">
      <div class="faixa">${pod ? '🥇 PREMIAR AGORA · chamar ao pódio' : '⏳ NÃO PREMIAR AINDA · só anunciar o vencedor'}</div>
      <div class="rot">Resultado · ${esc(etapa(l))} <span>${min ? 'há ' + min + ' min' : 'agora'}</span></div>
      <div class="cat">${esc(rotuloCategoria(l.categoria))}</div>
      <div class="venc">🏆 ${v ? esc(v.nome) : '—'}<span class="a">${v ? esc(v.academia) : ''}</span></div>
      <div class="como">venceu ${nome(perd)} por <b>${esc(METODOS[l.metodo] ?? l.metodo ?? '')}</b></div>
      ${pod ? `<div class="pod"><div>🥇 <b>${l.categoria.split('|')[2] === 'F' ? 'Campeã' : 'Campeão'}:</b> ${nomeAc(pod.ouro)}</div>
        ${pod.prata ? `<div>🥈 <b>Prata:</b> ${nomeAc(pod.prata)}</div>` : ''}${pod.bronzes.map(b => `<div>🥉 <b>Bronze:</b> ${nomeAc(b)}</div>`).join('')}</div>`
        : `<div class="dest">${destinos(l)}</div>`}
    </div>`;
  };
  $('#tats').innerHTML = [1, 2].map(t => {
    const doTat = lutas.filter(l => l.tatame === t);
    const fila = doTat.filter(l => !l.vencedor).sort((a, b) => a.ordem_tatame - b.ordem_tatame);
    const feitas = doTat.length - fila.length;
    return `<section class="tat"><h2>Tatame ${t} <small>${feitas} de ${doTat.length} lutas feitas</small></h2>
      ${anunciar(t)}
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
