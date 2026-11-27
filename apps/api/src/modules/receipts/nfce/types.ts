import type { ParsedReceiptItem } from '@hestia/shared';

export interface ParsedNfceReceipt {
  uf: string;
  adapterUsed: string;
  store: {
    name: string;
    cnpj: string | null;
    city: string | null;
  };
  purchasedAt: string;
  totalAmount: number;
  nfceUrl: string;
  items: ParsedReceiptItem[];
}

export interface NfceStateAdapter {
  readonly id: string;
  readonly supportedUfs: readonly string[];
  canHandle(url: string): boolean;
  parse(html: string, url: string): ParsedNfceReceipt;
}
