import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Receipt } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FieldLabel,
  Input,
  SelectField,
  SkeletonRows,
  StatusText,
  Textarea,
  useToast,
} from '../../components/ui/Primitives';
import { formatDate, formatNaira, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Loan, LoanRepaymentSchedule } from '../../types/database';

export function RepaymentsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [search, setSearch] = useState('');
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [schedule, setSchedule] = useState<LoanRepaymentSchedule[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(toISODate());
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const loadLoans = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('loans')
      .select('*')
      .order('created_at', { ascending: false });
    const active = ((data as Loan[]) || []).filter(
      (l) =>
        ['approved', 'disbursed', 'defaulted'].includes(l.status) &&
        Number(l.total_repayment || l.amount) > Number(l.amount_repaid || 0)
    );
    setLoans(active);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLoans();
  }, [loadLoans]);

  const selectLoan = async (loan: Loan) => {
    setSelectedLoan(loan);
    const outstanding = Math.max(
      0,
      Number(loan.total_repayment || loan.amount) - Number(loan.amount_repaid || 0)
    );
    setAmount(String(loan.installment_amount || outstanding));
    setReference(`REP-${Date.now().toString().slice(-6)}`);

    const { data } = await supabase
      .from('loan_repayment_schedule')
      .select('*')
      .eq('loan_id', loan.id)
      .order('installment_number');
    setSchedule((data as LoanRepaymentSchedule[]) || []);
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan) return;
    const payAmt = Number(amount) || 0;
    if (payAmt <= 0) {
      toast.error('Enter a valid repayment amount.');
      return;
    }

    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('record_loan_repayment', {
      p_loan_id: selectedLoan.id,
      p_amount: payAmt,
      p_payment_date: paymentDate,
      p_payment_method: paymentMethod,
      p_reference_number: reference || `REP-${Date.now().toString().slice(-6)}`,
      p_notes: notes.trim() || null,
    });

    if (rpcError) {
      // Fallback direct update if RPC isn't deployed or requires different permissions
      const totalRepay = Number(selectedLoan.total_repayment || selectedLoan.amount);
      const newRepaid = Math.min(totalRepay, Number(selectedLoan.amount_repaid || 0) + payAmt);
      const isDone = newRepaid >= totalRepay;

      const { error: upErr } = await supabase
        .from('loans')
        .update({
          amount_repaid: newRepaid,
          status: isDone ? 'completed' : selectedLoan.status,
        })
        .eq('id', selectedLoan.id);

      if (upErr) {
        setSubmitting(false);
        toast.error(upErr.message);
        return;
      }

      await supabase.from('coop_transactions').insert({
        transaction_type: 'loan_repayment',
        amount: payAmt,
        member_name: selectedLoan.member_name,
        description: `Loan repayment ${selectedLoan.loan_number || ''} (${paymentMethod})`.trim(),
        transaction_date: paymentDate,
        status: 'completed',
        reference_number: reference || `REP-${Date.now().toString().slice(-6)}`,
        savings_id: selectedLoan.savings_id || null,
        loan_id: selectedLoan.id,
      });
    }

    setSubmitting(false);
    toast.success(`Repayment of ${formatNaira(payAmt)} recorded.`);
    setNotes('');
    await loadLoans();
    setSelectedLoan(null);
    setSchedule([]);
  };

  const filtered = loans.filter(
    (l) =>
      l.member_name.toLowerCase().includes(search.toLowerCase()) ||
      (l.loan_number || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Loan Repayment</h1>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Locate an active borrower loan, review installment schedule, and post repayments.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Step 1: Select Loan */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>1. Find member and loan</CardTitle>
            <CardDescription>Select an active loan with an outstanding balance</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="Search member or loan #..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {loading ? (
              <SkeletonRows rows={4} />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No active loans match your search."
                description="Active disbursed loans with remaining balances appear here."
              />
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {filtered.map((loan) => {
                  const total = Number(loan.total_repayment || loan.amount);
                  const outstanding = Math.max(0, total - Number(loan.amount_repaid || 0));
                  const isSel = selectedLoan?.id === loan.id;
                  return (
                    <button
                      key={loan.id}
                      type="button"
                      onClick={() => selectLoan(loan)}
                      className={`w-full rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[hsl(var(--primary))] bg-[hsl(var(--accent))]'
                          : 'border-[hsl(var(--border))] hover:bg-[hsl(var(--muted)/0.5)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{loan.member_name}</span>
                        <span className="font-mono-num text-xs text-[hsl(var(--muted-foreground))]">
                          {loan.loan_number || 'Loan'}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="text-[hsl(var(--muted-foreground))]">Outstanding</span>
                        <span className="font-bold tabular-nums text-[hsl(var(--destructive))]">
                          {formatNaira(outstanding)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Record Repayment & Schedule */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>2. Record repayment</CardTitle>
            <CardDescription>
              {selectedLoan
                ? `Posting payment for ${selectedLoan.member_name} (${selectedLoan.loan_number || 'Loan'})`
                : 'Choose a loan on the left to record a repayment'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedLoan ? (
              <EmptyState
                icon={CheckCircle2}
                title="Select a loan to continue"
                description="Click any active borrower loan on the left panel to inspect its installments and record payment."
              />
            ) : (
              <div className="space-y-6">
                <form onSubmit={handleRepay} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <FieldLabel>Payment Amount (NGN)</FieldLabel>
                      <Input
                        type="number"
                        required
                        min={1}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Payment Date</FieldLabel>
                      <Input
                        type="date"
                        required
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Payment Method</FieldLabel>
                      <SelectField
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      >
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cash">Cash</option>
                        <option value="Card">Card</option>
                        <option value="Direct Debit">Direct Debit</option>
                      </SelectField>
                    </div>
                    <div className="space-y-1.5">
                      <FieldLabel>Reference Number</FieldLabel>
                      <Input
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <FieldLabel>Notes</FieldLabel>
                      <Textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional payment remarks"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" disabled={submitting}>
                      {submitting ? 'Recording...' : 'Submit Repayment'}
                    </Button>
                  </div>
                </form>

                {schedule.length > 0 && (
                  <div className="border-t border-[hsl(var(--border))] pt-4">
                    <h4 className="mb-2 text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                      Installment Schedule
                    </h4>
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-[hsl(var(--border))]">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.4)] text-left text-[hsl(var(--muted-foreground))]">
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Due Date</th>
                            <th className="px-3 py-2 text-right">Expected</th>
                            <th className="px-3 py-2 text-right">Remaining</th>
                            <th className="px-3 py-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[hsl(var(--border))]">
                          {schedule.map((row) => (
                            <tr key={row.id}>
                              <td className="px-3 py-2 font-mono-num">
                                #{row.installment_number}
                              </td>
                              <td className="px-3 py-2 tabular-nums">
                                {formatDate(row.due_date)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {formatNaira(row.expected_amount)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                {formatNaira(row.remaining_amount)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <StatusText status={row.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
