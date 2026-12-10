// marca da tela de Início vem da tabela clinica (D73)
function quebrarNome(nome) {
  const partes = nome.split(' ');
  const meio = Math.ceil(partes.length / 2);
  return `${esc(partes.slice(0, meio).join(' '))}<br>${esc(partes.slice(meio).join(' '))}`;
}

exigirLogin().then(async (ok) => {
  if (!ok) return;
  const clinica = await minhaClinica();
  document.getElementById('monograma').textContent = clinica.monograma || '';
  document.getElementById('nome-clinica').innerHTML = quebrarNome(clinica.nome);
  document.getElementById('sub-clinica').textContent = clinica.subtitulo || '';
  if (clinica.foto) {
    const foto = document.getElementById('foto-clinica');
    foto.src = clinica.foto;
    foto.hidden = false;
  }
});
