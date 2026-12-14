import { useState } from 'react';
import { useApi } from '../../lib/hooks';
import { formatDate } from '../../lib/format';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { PageTitle, Pager, Badge } from '../../components/admin/ui';

// Online Premium payments (Razorpay). Read only: Premium is given automatically.
export default function PaymentsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('paid');
  const { data, error, loading, reload } = useApi(`/admin/payments?page=${page}&limit=25${status ? `&status=${status}` : ''}`);
  const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

  return (
    <>
      <PageTitle
        title="Payments"
        sub="Online Premium payments. Premium is turned on automatically after a successful payment."
        action={
          data && (
            <div className="rounded-2xl bg-emerald-50 px-4 py-2 text-right">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Total received</div>
              <div className="text-lg font-black text-emerald-800">{rupees(data.paidTotalRupees)}</div>
            </div>
          )
        }
      />
      <select
        className="input mb-3 w-full sm:w-auto"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          setPage(1);
        }}
      >
        <option value="paid">Paid</option>
        <option value="created">Started, not paid</option>
        <option value="">All</option>
      </select>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loader />}
      {data && data.payments.length === 0 && (
        <Empty
          title="No payments yet"
          text="Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET on the server to accept online payments."
        />
      )}
      {data && data.payments.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Student</th>
                <th className="px-4 py-2.5">Plan</th>
                <th className="px-4 py-2.5">Amount</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Razorpay payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">{p.email}</div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {p.planName} ({p.days} days)
                  </td>
                  <td className="px-4 py-2.5 font-bold text-slate-900">{rupees(p.amountRupees)}</td>
                  <td className="px-4 py-2.5">{p.status === 'paid' ? <Badge color="green">Paid</Badge> : <Badge>Not paid</Badge>}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{formatDate(p.paidAt || p.createdAt)}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{p.paymentId || p.orderId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />}
    </>
  );
}
