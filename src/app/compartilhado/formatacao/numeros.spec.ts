import { formatarValor, lerValor } from './numeros';

describe('números em português', () => {
  it.each([
    ['1.234,56', 1234.56],
    ['1234,5', 1234.5],
    ['1234.56', 1234.56],
    ['1.234', 1234],
    ['R$ 10', 10],
    ['-50,00', -50],
    ['', null],
    ['abc', null],
  ])('lê %s', (texto, esperado) => expect(lerValor(texto)).toBe(esperado));

  it('formata e lê de volta', () => {
    expect(formatarValor(1234.5)).toBe('1.234,50');
    expect(lerValor(formatarValor(1234.5))).toBe(1234.5);
  });
});
