(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.fafMoeda = api;
}(typeof globalThis === 'object' ? globalThis : this, function () {
  function editar(value) {
    const input = String(value || '');
    const negative = input.includes('-') ? '-' : '';
    const cleaned = input.replace(/[^0-9,]/g, '');
    const comma = cleaned.indexOf(',');
    let integer = (comma < 0 ? cleaned : cleaned.slice(0, comma)).replace(/^0+(?=\d)/, '');
    const fraction = comma < 0 ? '' : cleaned.slice(comma + 1).replace(/,/g, '').slice(0, 2);
    if (!integer && comma >= 0) integer = '0';
    integer = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return negative + integer + (comma < 0 ? '' : ',' + fraction);
  }
  function finalizar(value) {
    const formatted = editar(value);
    if (!formatted || formatted === '-') return formatted;
    const parts = formatted.split(',');
    return parts[0] + ',' + (parts[1] || '').padEnd(2, '0');
  }
  function total(quantity, unit) {
    const q = String(quantity).replace(',', '.');
    const u = String(unit).replace(/\./g, '').replace(',', '.');
    if (!/^\d+(?:\.\d{0,2})?$/.test(q) || !/^\d+(?:\.\d{0,2})?$/.test(u)) return '';
    function hundredths(value) {
      const parts = value.split('.');
      return BigInt(parts[0]) * 100n + BigInt((parts[1] || '').padEnd(2, '0'));
    }
    const cents = (hundredths(q) * hundredths(u) + 50n) / 100n;
    const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return whole + ',' + (cents % 100n).toString().padStart(2, '0');
  }
  return { editar, finalizar, total };
}));
