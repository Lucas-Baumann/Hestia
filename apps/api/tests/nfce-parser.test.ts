import { describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors.js';
import {
  assertAllowedNfceUrl,
  isSefazChallengeResponse,
  NfceParserService,
} from '../src/modules/receipts/nfce/nfce-parser.service.js';

const SP_HTML_FIXTURE = `
<!DOCTYPE html>
<html>
  <body>
    <div id="conteudo">
      <div class="txtCenter">
        <div id="u20" class="txtTopo">SUPERMERCADO CARMIM LTDA</div>
        <div class="text">CNPJ: 12.345.678/0001-99</div>
        <div class="text">Emissão: 15/11/2026 18:42:10</div>
      </div>
      <table id="tabResult">
        <tr>
          <td>
            <span class="txtTit2">CAFE PILAO TRAD 500G</span>
            <span class="Rqtd"><strong>Qtde.:</strong>2</span>
            <span class="RUN"><strong>UN: </strong>UN</span>
            <span class="RvlUnit"><strong>Vl. Unit.:</strong> 18,90</span>
          </td>
          <td><span class="valor">37,80</span></td>
        </tr>
        <tr>
          <td>
            <span class="txtTit2">LEIT INTEGRAL ITALAC TP 1LT</span>
            <span class="Rqtd"><strong>Qtde.:</strong>6</span>
            <span class="RUN"><strong>UN: </strong>UN</span>
            <span class="RvlUnit"><strong>Vl. Unit.:</strong> 4,50</span>
          </td>
          <td><span class="valor">27,00</span></td>
        </tr>
      </table>
      <div id="totalNota">
        <span class="totalNumb txtMax">64,80</span>
      </div>
    </div>
  </body>
</html>
`;

const MG_HTML_FIXTURE = `
<!DOCTYPE html>
<html>
  <body>
    <table>
      <thead>
        <tr><th><h4><b>ATACADAO MINAS SA</b></h4></th></tr>
      </thead>
    </table>
    <p>CNPJ: 98.765.432/0001-11 - Data: 10/11/2026 10:15:00</p>
    <table id="myTable">
      <tr>
        <td><h7>ARR TIO JOAO TIPO 1 PCT 5KG</h7> (Código: 12345)</td>
        <td>Qtde total de ítens: 1</td>
        <td>UN: PCT</td>
        <td>Valor total R$: R$ 29,90</td>
      </tr>
    </table>
    <strong>Valor pago R$: 29,90</strong>
  </body>
</html>
`;

describe('NfceParserService', () => {
  const service = new NfceParserService();

  it('parses SEFAZ SP HTML using SpNfceAdapter and normalizes products', () => {
    const url = 'https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaQRCode.aspx?p=123';
    const result = service.parseHtml(SP_HTML_FIXTURE, url);

    expect(result.uf).toBe('SP');
    expect(result.adapterUsed).toBe('sefaz-sp');
    expect(result.store.name).toBe('SUPERMERCADO CARMIM LTDA');
    expect(result.store.cnpj).toBe('12.345.678/0001-99');
    expect(result.totalAmount).toBe(64.8);
    expect(result.purchasedAt.startsWith('2026-11-15')).toBe(true);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      rawName: 'CAFE PILAO TRAD 500G',
      canonicalName: 'Cafe Pilao 500g',
      normalizedKey: 'cafe pilao 500g',
      quantity: 2,
      unitPrice: 18.9,
      totalPrice: 37.8,
    });
  });

  it('parses SEFAZ MG HTML using MgNfceAdapter', () => {
    const url = 'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=456';
    const result = service.parseHtml(MG_HTML_FIXTURE, url);

    expect(result.uf).toBe('MG');
    expect(result.adapterUsed).toBe('sefaz-mg');
    expect(result.store.name).toBe('ATACADAO MINAS SA');
    expect(result.store.cnpj).toBe('98.765.432/0001-11');
    expect(result.totalAmount).toBe(29.9);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.normalizedKey).toBe('arroz tio joao 1 5kg');
  });

  it('falls back to GenericNfceAdapter for other states such as SC', () => {
    const url = 'https://sat.sef.sc.gov.br/nfce/consulta?p=789';
    const result = service.parseHtml(SP_HTML_FIXTURE, url);

    expect(result.uf).toBe('SC');
    expect(result.adapterUsed).toBe('generic-html');
    expect(result.items).toHaveLength(2);
  });

  it('throws 422 AppError when HTML contains no items', () => {
    const url = 'https://sat.sef.sc.gov.br/nfce/consulta?p=empty';
    expect(() => service.parseHtml('<html><body>Sem itens</body></html>', url)).toThrow(AppError);
  });

  it('blocks non-gov.br and private/internal URLs to prevent SSRF', () => {
    expect(() => assertAllowedNfceUrl('http://127.0.0.1:3333/health')).toThrow(AppError);
    expect(() => assertAllowedNfceUrl('http://169.254.169.254/latest/meta-data')).toThrow(AppError);
    expect(() => assertAllowedNfceUrl('https://evil.example.com/nfce')).toThrow(AppError);
    expect(() => assertAllowedNfceUrl('https://nfce.fazenda.mg.gov.br:8443/portal')).toThrow(AppError);
    expect(
      assertAllowedNfceUrl('https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=123')
        .hostname,
    ).toBe('portalsped.fazenda.mg.gov.br');
  });

  it('detects Cloudflare 403 and challenge pages as NFCE_CAPTCHA_REQUIRED', () => {
    expect(isSefazChallengeResponse(403, '<html>Access denied</html>')).toBe(true);
    expect(isSefazChallengeResponse(429, '')).toBe(true);
    expect(isSefazChallengeResponse(200, '<html><body>Just a moment... cf_chl_opt</body></html>')).toBe(true);

    const url = 'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=123';
    expect(() =>
      service.parseHtml('<html><title>Just a moment...</title><script>window._cf_chl_opt={}</script></html>', url),
    ).toThrow(/verificação humana/i);
  });
});
