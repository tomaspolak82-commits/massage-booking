import { listBookings } from "@/modules/bookings";
import { texts } from "@/texts/cs";
import { confirmAction, logoutAction } from "../actions";
import { formatDateTime } from "../format";
import { sessionToken } from "../session";
import { AdminNav } from "./admin-nav";
import { LoginForm } from "./login-form";

// The list is loaded only with a valid login; the module checks it on the server (spec Z-2).
export async function AdminSection() {
  const bookings = await listBookings(await sessionToken());
  if (!bookings.ok) return <LoginForm />;
  const t = texts.admin;

  return (
    <>
      <AdminNav />
      <form action={logoutAction}>
        <button type="submit">{t.logout}</button>
      </form>
      {bookings.data.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">{t.columns.when}</th>
              <th scope="col">{t.columns.service}</th>
              <th scope="col">{t.columns.name}</th>
              <th scope="col">{t.columns.phone}</th>
              <th scope="col">{t.columns.status}</th>
              <th scope="col">{t.columns.action}</th>
            </tr>
          </thead>
          <tbody>
            {bookings.data.map((booking) => (
              <tr key={booking.id} data-testid="booking-row">
                <td>{formatDateTime(booking.startsAt)}</td>
                <td>{booking.serviceName}</td>
                <td>{booking.customerName}</td>
                <td>{booking.customerPhone}</td>
                <td>{texts.status[booking.status]}</td>
                <td>
                  {booking.status === "pending" && (
                    <form action={confirmAction}>
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <button type="submit" aria-label={`${t.confirm}: ${booking.customerName}`}>
                        {t.confirm}
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
