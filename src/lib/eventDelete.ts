export type SupabaseDeleteTable = {
  delete: () => {
    eq: (column: string, value: string) => Promise<{ error: any }>; 
  };
};

export async function deleteEventCascade(
  eventId: string,
  supabase: {
    from: (table: 'orders' | 'ticket_types' | 'events') => SupabaseDeleteTable;
  },
) {
  const deleteOrderRows = await supabase.from('orders').delete().eq('event_id', eventId);
  if (deleteOrderRows.error) throw deleteOrderRows.error;

  const deleteTicketTypes = await supabase.from('ticket_types').delete().eq('event_id', eventId);
  if (deleteTicketTypes.error) throw deleteTicketTypes.error;

  const deleteEvent = await supabase.from('events').delete().eq('id', eventId);
  if (deleteEvent.error) throw deleteEvent.error;

  return true;
}
