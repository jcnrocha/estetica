const id = new URLSearchParams(location.search).get('id');
const form = document.getElementById('form');
const msg = document.getElementById('msg');
const fichaUrl = `paciente-ficha.html?id=${id}`;

async function carregar() {
  document.querySelector('.voltar').href = fichaUrl;

  const [resPaciente, resAnamnese] = await Promise.all([
    db.from('paciente').select('nome').eq('id', id).single(),
    db.from('anamnese').select('*').eq('paciente_id', id)
      .order('criado_em', { ascending: false }).limit(1)
  ]);

  if (resPaciente.error) {
    console.error(resPaciente.error);
    msg.textContent = 'Paciente não encontrado.';
    form.querySelector('button').disabled = true;
    return;
  }
  document.getElementById('paciente').textContent = resPaciente.data.nome;

  const atual = (resAnamnese.data || [])[0];
  if (!atual) return;
  for (const c of form.elements) {
    if (!c.name) continue;
    if (c.type === 'checkbox') c.checked = atual[c.name];
    else c.value = atual[c.name] ?? '';
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const dados = { paciente_id: Number(id) };
  for (const c of form.elements) {
    if (!c.name) continue;
    dados[c.name] = c.type === 'checkbox' ? c.checked : (c.value.trim() || null);
  }

  const { error } = await db.from('anamnese').insert(dados);
  if (error) {
    console.error(error);
    msg.textContent = 'Não foi possível salvar. Tente de novo.';
    return;
  }
  location.href = fichaUrl;
});

exigirLogin().then((ok) => { if (ok) carregar(); });
