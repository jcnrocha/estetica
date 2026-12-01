const form = document.getElementById('form');
const lista = document.getElementById('lista');
const msg = document.getElementById('msg');
const btnCancelar = document.getElementById('cancelar');
const btnInativar = document.getElementById('inativar');
let procedimentos = [];
let ativos = true;
let editando = null;

async function carregar() {
  const { data, error } = await db
    .from('procedimento')
    .select('id, nome, dias_retorno, valor_ref, ativo')
    .eq('ativo', ativos)
    .order('nome');

  if (error) {
    console.error(error);
    lista.innerHTML = '<p class="vazio">Não foi possível carregar os procedimentos.</p>';
    return;
  }
  procedimentos = data;
  mostrar();
}

function mostrar() {
  if (procedimentos.length === 0) {
    lista.innerHTML = `<p class="vazio">${ativos ? 'Nenhum procedimento cadastrado.' : 'Nenhum procedimento inativo.'}</p>`;
    return;
  }
  lista.innerHTML = procedimentos.map((p) => {
    const detalhes = [
      p.dias_retorno ? `Retorno em ${p.dias_retorno} dias` : '',
      p.valor_ref ? formatarMoeda(p.valor_ref) : ''
    ].filter(Boolean).join(' · ');
    return `
      <button class="item item-botao" data-id="${p.id}">
        <span class="info">
          <strong>${esc(p.nome)}</strong>
          <small>${esc(detalhes || 'Toque para editar')}</small>
        </span>
        <i class="ti ti-edit"></i>
      </button>`;
  }).join('');

  lista.querySelectorAll('.item-botao').forEach((b) => {
    b.addEventListener('click', () => editar(Number(b.dataset.id)));
  });
}

function editar(id) {
  editando = procedimentos.find((p) => p.id === id);
  form.elements.nome.value = editando.nome;
  form.elements.dias_retorno.value = editando.dias_retorno ?? '';
  form.elements.valor_ref.value = editando.valor_ref ? formatarMoeda(editando.valor_ref) : '';
  document.getElementById('titulo-form').textContent = 'Editar procedimento';
  btnCancelar.hidden = false;
  btnInativar.hidden = false;
  btnInativar.textContent = editando.ativo ? 'Inativar' : 'Reativar';
  msg.textContent = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function limpar() {
  editando = null;
  form.reset();
  document.getElementById('titulo-form').textContent = 'Novo procedimento';
  btnCancelar.hidden = true;
  btnInativar.hidden = true;
  msg.textContent = '';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = {
    nome: form.elements.nome.value.trim(),
    dias_retorno: form.elements.dias_retorno.value ? Number(form.elements.dias_retorno.value) : null,
    valor_ref: lerMoeda(form.elements.valor_ref)
  };

  const consulta = editando
    ? db.from('procedimento').update(dados).eq('id', editando.id)
    : db.from('procedimento').insert(dados);
  const { error } = await consulta;

  if (error) {
    console.error(error);
    msg.textContent = error.code === '23505'
      ? 'Já existe um procedimento com este nome.'
      : 'Não foi possível salvar. Tente de novo.';
    return;
  }
  limpar();
  carregar();
});

btnCancelar.addEventListener('click', limpar);
mascaraMoeda(form.elements.valor_ref);

btnInativar.addEventListener('click', async () => {
  const acao = editando.ativo ? 'inativar' : 'reativar';
  if (!confirm(`Deseja ${acao} "${editando.nome}"?`)) return;
  const { error } = await db.from('procedimento').update({ ativo: !editando.ativo }).eq('id', editando.id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível alterar. Tente de novo.';
    return;
  }
  limpar();
  carregar();
});

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((c) => c.classList.remove('ativo'));
    chip.classList.add('ativo');
    ativos = chip.dataset.ativo === 'true';
    limpar();
    carregar();
  });
});

exigirLogin().then((ok) => { if (ok) carregar(); });
