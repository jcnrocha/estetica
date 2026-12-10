const form = document.getElementById('form');
const msg = document.getElementById('msg');

async function carregar() {
  const { data } = await db.auth.getUser();
  document.getElementById('email').textContent = data.user?.email ?? '';
  const clinica = await minhaClinica();
  document.getElementById('clinica').textContent = clinica?.nome ?? '';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.className = 'msg-erro';
  const senha = document.getElementById('senha').value;
  const confirma = document.getElementById('confirma').value;

  if (senha !== confirma) {
    msg.textContent = 'As duas senhas não são iguais.';
    return;
  }

  const { error } = await db.auth.updateUser({ password: senha });
  if (error) {
    console.error(error);
    msg.textContent = error.code === 'same_password'
      ? 'A nova senha precisa ser diferente da atual.'
      : 'Não foi possível trocar a senha. Tente de novo.';
    return;
  }
  form.reset();
  msg.className = 'msg-ok';
  msg.textContent = 'Senha trocada.';
});

document.getElementById('sair').addEventListener('click', sair);

exigirLogin().then((ok) => { if (ok) carregar(); });
