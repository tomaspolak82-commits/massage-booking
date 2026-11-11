import { requireOwner } from "@/modules/auth";
import { texts } from "@/texts/cs";
import { sessionToken } from "../../session";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";
import { CancelRangeForm } from "./cancel-range-form";
import { DeleteRangeForm } from "./delete-range-form";

// The module checks the login on the server (Z-2); the page itself reads nothing before the owner picks the days.
export async function CancelRangeSection() {
  const owner = await requireOwner(await sessionToken());
  if (!owner.ok) return <LoginForm />;

  return (
    <>
      <AdminNav />
      <p>{texts.admin.cancelRange.intro}</p>
      <CancelRangeForm />
      <DeleteRangeForm />
    </>
  );
}
