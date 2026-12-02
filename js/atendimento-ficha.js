const parametros = new URLSearchParams(location.search);
const id = Number(parametros.get('id')) || null;
const pacienteNovo = Number(parametros.get('paciente')) || null;
const agendamentoOrigem = Number(parametros.get('agendamento')) || null;
const modoNovo = !id;
const deAgenda = parametros.get('de') === 'agenda';
const urlAgenda = `agendamento-kanban.html?data=${parametros.get('data') || ''}`;
const sufixoAgenda = deAgenda ? `&de=agenda&data=${parametros.get('data') || ''}` : '';
let idCriado = null;
let proximoIdTemporario = -1;
const msg = document.getElementById('msg');
const formItem = document.getElementById('form-item');
const btnCancelarItem = document.getElementById('cancelar-item');
const CORES = ['#9E6478', '#4F7CAC', '#5E8C6A', '#C98B3A', '#6B5B95', '#3C8D93', '#B85450', '#5C6B73'];
let itens = [];
let atendimento = null;
let fotos = {};
let fotosCarregadas = false;
let pontos = [];
let pontosCarregados = false;
let vista = 'frente';
let itemMarcado = null;
const ANGULOS = [['frente', 'Frente'], ['perfil_dir', 'Perfil direito'], ['perfil_esq', 'Perfil esquerdo']];
let itemEditando = null;

function corDoItem(indice) {
  return CORES[indice % CORES.length];
}

// ---------- abas ----------
document.querySelectorAll('.aba').forEach((botao) => {
  botao.addEventListener('click', () => {
    if (modoNovo && botao.dataset.aba !== 'ficha') {
      msg.textContent = 'Salve o atendimento para liberar esta aba.';
      return;
    }
    msg.textContent = '';
    document.querySelectorAll('.aba').forEach((b) => b.classList.remove('ativa'));
    botao.classList.add('ativa');
    document.querySelectorAll('main > section').forEach((s) => { s.hidden = true; });
    document.getElementById('aba-' + botao.dataset.aba).hidden = false;
    if (botao.dataset.aba === 'fotos' && !fotosCarregadas) carregarFotos();
    if (botao.dataset.aba === 'rosto' && !pontosCarregados) carregarPontos();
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
  document.querySelector('.voltar').href = deAgenda ? urlAgenda : `paciente-ficha.html?id=${data.paciente_id}`;
  document.getElementById('data').value = data.data;
  atendimento = data;
  document.getElementById('prescricao').value = data.prescricao ?? '';
  document.getElementById('obs-atendimento').value = data.observacao ?? '';
  mostrarTermo();
  mostrarRetorno();
}

// ---------- retorno sugerido ----------
function mostrarRetorno() {
  const caixa = document.getElementById('retorno');
  const comPrazo = itens.filter((i) => i.procedimento.dias_retorno);
  if (!atendimento || comPrazo.length === 0) {
    caixa.hidden = true;
    return;
  }
  const menor = comPrazo.reduce((a, b) => (b.procedimento.dias_retorno < a.procedimento.dias_retorno ? b : a));
  const dias = menor.procedimento.dias_retorno;
  const [ano, mes, dia] = document.getElementById('data').value.split('-').map(Number);
  const retorno = new Date(ano, mes - 1, dia + dias);
  const texto = `${retorno.getFullYear()}-${String(retorno.getMonth() + 1).padStart(2, '0')}-${String(retorno.getDate()).padStart(2, '0')}`;
  caixa.innerHTML = `
    <p><i class="ti ti-calendar-repeat"></i> Retorno sugerido: <strong>${retorno.toLocaleDateString('pt-BR')}</strong></p>
    <small>${esc(menor.procedimento.nome)} · ${dias} dias</small>
    <a class="botao-sec" href="agendamento-cadastro.html?paciente=${atendimento.paciente_id}&data=${texto}">Agendar retorno</a>`;
  caixa.hidden = false;
}

async function prepararNovo() {
  const { data, error } = await db.from('paciente').select('nome').eq('id', pacienteNovo).single();
  if (error) {
    console.error(error);
    msg.textContent = 'Paciente não encontrado.';
    return;
  }
  document.querySelector('.topo h1').textContent = 'Novo atendimento';
  document.getElementById('paciente').textContent = data.nome;
  document.querySelector('.voltar').href = deAgenda ? urlAgenda : `paciente-ficha.html?id=${pacienteNovo}`;
  const hoje = new Date();
  hoje.setMinutes(hoje.getMinutes() - hoje.getTimezoneOffset());
  document.getElementById('data').value = hoje.toISOString().slice(0, 10);
  document.getElementById('acoes-novo').hidden = false;
  formItem.querySelector('button[type=submit]').textContent = 'Adicionar Procedimento';
  document.querySelectorAll('.aba:not([data-aba="ficha"])').forEach((b) => b.classList.add('bloqueada'));
  mostrarItens();
}

document.getElementById('data').addEventListener('change', async (e) => {
  if (modoNovo || !e.target.value) return;
  const { error } = await db.from('atendimento').update({ data: e.target.value }).eq('id', id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível alterar a data.';
    return;
  }
  mostrarRetorno();
});

// ---------- procedimentos (lista do catálogo) ----------
async function carregarProcedimentos() {
  const { data } = await db.from('procedimento').select('id, nome').eq('ativo', true).order('nome');
  document.getElementById('procedimento_id').innerHTML =
    '<option value=""></option>' +
    (data || []).map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
}

function garantirOpcaoProcedimento(item) {
  const lista = document.getElementById('procedimento_id');
  if ([...lista.options].some((o) => Number(o.value) === item.procedimento_id)) return;
  const opcao = new Option(`${item.procedimento.nome} (inativo)`, item.procedimento_id);
  opcao.dataset.temporaria = 'sim';
  lista.add(opcao);
}

function removerOpcoesTemporarias() {
  document.querySelectorAll('#procedimento_id option[data-temporaria]').forEach((o) => o.remove());
}

// ---------- linhas da ficha ----------
async function carregarItens() {
  const { data, error } = await db
    .from('atendimento_item')
    .select('*, procedimento(nome, dias_retorno)')
    .eq('atendimento_id', id)
    .order('id');
  if (error) {
    console.error(error);
    document.getElementById('itens').innerHTML = '<p class="vazio-curto">Não foi possível carregar as linhas.</p>';
    return;
  }
  itens = data;
  mostrarItens();
  mostrarRetorno();
  if (!itens.some((i) => i.id === itemMarcado)) itemMarcado = itens.length ? itens[0].id : null;
  montarMarcadores();
  if (pontosCarregados) desenharRosto();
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
  garantirOpcaoProcedimento(itemEditando);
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
  removerOpcoesTemporarias();
  document.getElementById('titulo-item').textContent = 'Nova linha';
  btnCancelarItem.hidden = true;
}

async function removerItem(itemId) {
  if (!confirm('Remover esta linha da ficha?')) return;
  if (modoNovo) {
    itens = itens.filter((i) => i.id !== itemId);
    mostrarItens();
    return;
  }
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
  const dados = {};
  for (const c of formItem.elements) {
    if (!c.name) continue;
    const v = c.value.trim();
    dados[c.name] = v === '' ? null : (['procedimento_id', 'quantidade'].includes(c.name) ? Number(v) : v);
  }

  if (modoNovo) {
    const lista = document.getElementById('procedimento_id');
    const linha = { ...dados, procedimento: { nome: lista.options[lista.selectedIndex].text } };
    if (itemEditando) {
      itens = itens.map((i) => (i.id === itemEditando.id ? { ...linha, id: i.id } : i));
    } else {
      itens.push({ ...linha, id: proximoIdTemporario-- });
    }
    limparItem();
    mostrarItens();
    return;
  }

  dados.atendimento_id = id;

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

// ---------- salvar / cancelar (modo novo) ----------
document.getElementById('salvar-atendimento').addEventListener('click', async (e) => {
  msg.textContent = '';
  if (itens.length === 0) {
    msg.textContent = 'Lance pelo menos uma linha na ficha antes de salvar.';
    return;
  }
  const botao = e.currentTarget;
  botao.disabled = true;
  botao.textContent = 'Salvando…';

  if (!idCriado) {
    const { data, error } = await db
      .from('atendimento')
      .insert({ paciente_id: pacienteNovo, data: document.getElementById('data').value })
      .select('id')
      .single();
    if (error) {
      console.error(error);
      msg.textContent = 'Não foi possível salvar o atendimento.';
      botao.disabled = false;
      botao.textContent = 'Salvar atendimento';
      return;
    }
    idCriado = data.id;
  }

  const linhas = itens.map(({ id: _id, procedimento, ...resto }) => ({ ...resto, atendimento_id: idCriado }));
  const { error } = await db.from('atendimento_item').insert(linhas);
  if (error) {
    console.error(error);
    msg.textContent = 'O atendimento foi criado, mas as linhas não foram salvas. Toque em Salvar de novo.';
    botao.disabled = false;
    botao.textContent = 'Salvar atendimento';
    return;
  }
  const agendamentoLigar = agendamentoOrigem || await buscarAgendamentoDoDia();
  if (agendamentoLigar) {
    const { error: erroAgenda } = await db
      .from('agendamento')
      .update({ status: 'realizado', atendimento_id: idCriado })
      .eq('id', agendamentoLigar);
    if (erroAgenda) console.error(erroAgenda);
  }
  location.replace(`atendimento-ficha.html?id=${idCriado}${sufixoAgenda}`);
});

document.getElementById('cancelar-atendimento').addEventListener('click', () => {
  if (itens.length > 0 && !confirm('Descartar este atendimento? As linhas lançadas serão perdidas.')) return;
  location.href = deAgenda ? urlAgenda : `paciente-ficha.html?id=${pacienteNovo}`;
});

// agendamento do paciente no dia do atendimento, ainda sem atendimento ligado (D65)
async function buscarAgendamentoDoDia() {
  const [ano, mes, dia] = document.getElementById('data').value.split('-').map(Number);
  const inicio = new Date(ano, mes - 1, dia);
  const fim = new Date(ano, mes - 1, dia + 1);
  const { data, error } = await db
    .from('agendamento')
    .select('id')
    .eq('paciente_id', pacienteNovo)
    .in('status', ['agendado', 'confirmado'])
    .is('atendimento_id', null)
    .gte('inicio', inicio.toISOString())
    .lt('inicio', fim.toISOString())
    .order('inicio')
    .limit(1);
  if (error) {
    console.error(error);
    return null;
  }
  return data.length ? data[0].id : null;
}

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

// ---------- aba Fotos ----------
async function carregarFotos() {
  fotosCarregadas = true;
  const { data, error } = await db.from('foto').select('*').eq('atendimento_id', id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível carregar as fotos.';
    return;
  }
  fotos = {};
  for (const f of data) {
    try {
      fotos[`${f.momento}-${f.angulo}`] = { ...f, url: await linkFoto(f.arquivo) };
    } catch (erro) {
      console.error(erro);
    }
  }
  montarEspacos('antes');
  montarEspacos('depois');
}

function montarEspacos(momento) {
  const caixa = document.getElementById('fotos-' + momento);
  caixa.innerHTML = ANGULOS.map(([angulo, rotulo]) => {
    const f = fotos[`${momento}-${angulo}`];
    const conteudo = f
      ? `<img src="${f.url}" alt="${rotulo}"><button type="button" class="remover-foto" data-chave="${momento}-${angulo}" aria-label="Remover foto"><i class="ti ti-x"></i></button>`
      : '<i class="ti ti-camera-plus"></i>';
    return `
      <div class="espaco">
        <label class="slot ${f ? 'com-foto' : ''}" id="slot-${momento}-${angulo}">
          ${conteudo}
          <input type="file" accept="image/*" capture="environment" hidden data-momento="${momento}" data-angulo="${angulo}">
        </label>
        <small>${rotulo}</small>
      </div>`;
  }).join('');

  caixa.querySelectorAll('input[type=file]').forEach((entrada) => {
    entrada.addEventListener('change', enviarFotoDoEspaco);
  });
  caixa.querySelectorAll('.remover-foto').forEach((b) => {
    b.addEventListener('click', removerFoto);
  });
}

async function enviarFotoDoEspaco(e) {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const { momento, angulo } = e.target.dataset;
  const slot = document.getElementById(`slot-${momento}-${angulo}`);
  slot.classList.add('enviando');
  try {
    const caminho = await enviarFoto(`${atendimento.paciente_id}/${id}/${momento}-${angulo}.jpg`, arquivo);
    const { data, error } = await db
      .from('foto')
      .upsert({ atendimento_id: id, momento, angulo, arquivo: caminho }, { onConflict: 'atendimento_id,momento,angulo' })
      .select()
      .single();
    if (error) throw error;
    fotos[`${momento}-${angulo}`] = { ...data, url: await linkFoto(caminho) };
  } catch (erro) {
    console.error(erro);
    msg.textContent = 'Não foi possível enviar a foto.';
  }
  montarEspacos(momento);
  document.getElementById('comparacao').hidden = true;
}

async function removerFoto(e) {
  e.preventDefault();
  e.stopPropagation();
  const chave = e.currentTarget.dataset.chave;
  const f = fotos[chave];
  if (!confirm('Remover esta foto?')) return;
  const { error } = await db.from('foto').delete().eq('id', f.id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível remover a foto.';
    return;
  }
  await db.storage.from('fotos').remove([f.arquivo]);
  delete fotos[chave];
  montarEspacos(chave.split('-')[0]);
  document.getElementById('comparacao').hidden = true;
}

document.getElementById('btn-comparar').addEventListener('click', () => {
  const caixa = document.getElementById('comparacao');
  if (!caixa.hidden) {
    caixa.hidden = true;
    return;
  }
  const pares = ANGULOS.filter(([angulo]) => fotos[`antes-${angulo}`] && fotos[`depois-${angulo}`]);
  caixa.innerHTML = pares.length === 0
    ? '<div class="cartao secao"><p class="vazio-curto">Para comparar, é preciso ter a foto de antes e a de depois do mesmo ângulo.</p></div>'
    : pares.map(([angulo, rotulo]) => `
      <div class="cartao secao">
        <h2>${rotulo}</h2>
        <div class="par">
          <figure><img src="${fotos[`antes-${angulo}`].url}" alt="Antes"><figcaption>Antes</figcaption></figure>
          <figure><img src="${fotos[`depois-${angulo}`].url}" alt="Depois"><figcaption>Depois</figcaption></figure>
        </div>
      </div>`).join('');
  caixa.hidden = false;
  caixa.scrollIntoView({ behavior: 'smooth' });
});

// ---------- aba Rosto ----------
function corDoPonto(p) {
  const indice = itens.findIndex((i) => i.id === p.item_id);
  return indice >= 0 ? corDoItem(indice) : '#2E2A2B';
}

async function carregarPontos() {
  pontosCarregados = true;
  const { data, error } = await db.from('atendimento_ponto').select('*').eq('atendimento_id', id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível carregar os pontos.';
    return;
  }
  pontos = data;
  desenharRosto();
}

function desenharRosto() {
  const caixa = document.getElementById('rosto');
  caixa.innerHTML = DESENHOS[vista] + pontos
    .filter((p) => p.vista === vista)
    .map((p) => `<button type="button" class="ponto" data-id="${p.id}" aria-label="Remover ponto"
      style="left:${p.x}%;top:${p.y}%;background:${corDoPonto(p)}"></button>`)
    .join('');
}

function montarMarcadores() {
  const caixa = document.getElementById('marcadores');
  caixa.innerHTML = itens.map((i, indice) => `
    <button class="chip ${i.id === itemMarcado ? 'ativo' : ''}" data-item="${i.id}">
      <span class="cor-mini" style="background:${corDoItem(indice)}"></span>${esc(i.regiao || i.procedimento.nome)}
    </button>`).join('') +
    `<button class="chip ${itemMarcado === null ? 'ativo' : ''}" data-item="">
      <span class="cor-mini" style="background:#2E2A2B"></span>Sem linha
    </button>`;
  caixa.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      itemMarcado = chip.dataset.item ? Number(chip.dataset.item) : null;
      montarMarcadores();
    });
  });
}

document.getElementById('vistas').querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#vistas .chip').forEach((c) => c.classList.remove('ativo'));
    chip.classList.add('ativo');
    vista = chip.dataset.vista;
    desenharRosto();
  });
});

document.getElementById('rosto').addEventListener('click', async (e) => {
  const ponto = e.target.closest('.ponto');
  if (ponto) {
    if (!confirm('Remover este ponto?')) return;
    const { error } = await db.from('atendimento_ponto').delete().eq('id', ponto.dataset.id);
    if (error) {
      console.error(error);
      msg.textContent = 'Não foi possível remover o ponto.';
      return;
    }
    pontos = pontos.filter((p) => p.id !== Number(ponto.dataset.id));
    desenharRosto();
    return;
  }

  const area = e.currentTarget.getBoundingClientRect();
  const novo = {
    atendimento_id: id,
    item_id: itemMarcado,
    vista,
    x: Math.round(((e.clientX - area.left) / area.width) * 10000) / 100,
    y: Math.round(((e.clientY - area.top) / area.height) * 10000) / 100
  };
  const { data, error } = await db.from('atendimento_ponto').insert(novo).select().single();
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível marcar o ponto.';
    return;
  }
  pontos.push(data);
  desenharRosto();
});

exigirLogin().then((ok) => {
  if (!ok) return;
  carregarProcedimentos();
  if (modoNovo) {
    prepararNovo();
  } else {
    carregarAtendimento();
    carregarItens();
  }
});
