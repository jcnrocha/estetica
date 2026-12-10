db.auth.getSession().then(({ data }) => {
  if (data.session) location.href = 'inicio.html';
});

// marca da clínica pelo link ?c=codigo, ou pelo último código usado neste aparelho (D73, opção C)
async function mostrarMarca() {
  let codigo = new URLSearchParams(location.search).get('c');
  try {
    if (codigo) localStorage.setItem('codigoClinica', codigo);
    else codigo = localStorage.getItem('codigoClinica');
  } catch (e) { /* sem armazenamento: só o link vale */ }
  if (!codigo) return;
  const { data, error } = await db.rpc('marca_clinica', { cod: codigo });
  if (error || !data || data.length === 0) return;
  document.getElementById('marca').textContent = data[0].monograma || '';
  document.getElementById('nome-marca').textContent = data[0].nome;
  document.title = `Entrar | ${data[0].nome}`;
}
mostrarMarca();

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
  try { sessionStorage.removeItem('clinica'); } catch (e) { /* ignora */ }
  location.href = 'inicio.html';
});
