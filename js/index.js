db.auth.getSession().then(({ data }) => {
  if (data.session) location.href = 'paciente-lista.html';
});

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('msg');
  const botao = e.target.querySelector('button');
  msg.textContent = '';
  botao.disabled = true;
  botao.textContent = 'Entrando…';

  const { error } = await db.auth.signInWithPassword({
    email: document.getElementById('email').value,
    password: document.getElementById('senha').value
  });

  if (error) {
    console.error(error);
    msg.textContent = error.status === 400
      ? 'E-mail ou senha incorretos.'
      : 'Não foi possível conectar. Tente de novo.';
    botao.disabled = false;
    botao.textContent = 'Entrar';
    return;
  }
  location.href = 'paciente-lista.html';
});
