import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
// MODO TREINO: com ?treino=1 no endereço, a página lê e grava no schema "treino" (cópia da chave, só para treinar).
export const TREINO = new URLSearchParams(location.search).has('treino');
export const supa = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, TREINO ? { db: { schema: 'treino' } } : {});
if (TREINO) {
  const faixa = () => {
    if (document.getElementById('faixaTreino')) return;
    const d = document.createElement('div');
    d.id = 'faixaTreino';
    d.setAttribute('role', 'status');
    d.style.cssText = 'position:sticky;top:0;z-index:50;background:repeating-linear-gradient(45deg,#f2b51d,#f2b51d 14px,#e0a50f 14px,#e0a50f 28px);color:#111;font:700 .9rem/1.3 Inter,system-ui,sans-serif;text-align:center;padding:8px 12px';
    d.innerHTML = '🧪 MODO TREINO · resultados de teste, não valem para o campeonato · <a href="' + location.pathname.split('/').pop() + '" style="color:#111">sair do treino</a>';
    document.body.prepend(d);
    // links internos continuam no treino
    for (const a of document.querySelectorAll('a[href$=".html"]')) if (!a.closest('#faixaTreino')) a.href = a.getAttribute('href') + '?treino=1';
    document.title = 'TREINO · ' + document.title;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', faixa); else faixa();
}
// AO VIVO: o banco avisa (canal público "placar") toda vez que um resultado é registrado/desfeito ou a ordem muda.
// fn é chamada logo em seguida, ao voltar para a aba e, por garantia, a cada `reserva` ms.
// Segurança: o canal é público, então avisos falsos são possíveis. Por isso no máximo 1 atualização a cada 5 s
// (avisos em excesso não sobrecarregam o banco) e a atualização de garantia roda sozinha (avisos não conseguem travá-la).
export function aoVivo(fn, reserva = 60000) {
  let ultimo = 0, pendente = null;
  const executar = () => { ultimo = Date.now(); if (!document.hidden) Promise.resolve(fn()).catch(() => {}); };
  const rodar = () => {
    if (pendente) return; // já tem uma atualização marcada: os avisos seguintes não adiam nem repetem
    pendente = setTimeout(() => { pendente = null; executar(); }, Math.max(700, ultimo + 5000 - Date.now()));
  };
  supa.channel(TREINO ? 'placar-treino' : 'placar').on('broadcast', { event: 'lutas' }, rodar).subscribe();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) rodar(); });
  setInterval(executar, reserva);
}
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const brl = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
