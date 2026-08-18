import { describe, expect, it } from 'vitest';
import { deleteEventCascade } from './eventDelete';

describe('deleteEventCascade', () => {
  it('deletes dependent records before removing the event', async () => {
    const calls: string[] = [];

    const mockSupabase = {
      from: (table: 'orders' | 'ticket_types' | 'events') => ({
        delete: () => ({
          eq: async (_column: string, value: string) => {
            calls.push(`${table}:${value}`);
            return { error: null };
          },
        }),
      }),
    };

    await deleteEventCascade('evt_123', mockSupabase as any);

    expect(calls).toEqual([
      'orders:evt_123',
      'ticket_types:evt_123',
      'events:evt_123',
    ]);
  });
});
