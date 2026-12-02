// Ordem do dia e distribuição das categorias entre os tatames.
import { parseChave } from './categorias.js';
import { DIVISOES_IDADE, DIVISOES_CHAVE } from './tabelas.js';

// ordena por idade mínima (pares kids e divisões antigas convivem)
const todas = [...DIVISOES_CHAVE, ...DIVISOES_IDADE.filter(d => d.min <= 15)].sort((a, b) => a.min - b.min || b.max - a.max);
const idxDiv = Object.fromEntries(todas.map((d, i) => [d.id, i]));

// Ordem do dia (pedido do Luciano em 02/12): dos menores para os maiores.
// Divisão de idade crescente (kids → juvenil → adulto → master); na mesma idade, Gi antes de No-Gi;
// absolutos no fim do dia (depois de todos os pesos).
export function ordemCategoria(chave) {
  const c = parseChave(chave);
  return (c.tipo === 'absoluto' ? 1 : 0) * 100000
    + (idxDiv[c.divisaoId] ?? 99) * 100
    + (c.modalidade === 'gi' ? 0 : 1) * 10
    + (c.sexo === 'F' ? 0 : 1);
}

// Guloso: na ordem do dia, cada categoria vai para o tatame com menos tempo acumulado.
export function distribuirTatames(cats, nTatames = 2) {
  const tempo = Array(nTatames).fill(0);
  const res = {};
  const ordenadas = [...cats].sort((a, b) => ordemCategoria(a.chave) - ordemCategoria(b.chave));
  for (const c of ordenadas) {
    const t = tempo.indexOf(Math.min(...tempo));
    res[c.chave] = t + 1;
    tempo[t] += c.numLutas * c.minutos;
  }
  return res;
}

// Fila de um tatame: categorias na ordem dada; dentro, rodada a rodada. Lutas "bye" não entram.
// Se a próxima luta repetir atleta da luta anterior, puxa a primeira luta seguinte sem repetição.
export function filaTatame(lutasPorCat, ordemCats) {
  const pend = [];
  for (const cat of ordemCats)
    for (const l of [...(lutasPorCat[cat] ?? [])].sort((a, b) => a.rodada - b.rodada || (a.posicao ?? 0) - (b.posicao ?? 0)))
      if (l.metodo !== 'bye') pend.push({ ...l, chaveCat: cat });
  const fila = [];
  const atletas = l => [l.a1, l.a2].filter(Boolean);
  while (pend.length) {
    const ant = fila.at(-1);
    // Conflito = repete atleta da luta anterior, ou é rodada seguinte da mesma categoria (o vencedor acabou de lutar).
    const conflita = l => ant && (atletas(l).some(a => atletas(ant).includes(a)) || (l.chaveCat === ant.chaveCat && l.rodada > ant.rodada));
    const j = conflita(pend[0]) ? pend.findIndex(l => !conflita(l)) : 0;
    const i = j > 0 ? j : 0;
    const [l] = pend.splice(i, 1);
    fila.push(l);
  }
  return fila.map((l, i) => ({ ref: l.ref, chaveCat: l.chaveCat, ordem: i + 1 }));
}

// Cronograma do dia nos tatames, com horário estimado.
// - categorias em ordemCategoria; cada categoria fica num tatame só;
// - cada luta ocupa (tempo de luta + intervalo) minutos; o intervalo é a premiação/troca;
// - descanso: o atleta só volta a lutar depois de pelo menos uma outra luta (tempo de uma luta + intervalo),
//   inclusive entre Gi e No-Gi e entre tatames. Para lutas com atleta "a definir" (vencedor/perdedor),
//   vale para todos os atletas que podem chegar nela;
// - sem `filas`: escolhe a ordem (guloso no tempo). Com `filas` ({1:[chaves], 2:[...]}, chave = "categoria#ref"):
//   mantém a ordem dada e só calcula os horários (mesma conta, então os horários batem).
// lutas: { categoria, ref, rodada, posicao, a1, a2, metodo, prox_venc_ref, prox_perd_ref }.
export function cronograma(lutas, { minutos, pessoa = id => id, intervalo = 3, inicio = 9 * 60, nTatames = 2, filas = null } = {}) {
  const key = l => `${l.categoria}#${l.ref}`;
  const ls = lutas.filter(l => l.metodo !== 'bye');
  const porKey = new Map(ls.map(l => [key(l), l]));
  const alimenta = new Map(ls.map(l => [key(l), []]));
  for (const l of lutas) for (const r of [l.prox_venc_ref, l.prox_perd_ref])
    if (r && porKey.has(key(l))) alimenta.get(`${l.categoria}#${r}`)?.push(key(l));
  const poss = new Map();
  const possiveis = k => {
    if (poss.has(k)) return poss.get(k);
    const l = porKey.get(k), s = new Set([l.a1, l.a2].filter(Boolean).map(pessoa));
    for (const f of alimenta.get(k)) for (const p of possiveis(f)) s.add(p);
    poss.set(k, s); return s;
  };
  const slot = l => minutos(l.categoria) + intervalo;
  const cmp = (a, b) => ordemCategoria(a.categoria) - ordemCategoria(b.categoria) || a.categoria.localeCompare(b.categoria)
    || a.rodada - b.rodada || (a.posicao ?? 0) - (b.posicao ?? 0) || a.ref.localeCompare(b.ref);
  const pend = [...ls].sort(cmp);
  const fila = filas && Array.from({ length: nTatames }, (_, t) => (filas[t + 1] ?? []).filter(k => porKey.has(k)));
  const T = Array(nTatames).fill(inicio), n = Array(nTatames).fill(0);
  const tatCat = {}, fim = {}, fimP = {}, res = {};
  const pronta = l => alimenta.get(key(l)).every(f => fim[f] != null);
  const cedo = (l, t) => {
    let s = T[t];
    for (const p of possiveis(key(l))) if (fimP[p] != null) s = Math.max(s, fimP[p] + slot(l));
    return s;
  };
  const candidatas = t => {
    if (fila) return fila[t].length ? [porKey.get(fila[t][0])] : [];
    const novas = [...new Set(pend.filter(l => !(l.categoria in tatCat)).map(l => l.categoria))].slice(0, 3);
    return pend.filter(l => pronta(l) && (tatCat[l.categoria] === t || novas.includes(l.categoria)));
  };
  while (fila ? fila.some(f => f.length) : pend.length) {
    let t = -1, cand = [];
    for (let i = 0; i < nTatames; i++) { const c = candidatas(i); if (c.length && (t < 0 || T[i] < T[t])) { t = i; cand = c; } }
    if (t < 0) break; // não deveria acontecer
    let l = cand.find(x => cedo(x, t) <= T[t]);
    if (!l) l = cand.reduce((m, x) => (cedo(x, t) < cedo(m, t) ? x : m));
    const s = cedo(l, t), k = key(l);
    if (fila) fila[t].shift(); else pend.splice(pend.indexOf(l), 1);
    tatCat[l.categoria] ??= t;
    fim[k] = s + slot(l); T[t] = fim[k];
    for (const p of possiveis(k)) fimP[p] = Math.max(fimP[p] ?? 0, fim[k]);
    res[k] = { categoria: l.categoria, ref: l.ref, tatame: t + 1, ordem: ++n[t], inicio: s, fim: s + slot(l) - intervalo };
  }
  return { lutas: res, tatameCat: Object.fromEntries(Object.entries(tatCat).map(([c, t]) => [c, t + 1])) };
}

export const hhmm = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
