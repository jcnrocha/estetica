const parametros = new URLSearchParams(location.search);
const id = parametros.get('id');
if (parametros.get('de') === 'agenda') {
  document.querySelector('.voltar').href = `agendamento-kanban.html?data=${parametros.get('data') || ''}`;
}

const CAMPOS_TEXTO = [
  ['alergias', 'Alergias'],
  ['medicamentos', 'Medicamentos em uso'],
  ['doencas', 'Doenças'],
  ['proced_anteriores', 'Procedimentos estéticos anteriores'],
  ['cirurgias', 'Cirurgias'],
  ['observacao', 'Observação']
];
const CAMPOS_SIM_NAO = [
  ['gestante', 'Gestante'],
  ['amamentando', 'Amamentando'],
  ['queloide', 'Tendência a queloide'],
  ['herpes', 'Herpes']
];

function montarAnamnese(a) {
  const textos = CAMPOS_TEXTO
    .filter(([campo]) => a[campo])
    .map(([campo, rotulo]) => `<div class="dado"><span>${rotulo}</span><p>${esc(a[campo])}</p></div>`)
    .join('');
  const selos = CAMPOS_SIM_NAO
    .filter(([campo]) => a[campo])
    .map(([, rotulo]) => `<span class="selo">${rotulo}</span>`)
    .join('');
  return `<p class="data-versao">Registrada em ${formatarData(a.criado_em)}</p>` +
         (selos ? `<div class="selos">${selos}</div>` : '') +
         (textos || '<p class="vazio-curto">Nada a declarar.</p>');
}

function montarPerfil(p) {
  const fone = p.whatsapp || p.telefone;
  const detalhes = [idade(p.data_nascimento), p.cpf ? 'CPF ' + formatarCpf(p.cpf) : ''].filter(Boolean).join(' · ');
  let contatos = '';
  if (p.whatsapp) {
    contatos += `<a href="https://wa.me/55${p.whatsapp}" target="_blank"><i class="ti ti-brand-whatsapp"></i>${esc(formatarFone(p.whatsapp))}</a>`;
  } else if (fone) {
    contatos += `<a href="tel:${fone}"><i class="ti ti-phone"></i>${esc(formatarFone(fone))}</a>`;
  }
  contatos += `<a href="paciente-cadastro.html?id=${p.id}"><i class="ti ti-edit"></i>Editar dados</a>`;
  contatos += `<a href="agendamento-cadastro.html?paciente=${p.id}"><i class="ti ti-calendar-plus"></i>Agendar</a>`;
  return `
    <div class="perfil">
      <span class="avatar">${esc(iniciais(p.nome))}</span>
      <div><h2>${esc(p.nome)}</h2><small>${esc(detalhes)}</small></div>
    </div>
    ${p.ativo ? '' : '<p class="vazio-curto">Paciente inativo.</p>'}
    <div class="contatos">${contatos}</div>`;
}

async function carregar() {
  const [resPaciente, resAnamnese] = await Promise.all([
    db.from('paciente').select('*').eq('id', id).single(),
    db.from('anamnese').select('*').eq('paciente_id', id).order('criado_em', { ascending: false })
  ]);

  if (resPaciente.error) {
    console.error(resPaciente.error);
    document.getElementById('perfil').innerHTML = '<p class="vazio-curto">Paciente não encontrado.</p>';
    return;
  }
  document.getElementById('perfil').innerHTML = montarPerfil(resPaciente.data);
  document.getElementById('link-anamnese').href = `paciente-anamnese.html?id=${id}`;

  const versoes = resAnamnese.data || [];
  const atual = versoes[0];
  const caixa = document.getElementById('anamnese');

  if (!atual) {
    caixa.innerHTML = '<p class="vazio-curto">Nenhuma anamnese registrada.</p>';
    return;
  }
  caixa.innerHTML = montarAnamnese(atual);

  if (atual.alergias) {
    document.getElementById('alerta').innerHTML =
      `<div class="alerta"><i class="ti ti-alert-triangle"></i><span><strong>Alergias:</strong> ${esc(atual.alergias)}</span></div>`;
  }

  if (versoes.length > 1) {
    document.getElementById('historico').hidden = false;
    document.getElementById('versoes').innerHTML = versoes.slice(1).map((v) =>
      `<details><summary>${formatarData(v.criado_em)}</summary>${montarAnamnese(v)}</details>`
    ).join('');
  }
}

async function carregarAtendimentos() {
  const caixa = document.getElementById('atendimentos');
  const { data, error } = await db
    .from('atendimento')
    .select('id, data, atendimento_item(procedimento(nome))')
    .eq('paciente_id', id)
    .order('data', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    console.error(error);
    caixa.innerHTML = '<p class="vazio-curto">Não foi possível carregar os atendimentos.</p>';
    return;
  }
  if (data.length === 0) {
    caixa.innerHTML = '<p class="vazio-curto">Nenhum atendimento registrado.</p>';
    return;
  }
  caixa.innerHTML = data.map((a) => {
    const nomes = [...new Set(a.atendimento_item.map((i) => i.procedimento.nome))];
    return `
      <a class="linha-lista" href="atendimento-ficha.html?id=${a.id}">
        <span><strong>${formatarData(a.data + 'T00:00')}</strong>
        <small>${esc(nomes.join(', ') || 'Sem procedimentos lançados')}</small></span>
        <i class="ti ti-chevron-right"></i>
      </a>`;
  }).join('');
}

// ---------- próximos agendamentos (D67) ----------
const SITUACAO = { agendado: 'Agendado', confirmado: 'Confirmado' };

async function carregarAgendamentos() {
  const caixa = document.getElementById('agendamentos');
  const { data, error } = await db
    .from('agendamento')
    .select('id, inicio, status, agendamento_procedimento(procedimento(nome))')
    .eq('paciente_id', id)
    .in('status', ['agendado', 'confirmado'])
    .gte('inicio', new Date().toISOString())
    .order('inicio')
    .limit(5);

  if (error) {
    console.error(error);
    caixa.innerHTML = '<p class="vazio-curto">Não foi possível carregar os agendamentos.</p>';
    return;
  }
  if (data.length === 0) {
    caixa.innerHTML = '<p class="vazio-curto">Nenhum agendamento futuro.</p>';
    return;
  }
  caixa.innerHTML = data.map((ag) => {
    const quando = new Date(ag.inicio);
    const dia = quando.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
    const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const nomes = ag.agendamento_procedimento.map((x) => x.procedimento.nome).join(', ');
    return `
      <a class="linha-lista" href="agendamento-cadastro.html?id=${ag.id}">
        <span><strong>${dia.charAt(0).toUpperCase() + dia.slice(1)} · ${hora}</strong>
        <small>${esc(nomes || 'Sem procedimento previsto')} · ${SITUACAO[ag.status]}</small></span>
        <i class="ti ti-chevron-right"></i>
      </a>`;
  }).join('');
}

document.getElementById('novo-atendimento').href = `atendimento-ficha.html?paciente=${id}`;

exigirLogin().then((ok) => {
  if (ok) {
    carregar();
    carregarAgendamentos();
    carregarAtendimentos();
  }
});
