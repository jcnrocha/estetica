const id = Number(new URLSearchParams(location.search).get('id'));
const msg = document.getElementById('msg');
const formItem = document.getElementById('form-item');
const btnCancelarItem = document.getElementById('cancelar-item');
const CORES = ['#9E6478', '#4F7CAC', '#5E8C6A', '#C98B3A', '#6B5B95', '#3C8D93', '#B85450', '#5C6B73'];
let itens = [];
let atendimento = null;
let itemEditando = null;

function corDoItem(indice) {
  return CORES[indice % CORES.length];
}

// ---------- abas ----------
document.querySelectorAll('.aba').forEach((botao) => {
  botao.addEventListener('click', () => {
    document.querySelectorAll('.aba').forEach((b) => b.classList.remove('ativa'));
    botao.classList.add('ativa');
    document.querySelectorAll('main > section').forEach((s) => { s.hidden = true; });
    document.getElementById('aba-' + botao.dataset.aba).hidden = false;
  });
});

// ---------- cabeçalho e data ----------
async function carregarAtendimento() {
  const { data, error } = await db
    .from('atendimento')
    .select('data, paciente_id, prescricao, observacao, termo_arquivo, paciente(nome)')
    .eq('id', id)
    .single();
  if (error) {
    console.error(error);
    msg.textContent = 'Atendimento não encontrado.';
    return;
  }
  document.getElementById('paciente').textContent = data.paciente.nome;
  document.querySelector('.voltar').href = `paciente-ficha.html?id=${data.paciente_id}`;
  document.getElementById('data').value = data.data;
  atendimento = data;
  document.getElementById('prescricao').value = data.prescricao ?? '';
  document.getElementById('obs-atendimento').value = data.observacao ?? '';
  mostrarTermo();
}

document.getElementById('data').addEventListener('change', async (e) => {
  if (!e.target.value) return;
  const { error } = await db.from('atendimento').update({ data: e.target.value }).eq('id', id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível alterar a data.';
  }
});

// ---------- procedimentos (lista do catálogo) ----------
async function carregarProcedimentos() {
  const { data } = await db.from('procedimento').select('id, nome').eq('ativo', true).order('nome');
  document.getElementById('procedimento_id').innerHTML =
    '<option value=""></option>' +
    (data || []).map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
}

// ---------- linhas da ficha ----------
async function carregarItens() {
  const { data, error } = await db
    .from('atendimento_item')
    .select('*, procedimento(nome)')
    .eq('atendimento_id', id)
    .order('id');
  if (error) {
    console.error(error);
    document.getElementById('itens').innerHTML = '<p class="vazio-curto">Não foi possível carregar as linhas.</p>';
    return;
  }
  itens = data;
  mostrarItens();
}

function mostrarItens() {
  const caixa = document.getElementById('itens');
  if (itens.length === 0) {
    caixa.innerHTML = '<p class="vazio-curto">Nenhuma linha lançada.</p>';
    return;
  }
  caixa.innerHTML = itens.map((i, indice) => {
    const qtd = i.quantidade != null ? `${Number(i.quantidade).toLocaleString('pt-BR')} ${i.unidade || ''}`.trim() : '';
    const detalhes = [i.regiao, i.produto, qtd, i.canula].filter(Boolean).join(' · ');
    return `
      <div class="linha-ficha">
        <span class="cor" style="background:${corDoItem(indice)}"></span>
        <span class="info">
          <strong>${esc(i.procedimento.nome)}</strong>
          <small>${esc(detalhes)}</small>
          ${i.observacao ? `<small>${esc(i.observacao)}</small>` : ''}
        </span>
        <span class="acoes-linha">
          <button class="icone" data-editar="${i.id}" aria-label="Editar linha"><i class="ti ti-edit"></i></button>
          <button class="icone" data-remover="${i.id}" aria-label="Remover linha"><i class="ti ti-trash"></i></button>
        </span>
      </div>`;
  }).join('');

  caixa.querySelectorAll('[data-editar]').forEach((b) => {
    b.addEventListener('click', () => editarItem(Number(b.dataset.editar)));
  });
  caixa.querySelectorAll('[data-remover]').forEach((b) => {
    b.addEventListener('click', () => removerItem(Number(b.dataset.remover)));
  });
}

function editarItem(itemId) {
  itemEditando = itens.find((i) => i.id === itemId);
  for (const c of formItem.elements) {
    if (c.name) c.value = itemEditando[c.name] ?? '';
  }
  document.getElementById('titulo-item').textContent = 'Editar linha';
  btnCancelarItem.hidden = false;
  formItem.scrollIntoView({ behavior: 'smooth' });
}

function limparItem() {
  itemEditando = null;
  formItem.reset();
  document.getElementById('titulo-item').textContent = 'Nova linha';
  btnCancelarItem.hidden = true;
}

async function removerItem(itemId) {
  if (!confirm('Remover esta linha da ficha?')) return;
  const { error } = await db.from('atendimento_item').delete().eq('id', itemId);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível remover a linha.';
    return;
  }
  carregarItens();
}

formItem.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const dados = { atendimento_id: id };
  for (const c of formItem.elements) {
    if (!c.name) continue;
    const v = c.value.trim();
    dados[c.name] = v === '' ? null : (['procedimento_id', 'quantidade'].includes(c.name) ? Number(v) : v);
  }

  const consulta = itemEditando
    ? db.from('atendimento_item').update(dados).eq('id', itemEditando.id)
    : db.from('atendimento_item').insert(dados);
  const { error } = await consulta;
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível salvar a linha.';
    return;
  }
  limparItem();
  carregarItens();
});

btnCancelarItem.addEventListener('click', limparItem);

// ---------- aba Receita ----------
document.getElementById('form-receita').addEventListener('submit', async (e) => {
  e.preventDefault();
  const aviso = document.getElementById('msg-receita');
  aviso.className = 'msg-ok';
  aviso.textContent = '';
  const { error } = await db.from('atendimento').update({
    prescricao: document.getElementById('prescricao').value.trim() || null,
    observacao: document.getElementById('obs-atendimento').value.trim() || null
  }).eq('id', id);
  if (error) {
    console.error(error);
    aviso.className = 'msg-erro';
    aviso.textContent = 'Não foi possível salvar.';
    return;
  }
  aviso.textContent = 'Salvo.';
});

async function mostrarTermo() {
  const caixa = document.getElementById('termo');
  if (!atendimento.termo_arquivo) return;
  try {
    const url = await linkFoto(atendimento.termo_arquivo);
    caixa.innerHTML = `<a href="${url}" target="_blank"><img class="miniatura" src="${url}" alt="Termo assinado"></a>`;
    document.getElementById('rotulo-termo').textContent = 'Trocar foto do termo';
  } catch (erro) {
    console.error(erro);
    caixa.innerHTML = '<p class="vazio-curto">Não foi possível carregar a foto do termo.</p>';
  }
}

document.getElementById('arquivo-termo').addEventListener('change', async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const rotulo = document.getElementById('rotulo-termo');
  rotulo.textContent = 'Enviando…';
  try {
    const caminho = await enviarFoto(`${atendimento.paciente_id}/${id}/termo.jpg`, arquivo);
    const { error } = await db.from('atendimento').update({ termo_arquivo: caminho }).eq('id', id);
    if (error) throw error;
    atendimento.termo_arquivo = caminho;
    await mostrarTermo();
  } catch (erro) {
    console.error(erro);
    rotulo.textContent = 'Fotografar termo assinado';
    msg.textContent = 'Não foi possível enviar a foto do termo.';
  }
  e.target.value = '';
});

exigirLogin().then((ok) => {
  if (ok) {
    carregarAtendimento();
    carregarProcedimentos();
    carregarItens();
  }
});
