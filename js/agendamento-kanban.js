const COLUNAS = [
  { chave: 'agendado', titulo: 'Agendado', status: ['agendado'] },
  { chave: 'confirmado', titulo: 'Confirmado', status: ['confirmado'] },
  { chave: 'realizado', titulo: 'Realizado', status: ['realizado'] },
  { chave: 'outros', titulo: 'Faltou / Cancelado', status: ['faltou', 'cancelado'] }
];
const msg = document.getElementById('msg');
let dia = lerDiaDaUrl();
let agendamentos = [];
let selecionado = null;
let destaque = null;
let vista = lerVista();
const ACOES_REALIZADO = ['realizado', 'editar', 'ficha'];
const CORES_STATUS = { agendado: '#C48B9F', confirmado: '#4F7CAC', realizado: '#2E7D5B', faltou: '#B3261E', cancelado: '#8A817D' };

// visualização: ?vista= na URL, senão a última usada neste aparelho, senão "dia" (D69)
function lerVista() {
  const daUrl = new URLSearchParams(location.search).get('vista');
  if (['dia', 'semana', 'mes'].includes(daUrl)) return daUrl;
  try {
    const salva = localStorage.getItem('vistaAgenda');
    if (['dia', 'semana', 'mes'].includes(salva)) return salva;
  } catch (e) { /* sem armazenamento: usa o dia */ }
  return 'dia';
}

function guardarVista() {
  try { localStorage.setItem('vistaAgenda', vista); } catch (e) { /* ignora */ }
}

// início e fim (exclusivo) do período mostrado
function periodo() {
  const inicio = new Date(dia);
  if (vista === 'semana') inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7)); // segunda-feira
  if (vista === 'mes') inicio.setDate(1);
  const fim = new Date(inicio);
  if (vista === 'dia') fim.setDate(fim.getDate() + 1);
  if (vista === 'semana') fim.setDate(fim.getDate() + 7);
  if (vista === 'mes') fim.setMonth(fim.getMonth() + 1);
  return { inicio, fim };
}

function diaCurto(d) {
  const t = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function colunaDoStatus(status) {
  return ['faltou', 'cancelado'].includes(status) ? 'outros' : status;
}

function textoData(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function lerDiaDaUrl() {
  const txt = new URLSearchParams(location.search).get('data');
  const d = txt ? new Date(txt + 'T00:00') : new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function hora(iso) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

async function carregar() {
  const { inicio, fim } = periodo();
  history.replaceState(null, '', `?data=${textoData(dia)}&vista=${vista}`);
  document.querySelectorAll('#seletor-vista button').forEach((b) => b.classList.toggle('ativo', b.dataset.vista === vista));

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const hojeNoPeriodo = hoje >= inicio && hoje < fim;
  // "+" sugere: o dia mostrado; na semana/mês, hoje (se estiver no período) ou o primeiro dia
  const sugestao = vista === 'dia' ? dia : (hojeNoPeriodo ? hoje : inicio);
  document.getElementById('novo').href = `agendamento-cadastro.html?data=${textoData(sugestao)}`;

  let titulo;
  if (vista === 'dia') {
    titulo = dia.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  } else if (vista === 'semana') {
    const ultimo = new Date(fim);
    ultimo.setDate(ultimo.getDate() - 1);
    titulo = `${inicio.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a ${ultimo.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
  } else {
    titulo = inicio.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }
  document.getElementById('dia-titulo').textContent = titulo.charAt(0).toUpperCase() + titulo.slice(1);

  const { data, error } = await db
    .from('agendamento')
    .select('id, inicio, status, paciente_id, atendimento_id, paciente(nome), agendamento_procedimento(procedimento(nome))')
    .gte('inicio', inicio.toISOString())
    .lt('inicio', fim.toISOString())
    .order('inicio');
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível carregar a agenda.';
    return;
  }
  agendamentos = data;
  const total = agendamentos.length;
  const agora = { dia: 'Hoje · ', semana: 'Esta semana · ', mes: 'Este mês · ' }[vista];
  document.getElementById('dia-resumo').textContent =
    (hojeNoPeriodo ? agora : '') + (total === 1 ? '1 agendamento' : `${total} agendamentos`);
  const mes = vista === 'mes';
  document.getElementById('quadro').hidden = mes;
  document.getElementById('abas-col').hidden = mes;
  document.getElementById('calendario').hidden = !mes;
  if (mes) montarCalendario(inicio, fim, hoje);
  else montarQuadro();
}

function montarQuadro() {
  const quadro = document.getElementById('quadro');
  const abas = document.getElementById('abas-col');
  abas.innerHTML = '';
  quadro.innerHTML = '';

  for (const col of COLUNAS) {
    const doCol = agendamentos.filter((a) => col.status.includes(a.status));
    const aba = document.createElement('button');
    aba.type = 'button';
    aba.textContent = `${col.titulo} · ${doCol.length}`;
    aba.addEventListener('click', () => {
      abas.querySelectorAll('button').forEach((b) => b.classList.remove('ativo'));
      aba.classList.add('ativo');
      document.getElementById('col-' + col.chave).scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    });
    abas.appendChild(aba);

    const secao = document.createElement('section');
    secao.className = 'coluna' + (col.chave === 'outros' ? ' recolhida' : '');
    secao.id = 'col-' + col.chave;
    secao.dataset.coluna = col.chave;
    secao.innerHTML = `<h2>${col.titulo} <span>${doCol.length}</span></h2>` + doCol.map((a) => {
      const procs = a.agendamento_procedimento.map((x) => `<span>${esc(x.procedimento.nome)}</span>`).join('');
      const st = a.status === 'faltou' ? 'Faltou' : a.status === 'cancelado' ? 'Cancelado' : '';
      return `
        <div class="cartao-ag st-${a.status}" draggable="${a.status !== 'realizado'}" data-id="${a.id}">
          <div class="hora">${vista === 'semana' ? `<small>${diaCurto(new Date(a.inicio))} · </small>` : ''}${hora(a.inicio)}</div>
          <div class="pac">${esc(a.paciente.nome)}</div>
          ${procs ? `<div class="procs">${procs}</div>` : ''}
          ${st ? `<div class="st">${st}</div>` : ''}
        </div>`;
    }).join('');
    quadro.appendChild(secao);

    secao.addEventListener('dragover', (e) => { e.preventDefault(); secao.classList.add('alvo'); });
    secao.addEventListener('dragleave', () => secao.classList.remove('alvo'));
    secao.addEventListener('drop', (e) => {
      e.preventDefault();
      secao.classList.remove('alvo');
      const ag = agendamentos.find((a) => a.id === Number(e.dataTransfer.getData('text/plain')));
      if (!ag) return;
      if (col.chave === 'outros') abrirFolha(ag);
      else executar(ag, col.chave);
    });
  }
  if (destaque) {
    const indice = COLUNAS.findIndex((c) => c.chave === destaque.coluna);
    abas.children[indice].classList.add('ativo');
    document.getElementById('col-' + destaque.coluna).scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    const cartao = quadro.querySelector(`.cartao-ag[data-id="${destaque.id}"]`);
    if (cartao) {
      cartao.classList.add('piscar');
      setTimeout(() => cartao.classList.remove('piscar'), 1200);
    }
    destaque = null;
  } else {
    abas.firstChild?.classList.add('ativo');
  }

  quadro.querySelectorAll('.cartao-ag').forEach((c) => {
    const ag = agendamentos.find((a) => a.id === Number(c.dataset.id));
    c.addEventListener('click', () => abrirFolha(ag));
    c.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', c.dataset.id);
      c.classList.add('arrastando');
    });
    c.addEventListener('dragend', () => c.classList.remove('arrastando'));
  });
}

function abrirFolha(ag) {
  selecionado = ag;
  const quando = vista === 'dia' ? hora(ag.inicio) : `${diaCurto(new Date(ag.inicio))} ${hora(ag.inicio)}`;
  document.getElementById('folha-titulo').textContent = `${quando} · ${ag.paciente.nome}`;
  document.getElementById('folha-sub').textContent =
    ag.agendamento_procedimento.map((x) => x.procedimento.nome).join(', ') || 'Procedimento a definir';
  // realizado: só Ver atendimento, Editar e Ver ficha (D70)
  const realizado = ag.status === 'realizado';
  document.querySelectorAll('#folha [data-acao]').forEach((b) => {
    b.hidden = realizado ? !ACOES_REALIZADO.includes(b.dataset.acao) : b.dataset.acao === ag.status;
  });
  document.querySelector('#folha [data-acao="realizado"]').textContent =
    !realizado ? 'Realizado' : ag.atendimento_id ? 'Ver atendimento' : 'Lançar atendimento';
  document.getElementById('folha').hidden = false;
}

function fecharFolha() {
  document.getElementById('folha').hidden = true;
  selecionado = null;
}

async function executar(ag, acao) {
  if (ag.status === 'realizado' && !ACOES_REALIZADO.includes(acao)) return; // não sai de Realizado
  if (acao === 'editar') {
    location.href = `agendamento-cadastro.html?id=${ag.id}`;
    return;
  }
  if (acao === 'ficha') {
    location.href = `paciente-ficha.html?id=${ag.paciente_id}&de=agenda&data=${textoData(new Date(ag.inicio))}`;
    return;
  }
  // já tem atendimento ligado, mas não está como realizado: só marca, sem abrir de novo (D71)
  const soMarcar = acao === 'realizado' && ag.atendimento_id && ag.status !== 'realizado';
  if (acao === 'realizado' && !soMarcar) {
    location.href = ag.atendimento_id
      ? `atendimento-ficha.html?id=${ag.atendimento_id}&de=agenda&data=${textoData(new Date(ag.inicio))}`
      : `atendimento-ficha.html?paciente=${ag.paciente_id}&agendamento=${ag.id}&de=agenda&data=${textoData(new Date(ag.inicio))}`;
    return;
  }
  if (acao === ag.status) return;
  if (acao === 'cancelado' && !confirm('Cancelar este agendamento?')) return;

  const { error } = await db.from('agendamento').update({ status: acao }).eq('id', ag.id);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível alterar o agendamento.';
    return;
  }
  destaque = { id: ag.id, coluna: colunaDoStatus(acao) };
  fecharFolha();
  carregar();
}

document.querySelectorAll('#folha [data-acao]').forEach((b) => {
  b.addEventListener('click', () => executar(selecionado, b.dataset.acao));
});
document.getElementById('fechar-folha').addEventListener('click', fecharFolha);

// ---------- calendário do mês ----------
function montarCalendario(inicio, fim, hoje) {
  const caixa = document.getElementById('calendario');
  const porDia = {};
  agendamentos.forEach((a) => {
    const chave = textoData(new Date(a.inicio));
    (porDia[chave] = porDia[chave] || []).push(a);
  });
  let html = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => `<div class="cal-semana">${d}</div>`).join('');
  html += '<div class="cal-vazio"></div>'.repeat((inicio.getDay() + 6) % 7);
  for (const d = new Date(inicio); d < fim; d.setDate(d.getDate() + 1)) {
    const lista = porDia[textoData(d)] || [];
    const bolinhas = lista.slice(0, 6).map((a) => `<i style="background:${CORES_STATUS[a.status]}"></i>`).join('');
    html += `
      <button type="button" class="cal-dia${d.getTime() === hoje.getTime() ? ' hoje' : ''}${lista.length ? ' com' : ''}" data-dia="${textoData(d)}">
        <span class="num">${d.getDate()}</span>
        ${lista.length ? `<span class="qtd">${lista.length}</span><span class="bolinhas">${bolinhas}</span>` : ''}
      </button>`;
  }
  caixa.innerHTML = html;
  caixa.querySelectorAll('.cal-dia').forEach((b) => {
    b.addEventListener('click', () => {
      dia = new Date(b.dataset.dia + 'T00:00');
      vista = 'dia';
      guardarVista();
      carregar();
    });
  });
}

// ---------- navegação ----------
function andar(passo) {
  if (vista === 'dia') dia.setDate(dia.getDate() + passo);
  if (vista === 'semana') dia.setDate(dia.getDate() + 7 * passo);
  if (vista === 'mes') dia = new Date(dia.getFullYear(), dia.getMonth() + passo, 1);
  carregar();
}
document.getElementById('dia-anterior').addEventListener('click', () => andar(-1));
document.getElementById('dia-seguinte').addEventListener('click', () => andar(1));

document.querySelectorAll('#seletor-vista button').forEach((b) => {
  b.addEventListener('click', () => {
    vista = b.dataset.vista;
    guardarVista();
    carregar();
  });
});

exigirLogin().then((ok) => { if (ok) carregar(); });
