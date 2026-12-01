const id = new URLSearchParams(location.search).get('id');
const form = document.getElementById('form');
const msg = document.getElementById('msg');
const btnInativar = document.getElementById('inativar');
const SO_NUMEROS = ['cpf', 'whatsapp', 'telefone', 'cep', 'emergencia_fone'];
let ativo = true;

async function carregar() {
  const { data, error } = await db.from('paciente').select('*').eq('id', id).single();
  if (error) {
    console.error(error);
    msg.textContent = 'Paciente não encontrado.';
    return;
  }
  for (const [campo, valor] of Object.entries(data)) {
    const c = form.elements[campo];
    if (!c) continue;
    if (c.type === 'checkbox') c.checked = valor;
    else c.value = valor ?? '';
  }
  ativo = data.ativo;
  document.getElementById('titulo').textContent = 'Editar paciente';
  document.querySelector('.voltar').href = `paciente-ficha.html?id=${id}`;
  btnInativar.textContent = ativo ? 'Inativar paciente' : 'Reativar paciente';
  btnInativar.hidden = false;
}

function lerFormulario() {
  const dados = {};
  for (const c of form.elements) {
    if (!c.name) continue;
    if (c.type === 'checkbox') {
      dados[c.name] = c.checked;
    } else {
      let v = c.value.trim();
      if (SO_NUMEROS.includes(c.name)) v = v.replace(/\D/g, '');
      if (c.name === 'uf') v = v.toUpperCase();
      dados[c.name] = v || null;
    }
  }
  return dados;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const dados = lerFormulario();

  if (dados.cpf && dados.cpf.length !== 11) {
    msg.textContent = 'O CPF precisa ter 11 números.';
    return;
  }

  const consulta = id
    ? db.from('paciente').update(dados).eq('id', id).select('id').single()
    : db.from('paciente').insert(dados).select('id').single();
  const { data, error } = await consulta;

  if (error) {
    console.error(error);
    msg.textContent = error.code === '23505'
      ? 'Já existe um paciente com este CPF.'
      : 'Não foi possível salvar. Tente de novo.';
    return;
  }
  location.href = `paciente-ficha.html?id=${data.id}`;
});

btnInativar.addEventListener('click', async () => {
  const acao = ativo ? 'inativar' : 'reativar';
  if (!confirm(`Deseja ${acao} este paciente?`)) return;
  const { error } = await db.from('paciente').update({ ativo: !ativo }).eq('id', id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível alterar. Tente de novo.';
    return;
  }
  location.href = 'paciente-lista.html';
});

form.elements.cep.addEventListener('input', async (e) => {
  const cep = e.target.value.replace(/\D/g, '');
  if (cep.length !== 8) return;
  try {
    const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
    const end = await resp.json();
    if (end.erro) return;
    form.elements.logradouro.value = end.logradouro;
    form.elements.bairro.value = end.bairro;
    form.elements.cidade.value = end.localidade;
    form.elements.uf.value = end.uf;
    form.elements.numero.focus();
  } catch (erro) {
    console.error(erro);
  }
});

exigirLogin().then((ok) => { if (ok && id) carregar(); });
