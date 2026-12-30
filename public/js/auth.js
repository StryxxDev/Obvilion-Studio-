let mode = 'login';
const form = $('#form');

function setMode(m) {
  mode = m;
  const reg = m === 'register';
  $('#t-login').setAttribute('aria-selected', String(!reg));
  $('#t-reg').setAttribute('aria-selected', String(reg));
  $('#f-user').hidden = !reg;
  $('#title').textContent = reg ? 'Criar conta' : 'Entrar';
  $('#submit').textContent = reg ? 'Criar conta' : 'Entrar';
  form.password.autocomplete = reg ? 'new-password' : 'current-password';
  $('#err').textContent = '';
}

function nextUrl() {
  const n = new URLSearchParams(location.search).get('next') || '/';
  return n.startsWith('/') && !n.startsWith('//') ? n : '/';
}

const OAUTH_ERRORS = {
  discord_off: 'O login com Discord ainda não foi configurado neste servidor.',
  discord_negado: 'Você cancelou o login com Discord.',
  discord_estado: 'A sessão do login expirou. Tente de novo.',
  discord_falha: 'Não foi possível entrar com o Discord agora. Tente de novo em instantes.'
};

function setupDiscord() {
  const btn = $('#discord-btn');
  btn.href = '/api/auth/discord?next=' + encodeURIComponent(nextUrl());
  const ic = $('#discord-ic');
  ic.replaceWith(icon('discord', 20));
  api('/auth/providers').then((p) => { $('#oauth').hidden = !p.discord; }).catch(() => {});
  const code = new URLSearchParams(location.search).get('erro');
  if (code && OAUTH_ERRORS[code]) $('#err').textContent = OAUTH_ERRORS[code];
}

$('#t-login').addEventListener('click', () => setMode('login'));
$('#t-reg').addEventListener('click', () => setMode('register'));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#submit');
  btn.disabled = true;
  $('#err').textContent = '';
  const body = { email: form.email.value, password: form.password.value };
  if (mode === 'register') body.username = form.username.value;
  try {
    await api('/auth/' + mode, { method: 'POST', json: body });
    location.href = nextUrl();
  } catch (err) {
    $('#err').textContent = err.message;
    btn.disabled = false;
  }
});

setupDiscord();
mountAuth($('#auth-slot'));
