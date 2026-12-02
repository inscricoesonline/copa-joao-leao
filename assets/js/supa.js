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
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const brl = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
