/* Nossos Gastos — app próprio (PWA) com Firebase (plano gratuito Spark).
 * Login: e-mail + senha com e-mail confirmado. Só os dois e-mails abaixo enxergam os dados
 * (a lista é conferida de novo nas regras do Firestore, no servidor). */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, signOut, reload
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc,
  onSnapshot, setDoc, deleteDoc, serverTimestamp, terminate, clearIndexedDbPersistence
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDn48MZARLUmJy0nQ1zlH6saTvFRTJGtMs',
  authDomain: 'gastos-vitor-vitoria.firebaseapp.com',
  projectId: 'gastos-vitor-vitoria',
  storageBucket: 'gastos-vitor-vitoria.firebasestorage.app',
  messagingSenderId: '714701745393',
  appId: '1:714701745393:web:7436990ba6d5c172be4d50'
};

const USUARIOS = {
  'vitorgcavalcante4682@gmail.com': 'Vitor',
  'vivimariaalvesfurtado@gmail.com': 'Vitória'
};
const CATEGORIAS = ['Mercado', 'Alimentação fora', 'Delivery', 'Combustível', 'Transporte', 'Casa',
  'Contas fixas', 'Saúde', 'Lazer', 'Compras', 'Presentes', 'Educação', 'Outros'];
const PAGAMENTOS = ['Pix', 'Crédito', 'Débito', 'Dinheiro', 'Boleto'];
const PESSOAS = ['Vitor', 'Vitória', 'Os dois'];
// Servidor que lê os comprovantes (Apps Script). Vazio = botão escondido.
const LEITOR_URL = 'https://script.google.com/macros/s/AKfycbyLpIJUnAdeuqZtueca5f74KoItDyKfIR0_WlXon3IiFfRUOCrEbEfCEPgOkJghhIRrng/exec';

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
auth.languageCode = 'pt';
let db;
try {
  db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (e) {
  db = initializeFirestore(fb, {});   // navegador sem IndexedDB: funciona só online
}

/* ---------------- utilidades ---------------- */
const $ = (id) => document.getElementById(id);
const M = window.Motion || { haptic() {}, stagger() {}, highlight() {}, erro() {}, openSheet() {}, closeSheet() {}, barraNav() {}, puxarParaAtualizar() {}, conquista() {} };
const BRL = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const mesAtual = () => hoje().slice(0, 7);
function somaMes(m, delta) { const p = m.split('-').map(Number); const t = p[0] * 12 + (p[1] - 1) + delta; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function nomeMes(m) { const p = m.split('-').map(Number); return cap(new Date(p[0], p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })); }
function mesCurto(m) { const p = m.split('-').map(Number); return cap(new Date(p[0], p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')) + '/' + p[0]; }
function nomeDia(s) { const p = s.split('-').map(Number); return cap(new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })); }
function diasNoMes(m) { const p = m.split('-').map(Number); return new Date(p[0], p[1], 0).getDate(); }
function parseValor(s) { s = String(s || '').replace(/[R$\s]/g, ''); if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); return parseFloat(s); }
const r2 = (n) => Math.round(n * 100) / 100;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpa = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
const classeQuem = (q) => q === 'Vitor' ? 't-vitor' : q === 'Vitória' ? 't-vitoria' : 't-dois';
const tag = (q) => '<span class="tag ' + classeQuem(q) + '">' + esc(q) + '</span>';
let toastT;
function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 2600);
  if (err) M.haptic('erro');
}
function opcoes(lista, sel) { return lista.map((x) => '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>').join(''); }
function mostraTela(id) { document.querySelectorAll('.tela').forEach((t) => t.classList.toggle('on', t.id === id)); window.scrollTo(0, 0); }

/* ---------------- estado ---------------- */
const S = {
  user: null, nome: '', gastos: [], fixos: [], cards: [], pend: { gastos: false, fixos: false, cartoes: false },
  mesLista: mesAtual(), mesPainel: mesAtual(), filtroLista: 'Todos', filtroPainel: 'Todos',
  editId: null, cat: null, quem: null, itens: [], xedit: null, xcat: 'Contas fixas', xquem: 'Os dois',
  locais: [], cartoes: [], sugs: {}, unsub: [], aba: 'lancar', carregado: { gastos: false, fixos: false, cartoes: false }
};

/* ================= LOGIN ================= */
let modoLogin = 'entrar';
function msgLogin(t, ok) { const m = $('lMsg'); m.textContent = t || ''; m.className = 'msg-login' + (ok ? ' ok' : ''); }
function erroAuth(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') || c.includes('invalid-login')) return 'E-mail ou senha incorretos.';
  if (c.includes('email-already-in-use')) return 'Esse e-mail já tem senha. Use "Entrar" ou "Esqueci a senha".';
  if (c.includes('weak-password')) return 'Senha fraca: use pelo menos 8 caracteres.';
  if (c.includes('too-many-requests')) return 'Muitas tentativas. Espere alguns minutos.';
  if (c.includes('network')) return 'Sem internet. Tente de novo quando conectar.';
  if (c.includes('invalid-email')) return 'E-mail inválido.';
  return 'Não deu certo agora. Tente de novo.';
}
function setModo(m) {
  modoLogin = m;
  document.querySelectorAll('.abas-login button').forEach((b) => b.classList.toggle('on', b.dataset.modo === m));
  $('boxSenha2').hidden = m !== 'criar';
  $('lSenha').autocomplete = m === 'criar' ? 'new-password' : 'current-password';
  $('lBtn').textContent = m === 'criar' ? 'Criar minha senha' : 'Entrar';
  msgLogin(m === 'criar' ? 'Primeira vez? Crie sua senha. Depois confirme pelo link que chega no e-mail.' : '', true);
}
async function fazerLogin() {
  const email = $('lEmail').value.trim().toLowerCase(), senha = $('lSenha').value;
  if (!USUARIOS[email]) { msgLogin('Este app é só do Vitor e da Vitória. Confira o e-mail.'); M.erro($('lEmail')); return; }
  if (senha.length < 8) { msgLogin('A senha precisa ter pelo menos 8 caracteres.'); M.erro($('lSenha')); return; }
  const btn = $('lBtn'); btn.disabled = true;
  try {
    if (modoLogin === 'criar') {
      if (senha !== $('lSenha2').value) { msgLogin('As duas senhas não são iguais.'); M.erro($('lSenha2')); return; }
      const cred = await createUserWithEmailAndPassword(auth, email, senha);
      await sendEmailVerification(cred.user, { url: location.origin + location.pathname });
    } else {
      await signInWithEmailAndPassword(auth, email, senha);
    }
  } catch (e) { msgLogin(erroAuth(e)); M.erro(btn); }
  finally { btn.disabled = false; $('lSenha').value = ''; $('lSenha2').value = ''; }
}
async function esqueci() {
  const email = $('lEmail').value.trim().toLowerCase();
  if (!USUARIOS[email]) { msgLogin('Digite acima o seu e-mail e toque de novo em "Esqueci a senha".'); return; }
  try { await sendPasswordResetEmail(auth, email, { url: location.origin + location.pathname }); } catch (e) { /* não revela se existe */ }
  msgLogin('Se esse e-mail tiver senha, chegou um link para criar uma nova (olhe o spam).', true);
}

onAuthStateChanged(auth, async (u) => {
  pararEscuta();
  S.user = u;
  if (!u) { mostraTela('t-login'); return; }
  const email = (u.email || '').toLowerCase();
  if (!USUARIOS[email]) { signOut(auth); msgLogin('Este app é só do Vitor e da Vitória.'); return; }
  if (!u.emailVerified) { $('vEmail').textContent = u.email; mostraTela('t-verificar'); return; }
  // O "passe" do login pode ter sido emitido antes de confirmar o e-mail: renova para o banco liberar
  try { const t = await u.getIdTokenResult(); if (!t.claims.email_verified) await u.getIdToken(true); } catch (e) {}
  S.nome = USUARIOS[email];
  $('mUser').textContent = 'Conectado como ' + S.nome + ' (' + email + ')';
  iniciarApp();
});

/* ================= DADOS (tempo real + offline) ================= */
function pararEscuta() { S.unsub.forEach((f) => { try { f(); } catch (e) {} }); S.unsub = []; }
function escutar(nome, aoMudar) {
  S.unsub.push(onSnapshot(collection(db, nome), { includeMetadataChanges: true }, (snap) => {
    S.pend[nome] = snap.metadata.hasPendingWrites;
    aoMudar(snap.docs.map((d) => Object.assign({ id: d.id, _pend: d.metadata.hasPendingWrites }, d.data())));
    S.carregado[nome] = true;
    atualizaSync();
  }, async (err) => {
    console.error(err);
    // Sem permissão: renova o passe do login uma vez e tenta de novo sozinho
    if (err && err.code === 'permission-denied' && !S.renovou && auth.currentUser) {
      S.renovou = true;
      try { await reload(auth.currentUser); await auth.currentUser.getIdToken(true); pararEscuta(); iniciarApp(); return; } catch (e) {}
    }
    toast(err && err.code === 'permission-denied' ? 'Sem permissão. Saia e entre de novo.' : 'Erro ao ler os dados.', true);
  }));
}
function atualizaSync() {
  const s = $('sync'); const p = S.pend.gastos || S.pend.fixos || S.pend.cartoes;
  s.className = 'sync' + (!navigator.onLine ? ' offline' : p ? ' pendente' : '');
  s.title = !navigator.onLine ? 'Sem internet: salvando no celular' : p ? 'Enviando…' : 'Tudo salvo';
}
addEventListener('online', atualizaSync); addEventListener('offline', atualizaSync);

function normGasto(g) {
  const n = Math.max(1, Number(g.parcelas) || 1);
  return { id: g.id, _pend: g._pend, data: String(g.data || ''), descricao: String(g.descricao || ''), local: String(g.local || ''),
    valor: Number(g.valor) || 0, categoria: String(g.categoria || 'Outros'), pagamento: String(g.pagamento || ''),
    quem: String(g.quem || ''), _criadoPor: String(g.criadoPor || ''), parcelas: n, valorParcela: Number(g.valorParcela) || r2((Number(g.valor) || 0) / n), cartao: String(g.cartao || ''),
    itens: Array.isArray(g.itens) ? g.itens.filter((i) => i && typeof i.n === 'string').slice(0, 80).map((i) => ({ n: i.n.slice(0, 60), v: Number(i.v) || 0 })) : [] };
}

let primeiraVez = true;
function iniciarApp() {
  mostraTela('t-app');
  if (primeiraVez) { montarUmaVez(); primeiraVez = false; }
  limparForm(); limparFixo();
  escutar('gastos', (l) => { S.gastos = l.map(normGasto).filter((g) => /^\d{4}-\d{2}-\d{2}$/.test(g.data)); renderTudo(); });
  escutar('fixos', (l) => { S.fixos = l; renderTudo(); });
  escutar('cartoes', (l) => { S.cards = l; renderTudo(); });
  renderTudo();
}

function montarUmaVez() {
  $('fPag').innerHTML = opcoes(PAGAMENTOS); $('xPag').innerHTML = opcoes(PAGAMENTOS);
  let op = '<option value="1">À vista (1x)</option>'; for (let i = 2; i <= 24; i++) op += '<option value="' + i + '">' + i + 'x</option>';
  $('fParc').innerHTML = op;
  let od = ''; for (let d = 1; d <= 31; d++) od += '<option value="' + d + '">Dia ' + d + '</option>';
  $('xDia').innerHTML = od; $('cFech').innerHTML = '<option value="">—</option>' + od; $('cVenc').innerHTML = '<option value="">—</option>' + od;
  $('bLer').hidden = !LEITOR_URL;
  M.barraNav($('nav'));
  M.puxarParaAtualizar(null, () => new Promise((r) => { renderTudo(true); setTimeout(r, 400); }));
}

/* ================= NAVEGAÇÃO ================= */
function irAba(a) {
  S.aba = a;
  document.querySelectorAll('.aba').forEach((s) => s.classList.toggle('on', s.id === 'a-' + a));
  document.querySelectorAll('#nav button').forEach((b) => {
    const on = b.dataset.aba === a; b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (a === 'lista') M.stagger($('lItens'));
  if (a === 'fixos') M.stagger($('xLista'));
  if (a === 'painel') { M.stagger($('pConteudo')); fechamentoDoMes(); }
}

/* ================= SUGESTÕES (lugar e cartão) ================= */
function contar(lista, campo) {
  const m = {};
  lista.forEach((g) => { const k = norm(g[campo]); if (!k) return; if (!m[k]) m[k] = { nome: g[campo], n: 0 }; m[k].n++; });
  return Object.values(m).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
}
function atualizaListasSug() {
  S.locais = contar(S.gastos, 'local');
  S.cartoes = contar(S.gastos.concat(S.fixos.map((f) => ({ cartao: f.cartao })), S.cards.map((c) => ({ cartao: c.nome }))), 'cartao');
}
function canonico(lista, txt, max) {
  const k = norm(txt); if (!k) return '';
  const achou = (lista || []).find((l) => norm(l.nome) === k);
  return achou ? achou.nome : limpa(txt, max);
}
const SUG = {
  local: { inp: 'fLocal', lista: () => S.locais, novo: 'Novo lugar' },
  cartao: { inp: 'fCartao', lista: () => S.cartoes, novo: 'Novo cartão' },
  cartaoF: { inp: 'xCartao', lista: () => S.cartoes, novo: 'Novo cartão' },
  cartaoC: { inp: 'cNome', lista: () => S.cartoes, novo: 'Novo cartão' }
};
function sugerir(k) {
  const c = SUG[k], q = norm($(c.inp).value), lista = c.lista() || [];
  const res = (q ? lista.filter((l) => norm(l.nome).includes(q)) : lista).slice(0, 8); S.sugs[k] = res;
  const exato = q && lista.some((l) => norm(l.nome) === q);
  let html = res.map((l, i) => '<button type="button" data-escolhe="' + k + '" data-i="' + i + '"><span>' + esc(l.nome) + '</span><small>' + l.n + 'x</small></button>').join('');
  if (q && !exato) html += '<button type="button" class="novo" data-fecha-sug="' + k + '"><span>+ ' + c.novo + ': "' + esc($(c.inp).value.trim()) + '"</span></button>';
  const box = $('sug-' + k); box.innerHTML = html; box.classList.toggle('on', !!html);
}
function fechaSug(k) { $('sug-' + k).classList.remove('on'); }

/* ================= CARTÕES / FATURA ================= */
function cardCfg(nome) { const k = norm(nome); if (!k) return null; return S.cards.find((c) => norm(c.nome) === k && Number(c.fechamento) > 0) || null; }
function mesFatura(cartao, data) {
  const c = cardCfg(cartao); if (!c) return null;
  const m = data.slice(0, 7), d = Number(data.slice(8, 10)), f = Math.min(Number(c.fechamento), diasNoMes(m));
  return d >= f ? somaMes(m, 1) : m;
}
const dm = (dia, m) => pad(Math.min(dia, diasNoMes(m))) + '/' + m.slice(5, 7);
function txtFatura(c, m) { const mv = Number(c.vencimento) > Number(c.fechamento) ? m : somaMes(m, 1); return 'fecha ' + dm(Number(c.fechamento), m) + (c.vencimento ? ' · vence ' + dm(Number(c.vencimento), mv) : ''); }

/* ================= FORMULÁRIO DE GASTO ================= */
function renderChips() {
  $('fCat').innerHTML = CATEGORIAS.map((c) => '<button type="button" class="' + (c === S.cat ? 'on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('');
  $('fQuem').innerHTML = PESSOAS.map((p) => '<button type="button" class="' + (p === S.quem ? 'on' : '') + '" data-quem="' + esc(p) + '">' + esc(p) + '</button>').join('');
}
function toggleCredito() { $('boxCredito').hidden = $('fPag').value !== 'Crédito'; atualizaParcela(); }
function atualizaParcela() {
  const n = Number($('fParc').value) || 1, v = parseValor($('fValor').value), d = $('fData').value, cart = $('fCartao').value.trim();
  if ($('fPag').value !== 'Crédito' || !d) { $('infoParc').textContent = ''; return; }
  const c = cardCfg(cart), mf = mesFatura(cart, d); let txt = '';
  if (mf) txt = 'Entra na fatura de ' + nomeMes(mf) + ' (' + txtFatura(c, mf) + ')';
  else if (cart) txt = 'Cadastre o fechamento de "' + cart + '" na aba Fixos para o app acertar a fatura';
  if (n > 1 && v > 0) {
    const ini = mf || somaMes(d.slice(0, 7), 1), fim = somaMes(ini, n - 1);
    txt = n + 'x de ' + BRL(r2(v / n)) + ' · de ' + nomeMes(ini) + ' a ' + nomeMes(fim) + (txt ? '\n' + txt : '');
  }
  $('infoParc').textContent = txt;
}
function limparForm() {
  S.editId = null; S.cat = null; S.quem = S.nome || null;
  $('fValor').value = ''; $('fDesc').value = ''; $('fLocal').value = ''; $('fData').value = hoje(); $('fPag').selectedIndex = 0;
  $('fCartao').value = ''; $('fParc').value = '1'; toggleCredito();
  S.itens = []; renderItens();
  $('avisoEdit').classList.remove('on'); $('bExcluir').hidden = true; $('bCancelar').hidden = true;
  $('bSalvar').textContent = 'Salvar gasto'; renderChips();
}
function editar(id) {
  const g = S.gastos.find((x) => x.id === id); if (!g) return;
  S.editId = id; S.cat = g.categoria; S.quem = g.quem;
  $('fValor').value = g.valor.toFixed(2).replace('.', ','); $('fDesc').value = g.descricao; $('fLocal').value = g.local;
  $('fData').value = g.data; $('fPag').value = g.pagamento; $('fCartao').value = g.cartao; $('fParc').value = String(g.parcelas);
  toggleCredito(); S.itens = g.itens.slice(); renderItens();
  $('avisoEdit').classList.add('on'); $('bExcluir').hidden = false; $('bCancelar').hidden = false;
  $('bSalvar').textContent = 'Salvar alterações'; renderChips(); irAba('lancar');
}
function salvarGasto() {
  const credito = $('fPag').value === 'Crédito';
  const valor = r2(parseValor($('fValor').value));
  const parcelas = credito ? Math.max(1, Math.min(48, Number($('fParc').value) || 1)) : 1;
  const g = {
    data: $('fData').value, descricao: limpa($('fDesc').value, 120), local: canonico(S.locais, $('fLocal').value, 80),
    valor, categoria: S.cat, pagamento: $('fPag').value, quem: S.quem, parcelas,
    valorParcela: r2(valor / parcelas), cartao: credito ? canonico(S.cartoes, $('fCartao').value, 40) : ''
  };
  if (S.itens.length) g.itens = S.itens.slice(0, 80).map((i) => ({ n: limpa(i.n, 60), v: r2(Number(i.v) || 0) }));
  if (!(valor > 0) || valor >= 1000000) { toast('Informe o valor', true); M.erro($('fValor')); return; }
  if (!g.descricao) { toast('Diga o que comprou', true); M.erro($('fDesc')); return; }
  if (!CATEGORIAS.includes(g.categoria)) { toast('Escolha a categoria', true); M.erro($('fCat')); return; }
  if (!PESSOAS.includes(g.quem)) { toast('Escolha quem gastou', true); M.erro($('fQuem')); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g.data)) { toast('Informe a data', true); return; }
  if (!PAGAMENTOS.includes(g.pagamento)) { toast('Escolha o pagamento', true); return; }
  const era = S.editId, id = era || doc(collection(db, 'gastos')).id;
  const antigo = era ? S.gastos.find((x) => x.id === era) : null;
  g.criadoPor = antigo && antigo._criadoPor ? antigo._criadoPor : (S.user.email || '').toLowerCase();
  g.atualizadoEm = serverTimestamp();
  // setDoc sem "merge": o documento fica exatamente com esses campos (as regras conferem cada um).
  setDoc(doc(db, 'gastos', id), g).catch((e) => { console.error(e); toast('Não salvou: ' + (e.code === 'permission-denied' ? 'sem permissão' : 'erro'), true); });
  M.haptic('sucesso');
  toast(era ? 'Gasto atualizado ✓' : 'Gasto salvo ✓' + (navigator.onLine ? '' : ' (envia quando tiver internet)'));
  limparForm();
  requestAnimationFrame(() => { const el = document.querySelector('#ultimos [data-id="' + id + '"]'); if (el) M.highlight(el); });
}
function excluirGasto() {
  if (!S.editId || !confirm('Excluir este gasto?')) return;
  deleteDoc(doc(db, 'gastos', S.editId)).catch(() => toast('Não excluiu', true));
  toast('Gasto excluído'); limparForm();
}

/* ================= LEITOR DE COMPROVANTE ================= */
function renderItens() {
  const box = $('boxItens'); box.hidden = !S.itens.length;
  $('listaItens').innerHTML = S.itens.map((i) => '<li><span>' + esc(i.n) + '</span><span>' + BRL(Number(i.v) || 0) + '</span></li>').join('');
}
function carregarImagem(file) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('imagem')); };
    img.src = url;
  });
}
function desenhar(img, max) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, c.width, c.height); return { c, ctx };
}
let jsqrPromessa = null;
function carregarJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsqrPromessa) jsqrPromessa = new Promise((ok) => {
    const s = document.createElement('script'); s.src = 'jsqr.js'; s.onload = () => ok(window.jsQR || null); s.onerror = () => ok(null);
    document.head.appendChild(s);
  });
  return jsqrPromessa;
}
// Procura o QR Code da NFC-e na foto. Só aceita endereço oficial (.gov.br).
async function acharQR(img) {
  const ler = await carregarJsQR(); if (!ler) return '';
  for (const tam of [1000, 1600, 700]) {
    try {
      const { c, ctx } = desenhar(img, tam); const d = ctx.getImageData(0, 0, c.width, c.height);
      const r = ler(d.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      if (r && /^https?:\/\/[a-z0-9.-]+\.gov\.br([/?]|$)/i.test(r.data.trim())) return r.data.trim().slice(0, 1000);
    } catch (e) { /* tenta o próximo tamanho */ }
  }
  return '';
}
async function lerComprovante(file) {
  if (!file || !LEITOR_URL) return;
  if (!navigator.onLine) { toast('Precisa de internet para ler o comprovante', true); return; }
  const b = $('bLer'), txtBotao = b.textContent;
  b.classList.add('lendo'); b.textContent = 'Lendo comprovante'; b.setAttribute('aria-busy', 'true');
  try {
    const img = await carregarImagem(file);
    const qr = await acharQR(img);
    const { c } = desenhar(img, 1600);
    const imagem = c.toDataURL('image/jpeg', 0.82).split(',')[1];
    const token = await auth.currentUser.getIdToken();
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 60000);
    const resp = await fetch(LEITOR_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token, imagem, qr }), signal: ctrl.signal, redirect: 'follow' });
    clearTimeout(t);
    const j = await resp.json();
    if (!j.ok) { toast(j.erro || 'Não consegui ler', true); M.erro(b); return; }
    preencherLido(j.dados);
  } catch (e) {
    console.error(e); toast(e.name === 'AbortError' ? 'Demorou demais. Tente de novo.' : 'Não consegui ler agora. Tente de novo.', true); M.erro(b);
  } finally { b.classList.remove('lendo'); b.textContent = txtBotao; b.removeAttribute('aria-busy'); }
}
function preencherLido(d) {
  if (!d || !d.valor) { toast('Não achei o valor. Tire outra foto, mais de perto e com luz.', true); return; }
  if (!S.editId) limparForm();
  $('fValor').value = d.valor.toFixed(2).replace('.', ',');
  if (d.descricao) $('fDesc').value = d.descricao;
  if (d.local) $('fLocal').value = canonico(S.locais, d.local, 80);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d.data) && d.data <= hoje()) $('fData').value = d.data;
  if (PAGAMENTOS.includes(d.pagamento)) $('fPag').value = d.pagamento;
  if (d.pagamento === 'Crédito') {
    const cards = S.cards.filter((x) => x.nome);
    if (!$('fCartao').value && cards.length === 1) $('fCartao').value = cards[0].nome;
    $('fParc').value = String(Math.max(1, Math.min(24, d.parcelas || 1)));
  }
  if (CATEGORIAS.includes(d.categoria)) S.cat = d.categoria;
  S.itens = (d.itens || []).slice(0, 80); renderItens();
  toggleCredito(); renderChips();
  const form = document.querySelector('#a-lancar .form'); form.classList.remove('lido'); void form.offsetWidth; form.classList.add('lido');
  window.scrollTo({ top: 0, behavior: M.reduced ? 'auto' : 'smooth' });
  M.haptic('sucesso');
  toast((d.fonte === 'nfce' ? 'Nota fiscal lida ✓' : 'Comprovante lido ✓') + ' Confira e toque em Salvar');
}

/* ================= LISTAS ================= */
function itemHtml(g) {
  const extra = [g.local, g.categoria, g.cartao ? g.pagamento + ' ' + g.cartao : g.pagamento].filter(Boolean).join(' · ');
  return '<button type="button" class="item" data-edita="' + esc(g.id) + '" data-id="' + esc(g.id) + '"><div><div class="d">' + esc(g.descricao) +
    (g._pend ? '<span class="pend">⏳</span>' : '') + '</div><div class="s">' + esc(extra) +
    (g.parcelas > 1 ? ' · <span class="parc">' + g.parcelas + 'x de ' + BRL(g.valorParcela) + '</span>' : '') + (g.itens.length ? ' · 🧾 ' + g.itens.length + (g.itens.length > 1 ? ' itens' : ' item') : '') + '</div>' + tag(g.quem) +
    '</div><div class="v">' + BRL(g.valor) + '</div></button>';
}
const ordenados = () => S.gastos.slice().sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
function renderUltimos() {
  const u = ordenados().slice(0, 5);
  $('ultimos').innerHTML = u.length ? u.map(itemHtml).join('') : '<div class="vazio">Nenhum gasto ainda. Lance o primeiro aí em cima!</div>';
  $('ultimos').classList.add('m-in');
}
function chipsFiltro(el, atual, tipo) {
  $(el).innerHTML = ['Todos'].concat(PESSOAS).map((p) => '<button type="button" class="' + (p === atual ? 'on' : '') + '" data-filtro="' + tipo + '" data-v="' + esc(p) + '">' + esc(p) + '</button>').join('');
}
function renderLista() {
  $('lMes').textContent = nomeMes(S.mesLista);
  chipsFiltro('lQuem', S.filtroLista, 'lista');
  const q = norm($('lBusca').value);
  const itens = ordenados().filter((g) => g.data.slice(0, 7) === S.mesLista && (S.filtroLista === 'Todos' || g.quem === S.filtroLista) &&
    (!q || norm(g.descricao + ' ' + g.local).includes(q)));
  const tot = itens.reduce((s, g) => s + g.valor, 0);
  $('lTotal').textContent = itens.length ? itens.length + ' gasto(s) · total ' + BRL(tot) : '';
  if (!itens.length) { $('lItens').innerHTML = '<div class="vazio">Nenhum gasto neste mês.</div>'; $('lItens').classList.add('m-in'); return; }
  let html = '', dia = null, grupo = [];
  const fecha = () => { if (!grupo.length) return; const s = grupo.reduce((a, g) => a + g.valor, 0);
    html += '<div class="dia"><span>' + nomeDia(dia) + '</span><span>' + BRL(s) + '</span></div>' + grupo.map(itemHtml).join(''); grupo = []; };
  itens.forEach((g) => { if (g.data !== dia) { fecha(); dia = g.data; } grupo.push(g); });
  fecha();
  $('lItens').innerHTML = html; $('lItens').classList.add('m-in');
}

/* ================= COMPETÊNCIA (em que mês cada valor conta) ================= */
function competencias() {
  const out = [];
  S.gastos.forEach((g) => {
    const n = g.parcelas || 1, mf = g.pagamento === 'Crédito' ? mesFatura(g.cartao, g.data) : null;
    if (n > 1) {
      const base = mf || somaMes(g.data.slice(0, 7), 1);
      for (let i = 0; i < n; i++) {
        const v = i < n - 1 ? g.valorParcela : r2(g.valor - g.valorParcela * (n - 1));
        out.push(Object.assign({}, g, { mes: somaMes(base, i), valor: v, parc: (i + 1) + '/' + n }));
      }
    } else out.push(Object.assign({}, g, { mes: mf || g.data.slice(0, 7), parc: '' }));
  });
  const limite = somaMes(mesAtual(), 24);
  S.fixos.forEach((f) => {
    if (!/^\d{4}-\d{2}$/.test(f.inicio || '')) return;
    const fim = f.fim || limite; let m = f.inicio, guard = 0;
    while (m <= fim && guard < 600) {
      const mc = f.pagamento === 'Crédito' ? (mesFatura(f.cartao, m + '-' + pad(Math.min(Number(f.dia) || 1, diasNoMes(m)))) || m) : m;
      out.push({ id: f.id, descricao: f.nome, local: '', valor: Number(f.valor) || 0, categoria: f.categoria, pagamento: f.pagamento,
        cartao: f.cartao || '', quem: f.quem, mes: mc, parc: '', fixo: true, dia: Number(f.dia) || 1 });
      m = somaMes(m, 1); guard++;
    }
  });
  return out;
}

/* ================= FIXOS ================= */
const ativoNoMes = (f, m) => f.inicio && f.inicio <= m && (!f.fim || f.fim >= m);
function renderChipsFixo() {
  $('xCat').innerHTML = CATEGORIAS.map((c) => '<button type="button" class="' + (c === S.xcat ? 'on' : '') + '" data-xcat="' + esc(c) + '">' + esc(c) + '</button>').join('');
  $('xQuem').innerHTML = PESSOAS.map((p) => '<button type="button" class="' + (p === S.xquem ? 'on' : '') + '" data-xquem="' + esc(p) + '">' + esc(p) + '</button>').join('');
}
function toggleCredFixo() { $('xBoxCred').hidden = $('xPag').value !== 'Crédito'; }
function limparFixo() {
  S.xedit = null; S.xcat = 'Contas fixas'; S.xquem = 'Os dois';
  $('xNome').value = ''; $('xValor').value = ''; $('xDia').value = '10'; $('xPag').selectedIndex = 0; $('xCartao').value = '';
  $('xInicio').value = mesAtual(); toggleCredFixo();
  $('xTitulo').textContent = 'Nova assinatura ou conta fixa'; $('xSalvar').textContent = 'Salvar fixo';
  $('xAviso').classList.remove('on'); ['xEncerrar', 'xExcluir', 'xCancelar', 'xNota'].forEach((i) => { $(i).hidden = true; });
  renderChipsFixo();
}
function editarFixo(id) {
  const f = S.fixos.find((x) => x.id === id); if (!f) return;
  S.xedit = id; S.xcat = f.categoria; S.xquem = f.quem;
  $('xNome').value = f.nome; $('xValor').value = Number(f.valor).toFixed(2).replace('.', ','); $('xDia').value = String(f.dia);
  $('xPag').value = f.pagamento; $('xCartao').value = f.cartao || ''; $('xInicio').value = f.inicio; toggleCredFixo();
  $('xTitulo').textContent = 'Editar ' + f.nome; $('xSalvar').textContent = 'Salvar alterações';
  $('xAviso').classList.add('on'); $('xExcluir').hidden = false; $('xCancelar').hidden = false; $('xNota').hidden = false;
  $('xEncerrar').hidden = !!f.fim;
  renderChipsFixo(); $('xNome').scrollIntoView({ block: 'center', behavior: M.reduced ? 'auto' : 'smooth' });
}
// Ao sair, apaga a cópia local dos dados guardada no aparelho
async function sairLimpando() {
  try { S.unsub.forEach((f) => f()); S.unsub = []; } catch (e) {}
  try { await signOut(auth); } catch (e) {}
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch (e) {}
  location.reload();
}
function dadosFixo(base) {
  return { nome: base.nome, valor: base.valor, dia: base.dia, categoria: base.categoria, pagamento: base.pagamento, cartao: base.cartao,
    quem: base.quem, inicio: base.inicio, fim: base.fim || '', criadoPor: base.criadoPor || (S.user.email || '').toLowerCase(), atualizadoEm: serverTimestamp() };
}
function salvarFixo() {
  const credito = $('xPag').value === 'Crédito';
  const f = { nome: limpa($('xNome').value, 60), valor: r2(parseValor($('xValor').value)), dia: Math.max(1, Math.min(31, Number($('xDia').value) || 1)),
    pagamento: $('xPag').value, cartao: credito ? canonico(S.cartoes, $('xCartao').value, 40) : '', categoria: S.xcat, quem: S.xquem,
    inicio: /^\d{4}-\d{2}$/.test($('xInicio').value) ? $('xInicio').value : mesAtual(), fim: '' };
  if (!f.nome) { toast('Informe o nome', true); M.erro($('xNome')); return; }
  if (!(f.valor > 0) || f.valor >= 1000000) { toast('Informe o valor', true); M.erro($('xValor')); return; }
  if (!CATEGORIAS.includes(f.categoria)) { toast('Escolha a categoria', true); return; }
  if (!PAGAMENTOS.includes(f.pagamento) || !PESSOAS.includes(f.quem)) { toast('Confira pagamento e de quem é', true); return; }
  if (S.xedit) {
    const velho = S.fixos.find((x) => x.id === S.xedit); const atual = mesAtual();
    if (velho && Number(velho.valor) !== f.valor && velho.inicio < atual) {
      // valor mudou: o antigo termina no mês passado e um novo começa neste mês
      setDoc(doc(db, 'fixos', velho.id), dadosFixo(Object.assign({}, velho, { fim: somaMes(atual, -1) }))).catch(() => toast('Não salvou', true));
      setDoc(doc(collection(db, 'fixos')), dadosFixo(Object.assign({}, f, { inicio: atual, fim: velho.fim || '' }))).catch(() => toast('Não salvou', true));
    } else {
      setDoc(doc(db, 'fixos', S.xedit), dadosFixo(Object.assign({}, f, { fim: velho ? velho.fim || '' : '', criadoPor: velho && velho.criadoPor }))).catch(() => toast('Não salvou', true));
    }
  } else {
    setDoc(doc(collection(db, 'fixos')), dadosFixo(f)).catch(() => toast('Não salvou', true));
  }
  M.haptic('sucesso'); toast(S.xedit ? 'Fixo atualizado ✓' : 'Fixo salvo ✓'); limparFixo();
}
function encerrarFixo() {
  const f = S.fixos.find((x) => x.id === S.xedit);
  if (!f || !confirm('Cancelar? Conta até este mês e para a partir do próximo.')) return;
  setDoc(doc(db, 'fixos', f.id), dadosFixo(Object.assign({}, f, { fim: mesAtual() }))).catch(() => toast('Não salvou', true));
  toast('Assinatura cancelada'); limparFixo();
}
function excluirFixo() {
  if (!S.xedit || !confirm('Excluir de vez? Some também dos meses passados.')) return;
  deleteDoc(doc(db, 'fixos', S.xedit)).catch(() => toast('Não excluiu', true));
  toast('Fixo excluído'); limparFixo();
}
function fixoHtml(f) {
  const extra = [f.categoria, f.cartao ? f.pagamento + ' ' + f.cartao : f.pagamento].filter(Boolean).join(' · ');
  return '<button type="button" class="item" data-edita-fixo="' + esc(f.id) + '"><div><div class="d">' + esc(f.nome) + '</div><div class="s">Dia ' + esc(f.dia) +
    ' · ' + esc(extra) + (f.fim ? ' · até ' + nomeMes(f.fim) : ' · desde ' + nomeMes(f.inicio)) + '</div>' + tag(f.quem) +
    '</div><div class="v">' + BRL(Number(f.valor)) + '</div></button>';
}
function renderFixos() {
  const m = mesAtual();
  const ativos = S.fixos.filter((f) => !f.fim || f.fim >= m).sort((a, b) => a.dia - b.dia);
  const antigos = S.fixos.filter((f) => f.fim && f.fim < m);
  const noMes = S.fixos.filter((f) => ativoNoMes(f, m));
  $('xTotal').textContent = BRL(noMes.reduce((s, f) => s + Number(f.valor), 0));
  $('xQtd').textContent = noMes.length ? noMes.length + ' fixo(s) contando em ' + nomeMes(m) : 'Nenhum fixo cadastrado ainda';
  let html = '';
  if (ativos.length) html += '<h2 class="secao">Ativos</h2>' + ativos.map(fixoHtml).join('');
  if (antigos.length) html += '<h2 class="secao">Encerrados</h2>' + antigos.map(fixoHtml).join('');
  $('xLista').innerHTML = html; $('xLista').classList.add('m-in');
}

/* ================= CARTÕES (cadastro) ================= */
function preencheCartao() {
  const c = S.cards.find((x) => norm(x.nome) === norm($('cNome').value));
  if (c) { $('cFech').value = String(c.fechamento); $('cVenc').value = String(c.vencimento || ''); }
}
function salvarCartao() {
  const nome = canonico(S.cartoes, $('cNome').value, 40), fech = Number($('cFech').value), venc = Number($('cVenc').value);
  if (!nome) { toast('Informe o cartão', true); M.erro($('cNome')); return; }
  if (!fech || !venc) { toast('Escolha fechamento e vencimento', true); return; }
  const existente = S.cards.find((x) => norm(x.nome) === norm(nome));
  const id = existente ? existente.id : doc(collection(db, 'cartoes')).id;
  setDoc(doc(db, 'cartoes', id), { nome: existente ? existente.nome : nome, fechamento: fech, vencimento: venc, atualizadoEm: serverTimestamp() })
    .catch(() => toast('Não salvou', true));
  toast('Cartão salvo ✓'); M.haptic('sucesso');
  $('cNome').value = ''; $('cFech').value = ''; $('cVenc').value = '';
}
function removerDatas(id) {
  const c = S.cards.find((x) => x.id === id);
  if (!c || !confirm('Remover as datas de ' + c.nome + '? As compras voltam para a regra padrão.')) return;
  deleteDoc(doc(db, 'cartoes', id)).catch(() => toast('Não removeu', true)); toast('Datas removidas');
}
function renderCartoes() {
  const html = S.cartoes.map((x) => {
    const c = cardCfg(x.nome);
    return '<div class="lin"><button type="button" class="nome-cartao" data-cartao-nome="' + esc(x.nome) + '"><b>' + esc(x.nome) + '</b> ' +
      (c ? '· fecha dia ' + esc(c.fechamento) + ' · vence dia ' + esc(c.vencimento) : '· <b style="color:#c4001d">sem datas, toque para cadastrar</b>') +
      '</button>' + (c ? '<button type="button" class="btn-mini" data-remove-cartao="' + esc(c.id) + '">remover</button>' : '') + '</div>';
  }).join('');
  $('cLista').innerHTML = html || '<p class="e-suave nota">Nenhum cartão ainda.</p>';
}

/* ================= PAINEL ================= */
function agrupa(lista, campo) {
  const m = {}; lista.forEach((g) => { const k = g[campo] || '—'; m[k] = (m[k] || 0) + g.valor; });
  return Object.keys(m).map((k) => ({ k, v: m[k] })).sort((a, b) => b.v - a.v);
}
const CORES = { 'Vitor': '#00d1ff', 'Vitória': '#ff3d7f', 'Os dois': '#ffe600' };
function barras(titulo, arr, total, cores, limite) {
  if (!arr.length) return '';
  if (limite) arr = arr.slice(0, limite);
  const max = arr[0].v || 1;
  return '<div class="e-card"><h3>' + esc(titulo) + '</h3>' + arr.map((x) => {
    const pct = total ? Math.round(x.v / total * 100) : 0;
    return '<div class="bar"><div class="t"><span>' + esc(x.k) + '</span><span>' + BRL(x.v) + ' <span class="pct">' + pct + '%</span></span></div>' +
      '<div class="b"><i style="width:' + (x.v / max * 100).toFixed(1) + '%;' + (cores && cores[x.k] ? 'background:' + cores[x.k] : '') + '"></i></div></div>';
  }).join('') + '</div>';
}
function dadosMes(m, filtro) {
  const comps = competencias().filter((g) => filtro === 'Todos' || g.quem === filtro);
  return comps.filter((g) => g.mes === m);
}
function renderPainel() {
  $('pMes').textContent = nomeMes(S.mesPainel);
  chipsFiltro('pQuem', S.filtroPainel, 'painel');
  const comps = competencias().filter((g) => S.filtroPainel === 'Todos' || g.quem === S.filtroPainel);
  const doMes = (m) => comps.filter((g) => g.mes === m);
  const soma = (l) => l.reduce((s, g) => s + g.valor, 0);
  const atual = doMes(S.mesPainel), ant = doMes(somaMes(S.mesPainel, -1));
  const tot = soma(atual), totAnt = soma(ant);

  let futuro = '';
  for (let k = 1; k <= 6; k++) {
    const mk = somaMes(S.mesPainel, k), pf = doMes(mk).filter((g) => g.parc || g.fixo), sf = soma(pf);
    const np = pf.filter((g) => g.parc).length, nf = pf.length - np;
    const det = [np ? np + ' parcela' + (np > 1 ? 's' : '') : '', nf ? nf + ' fixo' + (nf > 1 ? 's' : '') : ''].filter(Boolean).join(' + ');
    if (sf > 0) futuro += '<div class="lin"><span>' + mesCurto(mk) + '</span><span>' + BRL(sf) + ' <span class="pct">(' + det + ')</span></span></div>';
  }
  const htmlFut = futuro ? '<div class="e-card"><h3>Já comprometido</h3><p class="e-suave nota" style="margin:0 0 4px">parcelas + fixos dos próximos meses</p>' + futuro + '</div>' : '';
  if (!atual.length) { $('pConteudo').innerHTML = '<div class="vazio">Nenhum gasto neste mês' + (totAnt ? ' (mês anterior: ' + BRL(totAnt) + ')' : '') + '.</div>' + htmlFut; $('pConteudo').classList.add('m-in'); return; }

  let comp = 'Sem gastos no mês anterior para comparar';
  if (totAnt > 0) { const dif = (tot - totAnt) / totAnt * 100; comp = '<span class="' + (dif > 0 ? 'up' : 'down') + '">' + (dif > 0 ? '▲ ' : '▼ ') + Math.abs(dif).toFixed(0) + '%</span> vs. mês anterior (' + BRL(totAnt) + ')'; }
  const dias = S.mesPainel === mesAtual() ? new Date().getDate() : diasNoMes(S.mesPainel);
  const maior = atual.slice().sort((a, b) => b.valor - a.valor)[0];
  const parcMes = atual.filter((g) => g.parc), fixMes = atual.filter((g) => g.fixo);
  const inclui = [fixMes.length ? BRL(soma(fixMes)) + ' em fixos' : '', parcMes.length ? BRL(soma(parcMes)) + ' em parcelas' : ''].filter(Boolean).join(' e ');

  let html = '<div class="e-card destaque"><div class="rot">Total do mês</div><div class="big">' + BRL(tot) + '</div><div>' + comp + '</div>' +
    (inclui ? '<div class="e-suave nota">inclui ' + inclui + '</div>' : '') + '</div>' +
    '<div class="kpis"><div class="e-card"><div class="rot">Lançamentos</div><div class="k">' + atual.length + '</div></div>' +
    '<div class="e-card"><div class="rot">Média/dia</div><div class="k">' + BRL(tot / dias) + '</div></div>' +
    '<div class="e-card cheio"><div class="rot">Maior gasto</div><div class="k">' + BRL(maior.valor) + '</div><div class="e-suave">' + esc(maior.descricao) +
    (maior.parc ? ' (' + maior.parc + ')' : '') + (maior.local ? ' · ' + esc(maior.local) : '') + '</div></div></div>';
  if (S.filtroPainel === 'Todos') html += barras('Por pessoa', agrupa(atual, 'quem'), tot, CORES);
  html += barras('Por categoria', agrupa(atual, 'categoria'), tot);
  const comLocal = atual.filter((g) => g.local);
  html += barras('Onde mais gastamos', agrupa(comLocal, 'local'), soma(comLocal), null, 8);
  html += barras('Forma de pagamento', agrupa(atual, 'pagamento'), tot);
  const cred = atual.filter((g) => g.pagamento === 'Crédito');
  if (cred.length) html += barras('Faturas por cartão', agrupa(cred.map((g) => { const c = cardCfg(g.cartao);
    return Object.assign({}, g, { cartao: (g.cartao || 'Sem cartão') + (c ? ' · ' + txtFatura(c, S.mesPainel) : '') }); }), 'cartao'), soma(cred));
  if (parcMes.length) html += '<div class="e-card"><h3>Parcelas deste mês</h3>' + parcMes.map((g) =>
    '<div class="lin"><span>' + esc(g.descricao) + ' <span class="pct">' + g.parc + (g.cartao ? ' · ' + esc(g.cartao) : '') + '</span></span><span>' + BRL(g.valor) + '</span></div>').join('') + '</div>';
  if (fixMes.length) html += '<div class="e-card"><h3>Fixos deste mês</h3>' + fixMes.sort((a, b) => a.dia - b.dia).map((g) =>
    '<div class="lin"><span>' + esc(g.descricao) + ' <span class="pct">dia ' + g.dia + (g.cartao ? ' · ' + esc(g.cartao) : '') + '</span></span><span>' + BRL(g.valor) + '</span></div>').join('') + '</div>';
  html += htmlFut;
  $('pConteudo').innerHTML = html; $('pConteudo').classList.add('m-in');
}

/* Tela de conquista: ao abrir o Painel num mês novo, mostra o fechamento do mês anterior (1 vez por mês). */
function fechamentoDoMes() {
  if (!S.carregado.gastos || !S.carregado.fixos) return;
  const ant = somaMes(mesAtual(), -1), chave = 'gastos-fechamento-visto';
  let visto = ''; try { visto = localStorage.getItem(chave) || ''; } catch (e) {}
  if (visto === ant) return;
  const l = dadosMes(ant, 'Todos'); if (!l.length) return;
  try { localStorage.setItem(chave, ant); } catch (e) {}
  const tot = l.reduce((s, g) => s + g.valor, 0), cat = agrupa(l, 'categoria')[0];
  M.conquista({ titulo: nomeMes(ant).split(' ')[0] + ' fechado!', subtitulo: 'Maior categoria: ' + cat.k,
    itens: [{ valor: Math.round(tot), rotulo: 'reais no mês' }, { valor: l.length, rotulo: 'lançamentos' }, { valor: Math.round(cat.v), rotulo: 'reais em ' + cat.k }],
    botao: 'Ver o painel' });
}

/* ================= EXPORTAR ================= */
function exportar() {
  const cab = ['Data', 'Descrição', 'Local', 'Valor', 'Categoria', 'Pagamento', 'Cartão', 'Parcelas', 'Valor parcela', 'Quem gastou'];
  const csvCel = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const num = (n) => String(r2(n)).replace('.', ',');
  const linhas = [cab.map(csvCel).join(';')].concat(ordenados().map((g) => [g.data.split('-').reverse().join('/'), g.descricao, g.local, num(g.valor), g.categoria,
    g.pagamento, g.cartao, g.parcelas, num(g.valorParcela), g.quem].map(csvCel).join(';')));
  linhas.push('', ['FIXOS', 'Nome', 'Valor', 'Dia', 'Categoria', 'Pagamento', 'Cartão', 'Início', 'Fim', 'De quem'].map(csvCel).join(';'));
  S.fixos.forEach((f) => linhas.push(['', f.nome, num(Number(f.valor)), f.dia, f.categoria, f.pagamento, f.cartao, f.inicio, f.fim, f.quem].map(csvCel).join(';')));
  const blob = new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'gastos-' + hoje() + '.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  M.closeSheet(); toast('Arquivo baixado ✓');
}

/* ================= RENDER GERAL ================= */
function renderTudo(animar) {
  atualizaListasSug(); renderUltimos(); renderLista(); renderFixos(); renderCartoes(); renderPainel(); atualizaParcela();
  if (animar) { M.stagger($('ultimos')); M.stagger($('lItens')); M.stagger($('xLista')); M.stagger($('pConteudo')); }
}

/* ================= EVENTOS (sem JavaScript dentro do HTML) ================= */
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, a'); if (!t) return;
  const d = t.dataset;
  if (d.aba) { irAba(d.aba); return; }
  if (d.cat) { S.cat = d.cat; renderChips(); return; }
  if (d.quem) { S.quem = d.quem; renderChips(); return; }
  if (d.xcat) { S.xcat = d.xcat; renderChipsFixo(); return; }
  if (d.xquem) { S.xquem = d.xquem; renderChipsFixo(); return; }
  if (d.edita) { editar(d.edita); return; }
  if (d.editaFixo) { editarFixo(d.editaFixo); return; }
  if (d.escolhe) { const k = d.escolhe, it = (S.sugs[k] || [])[Number(d.i)]; if (it) $(SUG[k].inp).value = it.nome; fechaSug(k);
    if (k === 'cartao') atualizaParcela(); if (k === 'cartaoC') preencheCartao(); return; }
  if (d.fechaSug) { fechaSug(d.fechaSug); return; }
  if (d.filtro) { if (d.filtro === 'lista') { S.filtroLista = d.v; renderLista(); M.stagger($('lItens')); } else { S.filtroPainel = d.v; renderPainel(); M.stagger($('pConteudo')); } return; }
  if (d.cartaoNome) { $('cNome').value = d.cartaoNome; $('cFech').value = ''; $('cVenc').value = ''; preencheCartao(); $('cNome').scrollIntoView({ block: 'center' }); return; }
  if (d.removeCartao) { removerDatas(d.removeCartao); return; }
  switch (d.acao) {
    case 'modo-login': setModo(d.modo); break;
    case 'login': fazerLogin(); break;
    case 'esqueci': esqueci(); break;
    case 'ja-confirmei': (async () => { try { await reload(auth.currentUser); await auth.currentUser.getIdToken(true); } catch (err) {}
      if (auth.currentUser && auth.currentUser.emailVerified) { S.user = auth.currentUser; S.nome = USUARIOS[(auth.currentUser.email || '').toLowerCase()]; iniciarApp(); }
      else toast('Ainda não confirmado. Abra o link do e-mail.', true); })(); break;
    case 'reenviar': if (auth.currentUser) sendEmailVerification(auth.currentUser, { url: location.origin + location.pathname }).then(() => toast('E-mail reenviado ✓')).catch((err) => toast(erroAuth(err), true)); break;
    case 'sair': M.closeSheet(); sairLimpando(); break;
    case 'mais': M.openSheet('#folhaMais'); break;
    case 'exportar': exportar(); break;
    case 'salvar-gasto': salvarGasto(); break;
    case 'ler-comprovante': $('fFoto').value = ''; $('fFoto').click(); break;
    case 'tirar-itens': S.itens = []; renderItens(); break;
    case 'excluir-gasto': excluirGasto(); break;
    case 'limpar-gasto': limparForm(); break;
    case 'salvar-fixo': salvarFixo(); break;
    case 'encerrar-fixo': encerrarFixo(); break;
    case 'excluir-fixo': excluirFixo(); break;
    case 'limpar-fixo': limparFixo(); break;
    case 'salvar-cartao': salvarCartao(); break;
    case 'mes': if (d.qual === 'lista') { S.mesLista = somaMes(S.mesLista, Number(d.d)); renderLista(); M.stagger($('lItens')); }
      else { S.mesPainel = somaMes(S.mesPainel, Number(d.d)); renderPainel(); M.stagger($('pConteudo')); } break;
  }
});
// Sugestões: abrir ao focar/digitar, fechar ao sair do campo
document.addEventListener('focusin', (e) => { const k = e.target.dataset && e.target.dataset.sug; if (k) sugerir(k); });
document.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.sug; if (k) sugerir(k);
  if (['fValor', 'fCartao'].includes(e.target.id)) atualizaParcela();
  if (e.target.id === 'lBusca') renderLista();
});
document.addEventListener('focusout', (e) => {
  const k = e.target.dataset && e.target.dataset.sug; if (!k) return;
  setTimeout(() => { fechaSug(k); if (k === 'cartao') atualizaParcela(); if (k === 'cartaoC') preencheCartao(); }, 200);
});
// Toque nas sugestões sem perder o foco antes do clique
document.addEventListener('pointerdown', (e) => { if (e.target.closest('.sugbox')) e.preventDefault(); });
document.addEventListener('change', (e) => {
  if (e.target.id === 'fPag') toggleCredito();
  if (e.target.id === 'fParc' || e.target.id === 'fData') atualizaParcela();
  if (e.target.id === 'xPag') toggleCredFixo();
  if (e.target.id === 'fFoto') lerComprovante(e.target.files && e.target.files[0]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && ['lEmail', 'lSenha', 'lSenha2'].includes(e.target.id)) fazerLogin();
});

/* ---------------- app instalável + funciona sem internet ---------------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
