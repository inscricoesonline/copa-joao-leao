// Sorteio de prêmios dos patrocinadores entre os atletas que compareceram (lutaram; quem perdeu por W.O. não conta).
// Público: vê os prêmios, a roleta e os ganhadores ao vivo. Organização (admin logado): cadastra prêmio/patrocinador,
// sorteia (crypto.getRandomValues), refaz quando o ganhador não está presente. Ninguém ganha duas vezes.
import { supa, $, esc } from './supa.js?v=3';
import { normalizarNome } from '../../supabase/functions/_shared/categorias.js';

const DURACAO = 7000, ALTURA = 70;
const LS = 'copa-sorteio-ausentes';
let ausentes = new Set(); try { ausentes = new Set(JSON.parse(localStorage.getItem(LS) || '[]')); } catch {}
const salvarAusentes = () => { try { localStorage.setItem(LS, JSON.stringify([...ausentes])); } catch {} };

let premios = [], pessoas = [], admin = false, primeira = true;
const ultimo = {};           // posicao → inscricao_id já conhecido
const segurando = new Set(); // posições em animação (o nome só aparece na lista quando a roleta para)
let fila = Promise.resolve();
let exibindo = null; // timer: o palco mostra o ganhador por alguns segundos antes de virar para o próximo prêmio

// ---------- dados ----------
async function carregarPessoas() {
  const [r1, r2] = await Promise.all([
    supa.from('v_publico_lutas').select('categoria, a1, a2, vencedor, metodo').limit(5000),
    supa.from('v_publico_inscritos').select('inscricao_id, nome, academia, categoria').limit(5000),
  ]);
  if (r1.error || r2.error) return;
  const P = Object.fromEntries(r2.data.map(i => [i.inscricao_id, i]));
  const veio = new Set();
  for (const l of r1.data) {
    if (!l.vencedor || l.metodo === 'bye') continue;
    for (const a of [l.a1, l.a2]) if (a && !(l.metodo === 'wo' && a !== l.vencedor)) veio.add(a);
  }
  const comLuta = new Set(r1.data.map(l => l.categoria));
  const porCat = {}; for (const i of r2.data) (porCat[i.categoria] ??= []).push(i);
  const mapa = new Map();
  const add = (i, direto) => { const k = normalizarNome(i.nome); if (!mapa.has(k) || (mapa.get(k).direto && !direto)) mapa.set(k, { id: i.inscricao_id, nome: i.nome, academia: i.academia, k, direto }); };
  for (const id of veio) if (P[id]) add(P[id], false);
  for (const [cat, is] of Object.entries(porCat)) if (is.length === 1 && !comLuta.has(cat)) add(is[0], true);
  pessoas = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  // campeões diretos não lutaram: começam desmarcados (a organização marca quem estava lá)
  for (const p of pessoas) if (p.direto && !ausentes.has('ok:' + p.k)) ausentes.add(p.k);
}

async function carregar() {
  const { data, error } = await supa.from('sorteio').select('*').order('posicao');
  if (error) return;
  premios = data;
  const novos = [];
  for (const r of premios) {
    if (!primeira && r.inscricao_id && ultimo[r.posicao] !== r.inscricao_id) novos.push(r);
    ultimo[r.posicao] = r.inscricao_id;
  }
  primeira = false;
  desenhar();
  for (const r of novos) if (!segurando.has(r.posicao)) { segurando.add(r.posicao); fila = fila.then(() => animar(r)); }
}

// ---------- tela ----------
const ordinal = n => `${n}º prêmio`;
const proximo = () => premios.find(r => !r.inscricao_id && r.premio.trim());
const elegiveis = () => {
  const ja = new Set(premios.filter(r => r.nome).map(r => normalizarNome(r.nome)));
  return pessoas.filter(p => !ausentes.has(p.k) && !ja.has(p.k));
};

// o que está sendo digitado e ainda não voltou do banco: 'pos|campo' -> texto
const rascunho = {};
const valorCampo = (r, c) => rascunho[r.posicao + '|' + c] ?? r[c];

function desenhar() {
  const prox = proximo();
  // guarda o campo em edição (foco e cursor) para não cortar a digitação ao redesenhar
  const f = document.activeElement, emEdicao = f?.matches?.('#premios input[data-c]')
    ? { p: f.closest('.pr').dataset.p, c: f.dataset.c, i: f.selectionStart, j: f.selectionEnd } : null;
  if (!(admin && editando())) $('#premios').innerHTML = premios.map(r => {
    const mostra = r.inscricao_id && !segurando.has(r.posicao);
    const vazio = !r.premio.trim();
    if (vazio && !admin) return '';
    return `<li class="pr${mostra ? ' feito' : ''}${prox && prox.posicao === r.posicao ? ' atual' : ''}" data-p="${r.posicao}">
      <span class="num">${r.posicao}º</span>
      ${urlOk(r.foto_url) ? `<img class="mini" src="${esc(r.foto_url)}" alt="" loading="lazy">` : '<span class="mini vazia">🎁</span>'}
      <div class="info"><b>${esc(r.premio) || '<i class="muted">prêmio a cadastrar</i>'}</b>${r.patrocinador || urlOk(r.logo_url) ? `<span class="pat">Oferecido por ${urlOk(r.logo_url) ? `<img class="logo" src="${esc(r.logo_url)}" alt="" loading="lazy">` : ''}<b style="display:inline">${esc(r.patrocinador)}</b></span>` : ''}
        <div class="quem${mostra ? '' : ' vazio'}">${mostra ? `${esc(r.nome)}<small>${esc(r.academia ?? '')}</small>` : (segurando.has(r.posicao) ? 'sorteando…' : 'aguardando sorteio')}</div>
        ${admin ? `<div class="adm"><input data-c="premio" value="${esc(valorCampo(r, 'premio'))}" placeholder="Prêmio (ex.: Kimono)" autocomplete="off"><input data-c="patrocinador" value="${esc(valorCampo(r, 'patrocinador'))}" placeholder="Patrocinador" autocomplete="off">
          <div class="bts imgs"><label class="arq">📷 ${r.foto_url ? 'Trocar foto do brinde' : 'Foto do brinde'}<input type="file" accept="image/*" data-img="foto_url"></label>${r.foto_url ? '<button type="button" data-a="tirar" data-img="foto_url">✕ tirar foto</button>' : ''}<label class="arq">🏷️ ${r.logo_url ? 'Trocar logo' : 'Logo do patrocinador'}<input type="file" accept="image/*" data-img="logo_url"></label>${r.logo_url ? '<button type="button" data-a="tirar" data-img="logo_url">✕ tirar logo</button>' : ''}</div>
          <div class="bts"><button type="button" data-a="salvar" class="salvar">💾 Salvar este prêmio</button>${r.inscricao_id ? `<button type="button" data-a="refazer">🔁 Ganhador ausente: sortear de novo</button><button type="button" data-a="limpar">Limpar</button>` : ''}</div><span class="salvo" data-s="${r.posicao}"></span></div>` : ''}
      </div></li>`;
  }).join('') || '<li class="muted">Os prêmios aparecem aqui assim que a organização cadastrar.</li>';
  if (emEdicao) {
    const inp = $(`#premios .pr[data-p="${emEdicao.p}"] input[data-c="${emEdicao.c}"]`);
    if (inp) { inp.focus({ preventScroll: true }); try { inp.setSelectionRange(emEdicao.i, emEdicao.j); } catch {} }
  }

  if (!$('#roleta').classList.contains('girando') && !exibindo) palcoParado(prox);
  const feitos = premios.filter(r => r.inscricao_id).length, total = premios.filter(r => r.premio.trim()).length;
  $('#contagem').textContent = `${feitos} de ${total} prêmios sorteados · ${elegiveis().length} atletas concorrendo`;
  $('#sortear').classList.toggle('oculto', !admin);
  $('#sortear').disabled = !prox || !elegiveis().length || $('#roleta').classList.contains('girando');
  if (exibindo && admin) $('#sortear').disabled = !prox || !elegiveis().length;
  if (admin) desenharParticipantes();
}

// imagens: só links https (vêm do Storage do próprio projeto)
const urlOk = u => (typeof u === 'string' && u.startsWith('https://')) ? u : '';
function premioNoPalco(r) {
  $('#pNome').textContent = r ? r.premio : '';
  const foto = urlOk(r?.foto_url), logo = urlOk(r?.logo_url);
  $('#pFoto').innerHTML = foto ? `<img src="${esc(foto)}" alt="${esc(r.premio)}">` : '';
  $('#pPatro').innerHTML = r?.patrocinador || logo
    ? `<span>Oferecido por</span>${logo ? `<img class="logo" src="${esc(logo)}" alt="${esc(r.patrocinador)}">` : ''}${r.patrocinador ? `<b>${esc(r.patrocinador)}</b>` : ''}` : '';
}
function palcoParado(prox) {
  if (prox) {
    $('#qual').textContent = `Próximo: ${ordinal(prox.posicao)}`;
    premioNoPalco(prox);
    $('#fita').innerHTML = '<div style="color:var(--dourado);justify-content:center;text-align:center">BOA SORTE!</div>';
  } else if (premios.some(r => r.inscricao_id)) {
    $('#qual').textContent = 'Sorteio encerrado'; premioNoPalco(null); $('#pNome').textContent = 'Parabéns aos ganhadores!'; $('#pPatro').textContent = 'Obrigado aos patrocinadores';
    $('#fita').innerHTML = '<div style="color:var(--dourado);justify-content:center;text-align:center">🎉 OBRIGADO! 🎉</div>';
  } else {
    $('#qual').textContent = 'Em breve'; premioNoPalco(null); $('#pNome').textContent = 'Sorteio de prêmios dos patrocinadores';
    $('#fita').innerHTML = '<div style="justify-content:center;text-align:center">?</div>';
  }
  $('#fita').style.transition = 'none'; $('#fita').style.transform = `translateY(-${ALTURA / 2}px)`;
}

// ---------- roleta ----------
function embaralhar(a) { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = sortearIndice(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; }
function sortearIndice(n) { const x = new Uint32Array(1); const lim = Math.floor(0x100000000 / n) * n; do crypto.getRandomValues(x); while (x[0] >= lim); return x[0] % n; }

function animar(r) {
  return new Promise(fim => {
    clearTimeout(exibindo); exibindo = null;
    $('#roleta').classList.add('girando'); $('#sortear').disabled = true;
    $('#qual').textContent = `Sorteando o ${ordinal(r.posicao)}`;
    premioNoPalco(r);
    $('#ganhador').innerHTML = '';
    const base = pessoas.length ? pessoas : [{ nome: r.nome, academia: r.academia }];
    let tiras = [];
    while (tiras.length < 46) tiras = tiras.concat(embaralhar(base));
    tiras = tiras.slice(0, 46);
    tiras.push({ nome: r.nome, academia: r.academia });
    tiras.push(...embaralhar(base).slice(0, 2)); // nomes "depois" do ganhador, para a fita não acabar
    const alvo = 46;
    const fita = $('#fita');
    fita.innerHTML = tiras.map(p => `<div>${esc(p.nome)}<small>${esc(p.academia ?? '')}</small></div>`).join('');
    fita.style.transition = 'none'; fita.style.transform = `translateY(-${ALTURA / 2}px)`;
    void fita.offsetHeight;
    fita.style.transition = `transform ${DURACAO}ms cubic-bezier(.08,.62,.12,1)`;
    fita.style.transform = `translateY(-${alvo * ALTURA + ALTURA / 2}px)`;
    setTimeout(() => {
      $('#roleta').classList.remove('girando');
      fita.children[alvo].style.color = 'var(--dourado)';
      $('#ganhador').innerHTML = `<div class="tag">🎉 Ganhador(a) do ${ordinal(r.posicao)}</div><div class="nome">${esc(r.nome)}</div><div class="acad">${esc(r.academia ?? '')}</div>`;
      confete();
      segurando.delete(r.posicao);
      exibindo = setTimeout(() => { exibindo = null; if (!$('#roleta').classList.contains('girando')) { $('#ganhador').innerHTML = ''; palcoParado(proximo()); desenhar(); } }, 12000);
      desenhar();
      const li = document.querySelector(`.pr[data-p="${r.posicao}"]`); if (li) { li.classList.add('novo'); li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      fim();
    }, DURACAO + 150);
  });
}

function confete() {
  const cv = $('#confete'), ctx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const cores = ['#f2b51d', '#d7141a', '#ffffff', '#2fbf5b', '#ffd86b'];
  const ps = Array.from({ length: 180 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .5, vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 4, r: 4 + Math.random() * 6, c: cores[Math.floor(Math.random() * cores.length)], a: Math.random() * Math.PI }));
  const t0 = performance.now();
  (function passo(t) {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += .05; p.a += .1; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); }
    if (t - t0 < 4000) requestAnimationFrame(passo); else ctx.clearRect(0, 0, cv.width, cv.height);
  })(t0);
}

// ---------- organização ----------
async function sortear(pos) {
  const r = premios.find(x => x.posicao === pos); const cand = elegiveis();
  if (!r || !cand.length) return;
  const g = cand[sortearIndice(cand.length)];
  segurando.add(pos); ultimo[pos] = g.id; // marca antes de gravar: o aviso ao vivo não dispara uma segunda animação aqui
  const { error } = await supa.from('sorteio').update({ inscricao_id: g.id, nome: g.nome, academia: g.academia, sorteado_em: new Date().toISOString() }).eq('posicao', pos);
  if (error) { segurando.delete(pos); return alert('Não foi possível gravar o sorteio: ' + error.message); }
  ultimo[pos] = g.id;
  r.inscricao_id = g.id; r.nome = g.nome; r.academia = g.academia;
  fila = fila.then(() => animar(r));
}

$('#sortear').onclick = () => { const p = proximo(); if (p) sortear(p.posicao); };

// cadastro: nada é salvo nem redesenhado enquanto digita; só ao tocar em "Salvar este prêmio" (ou Enter)
const editando = () => Object.keys(rascunho).length > 0 || !!document.activeElement?.matches?.('#premios input[data-c]');
async function salvarItem(pos) {
  const li = $(`#premios .pr[data-p="${pos}"]`); if (!li) return;
  const dados = {}; for (const i of li.querySelectorAll('input[data-c]')) dados[i.dataset.c] = i.value.trim();
  const aviso = li.querySelector('.salvo'), bt = li.querySelector('[data-a="salvar"]');
  aviso.textContent = 'salvando…'; bt.disabled = true;
  const { error } = await supa.from('sorteio').update(dados).eq('posicao', pos);
  bt.disabled = false;
  if (error) { aviso.textContent = '⚠ não salvou, tente de novo'; return; }
  delete rascunho[pos + '|premio']; delete rascunho[pos + '|patrocinador'];
  document.activeElement?.blur?.();
  await carregar();   // atualiza a tela uma vez, já com o item salvo
  const novo = $(`#premios .pr[data-p="${pos}"] .salvo`); if (novo) novo.textContent = 'salvo ✓';
}
$('#premios').addEventListener('input', e => {
  const i = e.target.closest('input[data-c]'); if (!i || !admin) return;
  const li = i.closest('.pr'), pos = +li.dataset.p;
  rascunho[pos + '|' + i.dataset.c] = i.value;
  li.querySelector('.salvo').textContent = 'não salvo ainda — toque em Salvar';
});
$('#premios').addEventListener('keydown', e => {
  const i = e.target.closest('input[data-c]'); if (!i || !admin || e.key !== 'Enter') return;
  e.preventDefault(); salvarItem(+i.closest('.pr').dataset.p);
});
const BUCKET = 'sorteio';
const caminhoDe = url => { const m = String(url || '').match(/\/object\/public\/sorteio\/(.+)$/); return m ? decodeURIComponent(m[1]) : null; };
const apagarArquivo = url => { const c = caminhoDe(url); if (c) supa.storage.from(BUCKET).remove([c]).catch(() => {}); };
async function reduzir(arquivo, lado) {
  const img = await createImageBitmap(arquivo);
  const f = Math.min(1, lado / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * f); cv.height = Math.round(img.height * f);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/webp', 0.86));
  if (blob && blob.type === 'image/webp') return blob;
  return await new Promise(ok => cv.toBlob(ok, 'image/png'));   // aparelhos sem webp
}
$('#premios').addEventListener('change', async e => {
  const inp = e.target.closest('input[type=file][data-img]'); if (!inp || !admin || !inp.files[0]) return;
  const li = inp.closest('.pr'), pos = +li.dataset.p, campo = inp.dataset.img, r = premios.find(x => x.posicao === pos);
  const aviso = li.querySelector('.salvo'); aviso.textContent = 'enviando imagem…';
  try {
    const blob = await reduzir(inp.files[0], campo === 'foto_url' ? 1000 : 600);
    const ext = blob.type === 'image/webp' ? 'webp' : 'png';
    const caminho = `premio-${pos}-${campo === 'foto_url' ? 'foto' : 'logo'}-${Date.now()}.${ext}`;
    const up = await supa.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type, upsert: false, cacheControl: '31536000' });
    if (up.error) throw up.error;
    const url = supa.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
    const { error } = await supa.from('sorteio').update({ [campo]: url }).eq('posicao', pos);
    if (error) { supa.storage.from(BUCKET).remove([caminho]).catch(() => {}); throw error; }
    apagarArquivo(r?.[campo]);
    await carregar();
    const novo = $(`#premios .pr[data-p="${pos}"] .salvo`); if (novo) novo.textContent = 'imagem salva ✓';
  } catch (err) {
    aviso.textContent = '⚠ não foi possível enviar a imagem' + (err?.message ? ` (${err.message})` : '');
  }
});
addEventListener('beforeunload', e => { if (admin && Object.keys(rascunho).length) e.preventDefault(); });
$('#premios').addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]'); if (!b || !admin) return;
  const pos = +b.closest('.pr').dataset.p, r = premios.find(x => x.posicao === pos);
  if (b.dataset.a === 'salvar') return salvarItem(pos);
  if (b.dataset.a === 'tirar') {
    if (!confirm(b.dataset.img === 'foto_url' ? 'Tirar a foto do brinde?' : 'Tirar a logo do patrocinador?')) return;
    const antiga = r[b.dataset.img];
    const { error } = await supa.from('sorteio').update({ [b.dataset.img]: null }).eq('posicao', pos);
    if (error) return alert('Não foi possível tirar: ' + error.message);
    apagarArquivo(antiga); return carregar();
  }
  if (b.dataset.a === 'refazer') {
    if (!confirm(`${r.nome} não está presente? Ele(a) sai do sorteio e o ${ordinal(pos)} será sorteado de novo.`)) return;
    ausentes.add(normalizarNome(r.nome)); salvarAusentes();
    await supa.from('sorteio').update({ inscricao_id: null, nome: null, academia: null, sorteado_em: null }).eq('posicao', pos);
    r.inscricao_id = null; r.nome = null; ultimo[pos] = null;
    sortear(pos);
  } else if (b.dataset.a === 'limpar') {
    if (!confirm(`Limpar o ganhador do ${ordinal(pos)}?`)) return;
    await supa.from('sorteio').update({ inscricao_id: null, nome: null, academia: null, sorteado_em: null }).eq('posicao', pos);
    await carregar();
  }
});

function desenharParticipantes() {
  const n = pessoas.filter(p => !ausentes.has(p.k)).length;
  $('#nPart').textContent = `${n} de ${pessoas.length} atletas marcados como presentes`;
  const rolagem = $('#part').scrollTop;
  $('#part').innerHTML = pessoas.map(p => `<label><input type="checkbox" data-k="${esc(p.k)}" ${ausentes.has(p.k) ? '' : 'checked'}> ${esc(p.nome)} <small>${p.direto ? '(campeão direto, não lutou)' : esc(p.academia ?? '')}</small></label>`).join('');
  $('#part').scrollTop = rolagem;
}
$('#part').addEventListener('change', e => {
  const c = e.target.closest('input[data-k]'); if (!c) return;
  const k = c.dataset.k, p = pessoas.find(x => x.k === k);
  if (c.checked) { ausentes.delete(k); if (p?.direto) ausentes.add('ok:' + k); } else { ausentes.add(k); ausentes.delete('ok:' + k); }
  salvarAusentes(); desenhar();
});
$('#todos').onclick = () => { for (const p of pessoas) { ausentes.delete(p.k); if (p.direto) ausentes.add('ok:' + p.k); } salvarAusentes(); desenhar(); };

async function verAdmin() {
  const { data: { session } } = await supa.auth.getSession();
  admin = false;
  if (session) {
    const { data } = await supa.from('perfis').select('papel').eq('user_id', session.user.id).maybeSingle();
    admin = data?.papel === 'admin';
  }
  $('#login').classList.toggle('oculto', admin); $('#admBox').classList.toggle('oculto', !admin);
  $('#orgTit').textContent = admin ? 'Organização (conectado) · participantes' : 'Organização';
  desenhar();
}
$('#login').addEventListener('submit', async ev => {
  ev.preventDefault(); $('#lErro').textContent = '';
  const { error } = await supa.auth.signInWithPassword({ email: $('#lEmail').value, password: $('#lSenha').value });
  if (error) return ($('#lErro').textContent = 'E-mail ou senha incorretos.');
  await verAdmin();
  if (!admin) $('#lErro').textContent = 'Este acesso não é da organização.';
});
$('#sair').onclick = async () => { await supa.auth.signOut(); verAdmin(); };

// ---------- ao vivo ----------
let marcado = null;
// quem só assiste recebe o aviso do banco na hora do sorteio; quem está cadastrando não é interrompido
const atualizar = () => { if (marcado || (admin && editando())) return; marcado = setTimeout(() => { marcado = null; if (!(admin && editando())) carregar().catch(() => {}); }, 1200); };
supa.channel('placar').on('broadcast', { event: 'sorteio' }, atualizar).subscribe();
// reserva só para quem assiste (caso o aviso ao vivo falhe); para a organização não há atualização automática
setInterval(() => { if (!admin && !document.hidden) carregar().catch(() => {}); }, 60000);

await carregarPessoas();
await carregar();
await verAdmin();
