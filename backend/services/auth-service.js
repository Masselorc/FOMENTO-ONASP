function validarSenhaEdicao() {
  // Compatibilidade com módulos legados: edição local não usa senha.
  // A fronteira HTTP é validada por local-request-guard-service, no servidor;
  // DATABASE_URL configura o banco. Nenhum dos dois autentica o operador.
  return true;
}

module.exports = {
  validarSenhaEdicao
};
