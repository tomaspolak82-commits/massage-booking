import { ownerBlocks } from "@/modules/bookings";
import { texts } from "@/texts/cs";
import { formatDateTime, formatDay, formatTime, isWholeDay, pragueDayOf } from "../../format";
import { sessionToken } from "../../session";
import { AdminNav } from "../admin-nav";
import { LoginForm } from "../login-form";
import { BlockForm, RemoveBlock } from "./blocks-forms";

// The module checks the login on the server (Z-2). Blocks that have not ended yet, soonest first.
export async function BlocksSection() {
  const blocks = await ownerBlocks(await sessionToken());
  if (!blocks.ok) return <LoginForm />;
  const t = texts.admin.blocks;

  return (
    <>
      <AdminNav />
      <p>{t.intro}</p>
      <BlockForm />
      <section aria-labelledby="blocks-heading">
        <h2 id="blocks-heading">{t.listHeading}</h2>
        {blocks.data.length === 0 ? (
          <p>{t.empty}</p>
        ) : (
          <ul>
            {blocks.data.map((block) => {
              // A block ending on another day shows that day's date too (whole day: next midnight).
              const sameDay = pragueDayOf(block.startsAt) === pragueDayOf(new Date(block.endsAt.getTime() - 1));
              const label = isWholeDay(block)
                ? `${formatDay(pragueDayOf(block.startsAt))}, ${t.wholeDayLabel}`
                : `${formatDateTime(block.startsAt)}–${sameDay ? formatTime(block.endsAt) : formatDateTime(block.endsAt)}`;
              return (
                <li key={block.id} data-testid="block-row">
                  {label} <RemoveBlock id={block.id} label={label} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
