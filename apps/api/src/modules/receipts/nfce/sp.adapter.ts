import { GenericNfceAdapter } from './generic.adapter.js';
import type { NfceStateAdapter, ParsedNfceReceipt } from './types.js';

export class SpNfceAdapter implements NfceStateAdapter {
  public readonly id = 'sefaz-sp';
  public readonly supportedUfs = ['SP'] as const;
  private readonly base = new GenericNfceAdapter();

  canHandle(url: string): boolean {
    return /fazenda\.sp\.gov\.br/i.test(url);
  }

  parse(html: string, url: string): ParsedNfceReceipt {
    const parsed = this.base.parse(html, url);
    return {
      ...parsed,
      uf: 'SP',
      adapterUsed: this.id,
    };
  }
}
