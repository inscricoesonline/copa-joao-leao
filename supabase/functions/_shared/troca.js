// Troca de categoria pelo próprio atleta (regras do Luciano, 10/12/2026).
// Quem ficou sozinho na categoria pode, até o prazo da direção, ir para outra categoria que já tenha atleta:
// - sempre mesmo sexo, modalidade e tipo (peso/absoluto); faixa dentro do que a idade permite;
// - SUBIR (peso maior, faixa maior, master → divisão mais nova) é automático, até 1 peso e 1 faixa acima;
// - DESCER (peso/faixa menor, divisão mais velha), pular mais de 1 peso/faixa, ou atleta de até 15 anos
//   vira pedido para a comissão aprovar;
// - menores de 18 nunca mudam de divisão de idade.
import { parseChave, rotuloCategoria, pesosDisponiveis, faixasPermitidas, divisaoIdade, idade } from './categorias.js';
import { DIVISOES_IDADE, NOME_FAIXA, IDADE_MIN_PRETA, ehParKids } from './tabelas.js';

const ESCALA_KIDS = ['branca', 'colorida'];
const ESCALA = ['branca', 'azul', 'roxa', 'marrom', 'preta'];
const ADULTAS = DIVISOES_IDADE.filter(d => d.min >= 18).map(d => d.id); // adulto, master-1 … master-7 (mais nova → mais velha)
const nomeDiv = id => DIVISOES_IDADE.find(d => d.id === id)?.nome ?? id;
const COLORIDAS = ['cinza', 'amarela', 'laranja', 'verde'];

function rankFaixa(f, kids) {
  const e = kids ? ESCALA_KIDS : ESCALA;
  return e.indexOf(f);
}

// A faixa da categoria de destino está dentro do que a idade do atleta permite?
function faixaPermitida(atleta, faixaDestino) {
  const pode = faixasPermitidas(divisaoIdade(atleta.nascimento));
  if (faixaDestino === 'colorida') return pode.some(f => COLORIDAS.includes(f));
  if (!pode.includes(faixaDestino)) return false;
  return !(faixaDestino === 'preta' && idade(atleta.nascimento) < IDADE_MIN_PRETA);
}

/**
 * Compara a categoria atual (de) com a de destino (para) para um atleta {nascimento, sexo}.
 * Devolve null se a troca não é permitida; senão { modo: 'automatica'|'aprovacao', alertas: [...], motivos: [...] }.
 * `alertas`: o que muda para o atleta (sempre mostrado). `motivos`: por que precisa de aprovação.
 */
export function classificarTroca(atleta, de, para) {
  if (!de || !para || de === para) return null;
  const a = parseChave(de), b = parseChave(para);
  if (a.modalidade !== b.modalidade || a.tipo !== b.tipo || a.sexo !== b.sexo || b.sexo !== atleta.sexo) return null;
  const anos = idade(atleta.nascimento);
  const alertas = [], motivos = [];

  // divisão de idade
  let idadeSobe = false;
  if (a.divisaoId !== b.divisaoId) {
    if (anos < 18) return null;                       // menores de 18 não mudam de divisão
    const ia = ADULTAS.indexOf(a.divisaoId), ib = ADULTAS.indexOf(b.divisaoId);
    if (ia < 0 || ib < 0) return null;
    if (ib < ia) { idadeSobe = true; alertas.push(`Divisão de idade mais nova: ${nomeDiv(a.divisaoId)} → ${nomeDiv(b.divisaoId)}. Você vai lutar com atletas mais novos.`); }
    else { alertas.push(`Divisão de idade mais velha: ${nomeDiv(a.divisaoId)} → ${nomeDiv(b.divisaoId)}.`); motivos.push('vai para uma divisão de idade mais velha que a sua'); }
  }

  // faixa
  const kids = ehParKids(b.divisaoId);
  if (!faixaPermitida(atleta, b.faixa)) return null;
  const fa = rankFaixa(a.faixa, ehParKids(a.divisaoId)), fb = rankFaixa(b.faixa, kids);
  if (fa < 0 || fb < 0) return null;
  const passosFaixa = fb - fa;
  if (passosFaixa > 0) {
    alertas.push(`Faixa acima da sua: ${NOME_FAIXA[a.faixa]} → ${NOME_FAIXA[b.faixa]}. Você vai enfrentar atletas mais graduados.`);
    if (passosFaixa > 1) motivos.push('sobe mais de uma faixa');
  } else if (passosFaixa < 0) {
    alertas.push(`Faixa abaixo da sua: ${NOME_FAIXA[a.faixa]} → ${NOME_FAIXA[b.faixa]}.`);
    motivos.push('vai lutar com faixa abaixo da sua');
  }

  // peso (só na categoria de peso)
  if (a.tipo === 'peso') {
    const ta = pesosDisponiveis(a.modalidade, a.sexo, a.divisaoId), tb = pesosDisponiveis(b.modalidade, b.sexo, b.divisaoId);
    const pa = ta.findIndex(p => p.id === a.pesoId), pb = tb.findIndex(p => p.id === b.pesoId);
    if (pa < 0 || pb < 0) return null;
    const passosPeso = pb - pa;
    if (passosPeso > 0) {
      alertas.push(`Peso acima do seu: ${ta[pa].nome} → ${tb[pb].nome}. Você vai enfrentar atletas mais pesados.`);
      if (passosPeso > 1) motivos.push('sobe mais de uma categoria de peso');
    } else if (passosPeso < 0) {
      alertas.push(`Peso abaixo do seu: ${ta[pa].nome} → ${tb[pb].nome}. Na pesagem, você precisa estar dentro do limite da nova categoria.`);
      motivos.push('vai lutar numa categoria de peso abaixo da sua');
    }
  }

  if (anos <= 15) motivos.unshift('atletas de até 15 anos sempre passam pela comissão');
  if (!alertas.length && !idadeSobe) return null;
  return { modo: motivos.length ? 'aprovacao' : 'automatica', alertas, motivos };
}

/**
 * Opções de troca de uma inscrição.
 * `contagem`: { [categoria]: nº de inscrições confirmadas }. Só oferece se o atleta está sozinho na categoria dele
 * e o destino já tem pelo menos 1 atleta (para gerar luta).
 */
export function opcoesDeTroca(atleta, categoriaAtual, contagem) {
  if ((contagem[categoriaAtual] ?? 0) > 1) return [];
  const ops = [];
  for (const [cat, n] of Object.entries(contagem)) {
    if (cat === categoriaAtual || n < 1) continue;
    const c = classificarTroca(atleta, categoriaAtual, cat);
    if (c) ops.push({ categoria: cat, rotulo: rotuloCategoria(cat), atletas: n, ...c });
  }
  // automáticas primeiro; dentro de cada grupo, a mais próxima (menos alertas) primeiro
  return ops.sort((x, y) => (x.modo === y.modo ? 0 : x.modo === 'automatica' ? -1 : 1) || x.alertas.length - y.alertas.length || x.rotulo.localeCompare(y.rotulo));
}

// Janela de troca: prazo definido e ainda não passou, e as chaves ainda não foram publicadas.
export const trocaAberta = (fase, prazoISO, agora = new Date()) =>
  ['inscricoes', 'revisao'].includes(fase) && !!prazoISO && agora <= new Date(prazoISO);
