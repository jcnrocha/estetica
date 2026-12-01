const lista = document.getElementById('lista');
const busca = document.getElementById('busca');
let pacientes = [];
let ativos = true;

async function carregar() {
  const { data, error } = await db
    .from('paciente')
    .select('id, nome, cpf, data_nascimento, whatsapp, telefone')
    .eq('ativo', ativos)
    .order('nome');

  if (error) {
    console.error(error);
    lista.innerHTML = '<p class="vazio">Não foi possível carregar os pacientes.</p>';
    return;
  }
  pacientes = data;
  mostrar();
}

function mostrar() {
  const termo = busca.value.trim().toLowerCase();
  const digitos = termo.replace(/\D/g, '');
  const numeros = (t) => (t || '').replace(/\D/g, '');

  const filtrados = pacientes.filter((p) =>
    p.nome.toLowerCase().includes(termo) ||
    (digitos && (numeros(p.cpf).includes(digitos) ||
                 numeros(p.whatsapp).includes(digitos) ||
                 numeros(p.telefone).includes(digitos)))
  );

  if (filtrados.length === 0) {
    if (pacientes.length > 0) {
      lista.innerHTML = '<p class="vazio">Nenhum paciente encontrado.</p>';
    } else if (ativos) {
      lista.innerHTML = '<div class="vazio"><p>Cadastre seu primeiro paciente.</p><br>' +
                        '<a class="botao" href="paciente-cadastro.html">Novo paciente</a></div>';
    } else {
      lista.innerHTML = '<p class="vazio">Nenhum paciente inativo.</p>';
    }
    return;
  }

  lista.innerHTML = filtrados.map((p) => `
    <a class="item" href="paciente-ficha.html?id=${p.id}">
      <span class="avatar">${esc(iniciais(p.nome))}</span>
      <span class="info">
        <strong>${esc(p.nome)}</strong>
        <small>${esc([idade(p.data_nascimento), formatarFone(p.whatsapp || p.telefone)].filter(Boolean).join(' · '))}</small>
      </span>
      <i class="ti ti-chevron-right"></i>
    </a>`).join('');
}

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((c) => c.classList.remove('ativo'));
    chip.classList.add('ativo');
    ativos = chip.dataset.ativo === 'true';
    carregar();
  });
});

busca.addEventListener('input', mostrar);

exigirLogin().then((ok) => { if (ok) carregar(); });
