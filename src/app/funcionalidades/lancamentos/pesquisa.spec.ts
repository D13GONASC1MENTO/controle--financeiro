import { combina } from './pesquisa';

describe('pesquisa do mês', () => {
  const achar = (termo: string) =>
    combina(termo, ['Drogaria São João', 'Saúde', 'Nubank'], 123_450);

  it('ignora acento e maiúsculas e aceita várias palavras', () => {
    expect(achar('saude')).toBe(true);
    expect(achar('JOAO nubank')).toBe(true);
    expect(achar('joao pix')).toBe(false);
    expect(achar('  ')).toBe(true);
  });

  it('acha pelo valor, com ou sem ponto de milhar', () => {
    expect(achar('1.234,50')).toBe(true);
    expect(achar('1234')).toBe(true);
    expect(achar('99,00')).toBe(false);
  });
});
