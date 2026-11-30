import type { Attendee } from "@/lib/attendee-types";

function utcTimestamp(value: string | null) {
  return value ? new Date(value).toISOString().replace("T", " ").replace("Z", " UTC") : null;
}

export function PaymentDetails({ row, sample }: { row: Attendee; sample: boolean }) {
  const fields = [
    ["Payment ID", row.zeffy_payment_id],
    ["Webhook event ID", row.zeffy_event_id],
    ["Buyer name", row.full_name],
    ["Buyer email", row.email],
    ["Ticket type", row.ticket_type],
    ["Amount", row.amount_cents === null ? null : (row.amount_cents / 100).toFixed(2)],
    ["Currency", row.currency],
    ["Status", row.status],
    ["Paid at", utcTimestamp(row.paid_at)],
    ["Created at", utcTimestamp(row.created_at)],
    ["Updated at", utcTimestamp(row.updated_at)],
  ] as const;

  return (
    <div className="payment-details">
      <div className="section-heading">
        <h3>Payment details</h3>
        {sample && <span className="badge badge-preview">Sample data</span>}
      </div>
      <dl>
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "Not recorded"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
