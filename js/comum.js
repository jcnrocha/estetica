async function exigirLogin() {
  const { data } = await db.auth.getSession();
  if (!data.session) {
    location.href = 'index.html';
    return false;
  }
  return true;
}

function esc(texto) {
  const d = document.createElement('div');
  d.textContent = texto ?? '';
  return d.innerHTML;
}

function iniciais(nome) {
  const p = nome.trim().split(/\s+/);
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

function idade(dataNasc) {
  if (!dataNasc) return '';
  const hoje = new Date();
  const nasc = new Date(dataNasc + 'T00:00');
  let anos = hoje.getFullYear() - nasc.getFullYear();
  const fezAniversario = hoje >= new Date(hoje.getFullYear(), nasc.getMonth(), nasc.getDate());
  if (!fezAniversario) anos--;
  return anos + ' anos';
}

function formatarFone(fone) {
  const n = (fone || '').replace(/\D/g, '');
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return fone || '';
}

function formatarData(data) {
  return data ? new Date(data).toLocaleDateString('pt-BR') : '';
}

function formatarCpf(cpf) {
  const n = (cpf || '').replace(/\D/g, '');
  return n.length === 11 ? `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}` : cpf || '';
}

function formatarMoeda(valor) {
  return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function mascaraMoeda(campo) {
  campo.addEventListener('input', () => {
    const centavos = campo.value.replace(/\D/g, '');
    campo.value = centavos ? formatarMoeda(Number(centavos) / 100) : '';
  });
}

function lerMoeda(campo) {
  const centavos = campo.value.replace(/\D/g, '');
  return centavos ? Number(centavos) / 100 : null;
}
