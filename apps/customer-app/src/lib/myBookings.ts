import { useCallback, useEffect, useState } from 'react';
import { api, type MyBooking } from './api';
import { useAuth } from './auth';
import { baghdadNow } from './format';

// When a booking happens, in Baghdad terms: recurring events store the
// calendar day plus the event's usual time, one-off events their own moment.
export function bookingWhen(b: MyBooking): { date: string; time: string | null } {
  if (b.event.isRecurring) return { date: b.reservationDate.slice(0, 10), time: b.event.recurringTime };
  const { date, time } = baghdadNow(new Date(b.reservationDate));
  return { date, time };
}

// Still ahead (today counts) and not cancelled or done: can be changed or
// cancelled, and blocks booking the same event and day again.
export function isActiveBooking(b: MyBooking): boolean {
  return (b.status === 'PENDING' || b.status === 'CONFIRMED') && bookingWhen(b).date >= baghdadNow().date;
}

// The signed-in customer's upcoming bookings, so an event they already
// booked shows "Booked" (manage it) instead of a second Book button.
export function useMyActiveBookings() {
  const { customer } = useAuth();
  const [bookings, setBookings] = useState<MyBooking[]>([]);

  const reload = useCallback(() => {
    if (!customer) return;
    // Newest first; two pages cover any realistic number of upcoming ones.
    Promise.all([api.myBookings(1), api.myBookings(2).catch(() => ({ items: [] as MyBooking[] }))])
      .then(([a, b]) => setBookings([...a.items, ...b.items].filter(isActiveBooking)))
      .catch(() => {});
  }, [customer]);

  useEffect(reload, [reload]);

  // Signed out: nothing is booked (old results are ignored, not cleared).
  const find = useCallback(
    (eventId: string, date: string) =>
      customer ? bookings.find((b) => b.event.id === eventId && bookingWhen(b).date === date) : undefined,
    [bookings, customer],
  );

  return { find, reload };
}
