function validarSenhaEdicao() {
  // Aplicação local: sem exigência de senha de edição. A única proteção
  // operacional mantida é a exigência de DATABASE_URL no boot
  // (backend/db/preparar-banco.js).
  return true;
}

module.exports = {
  validarSenhaEdicao
};
