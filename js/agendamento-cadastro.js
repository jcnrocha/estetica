const parametros = new URLSearchParams(location.search);
const id = Number(parametros.get('id')) || null;
const form = document.getElementById('form');
const msg = document.getElementById('msg');
const busca = document.getElementById('paciente-busca');
const sugestoes = document.getElementById('sugestoes');
let pacientes = [];
let pacienteId = null;

function normalizar(texto) {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function escolherPaciente(p) {
  pacienteId = p.id;
  busca.value = p.nome;
  sugestoes.hidden = true;
}

function mostrarSugestoes() {
  pacienteId = null;
  const termo = normalizar(busca.value.trim());
  if (!termo) {
    sugestoes.hidden = true;
    return;
  }
  const achados = pacientes.filter((p) => normalizar(p.nome).includes(termo)).slice(0, 8);
  sugestoes.innerHTML = achados.length
    ? achados.map((p) => `<li data-id="${p.id}">${esc(p.nome)}</li>`).join('')
    : '<li class="nenhum">Nenhum paciente encontrado</li>';
  sugestoes.hidden = false;
  sugestoes.querySelectorAll('li[data-id]').forEach((li) => {
    li.addEventListener('mousedown', (e) => {
      e.preventDefault();
      escolherPaciente(pacientes.find((p) => p.id === Number(li.dataset.id)));
    });
  });
}

busca.addEventListener('input', mostrarSugestoes);
busca.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || sugestoes.hidden) return;
  e.preventDefault();
  const primeiro = sugestoes.querySelector('li[data-id]');
  if (primeiro) escolherPaciente(pacientes.find((p) => p.id === Number(primeiro.dataset.id)));
});
busca.addEventListener('blur', () => { sugestoes.hidden = true; });

function textoData(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function carregarListas() {
  const [lista, procedimentos] = await Promise.all([
    db.from('paciente').select('id, nome').eq('ativo', true).order('nome'),
    db.from('procedimento').select('id, nome').eq('ativo', true).order('nome')
  ]);
  pacientes = lista.data || [];
  document.getElementById('procedimentos').innerHTML =
    (procedimentos.data || []).map((p) =>
      `<label><input type="checkbox" value="${p.id}"> ${esc(p.nome)}</label>`).join('');
}

function marcarProcedimento(procId, nome) {
  let caixa = document.querySelector(`#procedimentos input[value="${procId}"]`);
  if (!caixa) {
    document.getElementById('procedimentos').insertAdjacentHTML('beforeend',
      `<label><input type="checkbox" value="${procId}"> ${esc(nome)} (inativo)</label>`);
    caixa = document.querySelector(`#procedimentos input[value="${procId}"]`);
  }
  caixa.checked = true;
}

let agendamentoAtual = null;

async function carregarAgendamento() {
  const { data, error } = await db
    .from('agendamento')
    .select('*, paciente(nome, ativo), agendamento_procedimento(procedimento_id, procedimento(nome))')
    .eq('id', id)
    .single();
  if (error) {
    console.error(error);
    msg.textContent = 'Agendamento não encontrado.';
    return;
  }
  agendamentoAtual = data;
  pacienteId = data.paciente_id;
  busca.value = data.paciente.nome + (data.paciente.ativo ? '' : ' (inativo)');
  const inicio = new Date(data.inicio);
  document.getElementById('data').value = textoData(inicio);
  document.getElementById('hora').value = inicio.toTimeString().slice(0, 5);
  document.getElementById('duracao_min').value = data.duracao_min ?? '';
  document.getElementById('status').value = data.status;
  document.getElementById('status').disabled = data.status === 'realizado'; // D70: realizado não volta atrás
  document.getElementById('observacao').value = data.observacao ?? '';
  data.agendamento_procedimento.forEach((x) => marcarProcedimento(x.procedimento_id, x.procedimento.nome));
  document.getElementById('titulo').textContent = 'Editar agendamento';
  document.getElementById('bloco-status').hidden = false;
  document.querySelector('.voltar').href = `agendamento-kanban.html?data=${textoData(inicio)}`;
}

function prepararNovo() {
  const data = parametros.get('data') || textoData(new Date());
  document.getElementById('data').value = data;
  document.querySelector('.voltar').href = `agendamento-kanban.html?data=${data}`;
  const paciente = parametros.get('paciente');
  if (paciente) {
    const p = pacientes.find((x) => x.id === Number(paciente));
    if (p) escolherPaciente(p);
    document.querySelector('.voltar').href = `paciente-ficha.html?id=${paciente}`;
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  if (!pacienteId) {
    msg.textContent = 'Escolha o paciente na lista de sugestões.';
    busca.focus();
    return;
  }
  const data = document.getElementById('data').value;
  const dados = {
    paciente_id: pacienteId,
    inicio: new Date(`${data}T${document.getElementById('hora').value}`).toISOString(),
    duracao_min: document.getElementById('duracao_min').value ? Number(document.getElementById('duracao_min').value) : null,
    observacao: document.getElementById('observacao').value.trim() || null
  };
  // "Realizado" sem atendimento ligado: mantém a situação anterior e abre o atendimento novo (D68)
  let abrirAtendimento = false;
  if (id) {
    dados.status = document.getElementById('status').value;
    if (dados.status === 'realizado' && !agendamentoAtual.atendimento_id) {
      dados.status = agendamentoAtual.status;
      abrirAtendimento = true;
    }
  }

  const consulta = id
    ? db.from('agendamento').update(dados).eq('id', id).select('id').single()
    : db.from('agendamento').insert(dados).select('id').single();
  const { data: salvo, error } = await consulta;
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível salvar o agendamento.';
    return;
  }

  const escolhidos = [...document.querySelectorAll('#procedimentos input:checked')]
    .map((c) => ({ agendamento_id: salvo.id, procedimento_id: Number(c.value) }));
  if (id) {
    const { error: erroApagar } = await db.from('agendamento_procedimento').delete().eq('agendamento_id', id);
    if (erroApagar) {
      console.error(erroApagar);
      msg.textContent = 'O agendamento foi salvo, mas os procedimentos não foram atualizados.';
      return;
    }
  }
  if (escolhidos.length) {
    const { error: erroLigar } = await db.from('agendamento_procedimento').insert(escolhidos);
    if (erroLigar) {
      console.error(erroLigar);
      msg.textContent = 'O agendamento foi salvo, mas os procedimentos não foram gravados. Abra e salve de novo.';
      return;
    }
  }
  location.href = abrirAtendimento
    ? `atendimento-ficha.html?paciente=${pacienteId}&agendamento=${id}&de=agenda&data=${data}`
    : `agendamento-kanban.html?data=${data}`;
});

exigirLogin().then(async (ok) => {
  if (!ok) return;
  await carregarListas();
  if (id) carregarAgendamento();
  else prepararNovo();
});
