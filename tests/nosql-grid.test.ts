import { describe, expect, mock, test } from 'bun:test';

// Bun has no node:sqlite (driver.ts imports it for SQLite).
mock.module('node:sqlite', () => ({ DatabaseSync: class {} }));
mock.module('mongodb', () => ({ MongoClient: class {}, ObjectId: class {} }));
mock.module('electron', () => ({ app: { getPath: () => '/tmp', isPackaged: false }, safeStorage: {}, net: {} }));
const { aggregationGrid, documentGrid } = await import('../src/main/dbviewer/nosql');

describe('Elasticsearch aggregations as rows (found trying Ask AI on a live server, 2026-11-30)', () => {
  test('a terms aggregation with a metric: one row per bucket', () => {
    const r = aggregationGrid({ per_category: { buckets: [{ key: 'kopi', doc_count: 2, avg_price: { value: 105000 } }, { key: 'teh', doc_count: 1, avg_price: { value: 45000 } }] } });
    expect(r.columns).toEqual(['key', 'doc_count', 'avg_price']);
    expect(r.rows).toEqual([['kopi', 2, 105000], ['teh', 1, 45000]]);
  });
  test('a lone metric, and several aggregations named in the first column', () => {
    expect(aggregationGrid({ avg_all: { value: 72500 } }).rows).toEqual([[72500]]);
    const r = aggregationGrid({ per_week: { buckets: [{ key: 1, key_as_string: '2026-11-16', doc_count: 3 }] }, total: { value: 47 } });
    expect(r.columns).toEqual(['aggregation', 'key', 'doc_count', 'value']);
    expect(r.rows).toEqual([['per_week', '2026-11-16', 3, null], ['total', null, null, 47]]);
  });
});

describe('documentGrid', () => {
  test('no empty _id column when the documents have none', () => {
    expect(documentGrid([{ name: 'Ayu', total: 650000 }]).columns).toEqual(['name', 'total']);
    expect(documentGrid([{ _id: 1, name: 'Ayu' }]).columns).toEqual(['_id', 'name']);
    expect(documentGrid([]).columns).toEqual(['_id']);
  });
});
