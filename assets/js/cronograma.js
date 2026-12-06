// Página pública "Cronograma": lutas da chave oficial na ordem de cada tatame, com horário estimado.
// Horário = início às 9h, cada luta dura o tempo da categoria + 3 min (premiação), com descanso de uma luta
// para quem volta a lutar (mesma conta do painel: agenda.cronograma). Sem idade/data de nascimento (termo).
if (top !== self) { document.documentElement.style.display = 'none'; top.location = self.location; }
import { supa, $, $$, esc, aoVivo } from './supa.js?v=3';
import { parseChave, rotuloCategoria, normalizarNome } from '../../supabase/functions/_shared/categorias.js';
import { TEMPO_LUTA_MIN } from '../../supabase/functions/_shared/tabelas.js';
import { cronograma, hhmm } from '../../supabase/functions/_shared/agenda.js?v=2';

let lutas = [], pessoas = {}, horarios = {}, filtro = 'todos', fase = '', ajuste = {};
// Abertura (pedido do Luciano em 02/12/2026): 2 lutas casadas de apresentação (Brutinhos), uma após a outra,
// a 1ª às 9h e a 2ª 3 min depois do fim da 1ª. As lutas do campeonato começam 3 min depois da 2ª, nos 2 tatames.
const ABERTURA = [['Sidney', 'Mikael'], ['Marcos', 'Richard']], MIN_ABERTURA = 3, INTERVALO = 3, NOVE_H = 600; // o evento começou às 10h (06/12)
const DIA_EVENTO = '2026-12-06';
const INICIO_OFICIAL = NOVE_H + ABERTURA.length * (MIN_ABERTURA + INTERVALO);
const key = l => `${l.categoria}#${l.ref}`;
const minutos = k => { const c = parseChave(k); return TEMPO_LUTA_MIN(c.divisaoId, c.faixa); };

function aviso(html) { $('#sem').innerHTML = html; $('#sem').classList.remove('oculto'); $('#app').classList.add('oculto'); }

async function carregar() {
  const [r1, r2, r3] = await Promise.all([
    supa.from('v_publico_lutas').select('*').limit(5000),
    supa.from('v_publico_inscritos').select('inscricao_id, nome, academia').limit(5000),
    supa.from('v_publico_config').select('fase').maybeSingle(),
  ]);
  fase = r3.data?.fase ?? '';
  if (r1.error || r2.error) return aviso('Não consegui carregar o cronograma agora. Recarregue a página em instantes.');
  lutas = r1.data.filter(l => l.metodo !== 'bye' && l.tatame && l.ordem_tatame);
  if (!lutas.length) return aviso('O cronograma sai junto com a chave oficial. Enquanto isso, veja os <a href="confrontos.html">Confrontos</a>.');
  pessoas = Object.fromEntries(r2.data.map(i => [i.inscricao_id, i]));
  const filas = { 1: [], 2: [] };
  for (const l of [...lutas].sort((a, b) => a.ordem_tatame - b.ordem_tatame)) (filas[l.tatame] ??= []).push(key(l));
  horarios = cronograma(lutas, { minutos, pessoa: id => normalizarNome(pessoas[id]?.nome ?? id), filas, inicio: INICIO_OFICIAL, intervalo: INTERVALO }).lutas;
  ajustarAoAndamento();
  $('#app').classList.remove('oculto'); $('#sem').classList.add('oculto');
  $('#atual').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  desenhar();
}

// No dia do evento: a previsão das lutas que faltam acompanha o andamento real de cada tatame
// (a próxima luta começa 3 min depois do último resultado registrado naquele tatame; as seguintes andam junto).
const minutoManaus = iso => { const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map(x => [x.type, x.value])); return +p.hour * 60 + +p.minute; };
function ajustarAoAndamento() {
  ajuste = {};
  if (fase !== 'evento') return;
  for (const t of [1, 2]) {
    const doTat = lutas.filter(l => l.tatame === t);
    const feitas = doTat.filter(l => l.vencedor && l.resultado_em).sort((a, b) => a.resultado_em.localeCompare(b.resultado_em));
    const pend = doTat.filter(l => !l.vencedor).sort((a, b) => a.ordem_tatame - b.ordem_tatame);
    if (!feitas.length || !pend.length) continue;
    // só no dia do campeonato (no treino, feito em outro dia/horário, a previsão continua a original)
    if (new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date(feitas.at(-1).resultado_em)) !== DIA_EVENTO) continue;
    const d = minutoManaus(feitas.at(-1).resultado_em) + INTERVALO - horarios[key(pend[0])].inicio;
    ajuste[t] = d;
    for (const l of pend) { const h = horarios[key(l)]; horarios[key(l)] = { ...h, inicio: h.inicio + d, fim: h.fim + d }; }
  }
}
const porKey = () => Object.fromEntries(lutas.map(l => [key(l), l]));
// nome da etapa (Luta 1, Luta 2, Semifinal 1, Final)
function etapa(l) {
  if (l.papel === 'final') return lutas.filter(x => x.categoria === l.categoria).length === 1 ? 'Luta única' : 'Final';
  if (l.papel === 'semi') return `Semifinal ${l.posicao}`;
  if (l.papel === 'repescagem') return 'Luta 2';
  if (l.ref === 'L1') return 'Luta 1';
  return `Luta ${l.posicao ?? ''}`.trim();
}
// quem alimenta o lado (slot) de uma luta: "Vencedor da luta 1", "Perdedor da semifinal 2"…
function origem(l, slot, m) {
  for (const f of Object.values(m)) {
    if (f.categoria !== l.categoria) continue;
    if (f.prox_venc_ref === l.ref && f.prox_venc_slot === slot) return `Vencedor da ${etapa(f).toLowerCase()}`;
    if (f.prox_perd_ref === l.ref && f.prox_perd_slot === slot) return `Perdedor da ${etapa(f).toLowerCase()}`;
  }
  return 'A definir';
}
// todos que podem chegar nesta luta (para a busca por nome mostrar "se avançar")
function possiveis(l, m, s = new Set()) {
  for (const a of [l.a1, l.a2]) if (a) s.add(a);
  for (const f of Object.values(m)) if (f.categoria === l.categoria && (f.prox_venc_ref === l.ref || f.prox_perd_ref === l.ref)) possiveis(f, m, s);
  return s;
}

function desenhar() {
  const m = porKey();
  const busca = normalizarNome($('#busca').value);
  const lado = (l, slot) => {
    const id = slot === 1 ? l.a1 : l.a2;
    if (!id) return `<i>${esc(origem(l, slot, m))}</i>`;
    const p = pessoas[id];
    return `<b${l.vencedor === id ? ' class="venceu"' : ''}>${esc(p?.nome ?? 'Atleta')}</b>${p?.academia ? `<small>${esc(p.academia)}</small>` : ''}`;
  };
  let mostradas = 0;
  const blocos = [1, 2].filter(t => filtro === 'todos' || filtro === String(t)).map(t => {
    const doTat = lutas.filter(l => l.tatame === t).sort((a, b) => a.ordem_tatame - b.ordem_tatame);
    const pend = fase === 'evento' ? doTat.filter(l => !l.vencedor) : [];
    const marca = l => l === pend[0] ? ' · <span class="agora">agora no tatame</span>' : l === pend[1] ? ' · <span class="talvez">próxima</span>' : '';
    const d = ajuste[t], ritmo = d == null ? '' : Math.abs(d) < 3 ? ' · no horário' : d > 0 ? ` · ${d} min atrasado` : ` · ${-d} min adiantado`;
    const fimTat = Math.max(...doTat.map(l => horarios[key(l)]?.fim ?? 0));
    const itens = doTat.map(l => {
      const h = horarios[key(l)];
      let talvez = false;
      if (busca) {
        const direto = [l.a1, l.a2].some(a => a && normalizarNome(pessoas[a]?.nome ?? '').includes(busca));
        if (!direto) {
          if (l.vencedor || ![...possiveis(l, m)].some(a => normalizarNome(pessoas[a]?.nome ?? '').includes(busca))) return '';
          talvez = true;
        }
      }
      mostradas++;
      const c = parseChave(l.categoria);
      const rot = rotuloCategoria(l.categoria);
      return `<li class="item${l.vencedor ? ' feita' : ''}${l === pend[0] ? ' vez' : ''}">
        <time>${h ? hhmm(h.inicio) : '--:--'}</time>
        <div class="corpo">
          <div class="et"><span class="mod ${c.modalidade}">${c.modalidade === 'gi' ? 'Gi' : 'No-Gi'}</span> ${esc(etapa(l))} · ${minutos(l.categoria)} min${l.vencedor ? ' · <span class="ok">encerrada</span>' : ''}${talvez ? ' · <span class="talvez">se avançar</span>' : ''}${marca(l)}</div>
          <div class="nomes"><span class="lado">${lado(l, 1)}</span><span class="x">VS</span><span class="lado">${lado(l, 2)}</span></div>
          <div class="cat">${esc(rot.replace(/^(Gi|No-Gi) · /, ''))}</div>
        </div></li>`;
    }).join('');
    return `<section class="tat"><h2>Tatame ${t} <small>${doTat.length} lutas · previsão de término ${hhmm(fimTat)}${ritmo}</small></h2>
      ${itens ? `<ol class="fila">${itens}</ol>` : '<p class="muted">Nenhuma luta com esse nome neste tatame.</p>'}</section>`;
  });
  const abertura = ABERTURA.map(([a, b], i) => {
    if (busca && ![a, b].some(n => normalizarNome(n).includes(busca))) return '';
    mostradas++;
    return `<li class="item casada${fase === 'evento' && lutas.some(l => l.vencedor && l.metodo !== 'bye') ? ' feita' : ''}"><time>${hhmm(NOVE_H + i * (MIN_ABERTURA + INTERVALO))}</time><div class="corpo">
      <div class="et">Luta casada ${i + 1} · apresentação · Brutinhos</div>
      <div class="nomes"><span class="lado"><b>${esc(a)}</b></span><span class="x">VS</span><span class="lado"><b>${esc(b)}</b></span></div></div></li>`;
  }).join('');
  $('#abertura').innerHTML = abertura ? `<h2>Abertura <small>lutas casadas de apresentação · Gi / No-Gi</small></h2><ol class="fila">${abertura}</ol>` : '';
  $('#tats').innerHTML = blocos.join('');
  const fim = Math.max(...Object.values(horarios).map(h => h.fim));
  $('#placar').innerHTML = `<div><b>${hhmm(NOVE_H)}</b>abertura</div><div><b>${hhmm(INICIO_OFICIAL)}</b>início das lutas do campeonato</div><div><b>${hhmm(fim)}</b>previsão de término</div><div><b>${lutas.length}</b>lutas</div><div><b>2</b>tatames</div>`;
  $('#nada').classList.toggle('oculto', !busca || mostradas > 0);
}

$('#filtro').onclick = e => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  filtro = b.dataset.f;
  $$('#filtro button').forEach(x => x.setAttribute('aria-pressed', x === b));
  desenhar();
};
$('#busca').oninput = () => lutas.length && desenhar();

carregar();
aoVivo(carregar); // atualiza na hora de cada resultado registrado (e a cada minuto por garantia)
