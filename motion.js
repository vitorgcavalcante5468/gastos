/* =====================================================================
   motion.js — par do motion.css. Cole no fim do <body>.
   Expõe window.Motion. Sem dependências. Funciona em Apps Script
   (HtmlService), GitHub Pages e APK (WebView/Capacitor).
   ===================================================================== */
(function () {
  'use strict';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Vibração no toque (APK / Android) ---------- */
  var HAPTIC = { leve: 8, medio: 15, sucesso: [12, 60, 18], erro: [30, 50, 30] };
  function haptic(tipo) {
    if (reduced || window.MOTION_SEM_VIBRACAO) return; // sites: defina window.MOTION_SEM_VIBRACAO = true
    var p = HAPTIC[tipo] || HAPTIC.leve;
    try {
      if (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics) {
        var H = Capacitor.Plugins.Haptics;
        if (tipo === 'sucesso' || tipo === 'erro') H.notification({ type: tipo === 'sucesso' ? 'SUCCESS' : 'ERROR' });
        else H.impact({ style: tipo === 'medio' ? 'MEDIUM' : 'LIGHT' });
        return;
      }
      if (window.AndroidBridge && AndroidBridge.vibrate) { AndroidBridge.vibrate(Array.isArray(p) ? p[0] : p); return; }
      if (navigator.vibrate) navigator.vibrate(p);
    } catch (e) {}
  }

  /* ---------- 2. Origem do toque ---------- */
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest && e.target.closest('.m-ripple');
    if (!el || reduced) return;
    var r = el.getBoundingClientRect();
    var dot = document.createElement('span');
    dot.className = 'm-ripple-dot';
    dot.style.setProperty('--x', (e.clientX - r.left) + 'px');
    dot.style.setProperty('--y', (e.clientY - r.top) + 'px');
    el.appendChild(dot);
    setTimeout(function () { dot.remove(); }, 600);
  }, { passive: true });

  /* Vibração automática em elementos com data-haptic="leve|medio|sucesso" */
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-haptic]');
    if (el) haptic(el.getAttribute('data-haptic') || 'leve');
  });

  /* ---------- 5. Toggles .m-switch ---------- */
  document.addEventListener('click', function (e) {
    var sw = e.target.closest && e.target.closest('.m-switch');
    if (!sw) return;
    var on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', on);
    haptic('leve');
    sw.dispatchEvent(new CustomEvent('change', { detail: { checked: on }, bubbles: true }));
  });

  /* Reinicia uma animação de classe (pop, wiggle, squash...) */
  function play(el, cls) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    el.addEventListener('animationend', function f() { el.classList.remove(cls); el.removeEventListener('animationend', f); });
  }

  /* ---------- 3. Escalonamento ---------- */
  function stagger(container) {
    if (!container) return;
    container.setAttribute('data-stagger', '');
    container.classList.remove('m-in');
    Array.prototype.forEach.call(container.children, function (c, i) { c.style.setProperty('--i', Math.min(i, 12)); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { container.classList.add('m-in'); }); });
  }
  // Entra ao aparecer na tela (bom para sites)
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { stagger(en.target); io.unobserve(en.target); } });
    }, { threshold: .15 });
    var obs = function () { document.querySelectorAll('[data-stagger-auto]').forEach(function (n) { n.setAttribute('data-stagger', ''); io.observe(n); }); };  // esconde antes, para a entrada aparecer ao rolar
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', obs) : obs();
  }

  /* ---------- 17. Profundidade + 15. Folha interrompível (arrastar p/ fechar) ---------- */
  var backdrop;
  function ensureBackdrop() {
    if (backdrop) return backdrop;
    backdrop = document.createElement('div'); backdrop.className = 'm-backdrop';
    backdrop.addEventListener('click', function () { closeSheet(); closeModal(); });
    document.body.appendChild(backdrop); return backdrop;
  }
  var openSheetEl = null;
  function openSheet(sheet) {
    sheet = typeof sheet === 'string' ? document.querySelector(sheet) : sheet;
    ensureBackdrop(); openSheetEl = sheet;
    document.body.classList.add('m-sheet-open'); sheet.classList.add('m-open'); haptic('leve');
    if (!sheet._mDrag) enableDrag(sheet);
  }
  function closeSheet() {
    if (!openSheetEl) return;
    openSheetEl.classList.remove('m-open'); openSheetEl.style.transform = '';
    document.body.classList.remove('m-sheet-open'); openSheetEl = null;
  }
  // Arrastar para fechar: começa pela alça/topo da folha (.m-sheet-alca, [data-sheet-alca], .grab, .fs-alca, .fs-topo)
  // ou, com mouse, em qualquer ponto livre com a folha rolada no topo.
  var ALCA = '.m-sheet-alca,[data-sheet-alca],.grab,.fs-alca,.fs-topo';
  function enableDrag(sheet) {
    sheet._mDrag = true; var y0 = null, dy = 0, t0 = 0, id = null;
    sheet.addEventListener('pointerdown', function (e) {
      var naAlca = e.target.closest(ALCA);
      if (e.target.closest('input,textarea,select,button,a,label')) return;
      if (!naAlca && (e.pointerType !== 'mouse' || sheet.scrollTop > 0)) return;
      y0 = e.clientY; dy = 0; t0 = Date.now(); id = e.pointerId; sheet.classList.add('m-dragging');
      try { sheet.setPointerCapture(id); } catch (err) {}
    });
    sheet.addEventListener('pointermove', function (e) {
      if (y0 === null || e.pointerId !== id) return; dy = Math.max(0, e.clientY - y0);
      sheet.style.transform = 'translateY(' + dy + 'px)';
    });
    function soltar(e) {
      if (y0 === null || (e && e.pointerId !== id)) return;
      y0 = null; sheet.classList.remove('m-dragging');
      try { sheet.releasePointerCapture(id); } catch (err) {}
      var vel = dy / Math.max(1, Date.now() - t0), fechar = e && e.type === 'pointerup' && (dy > sheet.offsetHeight * .3 || vel > .6);
      sheet.style.transform = ''; dy = 0;
      if (fechar) closeSheet();
    }
    sheet.addEventListener('pointerup', soltar);
    sheet.addEventListener('pointercancel', soltar);
    sheet.addEventListener('lostpointercapture', soltar);
  }


  /* ---------- 2. Modal que nasce do botão tocado ---------- */
  var openModalEl = null;
  function openModal(modal, origem) {
    modal = typeof modal === 'string' ? document.querySelector(modal) : modal;
    ensureBackdrop();
    if (origem) {
      var r = origem.getBoundingClientRect(), m = modal.getBoundingClientRect();
      var cx = innerWidth / 2 - m.width / 2, cy = innerHeight / 2 - m.height / 2;
      modal.style.setProperty('--ox', (r.left + r.width / 2 - cx) + 'px');
      modal.style.setProperty('--oy', (r.top + r.height / 2 - cy) + 'px');
    }
    document.body.classList.add('m-sheet-open'); modal.classList.add('m-open'); openModalEl = modal;
  }
  function closeModal() {
    if (!openModalEl) return; openModalEl.classList.remove('m-open');
    document.body.classList.remove('m-sheet-open'); openModalEl = null;
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); closeModal(); } });

  /* ---------- 12. Movimento em curva (ex.: item voa até o carrinho/aba) ---------- */
  function flyTo(el, alvo, opts) {
    opts = opts || {};
    var a = el.getBoundingClientRect(), b = alvo.getBoundingClientRect();
    var clone = el.cloneNode(true);
    Object.assign(clone.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px',
      height: a.height + 'px', margin: 0, zIndex: 999, pointerEvents: 'none' });
    document.body.appendChild(clone);
    var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    var arco = opts.arco != null ? opts.arco : -Math.min(160, Math.abs(dx) * .5 + 60);
    var dur = reduced ? 1 : (opts.dur || 650);
    var frames = [];
    for (var i = 0; i <= 10; i++) {
      var t = i / 10, x = dx * t, y = dy * t + arco * 4 * t * (1 - t); // parábola
      frames.push({ transform: 'translate(' + x + 'px,' + y + 'px) scale(' + (1 - .7 * t) + ')', opacity: i === 10 ? .2 : 1 });
    }
    var anim = clone.animate(frames, { duration: dur, easing: 'cubic-bezier(.45,0,.25,1)' });
    return anim.finished.then(function () { clone.remove(); play(alvo, 'm-squash'); });
  }

  /* ---------- 19. Pico e fim: "✓ Pronto!" ---------- */
  function success(texto, opts) {
    opts = opts || {};
    haptic('sucesso');
    var box = document.createElement('div'); box.className = 'm-success'; box.setAttribute('role', 'status');
    box.innerHTML = '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="15"/><path d="M8.5 15.5l4.2 4.2 8.8-9"/></svg><span></span>';
    box.querySelector('span').textContent = texto || 'Pronto!';
    document.body.appendChild(box);
    requestAnimationFrame(function () { box.classList.add('m-open'); });
    if (opts.confete !== false && !reduced) confetti();
    setTimeout(function () { box.classList.remove('m-open'); setTimeout(function () { box.remove(); }, 400); }, opts.ms || 1400);
  }
  function confetti(n) {
    var cores = ['#22c55e', '#f59e0b', '#3b82f6', '#ec4899', '#a855f7'];
    for (var i = 0; i < (n || 18); i++) {
      var c = document.createElement('i'); c.className = 'm-confetti';
      c.style.background = cores[i % cores.length];
      c.style.left = innerWidth / 2 + 'px'; c.style.top = innerHeight * .42 + 'px';
      document.body.appendChild(c);
      var ang = Math.random() * Math.PI * 2, dist = 80 + Math.random() * 110;
      c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: 'translate(' + Math.cos(ang) * dist + 'px,' + (Math.sin(ang) * dist + 120) + 'px) rotate(' + (Math.random() * 540) + 'deg)', opacity: 0 }],
        { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(function () { this.remove(); }.bind(c));
    }
  }

  /* ---------- 11. Continuidade: trocar de tela/aba ---------- */
  function showView(novo, voltar) {
    novo = typeof novo === 'string' ? document.querySelector(novo) : novo;
    var cls = voltar ? 'm-view-back' : 'm-view';
    var troca = function () {
      Array.prototype.forEach.call(novo.parentElement.children, function (v) { if (v !== novo && v.hasAttribute('data-view')) v.hidden = true; });
      novo.hidden = false; play(novo, cls);
      var lista = novo.querySelector('[data-stagger]'); if (lista) stagger(lista);
    };
    troca();
  }

  /* ---------- 13. Destaque do diferente ---------- */
  function highlight(el) { play(el, 'm-highlight'); }


  /* ---------- Puxar para atualizar (celular) ---------- */
  // Motion.puxarParaAtualizar(elementoQueRola|null, async () => { ...recarrega... })
  // null = a página inteira. Só age com toque, com a área no topo, fora de folhas/janelas.
  // Chame UMA vez por tela; para desfazer, use o .remover() devolvido.
  var IGNORAR_PTR = '.m-sheet,.m-modal,.m-conquista,.m-avaliar,.m-backdrop,[data-sem-ptr]';
  function rolavelAcima(el, limite) {
    if (!(el instanceof Element)) return false;
    for (; el && el !== limite && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) return true;
    }
    return false;
  }
  function puxarParaAtualizar(alvo, aoAtualizar, opts) {
    opts = opts || {};
    var LIMITE = opts.limite || 70, MAX = 110, ESPERA = opts.tempoLimite || 15000;
    var rolador = alvo || document.scrollingElement || document.documentElement;
    var area = alvo || window;
    // evita que o "puxar" nativo do navegador recarregue a página inteira junto
    [document.documentElement, document.body, alvo].forEach(function (el) { if (el) el.style.overscrollBehaviorY = 'contain'; });
    var ind = document.createElement('div');
    ind.className = 'm-ptr'; ind.setAttribute('aria-hidden', 'true');
    ind.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7.4 5" /><path d="M4 4v5h5" /></svg>';
    document.body.appendChild(ind);
    var y0 = null, dy = 0, ocupado = false;
    function topo() { return (rolador.scrollTop || 0) <= 0; }
    function pos(d) {
      ind.style.transform = 'translate(-50%,' + (d - 50) + 'px) rotate(' + (d * 3) + 'deg)';
      ind.style.opacity = Math.min(1, d / LIMITE);
      ind.classList.toggle('m-ptr-pronto', d >= LIMITE);
    }
    function ini(e) {
      if (ocupado || !topo() || e.touches.length !== 1) return;
      if (document.body.classList.contains('m-sheet-open') || (e.target.closest && e.target.closest(IGNORAR_PTR))) return;
      if (rolavelAcima(e.target, alvo)) return;
      y0 = e.touches[0].clientY; dy = 0; ind.classList.add('m-ptr-ativo');
    }
    function mov(e) {
      if (y0 === null) return;
      var bruto = e.touches[0].clientY - y0;
      if (bruto <= 0 || !topo()) { dy = 0; pos(0); return; }
      dy = Math.min(MAX, bruto * 0.5);             // resistência: o dedo anda o dobro do indicador
      pos(dy);
    }
    function soltar() {
      if (y0 === null) return; y0 = null; ind.classList.remove('m-ptr-ativo');
      if (dy < LIMITE) { pos(0); return; }
      ocupado = true; haptic('leve'); ind.classList.add('m-ptr-girando'); pos(LIMITE);
      var limite = new Promise(function (r) { setTimeout(r, ESPERA); });
      Promise.race([Promise.resolve().then(aoAtualizar), limite]).catch(function (e) { console.error(e); }).then(function () {
        ocupado = false; ind.classList.remove('m-ptr-girando'); pos(0);
      });
    }
    area.addEventListener('touchstart', ini, { passive: true });
    area.addEventListener('touchmove', mov, { passive: true });
    area.addEventListener('touchend', soltar);
    area.addEventListener('touchcancel', soltar);
    return { remover: function () {
      area.removeEventListener('touchstart', ini); area.removeEventListener('touchmove', mov);
      area.removeEventListener('touchend', soltar); area.removeEventListener('touchcancel', soltar); ind.remove();
    } };
  }

  /* ---------- Pico e fim: tela de conquista + resumo ---------- */
  // Motion.conquista({ titulo: 'Atividade entregue!', subtitulo: 'Projeto X',
  //   itens: [{ valor: 12, rotulo: 'dias' }, { valor: 3, rotulo: 'pessoas' }],
  //   botao: 'Continuar', depois: () => {...} })
  // Use só na vitória principal do app (não em ações do dia a dia).
  function conquista(o) {
    o = o || {};
    if (document.querySelector('.m-conquista')) return { fechar: function () {} }; // nunca empilha duas
    haptic('sucesso');
    var antes = document.activeElement, fechado = false, idT = 'm-conq-' + Date.now();
    var fundo = document.createElement('div'); fundo.className = 'm-conquista'; fundo.setAttribute('role', 'dialog'); fundo.setAttribute('aria-modal', 'true'); fundo.setAttribute('aria-labelledby', idT);
    var card = document.createElement('div'); card.className = 'm-conquista-card';
    card.innerHTML = '<svg class="m-conquista-ok" viewBox="0 0 30 30"><circle cx="15" cy="15" r="15"/><path d="M8.5 15.5l4.2 4.2 8.8-9"/></svg>' +
      '<h2></h2><p class="m-conquista-sub"></p><div class="m-conquista-itens"></div><button type="button" class="m-conquista-btn m-ripple"></button>';
    var h2 = card.querySelector('h2'); h2.id = idT; h2.textContent = o.titulo || 'Pronto!';
    var sub = card.querySelector('.m-conquista-sub'); if (o.subtitulo) sub.textContent = o.subtitulo; else sub.remove();
    var box = card.querySelector('.m-conquista-itens');
    (o.itens || []).filter(function (it) { return it && it.valor != null && it.valor !== ''; }).slice(0, 3).forEach(function (it, i) {
      var d = document.createElement('div'); d.className = 'm-conquista-item'; d.style.setProperty('--i', i);
      var b = document.createElement('b'); var n = Number(it.valor);
      b.textContent = isFinite(n) ? '0' : String(it.valor);
      var s = document.createElement('span'); s.textContent = it.rotulo || '';
      d.appendChild(b); d.appendChild(s); box.appendChild(d);
      if (isFinite(n)) contar(b, n, 700 + i * 150);
    });
    if (!box.children.length) box.remove();
    var btn = card.querySelector('button'); btn.textContent = o.botao || 'Continuar';
    fundo.appendChild(card); document.body.appendChild(fundo);
    requestAnimationFrame(function () { fundo.classList.add('m-open'); });
    if (o.confete !== false && !reduced) setTimeout(confetti, 250);
    var fechar = function () {
      if (fechado) return; fechado = true;                   // evita rodar 2× (Enter + clique, toque duplo)
      fundo.classList.remove('m-open');
      document.removeEventListener('keydown', tecla);
      setTimeout(function () { fundo.remove(); try { if (antes && antes.isConnected && antes.focus) antes.focus(); else if (o.focoDepois) o.focoDepois.focus(); } catch (e) {} if (o.depois) o.depois(); }, 320);
    };
    var tecla = function (e) {
      if (e.key === 'Escape') fechar();
      else if (e.key === 'Tab') { e.preventDefault(); btn.focus(); }   // foco preso no botão
    };
    btn.addEventListener('click', fechar); document.addEventListener('keydown', tecla);
    setTimeout(function () { try { btn.focus(); } catch (e) {} }, 50);
    return { fechar: fechar };
  }
  function contar(el, alvo, ms) {
    if (reduced) { el.textContent = fmtNum(alvo); return; }
    var t0 = null;
    requestAnimationFrame(function passo(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmtNum(alvo % 1 ? +(alvo * e).toFixed(1) : Math.round(alvo * e));
      if (p < 1) requestAnimationFrame(passo);
    });
  }
  function fmtNum(n) { try { return Number(n).toLocaleString('pt-BR'); } catch (e) { return String(n); } }

  /* ---------- Pedir avaliação SÓ logo depois da conquista ---------- */
  // Motion.avaliar({ chave: 'app-x', pergunta: 'Está gostando do app?', aoResponder: nota => {...} })
  // Mostra no máximo 1 vez a cada 'dias' (padrão 30) por aparelho.
  function avaliar(o) {
    o = o || {};
    var k = 'm_avaliar_' + (o.chave || 'app'), dias = o.dias != null ? o.dias : 30, fechado = false;
    try { var ult = Number(localStorage.getItem(k) || 0); if (Date.now() - ult < dias * 864e5) return false; localStorage.setItem(k, String(Date.now())); } catch (e) {}
    var el = document.createElement('div'); el.className = 'm-avaliar'; el.setAttribute('role', 'dialog');
    el.innerHTML = '<p></p><div class="m-avaliar-notas"></div><button type="button" class="m-avaliar-x" aria-label="Agora não">Agora não</button>';
    el.querySelector('p').textContent = o.pergunta || 'Está gostando?';
    var notas = el.querySelector('.m-avaliar-notas');
    [1, 2, 3, 4, 5].forEach(function (n) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = '★'; b.setAttribute('aria-label', n + ' de 5');
      b.addEventListener('click', function () { if (fechado) return; play(b, 'm-pop'); fechar(); if (o.aoResponder) o.aoResponder(n); });
      notas.appendChild(b);
    });
    var esc = function (e) { if (e.key === 'Escape') fechar(); };
    var fechar = function () { if (fechado) return; fechado = true; document.removeEventListener('keydown', esc); el.classList.remove('m-open'); setTimeout(function () { el.remove(); }, 320); };
    el.querySelector('.m-avaliar-x').addEventListener('click', fechar);
    document.addEventListener('keydown', esc);
    document.body.appendChild(el); requestAnimationFrame(function () { el.classList.add('m-open'); try { notas.firstChild.focus(); } catch (e) {} });
    return true;
  }


  /* =====================================================================
     Barras de menu que não parecem feitas por IA (ver references/navegacao.md)
     ===================================================================== */

  // 1 + 2 + 5: barra de baixo em pílula, que encolhe ao rolar e anima o ícone tocado.
  // Motion.barraNav(elementoDaBarra, { rolador: elementoQueRola|null, encolher: true })
  // A aba ativa é a que tiver .on, .ativo ou aria-current="page".
  function barraNav(barra, o) {
    o = o || {};
    if (!barra) return { remover: function () {} };
    if (barra._mNav) return barra._mNav;              // chamar duas vezes não duplica
    barra.classList.add('m-nav');
    var rol = o.rolador || window, ultimo = 0;
    function pos() { return o.rolador ? o.rolador.scrollTop : (window.scrollY || 0); }
    function aoRolar() {
      var y = pos(), d = y - ultimo;
      if (Math.abs(d) < 8) return;
      barra.classList.toggle('m-nav-encolhida', d > 0 && y > 60);
      ultimo = y;
    }
    function aoTocar(e) {
      var item = e.target.closest && e.target.closest('button, a');
      if (!item || !barra.contains(item)) return;
      var ic = item.querySelector('svg, .ico, i, img');
      if (ic) play(ic, 'm-nav-pulo');
      haptic('leve');
      barra.classList.remove('m-nav-encolhida');
    }
    if (o.encolher !== false) rol.addEventListener('scroll', aoRolar, { passive: true });
    barra.addEventListener('click', aoTocar);
    barra._mNav = { remover: function () {
      rol.removeEventListener('scroll', aoRolar); barra.removeEventListener('click', aoTocar);
      barra.classList.remove('m-nav', 'm-nav-encolhida'); barra._mNav = null;
    } };
    return barra._mNav;
  }

  // 9: título grande que encolhe ao rolar. Motion.tituloQueEncolhe(titulo, rolador|null)
  function tituloQueEncolhe(titulo, rolador) {
    if (!titulo) return { remover: function () {} };
    titulo.classList.add('m-titulo');
    var rol = rolador || window;
    function aoRolar() { var y = rolador ? rolador.scrollTop : (window.scrollY || 0); titulo.classList.toggle('m-titulo-compacto', y > 24); }
    rol.addEventListener('scroll', aoRolar, { passive: true }); aoRolar();
    return { remover: function () { rol.removeEventListener('scroll', aoRolar); titulo.classList.remove('m-titulo', 'm-titulo-compacto'); } };
  }

  function rolaNoEixoX(el, limite) {
    for (; el && el !== limite && el instanceof Element; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) return true;
    }
    return false;
  }
  var CAMPO = 'input,textarea,select,[contenteditable="true"],input[type=range]';

  // 10: deslizar perto da borda esquerda para voltar/fechar (painel acompanha o dedo).
  // O gesto começa entre 16 e 48 px da borda: os primeiros 16 px ficam para o "voltar" do sistema
  // (Android com gestos, Safari). Tenha SEMPRE um botão de voltar/fechar equivalente.
  // Motion.deslizarParaVoltar(painel, () => fechar(), { de: 16, ate: 48 })
  function deslizarParaVoltar(painel, aoVoltar, o) {
    o = o || {};
    if (!painel) return { remover: function () {} };
    if (painel._mVoltar) return painel._mVoltar;
    var DE = o.de != null ? o.de : 16, ATE = o.ate || 48, x0 = null, y0 = 0, dx = 0, t0 = 0, horizontal = null;
    function ini(e) {
      if (e.touches.length !== 1) return;
      var t = e.touches[0];
      if (t.clientX < DE || t.clientX > ATE) return;
      if (e.target.closest && (e.target.closest(CAMPO) || e.target.closest('[data-sem-ptr]'))) return;
      if (rolaNoEixoX(e.target, painel)) return;
      x0 = t.clientX; y0 = t.clientY; dx = 0; t0 = Date.now(); horizontal = null;
    }
    function mov(e) {
      if (x0 === null) return;
      var t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0;
      if (horizontal === null && (Math.abs(ddx) > 8 || Math.abs(ddy) > 8)) horizontal = Math.abs(ddx) > Math.abs(ddy) * 1.5;
      if (!horizontal) return;
      dx = Math.max(0, ddx);
      painel.style.transition = 'none';
      painel.style.transform = 'translateX(' + dx + 'px)';
    }
    function fim() {
      if (x0 === null) return;
      x0 = null; painel.style.transition = ''; painel.style.transform = '';
      var vel = dx / Math.max(1, Date.now() - t0);
      if (horizontal && (dx > Math.min(140, painel.offsetWidth * 0.35) || vel > 0.6)) { haptic('leve'); aoVoltar(); }
      dx = 0;
    }
    painel.addEventListener('touchstart', ini, { passive: true });
    painel.addEventListener('touchmove', mov, { passive: true });
    painel.addEventListener('touchend', fim); painel.addEventListener('touchcancel', fim);
    painel._mVoltar = { remover: function () {
      painel.removeEventListener('touchstart', ini); painel.removeEventListener('touchmove', mov);
      painel.removeEventListener('touchend', fim); painel.removeEventListener('touchcancel', fim); painel._mVoltar = null;
    } };
    return painel._mVoltar;
  }

  // 4: deslizar para o lado troca de aba. Motion.deslizarAbas(area, { anterior: fn, proxima: fn })
  // Ignora gestos começados em campos e em áreas que rolam na horizontal (quadros, tabelas, Gantt).
  function deslizarAbas(area, o) {
    o = o || {};
    if (!area) return { remover: function () {} };
    if (area._mAbas) return area._mAbas;
    var x0 = null, y0 = 0, t0 = 0;
    function ini(e) {
      if (e.touches.length !== 1) return;
      if (e.target.closest && (e.target.closest(CAMPO) || e.target.closest(IGNORAR_PTR))) return;
      if (rolaNoEixoX(e.target, area)) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
      if (x0 < 48 || x0 > innerWidth - 24) x0 = null;           // até 48 px da esquerda é do "voltar" (deslizarParaVoltar)
    }
    function fim(e) {
      if (x0 === null) return;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - t0 > 700) return;
      haptic('leve');
      if (dx < 0 && o.proxima) o.proxima(); else if (dx > 0 && o.anterior) o.anterior();
    }
    area.addEventListener('touchstart', ini, { passive: true });
    area.addEventListener('touchend', fim);
    area._mAbas = { remover: function () { area.removeEventListener('touchstart', ini); area.removeEventListener('touchend', fim); area._mAbas = null; } };
    return area._mAbas;
  }

  // 8: segurar para atalhos (toque longo). Motion.segurar(el, () => abrirAtalhos(), 500)
  // O clique que vem logo depois do toque longo é descartado.
  function segurar(el, aoSegurar, ms) {
    if (!el) return { remover: function () {} };
    if (el._mSegurar) return el._mSegurar;
    el.classList.add('m-segurar');                    // sem seleção de texto/lupa no toque longo
    ms = ms || 500; var timer = null, x = 0, y = 0, disparou = false, zera = null;
    function ini(e) {
      if (e.button > 0) return;
      disparou = false; x = e.clientX; y = e.clientY; clearTimeout(timer);
      timer = setTimeout(function () { disparou = true; haptic('medio'); play(el, 'm-pop'); aoSegurar(e); }, ms);
    }
    function mov(e) { if (timer && (Math.abs(e.clientX - x) > 10 || Math.abs(e.clientY - y) > 10)) { clearTimeout(timer); timer = null; } }
    function fim() { clearTimeout(timer); timer = null; if (disparou) { clearTimeout(zera); zera = setTimeout(function () { disparou = false; }, 400); } }
    function clique(e) { if (disparou) { e.preventDefault(); e.stopImmediatePropagation(); disparou = false; } }
    function menu(e) { e.preventDefault(); }
    el.addEventListener('pointerdown', ini); el.addEventListener('pointermove', mov);
    el.addEventListener('pointerup', fim); el.addEventListener('pointercancel', fim); el.addEventListener('pointerleave', fim);
    el.addEventListener('click', clique, true); el.addEventListener('contextmenu', menu);
    el._mSegurar = { remover: function () {
      el.removeEventListener('pointerdown', ini); el.removeEventListener('pointermove', mov);
      el.removeEventListener('pointerup', fim); el.removeEventListener('pointercancel', fim); el.removeEventListener('pointerleave', fim);
      el.removeEventListener('click', clique, true); el.removeEventListener('contextmenu', menu); el.classList.remove('m-segurar'); el._mSegurar = null;
    } };
    return el._mSegurar;
  }

  // 3: botão que cresce e vira menu. HTML: <div class="m-fab"><div class="m-fab-menu">…botões…</div><button class="m-fab-btn">+</button></div>
  // Motion.fabMenu(elementoMfab)
  function fabMenu(caixa) {
    if (!caixa) return { remover: function () {} };
    if (caixa._mFab) return caixa._mFab;
    var btn = caixa.querySelector('.m-fab-btn'), menu = caixa.querySelector('.m-fab-menu');
    if (!btn || !menu) { console.warn('fabMenu: faltou .m-fab-btn ou .m-fab-menu'); return { remover: function () {} }; }
    if (!menu.id) menu.id = 'm-fab-menu-' + Date.now();
    btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', menu.id);
    Array.prototype.forEach.call(menu.children, function (c, i) { c.style.setProperty('--i', i); });
    menu.setAttribute('inert', '');                    // fechado: itens fora do Tab e do leitor de tela
    function abrir(sim, devolverFoco) {
      caixa.classList.toggle('m-aberto', sim); btn.setAttribute('aria-expanded', String(sim));
      if (sim) { menu.removeAttribute('inert'); haptic('leve'); var p = menu.querySelector('button, a'); if (p) setTimeout(function () { p.focus(); }, 60); }
      else { menu.setAttribute('inert', ''); if (devolverFoco) btn.focus(); }
    }
    function alternar() { abrir(!caixa.classList.contains('m-aberto')); }
    function fora(e) { if (caixa.classList.contains('m-aberto') && !caixa.contains(e.target)) abrir(false); }
    function tecla(e) { if (e.key === 'Escape' && caixa.classList.contains('m-aberto')) abrir(false, true); }
    function escolheu(e) { if (e.target.closest('button, a')) abrir(false, true); }
    function saiu(e) { if (caixa.classList.contains('m-aberto') && e.relatedTarget && !caixa.contains(e.relatedTarget)) abrir(false); }
    btn.addEventListener('click', alternar); document.addEventListener('pointerdown', fora); document.addEventListener('keydown', tecla);
    menu.addEventListener('click', escolheu); caixa.addEventListener('focusout', saiu);
    caixa._mFab = { abrir: function () { abrir(true); }, fechar: function () { abrir(false); }, remover: function () {
      btn.removeEventListener('click', alternar); document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla);
      menu.removeEventListener('click', escolheu); caixa.removeEventListener('focusout', saiu); caixa._mFab = null;
    } };
    return caixa._mFab;
  }


  window.Motion = {
    reduced: reduced, haptic: haptic, play: play, stagger: stagger,
    openSheet: openSheet, closeSheet: closeSheet, openModal: openModal, closeModal: closeModal,
    flyTo: flyTo, success: success, confetti: confetti, showView: showView, highlight: highlight,
    puxarParaAtualizar: puxarParaAtualizar, conquista: conquista, avaliar: avaliar,
    barraNav: barraNav, tituloQueEncolhe: tituloQueEncolhe, deslizarParaVoltar: deslizarParaVoltar,
    deslizarAbas: deslizarAbas, segurar: segurar, fabMenu: fabMenu,
    pop: function (el) { play(el, 'm-pop'); haptic('leve'); },
    wiggle: function (el) { play(el, 'm-wiggle'); },
    squash: function (el) { play(el, 'm-squash'); },
    anticip: function (el) { play(el, 'm-anticip'); },
    erro: function (el) { play(el, 'm-wiggle'); haptic('erro'); }
  };
})();
