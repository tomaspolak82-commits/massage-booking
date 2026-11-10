import Link from "next/link";
import { texts } from "@/texts/cs";

// Links between the owner's pages. Shown only after login; every page still checks the login itself (Z-2).
export function AdminNav() {
  const t = texts.admin.nav;
  return (
    <nav aria-label={t.label}>
      <ul>
        <li>
          <Link href="/sprava">{t.bookings}</Link>
        </li>
        <li>
          <Link href="/sprava/rezervace/nova">{t.newBooking}</Link>
        </li>
        <li>
          <Link href="/sprava/blokace">{t.blocks}</Link>
        </li>
        <li>
          <Link href="/sprava/zrusit-dny">{t.cancelRange}</Link>
        </li>
        <li>
          <Link href="/sprava/klienti">{t.clients}</Link>
        </li>
        <li>
          <Link href="/sprava/audit">{t.audit}</Link>
        </li>
        <li>
          <Link href="/sprava/sluzby">{t.services}</Link>
        </li>
        <li>
          <Link href="/sprava/nastaveni">{t.settings}</Link>
        </li>
      </ul>
    </nav>
  );
}
